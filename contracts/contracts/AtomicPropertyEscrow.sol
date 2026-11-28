// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

interface IIdentityRegistryEscrow {
    function isVerified(address wallet) external view returns (bool);
    function isTaxFiler(address wallet) external view returns (bool);
    function getCnicHash(address wallet) external view returns (bytes32);
}

interface IPropertyTitleNFTEscrow {
    struct PropertyDetails {
        uint256 tokenId;
        string propertyCode;
        string societyName;
        string city;
        string plotType;
        string areaDescription;
        string gisCoordinates;
        address societyTreasury;
        uint16 societyTransferFeeBps;
        bool isEncumbered;
        string encumbranceReason;
        bool isLockedInEscrow;
        uint256 activeDealId;
        string metadataURI;
        uint64 mintedAt;
    }

    function ownerOf(uint256 tokenId) external view returns (address);
    function getProperty(
        uint256 tokenId
    ) external view returns (PropertyDetails memory details, address currentOwner);
    function setEscrowLock(uint256 tokenId, bool locked, uint256 dealId) external;
    function executeEscrowTransfer(
        address expectedSeller,
        address buyer,
        uint256 tokenId,
        uint256 salePricePKR,
        uint256 dealId
    ) external;
}

/**
 * @title AtomicPropertyEscrow
 * @notice Deterministic 2-Stage Pakistani Real Estate Closing & Tax Auto-Splitting Engine.
 * @dev Lifecycle: `LISTED` -> `BIYAANA_LOCKED` -> `FUNDED` -> `SETTLED` / `CANCELLED`.
 *
 *      Stage 1 (Biyaana / Earnest Money):
 *        Buyer deposits 10% Biyaana in `mPKR`, immediately locking the Seller's `PropertyTitleNFT`
 *        on-chain to make double-selling mathematically impossible.
 *
 *      Stage 2 (Remaining Balance + FBR Withholding Taxes + Atomic Settlement):
 *        Buyer funds remaining 90% principal + FBR Section 236K Advance Tax + Society Transfer Fee.
 *        In one atomic transaction on Avalanche, the contract simultaneously:
 *          1. Transfers `PropertyTitleNFT` deed from Seller to Buyer
 *          2. Releases net PKR proceeds (`price - 236C`) to Seller
 *          3. Remits Seller `236C` + Buyer `236K` withholding taxes directly to `fbrTreasury`
 *          4. Remits Society NOC/Transfer fee to `societyTreasury`
 */
contract AtomicPropertyEscrow is AccessControl, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    bytes32 public constant GOVERNANCE_ROLE = keccak256("GOVERNANCE_ROLE");

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MIN_PROPERTY_PRICE_PKR = 100_000 * 1e18; // 1 Lakh PKR minimum
    uint16 public constant MIN_BIYAANA_BPS = 500;  // 5%
    uint16 public constant MAX_BIYAANA_BPS = 3000; // 30%
    uint64 public constant MIN_CLOSING_WINDOW = 5 minutes;
    uint64 public constant MAX_CLOSING_WINDOW = 90 days;

    /// @notice Traditional Pakistani real estate broker fee benchmark (2% Seller + 2% Buyer = 4% saved).
    uint16 public constant TRADITIONAL_BROKER_SAVINGS_BPS = 400;

    enum DealState {
        NONE,
        LISTED,
        BIYAANA_LOCKED,
        FUNDED,
        SETTLED,
        CANCELLED
    }

    struct TaxAndFeeQuote {
        uint256 grossPricePKR;
        uint256 biyaanaAmountPKR;
        uint256 remainingPrincipalPKR;
        bool sellerIsFiler;
        bool buyerIsFiler;
        uint256 sellerTax236CPKR;
        uint256 buyerTax236KPKR;
        uint256 societyTransferFeePKR;
        uint256 sellerNetProceedsPKR;
        uint256 buyerStage2RequiredPKR;
        uint256 buyerTotalOutOfPocketPKR;
        uint256 brokerCommissionSavedPKR;
    }

    struct Deal {
        uint256 dealId;
        uint256 tokenId;
        address seller;
        address buyer;
        address designatedBuyer; // address(0) for open P2P marketplace listing
        uint256 pricePKR;
        uint16 biyaanaBps;
        uint256 biyaanaAmount;
        uint256 buyerTotalDeposited;
        uint256 sellerTax236C;
        uint256 buyerTax236K;
        uint256 societyFee;
        uint256 sellerNetProceeds;
        bool sellerWasFilerAtClose;
        bool buyerWasFilerAtClose;
        uint64 createdAt;
        uint64 biyaanaPaidAt;
        uint64 closingWindowSeconds;
        uint64 settlementDeadline;
        uint64 settledAt;
        DealState state;
    }

    IIdentityRegistryEscrow public immutable identityRegistry;
    IPropertyTitleNFTEscrow public immutable propertyNFT;
    IERC20 public immutable paymentToken; // mPKR

    address public fbrTreasury;

    // FBR Income Tax Ordinance Section 236C (Seller) & Section 236K (Buyer) rates in BPS
    uint16 public sellerFilerTax236CBps = 300;     // 3.00%
    uint16 public sellerNonFilerTax236CBps = 600;  // 6.00%
    uint16 public buyerFilerTax236KBps = 300;      // 3.00%
    uint16 public buyerNonFilerTax236KBps = 1050;  // 10.50%

    uint256 private _nextDealId = 1;
    mapping(uint256 => Deal) private _deals;
    mapping(uint256 => uint256) public activeDealByToken;

    // ─── Custom Errors ───────────────────────────────────────────────────────────
    error ZeroAddress();
    error InvalidPrice();
    error InvalidBiyaanaBps();
    error InvalidClosingWindow();
    error InvalidTaxRates();
    error DealNotFound(uint256 dealId);
    error InvalidDealState(DealState current, DealState expected);
    error NotPropertyOwner(address caller, address owner);
    error PartyNotNadraVerified(address party);
    error PropertyAlreadyHasActiveDeal(uint256 tokenId, uint256 activeDealId);
    error PropertyEncumberedByCourtStay(uint256 tokenId, string reason);
    error PropertyNotEncumbered(uint256 tokenId);
    error SellerCannotBuyOwnProperty();
    error NotDesignatedBuyer(address caller, address expectedBuyer);
    error OnlyDealBuyer(address caller, address buyer);
    error OnlyDealSeller(address caller, address seller);
    error OnlyDealParticipant(address caller);
    error SettlementDeadlineExpired(uint64 deadline, uint64 currentTimestamp);
    error SettlementDeadlineNotYetExpired(uint64 deadline, uint64 currentTimestamp);

    // ─── Events ──────────────────────────────────────────────────────────────────
    event PropertyListed(
        uint256 indexed dealId,
        uint256 indexed tokenId,
        address indexed seller,
        uint256 pricePKR,
        uint16 biyaanaBps,
        uint256 biyaanaAmount,
        address designatedBuyer
    );
    event BiyaanaLocked(
        uint256 indexed dealId,
        uint256 indexed tokenId,
        address indexed buyer,
        uint256 biyaanaAmount,
        uint64 settlementDeadline
    );
    event DealFunded(
        uint256 indexed dealId,
        uint256 indexed tokenId,
        address indexed buyer,
        uint256 stage2AmountDeposited,
        uint256 sellerTax236C,
        uint256 buyerTax236K,
        uint256 societyFee
    );
    event DealAtomicallySettled(
        uint256 indexed dealId,
        uint256 indexed tokenId,
        address indexed buyer,
        address seller,
        uint256 grossPricePKR,
        uint256 sellerNetProceeds,
        uint256 sellerTax236C,
        uint256 buyerTax236K,
        uint256 societyFee
    );
    event FbrTaxWithheldReceipt(
        uint256 indexed dealId,
        uint256 indexed tokenId,
        bytes32 sellerCnicHash,
        bytes32 buyerCnicHash,
        bool sellerIsFiler,
        bool buyerIsFiler,
        uint256 tax236CAmount,
        uint256 tax236KAmount
    );
    event DealCancelled(
        uint256 indexed dealId,
        uint256 indexed tokenId,
        string reason,
        address refundedTo,
        uint256 amountTransferred
    );
    event FbrRatesUpdated(
        uint16 sellerFiler236C,
        uint16 sellerNonFiler236C,
        uint16 buyerFiler236K,
        uint16 buyerNonFiler236K
    );
    event FbrTreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);

    constructor(
        address initialAdmin,
        address _identityRegistry,
        address _propertyNFT,
        address _paymentToken,
        address _fbrTreasury
    ) {
        if (
            initialAdmin == address(0) ||
            _identityRegistry == address(0) ||
            _propertyNFT == address(0) ||
            _paymentToken == address(0) ||
            _fbrTreasury == address(0)
        ) {
            revert ZeroAddress();
        }
        identityRegistry = IIdentityRegistryEscrow(_identityRegistry);
        propertyNFT = IPropertyTitleNFTEscrow(_propertyNFT);
        paymentToken = IERC20(_paymentToken);
        fbrTreasury = _fbrTreasury;

        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
        _grantRole(GOVERNANCE_ROLE, initialAdmin);
    }

    // ─── Governance ──────────────────────────────────────────────────────────────

    function setFbrTaxRates(
        uint16 _sellerFiler236C,
        uint16 _sellerNonFiler236C,
        uint16 _buyerFiler236K,
        uint16 _buyerNonFiler236K
    ) external onlyRole(GOVERNANCE_ROLE) {
        if (
            _sellerFiler236C > 2500 ||
            _sellerNonFiler236C > 2500 ||
            _buyerFiler236K > 2500 ||
            _buyerNonFiler236K > 2500
        ) {
            revert InvalidTaxRates();
        }
        sellerFilerTax236CBps = _sellerFiler236C;
        sellerNonFilerTax236CBps = _sellerNonFiler236C;
        buyerFilerTax236KBps = _buyerFiler236K;
        buyerNonFilerTax236KBps = _buyerNonFiler236K;

        emit FbrRatesUpdated(
            _sellerFiler236C,
            _sellerNonFiler236C,
            _buyerFiler236K,
            _buyerNonFiler236K
        );
    }

    function setFbrTreasury(address newTreasury) external onlyRole(GOVERNANCE_ROLE) {
        if (newTreasury == address(0)) revert ZeroAddress();
        address old = fbrTreasury;
        fbrTreasury = newTreasury;
        emit FbrTreasuryUpdated(old, newTreasury);
    }

    function pause() external onlyRole(GOVERNANCE_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(GOVERNANCE_ROLE) {
        _unpause();
    }

    // ─── Core Closing Engine ─────────────────────────────────────────────────────

    /**
     * @notice Lists a verified Pakistani Property Title NFT directly P2P with 0% broker fee.
     */
    function listProperty(
        uint256 tokenId,
        uint256 pricePKR,
        uint16 biyaanaBps,
        uint64 closingWindowSeconds,
        address designatedBuyer
    ) external nonReentrant whenNotPaused returns (uint256 dealId) {
        if (pricePKR < MIN_PROPERTY_PRICE_PKR) revert InvalidPrice();
        if (biyaanaBps < MIN_BIYAANA_BPS || biyaanaBps > MAX_BIYAANA_BPS) {
            revert InvalidBiyaanaBps();
        }
        if (
            closingWindowSeconds < MIN_CLOSING_WINDOW ||
            closingWindowSeconds > MAX_CLOSING_WINDOW
        ) {
            revert InvalidClosingWindow();
        }
        if (designatedBuyer == msg.sender) revert SellerCannotBuyOwnProperty();
        if (!identityRegistry.isVerified(msg.sender)) {
            revert PartyNotNadraVerified(msg.sender);
        }

        (
            IPropertyTitleNFTEscrow.PropertyDetails memory prop,
            address currentOwner
        ) = propertyNFT.getProperty(tokenId);

        if (currentOwner != msg.sender) {
            revert NotPropertyOwner(msg.sender, currentOwner);
        }
        if (prop.isEncumbered) {
            revert PropertyEncumberedByCourtStay(tokenId, prop.encumbranceReason);
        }
        if (prop.isLockedInEscrow || activeDealByToken[tokenId] != 0) {
            revert PropertyAlreadyHasActiveDeal(tokenId, activeDealByToken[tokenId]);
        }

        dealId = _nextDealId++;
        uint256 biyaanaAmount = (pricePKR * biyaanaBps) / BPS_DENOMINATOR;

        _deals[dealId] = Deal({
            dealId: dealId,
            tokenId: tokenId,
            seller: msg.sender,
            buyer: address(0),
            designatedBuyer: designatedBuyer,
            pricePKR: pricePKR,
            biyaanaBps: biyaanaBps,
            biyaanaAmount: biyaanaAmount,
            buyerTotalDeposited: 0,
            sellerTax236C: 0,
            buyerTax236K: 0,
            societyFee: 0,
            sellerNetProceeds: 0,
            sellerWasFilerAtClose: false,
            buyerWasFilerAtClose: false,
            createdAt: uint64(block.timestamp),
            biyaanaPaidAt: 0,
            closingWindowSeconds: closingWindowSeconds,
            settlementDeadline: 0,
            settledAt: 0,
            state: DealState.LISTED
        });

        activeDealByToken[tokenId] = dealId;

        emit PropertyListed(
            dealId,
            tokenId,
            msg.sender,
            pricePKR,
            biyaanaBps,
            biyaanaAmount,
            designatedBuyer
        );
    }

    /**
     * @notice Stage 1: Buyer deposits 10% Biyaana (earnest money) in `mPKR`, immediately locking
     *         the Property Title NFT on-chain so the Seller cannot double-sell to any third party.
     */
    function payBiyaana(uint256 dealId) external nonReentrant whenNotPaused {
        Deal storage deal = _getExistingDeal(dealId);
        if (deal.state != DealState.LISTED) {
            revert InvalidDealState(deal.state, DealState.LISTED);
        }
        if (msg.sender == deal.seller) revert SellerCannotBuyOwnProperty();
        if (deal.designatedBuyer != address(0) && msg.sender != deal.designatedBuyer) {
            revert NotDesignatedBuyer(msg.sender, deal.designatedBuyer);
        }
        if (!identityRegistry.isVerified(msg.sender)) {
            revert PartyNotNadraVerified(msg.sender);
        }
        if (!identityRegistry.isVerified(deal.seller)) {
            revert PartyNotNadraVerified(deal.seller);
        }

        (
            IPropertyTitleNFTEscrow.PropertyDetails memory prop,
            address currentOwner
        ) = propertyNFT.getProperty(deal.tokenId);

        if (currentOwner != deal.seller) {
            revert NotPropertyOwner(deal.seller, currentOwner);
        }
        if (prop.isEncumbered) {
            revert PropertyEncumberedByCourtStay(deal.tokenId, prop.encumbranceReason);
        }

        uint64 nowTs = uint64(block.timestamp);
        uint64 deadline = nowTs + deal.closingWindowSeconds;

        deal.buyer = msg.sender;
        deal.biyaanaPaidAt = nowTs;
        deal.settlementDeadline = deadline;
        deal.buyerTotalDeposited = deal.biyaanaAmount;
        deal.state = DealState.BIYAANA_LOCKED;

        // Lock Property NFT on-chain to prevent double-selling
        propertyNFT.setEscrowLock(deal.tokenId, true, dealId);

        // Pull Biyaana mPKR into Escrow
        paymentToken.safeTransferFrom(msg.sender, address(this), deal.biyaanaAmount);

        emit BiyaanaLocked(dealId, deal.tokenId, msg.sender, deal.biyaanaAmount, deadline);
    }

    /**
     * @notice Stage 2A: Buyer deposits remaining 90% balance + FBR 236K Advance Tax + Society Transfer Fee.
     */
    function fundRemainingBalance(uint256 dealId) external nonReentrant whenNotPaused {
        Deal storage deal = _getExistingDeal(dealId);
        _fundStage2Internal(deal);
    }

    /**
     * @notice Stage 2B: Executes atomic settlement of an already `FUNDED` deal.
     */
    function executeAtomicSettlement(uint256 dealId) external nonReentrant whenNotPaused {
        Deal storage deal = _getExistingDeal(dealId);
        if (msg.sender != deal.buyer && msg.sender != deal.seller) {
            revert OnlyDealParticipant(msg.sender);
        }
        _settleFundedDealInternal(deal);
    }

    /**
     * @notice 1-Click Stage 2 Atomic Settlement: Funds remaining balance + FBR taxes + Society Fee
     *         AND settles Property Title NFT + PKR payouts simultaneously in a single Avalanche tx.
     */
    function fundAndSettleAtomically(uint256 dealId) external nonReentrant whenNotPaused {
        Deal storage deal = _getExistingDeal(dealId);
        _fundStage2Internal(deal);
        _settleFundedDealInternal(deal);
    }

    // ─── Cancellation & Dispute Safety Paths ─────────────────────────────────────

    /**
     * @notice Seller cancels an open listing prior to any Buyer paying Biyaana.
     */
    function cancelListing(uint256 dealId) external nonReentrant {
        Deal storage deal = _getExistingDeal(dealId);
        if (deal.state != DealState.LISTED) {
            revert InvalidDealState(deal.state, DealState.LISTED);
        }
        if (msg.sender != deal.seller) {
            revert OnlyDealSeller(msg.sender, deal.seller);
        }

        deal.state = DealState.CANCELLED;
        activeDealByToken[deal.tokenId] = 0;

        emit DealCancelled(dealId, deal.tokenId, "SELLER_UNLISTED", address(0), 0);
    }

    /**
     * @notice Protects Buyer if a Court Stay (`isEncumbered`) is placed on the property mid-deal.
     *         Refunds 100% of escrowed mPKR back to Buyer and releases escrow lock.
     */
    function cancelDueToEncumbrance(uint256 dealId) external nonReentrant {
        Deal storage deal = _getExistingDeal(dealId);
        if (
            deal.state != DealState.BIYAANA_LOCKED &&
            deal.state != DealState.FUNDED
        ) {
            revert InvalidDealState(deal.state, DealState.BIYAANA_LOCKED);
        }
        if (msg.sender != deal.buyer && msg.sender != deal.seller) {
            revert OnlyDealParticipant(msg.sender);
        }

        (IPropertyTitleNFTEscrow.PropertyDetails memory prop, ) = propertyNFT.getProperty(
            deal.tokenId
        );
        if (!prop.isEncumbered) {
            revert PropertyNotEncumbered(deal.tokenId);
        }

        uint256 refundAmount = deal.buyerTotalDeposited;
        address buyerAddr = deal.buyer;

        deal.buyerTotalDeposited = 0;
        deal.state = DealState.CANCELLED;
        activeDealByToken[deal.tokenId] = 0;

        propertyNFT.setEscrowLock(deal.tokenId, false, dealId);
        if (refundAmount > 0) {
            paymentToken.safeTransfer(buyerAddr, refundAmount);
        }

        emit DealCancelled(
            dealId,
            deal.tokenId,
            "COURT_STAY_FULL_REFUND",
            buyerAddr,
            refundAmount
        );
    }

    /**
     * @notice Authentic Pakistani Biyaana Forfeiture Rule: If Buyer fails to fund Stage 2 before
     *         `settlementDeadline`, Seller may cancel the deal, unlock their title, and claim the Biyaana.
     */
    function claimExpiredBiyaana(uint256 dealId) external nonReentrant {
        Deal storage deal = _getExistingDeal(dealId);
        if (deal.state != DealState.BIYAANA_LOCKED) {
            revert InvalidDealState(deal.state, DealState.BIYAANA_LOCKED);
        }
        if (msg.sender != deal.seller) {
            revert OnlyDealSeller(msg.sender, deal.seller);
        }
        if (block.timestamp <= deal.settlementDeadline) {
            revert SettlementDeadlineNotYetExpired(
                deal.settlementDeadline,
                uint64(block.timestamp)
            );
        }

        uint256 forfeitedBiyaana = deal.buyerTotalDeposited;
        deal.buyerTotalDeposited = 0;
        deal.state = DealState.CANCELLED;
        activeDealByToken[deal.tokenId] = 0;

        propertyNFT.setEscrowLock(deal.tokenId, false, dealId);
        paymentToken.safeTransfer(deal.seller, forfeitedBiyaana);

        emit DealCancelled(
            dealId,
            deal.tokenId,
            "BUYER_DEFAULT_BIYAANA_FORFEITED",
            deal.seller,
            forfeitedBiyaana
        );
    }

    /**
     * @notice Seller-initiated amicable cancellation during `BIYAANA_LOCKED` or `FUNDED`:
     *         refunds 100% of Buyer's deposited mPKR and unlocks the Property NFT.
     */
    function sellerCancelWithFullRefund(uint256 dealId) external nonReentrant {
        Deal storage deal = _getExistingDeal(dealId);
        if (
            deal.state != DealState.BIYAANA_LOCKED &&
            deal.state != DealState.FUNDED
        ) {
            revert InvalidDealState(deal.state, DealState.BIYAANA_LOCKED);
        }
        if (msg.sender != deal.seller) {
            revert OnlyDealSeller(msg.sender, deal.seller);
        }

        uint256 refundAmount = deal.buyerTotalDeposited;
        address buyerAddr = deal.buyer;

        deal.buyerTotalDeposited = 0;
        deal.state = DealState.CANCELLED;
        activeDealByToken[deal.tokenId] = 0;

        propertyNFT.setEscrowLock(deal.tokenId, false, dealId);
        paymentToken.safeTransfer(buyerAddr, refundAmount);

        emit DealCancelled(
            dealId,
            deal.tokenId,
            "SELLER_CANCELLED_BUYER_REFUNDED",
            buyerAddr,
            refundAmount
        );
    }

    // ─── Internal Shared Settlement Logic ────────────────────────────────────────

    function _fundStage2Internal(Deal storage deal) internal {
        if (deal.state != DealState.BIYAANA_LOCKED) {
            revert InvalidDealState(deal.state, DealState.BIYAANA_LOCKED);
        }
        if (msg.sender != deal.buyer) {
            revert OnlyDealBuyer(msg.sender, deal.buyer);
        }
        if (block.timestamp > deal.settlementDeadline) {
            revert SettlementDeadlineExpired(
                deal.settlementDeadline,
                uint64(block.timestamp)
            );
        }
        if (!identityRegistry.isVerified(deal.buyer)) {
            revert PartyNotNadraVerified(deal.buyer);
        }
        if (!identityRegistry.isVerified(deal.seller)) {
            revert PartyNotNadraVerified(deal.seller);
        }

        (IPropertyTitleNFTEscrow.PropertyDetails memory prop, ) = propertyNFT.getProperty(
            deal.tokenId
        );
        if (prop.isEncumbered) {
            revert PropertyEncumberedByCourtStay(deal.tokenId, prop.encumbranceReason);
        }

        TaxAndFeeQuote memory quote = previewClosingQuote(
            deal.tokenId,
            deal.pricePKR,
            deal.biyaanaBps,
            deal.seller,
            deal.buyer
        );

        deal.sellerWasFilerAtClose = quote.sellerIsFiler;
        deal.buyerWasFilerAtClose = quote.buyerIsFiler;
        deal.sellerTax236C = quote.sellerTax236CPKR;
        deal.buyerTax236K = quote.buyerTax236KPKR;
        deal.societyFee = quote.societyTransferFeePKR;
        deal.sellerNetProceeds = quote.sellerNetProceedsPKR;
        deal.buyerTotalDeposited += quote.buyerStage2RequiredPKR;
        deal.state = DealState.FUNDED;

        paymentToken.safeTransferFrom(
            deal.buyer,
            address(this),
            quote.buyerStage2RequiredPKR
        );

        emit DealFunded(
            deal.dealId,
            deal.tokenId,
            deal.buyer,
            quote.buyerStage2RequiredPKR,
            quote.sellerTax236CPKR,
            quote.buyerTax236KPKR,
            quote.societyTransferFeePKR
        );
    }

    function _settleFundedDealInternal(Deal storage deal) internal {
        if (deal.state != DealState.FUNDED) {
            revert InvalidDealState(deal.state, DealState.FUNDED);
        }
        if (!identityRegistry.isVerified(deal.buyer)) {
            revert PartyNotNadraVerified(deal.buyer);
        }
        if (!identityRegistry.isVerified(deal.seller)) {
            revert PartyNotNadraVerified(deal.seller);
        }

        (IPropertyTitleNFTEscrow.PropertyDetails memory prop, ) = propertyNFT.getProperty(
            deal.tokenId
        );
        if (prop.isEncumbered) {
            revert PropertyEncumberedByCourtStay(deal.tokenId, prop.encumbranceReason);
        }

        uint256 dealId = deal.dealId;
        uint256 tokenId = deal.tokenId;
        address seller = deal.seller;
        address buyer = deal.buyer;
        uint256 sellerNet = deal.sellerNetProceeds;
        uint256 tax236C = deal.sellerTax236C;
        uint256 tax236K = deal.buyerTax236K;
        uint256 totalFbrTax = tax236C + tax236K;
        uint256 socFee = deal.societyFee;

        // Effects before external interactions
        deal.buyerTotalDeposited = 0;
        deal.settledAt = uint64(block.timestamp);
        deal.state = DealState.SETTLED;
        activeDealByToken[tokenId] = 0;

        // 1. Transfer Property Title NFT atomically to Buyer & record lineage
        propertyNFT.executeEscrowTransfer(seller, buyer, tokenId, deal.pricePKR, dealId);

        // 2. Release net proceeds (Gross Price - 236C) to Seller
        paymentToken.safeTransfer(seller, sellerNet);

        // 3. Remit FBR Section 236C (Seller) + Section 236K (Buyer) withholding taxes to FBR Treasury
        if (totalFbrTax > 0) {
            paymentToken.safeTransfer(fbrTreasury, totalFbrTax);
        }

        // 4. Remit Housing Society / Development Authority Transfer Fee
        if (socFee > 0) {
            paymentToken.safeTransfer(prop.societyTreasury, socFee);
        }

        emit FbrTaxWithheldReceipt(
            dealId,
            tokenId,
            identityRegistry.getCnicHash(seller),
            identityRegistry.getCnicHash(buyer),
            deal.sellerWasFilerAtClose,
            deal.buyerWasFilerAtClose,
            tax236C,
            tax236K
        );

        emit DealAtomicallySettled(
            dealId,
            tokenId,
            buyer,
            seller,
            deal.pricePKR,
            sellerNet,
            tax236C,
            tax236K,
            socFee
        );
    }

    function _getExistingDeal(uint256 dealId) internal view returns (Deal storage deal) {
        deal = _deals[dealId];
        if (deal.state == DealState.NONE) revert DealNotFound(dealId);
    }

    // ─── Views & Real-Time FBR Quote Engine ──────────────────────────────────────

    /**
     * @notice Computes live Pakistani closing math including FBR 236C/236K Filer vs Non-Filer taxes,
     *         Society Transfer Fee, Stage 1 Biyaana, Stage 2 balance, and broker commission saved.
     */
    function previewClosingQuote(
        uint256 tokenId,
        uint256 pricePKR,
        uint16 biyaanaBps,
        address seller,
        address buyer
    ) public view returns (TaxAndFeeQuote memory quote) {
        (IPropertyTitleNFTEscrow.PropertyDetails memory prop, ) = propertyNFT.getProperty(tokenId);

        bool sFiler = seller != address(0) ? identityRegistry.isTaxFiler(seller) : true;
        bool bFiler = buyer != address(0) ? identityRegistry.isTaxFiler(buyer) : true;

        uint16 sBps = sFiler ? sellerFilerTax236CBps : sellerNonFilerTax236CBps;
        uint16 bBps = bFiler ? buyerFilerTax236KBps : buyerNonFilerTax236KBps;

        uint256 biyaanaAmt = (pricePKR * biyaanaBps) / BPS_DENOMINATOR;
        uint256 remPrincipal = pricePKR - biyaanaAmt;
        uint256 sTax = (pricePKR * sBps) / BPS_DENOMINATOR;
        uint256 bTax = (pricePKR * bBps) / BPS_DENOMINATOR;
        uint256 socFee = (pricePKR * prop.societyTransferFeeBps) / BPS_DENOMINATOR;

        quote = TaxAndFeeQuote({
            grossPricePKR: pricePKR,
            biyaanaAmountPKR: biyaanaAmt,
            remainingPrincipalPKR: remPrincipal,
            sellerIsFiler: sFiler,
            buyerIsFiler: bFiler,
            sellerTax236CPKR: sTax,
            buyerTax236KPKR: bTax,
            societyTransferFeePKR: socFee,
            sellerNetProceedsPKR: pricePKR - sTax,
            buyerStage2RequiredPKR: remPrincipal + bTax + socFee,
            buyerTotalOutOfPocketPKR: pricePKR + bTax + socFee,
            brokerCommissionSavedPKR: (pricePKR * TRADITIONAL_BROKER_SAVINGS_BPS) /
                BPS_DENOMINATOR
        });
    }

    function getDealQuote(
        uint256 dealId,
        address prospectiveBuyer
    ) external view returns (TaxAndFeeQuote memory) {
        Deal storage deal = _getExistingDeal(dealId);
        address effectiveBuyer = deal.buyer != address(0) ? deal.buyer : prospectiveBuyer;
        return
            previewClosingQuote(
                deal.tokenId,
                deal.pricePKR,
                deal.biyaanaBps,
                deal.seller,
                effectiveBuyer
            );
    }

    function getDeal(uint256 dealId) external view returns (Deal memory) {
        return _getExistingDeal(dealId);
    }

    function totalDeals() external view returns (uint256) {
        return _nextDealId - 1;
    }

    function getAllDeals() external view returns (Deal[] memory deals) {
        uint256 count = _nextDealId - 1;
        deals = new Deal[](count);
        for (uint256 i = 0; i < count; i++) {
            deals[i] = _deals[i + 1];
        }
    }
}
