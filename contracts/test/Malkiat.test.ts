import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

describe("Malkiat — Atomic P2P Real Estate Closing Protocol", function () {
  async function deployMalkiatFixture() {
    const [
      admin,
      seller,
      buyer,
      secondBuyer,
      recoveryWallet,
      unverifiedUser,
      fbrTreasury,
      dhaTreasury,
    ] = await ethers.getSigners();

    // Deploy contracts with strict RBAC (testnetSandboxOpen = false) by default to test institutional controls
    const IdentityRegistryFactory = await ethers.getContractFactory("IdentityRegistry");
    const identityRegistry = await IdentityRegistryFactory.deploy(admin.address, false);

    const MockPKRFactory = await ethers.getContractFactory("MockPKR");
    const mockPKR = await MockPKRFactory.deploy(admin.address, true);

    const PropertyTitleNFTFactory = await ethers.getContractFactory("PropertyTitleNFT");
    const propertyNFT = await PropertyTitleNFTFactory.deploy(
      admin.address,
      await identityRegistry.getAddress(),
      false
    );

    const EscrowFactory = await ethers.getContractFactory("AtomicPropertyEscrow");
    const escrow = await EscrowFactory.deploy(
      admin.address,
      await identityRegistry.getAddress(),
      await propertyNFT.getAddress(),
      await mockPKR.getAddress(),
      fbrTreasury.address
    );

    // Wire ESCROW_ROLE
    const escrowRole = await propertyNFT.ESCROW_ROLE();
    await propertyNFT.connect(admin).grantRole(escrowRole, await escrow.getAddress());

    // Register Seller (Filer) & Buyer (Filer) & SecondBuyer (Non-Filer)
    const sellerCnic = ethers.keccak256(ethers.toUtf8Bytes("35202-1111111-1"));
    const buyerCnic = ethers.keccak256(ethers.toUtf8Bytes("42101-2222222-3"));
    const secondBuyerCnic = ethers.keccak256(ethers.toUtf8Bytes("61101-3333333-5"));

    await identityRegistry.connect(admin).registerCitizen(seller.address, sellerCnic, true);
    await identityRegistry.connect(admin).registerCitizen(buyer.address, buyerCnic, true);
    await identityRegistry
      .connect(admin)
      .registerCitizen(secondBuyer.address, secondBuyerCnic, false); // Non-Filer

    // Mint DHA Lahore 1 Kanal Plot (#1) to Seller
    await propertyNFT.connect(admin).mintPropertyTitle({
      initialOwner: seller.address,
      propertyCode: "PK-LHR-DHA6-C-0142",
      societyName: "DHA Lahore Phase 6",
      city: "Lahore",
      plotType: "Residential Plot",
      areaDescription: "1 Kanal (500 Sq. Yards)",
      gisCoordinates: "31.4697, 74.4422",
      societyTreasury: dhaTreasury.address,
      societyTransferFeeBps: 50, // 0.50%
      initialValuationPKR: ethers.parseEther("25000000"),
      metadataURI: "data:application/json;base64,e30=",
    });

    // Fund Buyer & SecondBuyer via Simulated Raast Deposit
    await mockPKR
      .connect(buyer)
      .simulateRaastDeposit(ethers.parseEther("100000000"), "RAAST-BUYER-1");
    await mockPKR
      .connect(secondBuyer)
      .simulateRaastDeposit(ethers.parseEther("100000000"), "RAAST-BUYER-2");

    return {
      identityRegistry,
      mockPKR,
      propertyNFT,
      escrow,
      admin,
      seller,
      buyer,
      secondBuyer,
      recoveryWallet,
      unverifiedUser,
      fbrTreasury,
      dhaTreasury,
      sellerCnic,
      buyerCnic,
    };
  }

  describe("1. IdentityRegistry & Sybil / RBAC Enforcement", function () {
    it("prevents unauthorized callers when sandbox mode is disabled and enforces unique CNIC hashes", async function () {
      const { identityRegistry, admin, seller, unverifiedUser, sellerCnic } =
        await deployMalkiatFixture();

      const newCnic = ethers.keccak256(ethers.toUtf8Bytes("35202-9999999-7"));

      // Unauthorized caller reverts in production mode
      await expect(
        identityRegistry
          .connect(unverifiedUser)
          .registerCitizen(unverifiedUser.address, newCnic, true)
      ).to.be.revertedWithCustomError(identityRegistry, "UnauthorizedRegistrar");

      // Duplicate CNIC hash bound to a different wallet reverts (anti-Sybil)
      await expect(
        identityRegistry
          .connect(admin)
          .registerCitizen(unverifiedUser.address, sellerCnic, true)
      )
        .to.be.revertedWithCustomError(identityRegistry, "CnicAlreadyBoundToAnotherWallet")
        .withArgs(seller.address);
    });

    it("toggles FBR Active Taxpayer (Filer / Non-Filer) status dynamically", async function () {
      const { identityRegistry, admin, buyer } = await deployMalkiatFixture();
      expect(await identityRegistry.isTaxFiler(buyer.address)).to.equal(true);

      await identityRegistry.connect(admin).setTaxFilerStatus(buyer.address, false);
      expect(await identityRegistry.isTaxFiler(buyer.address)).to.equal(false);
    });
  });

  describe("2. Restricted PropertyTitleNFT Guarantees", function () {
    it("blocks direct off-escrow wallet-to-wallet ERC721 transfers to prevent FBR tax evasion", async function () {
      const { propertyNFT, seller, buyer } = await deployMalkiatFixture();

      await expect(
        propertyNFT.connect(seller).transferFrom(seller.address, buyer.address, 1)
      ).to.be.revertedWithCustomError(
        propertyNFT,
        "DirectTransferRestrictedUseAtomicEscrow"
      );
    });

    it("rejects minting duplicate property codes or minting to unverified citizens", async function () {
      const { propertyNFT, admin, seller, unverifiedUser, dhaTreasury } =
        await deployMalkiatFixture();

      await expect(
        propertyNFT.connect(admin).mintPropertyTitle({
          initialOwner: seller.address,
          propertyCode: "PK-LHR-DHA6-C-0142", // Duplicate!
          societyName: "DHA Lahore Phase 6",
          city: "Lahore",
          plotType: "Residential Plot",
          areaDescription: "1 Kanal",
          gisCoordinates: "31.4697, 74.4422",
          societyTreasury: dhaTreasury.address,
          societyTransferFeeBps: 50,
          initialValuationPKR: ethers.parseEther("25000000"),
          metadataURI: "data:application/json;base64,e30=",
        })
      ).to.be.revertedWithCustomError(propertyNFT, "DuplicatePropertyCode");

      await expect(
        propertyNFT.connect(admin).mintPropertyTitle({
          initialOwner: unverifiedUser.address, // Unverified!
          propertyCode: "PK-LHR-DHA6-C-0999",
          societyName: "DHA Lahore Phase 6",
          city: "Lahore",
          plotType: "Residential Plot",
          areaDescription: "1 Kanal",
          gisCoordinates: "31.4697, 74.4422",
          societyTreasury: dhaTreasury.address,
          societyTransferFeeBps: 50,
          initialValuationPKR: ethers.parseEther("25000000"),
          metadataURI: "data:application/json;base64,e30=",
        })
      ).to.be.revertedWithCustomError(propertyNFT, "RecipientNotNadraVerified");
    });
  });

  describe("3. 2-Stage Pakistani Closing & Tax Auto-Splitting Engine", function () {
    it("executes full 2-stage closing (Filer Seller 3% 236C + Filer Buyer 3% 236K + 0.5% Society Fee) with exact wei conservation", async function () {
      const {
        mockPKR,
        propertyNFT,
        escrow,
        seller,
        buyer,
        secondBuyer,
        fbrTreasury,
        dhaTreasury,
      } = await deployMalkiatFixture();

      const price = ethers.parseEther("25000000"); // 2.50 Crore PKR
      const biyaanaBps = 1000; // 10% = 25 Lakh PKR
      const closingWindow = 7 * 24 * 3600;

      // Seller lists Plot #1
      await escrow
        .connect(seller)
        .listProperty(1, price, biyaanaBps, closingWindow, ethers.ZeroAddress);

      const quote = await escrow.getDealQuote(1, buyer.address);
      expect(quote.biyaanaAmountPKR).to.equal(ethers.parseEther("2500000")); // 25 Lakh
      expect(quote.remainingPrincipalPKR).to.equal(ethers.parseEther("22500000")); // 2.25 Crore
      expect(quote.sellerTax236CPKR).to.equal(ethers.parseEther("750000")); // 3% = 7.5 Lakh
      expect(quote.buyerTax236KPKR).to.equal(ethers.parseEther("750000")); // 3% = 7.5 Lakh
      expect(quote.societyTransferFeePKR).to.equal(ethers.parseEther("125000")); // 0.5% = 1.25 Lakh
      expect(quote.sellerNetProceedsPKR).to.equal(ethers.parseEther("24250000")); // 2.425 Crore
      expect(quote.brokerCommissionSavedPKR).to.equal(ethers.parseEther("1000000")); // 4% = 10 Lakh saved!

      // Stage 1: Buyer approves & pays 10% Biyaana
      await mockPKR
        .connect(buyer)
        .approve(await escrow.getAddress(), quote.buyerTotalOutOfPocketPKR);
      await escrow.connect(buyer).payBiyaana(1);

      // Verify Property NFT is immediately locked on-chain (anti-double-selling!)
      const [propLocked] = await propertyNFT.getProperty(1);
      expect(propLocked.isLockedInEscrow).to.equal(true);
      expect(propLocked.activeDealId).to.equal(1n);

      // Second buyer attempting to pay Biyaana on locked deal reverts!
      await mockPKR
        .connect(secondBuyer)
        .approve(await escrow.getAddress(), ethers.parseEther("5000000"));
      await expect(escrow.connect(secondBuyer).payBiyaana(1)).to.be.revertedWithCustomError(
        escrow,
        "InvalidDealState"
      );

      // Seller attempting to create a second listing for locked Plot #1 reverts!
      await expect(
        escrow
          .connect(seller)
          .listProperty(1, price, biyaanaBps, closingWindow, ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(escrow, "PropertyAlreadyHasActiveDeal");

      const sellerBalBefore = await mockPKR.balanceOf(seller.address);
      const fbrBalBefore = await mockPKR.balanceOf(fbrTreasury.address);
      const dhaBalBefore = await mockPKR.balanceOf(dhaTreasury.address);

      // Stage 2: 1-Click Fund & Settle Atomically
      await escrow.connect(buyer).fundAndSettleAtomically(1);

      // Verify Title Ownership & Unlocked state
      const [propAfter, newOwner] = await propertyNFT.getProperty(1);
      expect(newOwner).to.equal(buyer.address);
      expect(propAfter.isLockedInEscrow).to.equal(false);

      // Verify exact atomic PKR splits
      expect((await mockPKR.balanceOf(seller.address)) - sellerBalBefore).to.equal(
        ethers.parseEther("24250000")
      );
      expect((await mockPKR.balanceOf(fbrTreasury.address)) - fbrBalBefore).to.equal(
        ethers.parseEther("1500000") // 7.5L (236C) + 7.5L (236K)
      );
      expect((await mockPKR.balanceOf(dhaTreasury.address)) - dhaBalBefore).to.equal(
        ethers.parseEther("125000")
      );
      expect(await mockPKR.balanceOf(await escrow.getAddress())).to.equal(0n);

      // Verify On-Chain Ownership Lineage recorded
      const lineage = await propertyNFT.getOwnershipHistory(1);
      expect(lineage.length).to.equal(2);
      expect(lineage[0].transferType).to.equal("INITIAL_ALLOTMENT");
      expect(lineage[1].transferType).to.equal("ATOMIC_P2P_CLOSING");
      expect(lineage[1].owner).to.equal(buyer.address);
    });

    it("applies authentic FBR Non-Filer penalty rates (6% Seller 236C & 10.5% Buyer 236K) via 2-step FUNDED -> SETTLED", async function () {
      const {
        identityRegistry,
        mockPKR,
        escrow,
        admin,
        seller,
        secondBuyer,
        fbrTreasury,
      } = await deployMalkiatFixture();

      // Toggle Seller to Non-Filer (6% 236C); secondBuyer is already Non-Filer (10.5% 236K)
      await identityRegistry.connect(admin).setTaxFilerStatus(seller.address, false);

      const price = ethers.parseEther("20000000"); // 2.00 Crore PKR
      await escrow
        .connect(seller)
        .listProperty(1, price, 1000, 7 * 24 * 3600, secondBuyer.address);

      const quote = await escrow.getDealQuote(1, secondBuyer.address);
      expect(quote.sellerTax236CPKR).to.equal(ethers.parseEther("1200000")); // 6% = 12 Lakh
      expect(quote.buyerTax236KPKR).to.equal(ethers.parseEther("2100000")); // 10.5% = 21 Lakh

      await mockPKR
        .connect(secondBuyer)
        .approve(await escrow.getAddress(), quote.buyerTotalOutOfPocketPKR);

      await escrow.connect(secondBuyer).payBiyaana(1);
      await escrow.connect(secondBuyer).fundRemainingBalance(1);

      const dealAfterFund = await escrow.getDeal(1);
      expect(dealAfterFund.state).to.equal(3n); // DealState.FUNDED

      await escrow.connect(seller).executeAtomicSettlement(1);

      expect(await mockPKR.balanceOf(fbrTreasury.address)).to.equal(
        ethers.parseEther("3300000") // 12L + 21L = 33 Lakh PKR to FBR!
      );
      expect(await mockPKR.balanceOf(seller.address)).to.equal(
        ethers.parseEther("18800000") // 2.00 Cr - 12L = 1.88 Crore net
      );
    });
  });

  describe("4. Judicial Court Stay Freeze, Biyaana Forfeiture & Consortium Key Recovery", function () {
    it("blocks settlement when High Court Stay Order is placed mid-escrow and refunds 100% of Buyer funds", async function () {
      const { mockPKR, propertyNFT, escrow, admin, seller, buyer } =
        await deployMalkiatFixture();

      const buyerInitialBalance = await mockPKR.balanceOf(buyer.address);
      const price = ethers.parseEther("20000000");

      await escrow
        .connect(seller)
        .listProperty(1, price, 1000, 7 * 24 * 3600, ethers.ZeroAddress);

      const quote = await escrow.getDealQuote(1, buyer.address);
      await mockPKR
        .connect(buyer)
        .approve(await escrow.getAddress(), quote.buyerTotalOutOfPocketPKR);
      await escrow.connect(buyer).payBiyaana(1);

      // High Court places a stay order mid-deal!
      await propertyNFT
        .connect(admin)
        .setEncumbrance(1, true, "Lahore High Court Stay Order #WP-8812/2026");

      // Attempting Stage 2 settlement must revert!
      await expect(escrow.connect(buyer).fundAndSettleAtomically(1)).to.be.revertedWithCustomError(
        escrow,
        "PropertyEncumberedByCourtStay"
      );

      // Buyer cancels due to encumbrance and recovers 100% of Biyaana!
      await escrow.connect(buyer).cancelDueToEncumbrance(1);
      expect(await mockPKR.balanceOf(buyer.address)).to.equal(buyerInitialBalance);

      const [propAfter] = await propertyNFT.getProperty(1);
      expect(propAfter.isLockedInEscrow).to.equal(false);
    });

    it("enforces Biyaana forfeiture to Seller if Buyer defaults past settlement deadline", async function () {
      const { mockPKR, escrow, seller, buyer } = await deployMalkiatFixture();
      const price = ethers.parseEther("10000000"); // 1 Crore PKR (10L Biyaana)
      const windowSec = 3600; // 1 hour

      await escrow
        .connect(seller)
        .listProperty(1, price, 1000, windowSec, ethers.ZeroAddress);

      await mockPKR.connect(buyer).approve(await escrow.getAddress(), ethers.parseEther("1000000"));
      await escrow.connect(buyer).payBiyaana(1);

      // Seller cannot claim before deadline
      await expect(escrow.connect(seller).claimExpiredBiyaana(1)).to.be.revertedWithCustomError(
        escrow,
        "SettlementDeadlineNotYetExpired"
      );

      // Advance time past closing deadline
      await time.increase(windowSec + 10);

      await escrow.connect(seller).claimExpiredBiyaana(1);
      expect(await mockPKR.balanceOf(seller.address)).to.equal(ethers.parseEther("1000000"));
    });

    it("executes Consortium Lost-Wallet Key Recovery while blocking recovery during active escrow", async function () {
      const { identityRegistry, propertyNFT, escrow, mockPKR, admin, seller, buyer, recoveryWallet } =
        await deployMalkiatFixture();

      // List and lock Biyaana first -> recovery MUST be blocked while locked in escrow!
      await identityRegistry
        .connect(admin)
        .registerCitizen(
          recoveryWallet.address,
          ethers.keccak256(ethers.toUtf8Bytes("35202-7777777-9")),
          true
        );

      const price = ethers.parseEther("15000000");
      await escrow.connect(seller).listProperty(1, price, 1000, 7 * 24 * 3600, ethers.ZeroAddress);
      await mockPKR.connect(buyer).approve(await escrow.getAddress(), ethers.parseEther("1500000"));
      await escrow.connect(buyer).payBiyaana(1);

      await expect(
        propertyNFT
          .connect(admin)
          .recoverLostWalletTitle(1, recoveryWallet.address, "PLRA-RECOVERY-ORDER-901")
      ).to.be.revertedWithCustomError(propertyNFT, "PropertyAlreadyLockedInEscrow");

      // Seller amicably cancels & refunds Buyer -> title unlocks -> Consortium Recovery succeeds!
      await escrow.connect(seller).sellerCancelWithFullRefund(1);

      await propertyNFT
        .connect(admin)
        .recoverLostWalletTitle(1, recoveryWallet.address, "PLRA-RECOVERY-ORDER-901");

      const [, currentOwner] = await propertyNFT.getProperty(1);
      expect(currentOwner).to.equal(recoveryWallet.address);

      const history = await propertyNFT.getOwnershipHistory(1);
      expect(history[history.length - 1].transferType).to.equal("CONSORTIUM_RECOVERY");
    });
  });
});
