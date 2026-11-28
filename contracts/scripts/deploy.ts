import { ethers, artifacts, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

function buildDataUriMetadata(meta: {
  name: string;
  description: string;
  propertyCode: string;
  society: string;
  city: string;
  area: string;
  gis: string;
}): string {
  const json = JSON.stringify({
    name: meta.name,
    description: meta.description,
    attributes: [
      { trait_type: "Property Code", value: meta.propertyCode },
      { trait_type: "Housing Authority / Society", value: meta.society },
      { trait_type: "City", value: meta.city },
      { trait_type: "Area", value: meta.area },
      { trait_type: "GIS Coordinates", value: meta.gis },
      { trait_type: "Jurisdiction", value: "Islamic Republic of Pakistan" },
    ],
  });
  return `data:application/json;base64,${Buffer.from(json).toString("base64")}`;
}

async function main() {
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error(
      "No deployer account configured! Set PRIVATE_KEY in contracts/.env before deploying to Fuji."
    );
  }

  const deployer = signers[0];
  const chainInfo = await ethers.provider.getNetwork();
  const chainId = Number(chainInfo.chainId);

  console.log("============================================================");
  console.log(`Deploying Malkiat Protocol on '${network.name}' (Chain ID: ${chainId})`);
  console.log(`Deployer / Registrar Admin: ${deployer.address}`);
  const deployerBalance = await ethers.provider.getBalance(deployer.address);
  console.log(`Deployer Native Balance:    ${ethers.formatEther(deployerBalance)} AVAX/ETH`);
  console.log("============================================================\n");

  // Determine Demo Seller account (separate from deployer whenever possible so even the deployer wallet can test buying!)
  let demoSeller = signers.length > 1 ? signers[1] : null;
  if (!demoSeller) {
    // Derive deterministic secondary demo seller wallet from deployer address
    const derivedKey = ethers.keccak256(
      ethers.solidityPacked(
        ["string", "address"],
        ["MALKIAT_DEMO_SELLER_SEED_V1", deployer.address]
      )
    );
    const wallet = new ethers.Wallet(derivedKey, ethers.provider);
    const minRequired = ethers.parseEther("0.04");
    const currentSellerBal = await ethers.provider.getBalance(wallet.address);

    if (currentSellerBal >= ethers.parseEther("0.015")) {
      demoSeller = wallet as unknown as typeof deployer;
    } else if (deployerBalance > ethers.parseEther("0.25")) {
      console.log(`Funding Demo Seller wallet (${wallet.address}) with 0.04 AVAX for seed listings...`);
      const fundTx = await deployer.sendTransaction({
        to: wallet.address,
        value: minRequired,
      });
      await fundTx.wait();
      demoSeller = wallet as unknown as typeof deployer;
    } else {
      console.log("Note: Tight native balance detected; using deployer as fallback seed owner.");
      demoSeller = deployer;
    }
  }

  // Deterministic treasury addresses for FBR & Housing Societies
  const fbrTreasury = ethers.getAddress(
    ethers.dataSlice(ethers.keccak256(ethers.toUtf8Bytes("FBR_PAKISTAN_TREASURY_236C_236K")), 0, 20)
  );
  const dhaTreasury = ethers.getAddress(
    ethers.dataSlice(ethers.keccak256(ethers.toUtf8Bytes("DHA_PAKISTAN_TRANSFER_TREASURY")), 0, 20)
  );
  const bahriaTreasury = ethers.getAddress(
    ethers.dataSlice(ethers.keccak256(ethers.toUtf8Bytes("BAHRIA_TOWN_TRANSFER_TREASURY")), 0, 20)
  );
  const cdaTreasury = ethers.getAddress(
    ethers.dataSlice(ethers.keccak256(ethers.toUtf8Bytes("CDA_ISLAMABAD_TRANSFER_TREASURY")), 0, 20)
  );

  // 1. Deploy IdentityRegistry (with testnetSandboxOpen = true for interactive reviewer testing)
  console.log("1/4 Deploying IdentityRegistry...");
  const IdentityRegistryFactory = await ethers.getContractFactory("IdentityRegistry");
  const identityRegistry = await IdentityRegistryFactory.deploy(deployer.address, true);
  await identityRegistry.waitForDeployment();
  const identityRegistryAddr = await identityRegistry.getAddress();
  console.log(`    IdentityRegistry deployed at:     ${identityRegistryAddr}`);

  // 2. Deploy MockPKR (Simulated Raast Escrowed PKR)
  console.log("2/4 Deploying MockPKR...");
  const MockPKRFactory = await ethers.getContractFactory("MockPKR");
  const mockPKR = await MockPKRFactory.deploy(deployer.address, true);
  await mockPKR.waitForDeployment();
  const mockPKRAddr = await mockPKR.getAddress();
  console.log(`    MockPKR (mPKR) deployed at:       ${mockPKRAddr}`);

  // 3. Deploy PropertyTitleNFT
  console.log("3/4 Deploying PropertyTitleNFT...");
  const PropertyTitleNFTFactory = await ethers.getContractFactory("PropertyTitleNFT");
  const propertyNFT = await PropertyTitleNFTFactory.deploy(
    deployer.address,
    identityRegistryAddr,
    true
  );
  await propertyNFT.waitForDeployment();
  const propertyNFTAddr = await propertyNFT.getAddress();
  console.log(`    PropertyTitleNFT deployed at:     ${propertyNFTAddr}`);

  // 4. Deploy AtomicPropertyEscrow
  console.log("4/4 Deploying AtomicPropertyEscrow...");
  const AtomicEscrowFactory = await ethers.getContractFactory("AtomicPropertyEscrow");
  const escrow = await AtomicEscrowFactory.deploy(
    deployer.address,
    identityRegistryAddr,
    propertyNFTAddr,
    mockPKRAddr,
    fbrTreasury
  );
  await escrow.waitForDeployment();
  const escrowAddr = await escrow.getAddress();
  console.log(`    AtomicPropertyEscrow deployed at: ${escrowAddr}\n`);

  // Wire ESCROW_ROLE on PropertyTitleNFT to AtomicPropertyEscrow
  console.log("Wiring ESCROW_ROLE permission on PropertyTitleNFT...");
  const escrowRole = await propertyNFT.ESCROW_ROLE();
  const grantTx = await propertyNFT.grantRole(escrowRole, escrowAddr);
  await grantTx.wait();
  console.log("    ESCROW_ROLE granted successfully.");

  // Register Deployer & Demo Seller identities in IdentityRegistry
  console.log("Registering NADRA-simulated Citizen KYC records...");
  const deployerCnicHash = ethers.keccak256(ethers.toUtf8Bytes("35202-7845129-1"));
  await (await identityRegistry.registerCitizen(deployer.address, deployerCnicHash, true)).wait();

  if (demoSeller.address.toLowerCase() !== deployer.address.toLowerCase()) {
    const sellerCnicHash = ethers.keccak256(ethers.toUtf8Bytes("42101-9934182-3"));
    await (await identityRegistry.registerCitizen(demoSeller.address, sellerCnicHash, true)).wait();
  }

  // If on Hardhat/Localhost with additional test accounts, pre-fund & verify Buyer #2 for instant testing
  if (signers.length > 2) {
    const demoBuyer = signers[2];
    const buyerCnicHash = ethers.keccak256(ethers.toUtf8Bytes("61101-4421098-5"));
    await (await identityRegistry.registerCitizen(demoBuyer.address, buyerCnicHash, true)).wait();
    await (
      await mockPKR.bankMint(
        demoBuyer.address,
        ethers.parseEther("100000000"), // 10 Crore mPKR
        "RAAST-SEED-PK92MEZN00010987654321"
      )
    ).wait();
  }

  // Also mint initial 7.5 Crore mPKR to Deployer so immediate wallet testing works effortlessly
  await (
    await mockPKR.bankMint(
      deployer.address,
      ethers.parseEther("75000000"),
      "RAAST-INIT-PK36HABB00045129876501"
    )
  ).wait();

  // Seed 3 Realistic Pakistani Property Title NFTs
  console.log("Minting 3 verified Pakistani Property Title NFTs...");

  // Plot #1: DHA Lahore Phase 6 — 1 Kanal Residential Plot (Owned & Listed by Demo Seller)
  const plot1Uri = buildDataUriMetadata({
    name: "Plot 142-C, DHA Phase 6, Lahore",
    description:
      "Corner 1 Kanal (500 Sq. Yards) Verified Residential Plot in Block C, Defence Housing Authority Phase 6, Lahore.",
    propertyCode: "PK-LHR-DHA6-C-0142",
    society: "DHA Lahore Phase 6",
    city: "Lahore",
    area: "1 Kanal (500 Sq. Yards)",
    gis: "31.4697, 74.4422",
  });
  await (
    await propertyNFT.mintPropertyTitle({
      initialOwner: demoSeller.address,
      propertyCode: "PK-LHR-DHA6-C-0142",
      societyName: "DHA Lahore Phase 6",
      city: "Lahore",
      plotType: "Residential Plot",
      areaDescription: "1 Kanal (500 Sq. Yards)",
      gisCoordinates: "31.4697, 74.4422",
      societyTreasury: dhaTreasury,
      societyTransferFeeBps: 50, // 0.50%
      initialValuationPKR: ethers.parseEther("42000000"),
      metadataURI: plot1Uri,
    })
  ).wait();

  // Plot #2: Bahria Town Phase 8 Rawalpindi — 10 Marla Residential Plot (Owned & Listed by Demo Seller)
  const plot2Uri = buildDataUriMetadata({
    name: "Plot 89-B, Bahria Town Phase 8, Rawalpindi",
    description:
      "Possession-ready 10 Marla (250 Sq. Yards) Residential Plot in Sector B, Bahria Town Phase 8, Rawalpindi/Islamabad.",
    propertyCode: "PK-RWP-BT8-B-0089",
    society: "Bahria Town Phase 8",
    city: "Rawalpindi",
    area: "10 Marla (250 Sq. Yards)",
    gis: "33.4952, 73.0914",
  });
  await (
    await propertyNFT.mintPropertyTitle({
      initialOwner: demoSeller.address,
      propertyCode: "PK-RWP-BT8-B-0089",
      societyName: "Bahria Town Phase 8",
      city: "Rawalpindi",
      plotType: "Residential Plot",
      areaDescription: "10 Marla (250 Sq. Yards)",
      gisCoordinates: "33.4952, 73.0914",
      societyTreasury: bahriaTreasury,
      societyTransferFeeBps: 50, // 0.50%
      initialValuationPKR: ethers.parseEther("16500000"),
      metadataURI: plot2Uri,
    })
  ).wait();

  // Plot #3: CDA Sector F-7/2 Islamabad — Unlisted Title owned by Deployer (ready to list or demo Court Stay)
  const plot3Uri = buildDataUriMetadata({
    name: "House/Plot 311, Street 14, Sector F-7/2, Islamabad",
    description:
      "Prime CDA-allotted 600 Sq. Yards Residential Title in Sector F-7/2, Islamabad Capital Territory.",
    propertyCode: "PK-ISB-CDA-F72-0311",
    society: "CDA Sector F-7/2 Islamabad",
    city: "Islamabad",
    area: "600 Sq. Yards (1.2 Kanal)",
    gis: "33.7215, 73.0581",
  });
  await (
    await propertyNFT.mintPropertyTitle({
      initialOwner: deployer.address,
      propertyCode: "PK-ISB-CDA-F72-0311",
      societyName: "CDA Sector F-7/2 Islamabad",
      city: "Islamabad",
      plotType: "Residential Plot",
      areaDescription: "600 Sq. Yards (1.2 Kanal)",
      gisCoordinates: "33.7215, 73.0581",
      societyTreasury: cdaTreasury,
      societyTransferFeeBps: 75, // 0.75%
      initialValuationPKR: ethers.parseEther("95000000"),
      metadataURI: plot3Uri,
    })
  ).wait();

  // List Plot #1 and Plot #2 on AtomicPropertyEscrow from Demo Seller
  console.log("Listing Plot #1 and Plot #2 on AtomicPropertyEscrow P2P Marketplace...");
  const escrowAsSeller = escrow.connect(demoSeller);
  await (
    await escrowAsSeller.listProperty(
      1,
      ethers.parseEther("45000000"), // 4.50 Crore PKR
      1000, // 10% Biyaana (45 Lakh PKR)
      14 * 24 * 3600, // 14-day closing window
      ethers.ZeroAddress
    )
  ).wait();

  await (
    await escrowAsSeller.listProperty(
      2,
      ethers.parseEther("18000000"), // 1.80 Crore PKR
      1000, // 10% Biyaana (18 Lakh PKR)
      14 * 24 * 3600,
      ethers.ZeroAddress
    )
  ).wait();

  // Export ABIs and Deployed Addresses to /frontend/src/contracts/
  const frontendContractsDir = path.resolve(__dirname, "../../frontend/src/contracts");
  fs.mkdirSync(frontendContractsDir, { recursive: true });

  const addressesPath = path.join(frontendContractsDir, "deployedAddresses.json");
  let existingDeployments: Record<string, unknown> = {};
  if (fs.existsSync(addressesPath)) {
    try {
      existingDeployments = JSON.parse(fs.readFileSync(addressesPath, "utf8"));
    } catch {
      existingDeployments = {};
    }
  }

  existingDeployments[String(chainId)] = {
    networkName: network.name,
    chainId,
    IdentityRegistry: identityRegistryAddr,
    MockPKR: mockPKRAddr,
    PropertyTitleNFT: propertyNFTAddr,
    AtomicPropertyEscrow: escrowAddr,
    fbrTreasury,
    dhaTreasury,
    bahriaTreasury,
    cdaTreasury,
    demoSeller: demoSeller.address,
    deployedAt: new Date().toISOString(),
  };

  // Ensure default placeholder exists for 43113 if deploying locally first so frontend types stay consistent
  if (!existingDeployments["43113"]) {
    existingDeployments["43113"] = {
      networkName: "fuji",
      chainId: 43113,
      IdentityRegistry: "0x0000000000000000000000000000000000000000",
      MockPKR: "0x0000000000000000000000000000000000000000",
      PropertyTitleNFT: "0x0000000000000000000000000000000000000000",
      AtomicPropertyEscrow: "0x0000000000000000000000000000000000000000",
      fbrTreasury,
      dhaTreasury,
      bahriaTreasury,
      cdaTreasury,
      demoSeller: "0x0000000000000000000000000000000000000000",
      deployedAt: "",
    };
  }

  fs.writeFileSync(addressesPath, JSON.stringify(existingDeployments, null, 2));

  const contractNames = [
    "IdentityRegistry",
    "MockPKR",
    "PropertyTitleNFT",
    "AtomicPropertyEscrow",
  ] as const;

  const abisBundle: Record<string, unknown> = {};
  for (const name of contractNames) {
    const artifact = await artifacts.readArtifact(name);
    abisBundle[name] = artifact.abi;
    fs.writeFileSync(
      path.join(frontendContractsDir, `${name}.json`),
      JSON.stringify({ contractName: name, abi: artifact.abi }, null, 2)
    );
  }

  // Also emit a strongly-typed TS export file for wagmi/viem
  const tsIndexContent = `// Auto-generated by contracts/scripts/deploy.ts — DO NOT EDIT MANUALLY
import deployedAddressesJson from "./deployedAddresses.json";
import IdentityRegistryArtifact from "./IdentityRegistry.json";
import MockPKRArtifact from "./MockPKR.json";
import PropertyTitleNFTArtifact from "./PropertyTitleNFT.json";
import AtomicPropertyEscrowArtifact from "./AtomicPropertyEscrow.json";

export const DEPLOYED_ADDRESSES = deployedAddressesJson as Record<
  string,
  {
    networkName: string;
    chainId: number;
    IdentityRegistry: \`0x\${string}\`;
    MockPKR: \`0x\${string}\`;
    PropertyTitleNFT: \`0x\${string}\`;
    AtomicPropertyEscrow: \`0x\${string}\`;
    fbrTreasury: \`0x\${string}\`;
    dhaTreasury: \`0x\${string}\`;
    bahriaTreasury: \`0x\${string}\`;
    cdaTreasury: \`0x\${string}\`;
    demoSeller: \`0x\${string}\`;
    deployedAt: string;
  }
>;

export const IDENTITY_REGISTRY_ABI = IdentityRegistryArtifact.abi;
export const MOCK_PKR_ABI = MockPKRArtifact.abi;
export const PROPERTY_TITLE_NFT_ABI = PropertyTitleNFTArtifact.abi;
export const ATOMIC_PROPERTY_ESCROW_ABI = AtomicPropertyEscrowArtifact.abi;
`;

  fs.writeFileSync(path.join(frontendContractsDir, "index.ts"), tsIndexContent);

  console.log("\n============================================================");
  console.log("Deployment & Frontend ABI Export Complete!");
  console.log(`Exported ABIs & Addresses to: ${frontendContractsDir}`);
  console.log("============================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
