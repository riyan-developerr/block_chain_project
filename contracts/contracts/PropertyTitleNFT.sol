// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IIdentityRegistryForNFT {
    function isVerified(address wallet) external view returns (bool);
    function getCnicHash(address wallet) external view returns (bytes32);
}

/**
 * @title PropertyTitleNFT
 * @notice Restricted Pakistani Property Title Deed NFT (`ERC-721`) with anti-double-selling escrow locks,
 *         judicial stay-order freezes (`isEncumbered`), on-chain lineage history, and consortium lost-wallet recovery.
 * @dev Raw peer-to-peer `transferFrom` calls outside of `AtomicPropertyEscrow` or consortium recovery revert by design,
 *      preventing off-escrow FBR Section 236C/236K tax evasion and unauthorized title transfers.
 */
contract PropertyTitleNFT is ERC721, AccessControl, ReentrancyGuard {
    bytes32 public constant LAND_AUTHORITY_ROLE = keccak256("LAND_AUTHORITY_ROLE");
    bytes32 public constant JUDICIARY_ROLE = keccak256("JUDICIARY_ROLE");
    bytes32 public constant RECOVERY_COUNCIL_ROLE = keccak256("RECOVERY_COUNCIL_ROLE");
    bytes32 public constant ESCROW_ROLE = keccak256("ESCROW_ROLE");

    uint16 public constant MAX_SOCIETY_FEE_BPS = 500; // Max 5.00% Society NOC/Transfer fee

    struct PropertyDetails {
        uint256 tokenId;
        string propertyCode;        // Unique Registry ID e.g. "PK-LHR-DHA6-C-0142"
        string societyName;         // e.g. "DHA Lahore Phase 6"
        string city;                // e.g. "Lahore"
        string plotType;            // e.g. "Residential Plot"
        string areaDescription;     // e.g. "1 Kanal (500 Sq. Yards)"
        string gisCoordinates;      // e.g. "31.4697, 74.4422"
        address societyTreasury;    // Society/Development Authority fee treasury
        uint16 societyTransferFeeBps; // e.g. 50 bps = 0.50%
        bool isEncumbered;          // High Court Stay / NAB Freeze / Bank Mortgage Lien
        string encumbranceReason;
        bool isLockedInEscrow;      // Anti-double-selling Biyaana/Escrow lock
        uint256 activeDealId;
        string metadataURI;
        uint64 mintedAt;
    }

    struct MintPropertyParams {
        address initialOwner;
        string propertyCode;
        string societyName;
        string city;
        string plotType;
        string areaDescription;
        string gisCoordinates;
        address societyTreasury;
        uint16 societyTransferFeeBps;
        uint256 initialValuationPKR;
        string metadataURI;
    }

    struct OwnershipRecord {
        address owner;
        bytes32 cnicHash;
        uint256 pricePKR;
        uint64 timestamp;
        string transferType; // "INITIAL_ALLOTMENT" | "ATOMIC_P2P_CLOSING" | "CONSORTIUM_RECOVERY"
        uint256 dealId;
    }

    IIdentityRegistryForNFT public immutable identityRegistry;
    bool public testnetSandboxOpen;

    uint256 private _nextTokenId = 1;
    bool private _inAuthorizedTitleOperation;

    mapping(uint256 => PropertyDetails) private _properties;
    mapping(bytes32 => uint256) public propertyCodeToTokenId;
    mapping(uint256 => OwnershipRecord[]) private _lineage;

    // ─── Custom Errors ───────────────────────────────────────────────────────────
    error ZeroAddress();
    error EmptyPropertyCode();
    error DuplicatePropertyCode(string propertyCode);
    error FeeTooHigh(uint16 providedBps, uint16 maxBps);
    error UnauthorizedLandAuthority();
    error UnauthorizedJudiciary();
    error UnauthorizedRecoveryCouncil();
    error PropertyDoesNotExist(uint256 tokenId);
    error RecipientNotNadraVerified(address recipient);
    error DirectTransferRestrictedUseAtomicEscrow();
    error PropertyUnderCourtStay(uint256 tokenId, string reason);
    error PropertyAlreadyLockedInEscrow(uint256 tokenId, uint256 activeDealId);
    error PropertyNotLockedForDeal(uint256 tokenId, uint256 expectedDealId);
    error UnexpectedTitleOwner(address actualOwner, address expectedOwner);
    error SameRecoveryWallet();

    // ─── Events ──────────────────────────────────────────────────────────────────
    event PropertyTitleMinted(
        uint256 indexed tokenId,
        string propertyCode,
        string societyName,
        address indexed initialOwner,
        address indexed mintedBy
    );
    event PropertyEscrowLockChanged(
        uint256 indexed tokenId,
        bool isLocked,
        uint256 indexed dealId
    );
    event PropertyEncumbranceUpdated(
        uint256 indexed tokenId,
        bool isEncumbered,
        string reason,
        address indexed authority
    );
    event PropertyTitleSettled(
        uint256 indexed tokenId,
        address indexed seller,
        address indexed buyer,
        uint256 salePricePKR,
        uint256 dealId
    );
    event LostWalletTitleRecovered(
        uint256 indexed tokenId,
        address indexed lostWallet,
        address indexed newVerifiedWallet,
        string recoveryOrderRef,
        address authority
    );
    event TestnetSandboxModeUpdated(bool enabled, address indexed admin);

    modifier onlyLandAuthorityOrSandbox() {
        if (
            !testnetSandboxOpen &&
            !hasRole(LAND_AUTHORITY_ROLE, msg.sender) &&
            !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
        ) {
            revert UnauthorizedLandAuthority();
        }
        _;
    }

    modifier onlyJudiciaryOrSandbox() {
        if (
            !testnetSandboxOpen &&
            !hasRole(JUDICIARY_ROLE, msg.sender) &&
            !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
        ) {
            revert UnauthorizedJudiciary();
        }
        _;
    }

    modifier onlyRecoveryOrSandbox() {
        if (
            !testnetSandboxOpen &&
            !hasRole(RECOVERY_COUNCIL_ROLE, msg.sender) &&
            !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
        ) {
            revert UnauthorizedRecoveryCouncil();
        }
        _;
    }

    constructor(
        address initialAdmin,
        address _identityRegistry,
        bool _testnetSandboxOpen
    ) ERC721("Malkiat Pakistan Property Title", "MPPT") {
        if (initialAdmin == address(0) || _identityRegistry == address(0)) {
            revert ZeroAddress();
        }
        identityRegistry = IIdentityRegistryForNFT(_identityRegistry);
        testnetSandboxOpen = _testnetSandboxOpen;

        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
        _grantRole(LAND_AUTHORITY_ROLE, initialAdmin);
        _grantRole(JUDICIARY_ROLE, initialAdmin);
        _grantRole(RECOVERY_COUNCIL_ROLE, initialAdmin);
    }

    function setTestnetSandboxMode(bool enabled) external onlyRole(DEFAULT_ADMIN_ROLE) {
        testnetSandboxOpen = enabled;
        emit TestnetSandboxModeUpdated(enabled, msg.sender);
    }

    /**
     * @notice Mints an official digitized Pakistani Property Title NFT to a NADRA-verified owner.
     */
    function mintPropertyTitle(
        MintPropertyParams calldata params
    ) external nonReentrant onlyLandAuthorityOrSandbox returns (uint256 tokenId) {
        if (params.initialOwner == address(0) || params.societyTreasury == address(0)) {
            revert ZeroAddress();
        }
        if (bytes(params.propertyCode).length == 0) revert EmptyPropertyCode();
        if (params.societyTransferFeeBps > MAX_SOCIETY_FEE_BPS) {
            revert FeeTooHigh(params.societyTransferFeeBps, MAX_SOCIETY_FEE_BPS);
        }
        if (!identityRegistry.isVerified(params.initialOwner)) {
            revert RecipientNotNadraVerified(params.initialOwner);
        }

        bytes32 codeHash = keccak256(abi.encodePacked(params.propertyCode));
        if (propertyCodeToTokenId[codeHash] != 0) {
            revert DuplicatePropertyCode(params.propertyCode);
        }

        tokenId = _nextTokenId++;
        propertyCodeToTokenId[codeHash] = tokenId;

        uint64 nowTs = uint64(block.timestamp);
        _properties[tokenId] = PropertyDetails({
            tokenId: tokenId,
            propertyCode: params.propertyCode,
            societyName: params.societyName,
            city: params.city,
            plotType: params.plotType,
            areaDescription: params.areaDescription,
            gisCoordinates: params.gisCoordinates,
            societyTreasury: params.societyTreasury,
            societyTransferFeeBps: params.societyTransferFeeBps,
            isEncumbered: false,
            encumbranceReason: "",
            isLockedInEscrow: false,
            activeDealId: 0,
            metadataURI: params.metadataURI,
            mintedAt: nowTs
        });

        _inAuthorizedTitleOperation = true;
        _safeMint(params.initialOwner, tokenId);
        _inAuthorizedTitleOperation = false;

        _lineage[tokenId].push(
            OwnershipRecord({
                owner: params.initialOwner,
                cnicHash: identityRegistry.getCnicHash(params.initialOwner),
                pricePKR: params.initialValuationPKR,
                timestamp: nowTs,
                transferType: "INITIAL_ALLOTMENT",
                dealId: 0
            })
        );

        emit PropertyTitleMinted(
            tokenId,
            params.propertyCode,
            params.societyName,
            params.initialOwner,
            msg.sender
        );
    }

    /**
     * @notice Places or lifts a Court Stay / Legal Encumbrance freeze on a property title.
     * @dev When `isEncumbered == true`, the property cannot be listed, locked, settled, or recovered.
     */
    function setEncumbrance(
        uint256 tokenId,
        bool encumbered,
        string calldata reason
    ) external onlyJudiciaryOrSandbox {
        _requireMinted(tokenId);
        PropertyDetails storage prop = _properties[tokenId];
        prop.isEncumbered = encumbered;
        prop.encumbranceReason = encumbered ? reason : "";

        emit PropertyEncumbranceUpdated(tokenId, encumbered, prop.encumbranceReason, msg.sender);
    }

    /**
     * @notice Locks or unlocks a Property Title NFT during Biyaana & Escrow lifecycle.
     * @dev Strictly callable ONLY by `AtomicPropertyEscrow` (`ESCROW_ROLE`).
     */
    function setEscrowLock(
        uint256 tokenId,
        bool locked,
        uint256 dealId
    ) external onlyRole(ESCROW_ROLE) {
        _requireMinted(tokenId);
        PropertyDetails storage prop = _properties[tokenId];

        if (locked) {
            if (prop.isEncumbered) {
                revert PropertyUnderCourtStay(tokenId, prop.encumbranceReason);
            }
            if (prop.isLockedInEscrow) {
                revert PropertyAlreadyLockedInEscrow(tokenId, prop.activeDealId);
            }
            prop.isLockedInEscrow = true;
            prop.activeDealId = dealId;
        } else {
            prop.isLockedInEscrow = false;
            prop.activeDealId = 0;
        }

        emit PropertyEscrowLockChanged(tokenId, locked, dealId);
    }

    /**
     * @notice Executes atomic title transfer upon Stage 2 settlement in `AtomicPropertyEscrow`.
     */
    function executeEscrowTransfer(
        address expectedSeller,
        address buyer,
        uint256 tokenId,
        uint256 salePricePKR,
        uint256 dealId
    ) external nonReentrant onlyRole(ESCROW_ROLE) {
        _requireMinted(tokenId);
        PropertyDetails storage prop = _properties[tokenId];

        address currentOwner = ownerOf(tokenId);
        if (currentOwner != expectedSeller) {
            revert UnexpectedTitleOwner(currentOwner, expectedSeller);
        }
        if (prop.isEncumbered) {
            revert PropertyUnderCourtStay(tokenId, prop.encumbranceReason);
        }
        if (!prop.isLockedInEscrow || prop.activeDealId != dealId) {
            revert PropertyNotLockedForDeal(tokenId, dealId);
        }

        prop.isLockedInEscrow = false;
        prop.activeDealId = 0;

        _inAuthorizedTitleOperation = true;
        _transfer(expectedSeller, buyer, tokenId);
        _inAuthorizedTitleOperation = false;

        _lineage[tokenId].push(
            OwnershipRecord({
                owner: buyer,
                cnicHash: identityRegistry.getCnicHash(buyer),
                pricePKR: salePricePKR,
                timestamp: uint64(block.timestamp),
                transferType: "ATOMIC_P2P_CLOSING",
                dealId: dealId
            })
        );

        emit PropertyTitleSettled(tokenId, expectedSeller, buyer, salePricePKR, dealId);
    }

    /**
     * @notice Consortium key-recovery mechanism allowing a citizen who lost private keys to recover
     *         their property title to a newly verified wallet after biometric registrar verification.
     */
    function recoverLostWalletTitle(
        uint256 tokenId,
        address newVerifiedWallet,
        string calldata recoveryOrderRef
    ) external nonReentrant onlyRecoveryOrSandbox {
        _requireMinted(tokenId);
        if (newVerifiedWallet == address(0)) revert ZeroAddress();

        PropertyDetails storage prop = _properties[tokenId];
        if (prop.isEncumbered) {
            revert PropertyUnderCourtStay(tokenId, prop.encumbranceReason);
        }
        if (prop.isLockedInEscrow) {
            revert PropertyAlreadyLockedInEscrow(tokenId, prop.activeDealId);
        }

        address oldOwner = ownerOf(tokenId);
        if (oldOwner == newVerifiedWallet) revert SameRecoveryWallet();
        if (!identityRegistry.isVerified(newVerifiedWallet)) {
            revert RecipientNotNadraVerified(newVerifiedWallet);
        }

        _inAuthorizedTitleOperation = true;
        _transfer(oldOwner, newVerifiedWallet, tokenId);
        _inAuthorizedTitleOperation = false;

        _lineage[tokenId].push(
            OwnershipRecord({
                owner: newVerifiedWallet,
                cnicHash: identityRegistry.getCnicHash(newVerifiedWallet),
                pricePKR: 0,
                timestamp: uint64(block.timestamp),
                transferType: "CONSORTIUM_RECOVERY",
                dealId: 0
            })
        );

        emit LostWalletTitleRecovered(
            tokenId,
            oldOwner,
            newVerifiedWallet,
            recoveryOrderRef,
            msg.sender
        );
    }

    // ─── Restricted ERC-721 Hook ─────────────────────────────────────────────────

    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override returns (address) {
        if (!_inAuthorizedTitleOperation) {
            revert DirectTransferRestrictedUseAtomicEscrow();
        }
        if (to != address(0) && !identityRegistry.isVerified(to)) {
            revert RecipientNotNadraVerified(to);
        }
        PropertyDetails storage prop = _properties[tokenId];
        if (prop.isEncumbered) {
            revert PropertyUnderCourtStay(tokenId, prop.encumbranceReason);
        }
        return super._update(to, tokenId, auth);
    }

    function _requireMinted(uint256 tokenId) internal view {
        if (_ownerOf(tokenId) == address(0)) {
            revert PropertyDoesNotExist(tokenId);
        }
    }

    // ─── Views ───────────────────────────────────────────────────────────────────

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireMinted(tokenId);
        return _properties[tokenId].metadataURI;
    }

    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    function getProperty(
        uint256 tokenId
    ) external view returns (PropertyDetails memory details, address currentOwner) {
        _requireMinted(tokenId);
        return (_properties[tokenId], ownerOf(tokenId));
    }

    function getAllProperties()
        external
        view
        returns (PropertyDetails[] memory details, address[] memory owners)
    {
        uint256 count = _nextTokenId - 1;
        details = new PropertyDetails[](count);
        owners = new address[](count);
        for (uint256 i = 0; i < count; i++) {
            uint256 tokenId = i + 1;
            details[i] = _properties[tokenId];
            owners[i] = ownerOf(tokenId);
        }
    }

    function getOwnershipHistory(
        uint256 tokenId
    ) external view returns (OwnershipRecord[] memory) {
        _requireMinted(tokenId);
        return _lineage[tokenId];
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC721, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
