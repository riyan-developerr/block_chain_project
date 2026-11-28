import { ethers } from "hardhat";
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
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  const addressesPath = path.resolve(
    __dirname,
    "../../frontend/src/contracts/deployedAddresses.json"
  );
  const allDeployments = JSON.parse(fs.readFileSync(addressesPath, "utf8"));
  const deployed = allDeployments[String(chainId)];
  if (!deployed) {
    throw new Error(`No deployment found for Chain ID ${chainId}`);
  }

  // Re-derive the exact deterministic Demo Seller wallet used in deploy.ts
  const derivedKey = ethers.keccak256(
    ethers.solidityPacked(
      ["string", "address"],
      ["MALKIAT_DEMO_SELLER_SEED_V1", deployer.address]
    )
  );
  const demoSeller = new ethers.Wallet(derivedKey, ethers.provider);

  const deployerBal = await ethers.provider.getBalance(deployer.address);
  const sellerBal = await ethers.provider.getBalance(demoSeller.address);

  console.log(`Deployer (${deployer.address}) AVAX: ${ethers.formatEther(deployerBal)}`);
  console.log(`Demo Seller (${demoSeller.address}) AVAX: ${ethers.formatEther(sellerBal)}`);

  if (sellerBal < ethers.parseEther("0.025") && deployerBal > ethers.parseEther("0.08")) {
    console.log("Topping up Demo Seller wallet with 0.035 AVAX for gas...");
    await (
      await deployer.sendTransaction({
        to: demoSeller.address,
        value: ethers.parseEther("0.035"),
      })
    ).wait();
  }

  const propertyNFT = await ethers.getContractAt(
    "PropertyTitleNFT",
    deployed.PropertyTitleNFT,
    deployer
  );
  const escrow = await ethers.getContractAt(
    "AtomicPropertyEscrow",
    deployed.AtomicPropertyEscrow,
    demoSeller
  );
  const mockPKR = await ethers.getContractAt("MockPKR", deployed.MockPKR, deployer);

  // Top up Deployer (Buyer) mPKR balance with 20 Crore PKR so live demos never run low
  console.log("Topping up Buyer wallet with 20 Crore mPKR...");
  await (
    await mockPKR.bankMint(
      deployer.address,
      ethers.parseEther("200000000"),
      "RAAST-LIVE-DEMO-TOPUP"
    )
  ).wait();

  const suffix = String(Math.floor(100 + Math.random() * 899));

  const newPlots = [
    {
      code: `PK-KHI-DHA8-ZB-${suffix}1`,
      society: "DHA Karachi Phase 8",
      city: "Karachi",
      plotType: "Residential Plot",
      area: "500 Sq. Yards (1 Kanal)",
      gis: "24.7936, 67.0642",
      treasury: deployed.dhaTreasury,
      feeBps: 50,
      pricePKR: "32000000", // 3.20 Crore PKR
    },
    {
      code: `PK-ISB-DHA2-E-${suffix}2`,
      society: "DHA Islamabad Phase 2",
      city: "Islamabad",
      plotType: "Corner Residential Plot",
      area: "1 Kanal (500 Sq. Yards)",
      gis: "33.5298, 73.1564",
      treasury: deployed.dhaTreasury,
      feeBps: 50,
      pricePKR: "28000000", // 2.80 Crore PKR
    },
    {
      code: `PK-LHR-BTL-C-${suffix}3`,
      society: "Bahria Town Lahore Sector C",
      city: "Lahore",
      plotType: "Possession Plot",
      area: "10 Marla (250 Sq. Yards)",
      gis: "31.3685, 74.1842",
      treasury: deployed.bahriaTreasury,
      feeBps: 50,
      pricePKR: "16000000", // 1.60 Crore PKR
    },
  ];

  for (const p of newPlots) {
    console.log(`Minting ${p.code} (${p.society})...`);
    const uri = buildDataUriMetadata({
      name: `${p.code} — ${p.society}`,
      description: `Verified ${p.area} ${p.plotType} in ${p.society}, ${p.city}.`,
      propertyCode: p.code,
      society: p.society,
      city: p.city,
      area: p.area,
      gis: p.gis,
    });

    const mintTx = await propertyNFT.mintPropertyTitle({
      initialOwner: demoSeller.address,
      propertyCode: p.code,
      societyName: p.society,
      city: p.city,
      plotType: p.plotType,
      areaDescription: p.area,
      gisCoordinates: p.gis,
      societyTreasury: p.treasury,
      societyTransferFeeBps: p.feeBps,
      initialValuationPKR: ethers.parseEther(p.pricePKR),
      metadataURI: uri,
    });
    await mintTx.wait();

    const tokenId = await propertyNFT.totalMinted();
    console.log(`Listing Token #${tokenId} on AtomicPropertyEscrow at PKR ${p.pricePKR}...`);
    const listTx = await escrow.listProperty(
      tokenId,
      ethers.parseEther(p.pricePKR),
      1000, // 10% Biyaana
      14 * 24 * 3600,
      ethers.ZeroAddress
    );
    await listTx.wait();
    console.log(`   Listed Deal for Token #${tokenId} (${p.code})!`);
  }

  console.log("\nAll 3 fresh live-demo properties minted & listed on Avalanche Fuji (43113)!");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
