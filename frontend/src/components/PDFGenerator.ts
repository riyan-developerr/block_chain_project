import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { formatPKR, formatPakistaniUnits, formatTimestamp } from "@/lib/format";
import { SNOWTRACE_TX_BASE } from "@/config/wagmi";

export interface TransferCertificatePayload {
  dealId: bigint | number;
  tokenId: bigint | number;
  propertyCode: string;
  societyName: string;
  city: string;
  plotType: string;
  areaDescription: string;
  gisCoordinates: string;
  sellerAddress: string;
  buyerAddress: string;
  sellerCnicHash: string;
  buyerCnicHash: string;
  sellerIsFiler: boolean;
  buyerIsFiler: boolean;
  grossPricePKR: bigint;
  biyaanaAmountPKR: bigint;
  sellerTax236CPKR: bigint;
  buyerTax236KPKR: bigint;
  societyFeePKR: bigint;
  sellerNetProceedsPKR: bigint;
  brokerSavedPKR: bigint;
  settledAt: bigint | number;
  txHash?: string;
  chainId: number;
}

/**
 * Generates and downloads an institutional QR-Verified Digital Property Title Transfer Certificate PDF.
 * Scannable QR links directly to https://testnet.snowtrace.io/tx/<txHash>.
 */
export async function generateTransferCertificatePDF(
  data: TransferCertificatePayload
): Promise<void> {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const txUrl = data.txHash
    ? `${SNOWTRACE_TX_BASE}/${data.txHash}`
    : `https://testnet.snowtrace.io`;

  const qrDataUrl = await QRCode.toDataURL(txUrl, {
    errorCorrectionLevel: "H",
    margin: 1,
    width: 280,
    color: {
      dark: "#064E3B",
      light: "#FFFFFF",
    },
  });

  // Outer Institutional Border
  doc.setDrawColor(6, 78, 59); // #064E3B Deep Emerald
  doc.setLineWidth(1.1);
  doc.rect(8, 8, 194, 281);
  doc.setLineWidth(0.3);
  doc.rect(10, 10, 190, 277);

  // Header Banner (#064E3B)
  doc.setFillColor(6, 78, 59);
  doc.rect(10, 10, 190, 32, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("MALKIAT — DIGITAL LAND REGISTRY OF PAKISTAN", 16, 22);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    "ATOMIC P2P TITLE DEED TRANSFER & FBR SECTION 236C / 236K TAX CLEARANCE CERTIFICATE",
    16,
    29
  );
  doc.setFontSize(8);
  doc.setTextColor(209, 250, 229);
  doc.text(
    `AVALANCHE FUJI C-CHAIN TESTNET (CHAIN ID: ${data.chainId})  |  SUB-SECOND ATOMIC SETTLEMENT`,
    16,
    36
  );

  // Certificate Meta Row
  doc.setFillColor(248, 250, 252);
  doc.rect(12, 45, 186, 15, "F");
  doc.setDrawColor(226, 232, 240);
  doc.rect(12, 45, 186, 15, "S");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(`CERTIFICATE NO: MLK-PK-${String(data.dealId).padStart(5, "0")}`, 16, 51.5);
  doc.text(`TITLE DEED NFT ID: #${String(data.tokenId)}`, 86, 51.5);
  doc.text(`SETTLED: ${formatTimestamp(data.settledAt)}`, 136, 51.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Tx Hash: ${data.txHash ? data.txHash : "Verified via On-Chain AtomicPropertyEscrow Settlement State"}`,
    16,
    57
  );

  // Section 1: Property Particulars
  let y = 68;
  doc.setFillColor(6, 78, 59);
  doc.rect(12, y - 5, 186, 7, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("1. REGISTERED IMMOVABLE PROPERTY PARTICULARS", 15, y);

  y += 8;
  doc.setTextColor(15, 23, 42);
  const propRows: [string, string, string, string][] = [
    ["Registry Code:", data.propertyCode, "City / Jurisdiction:", data.city],
    ["Housing Authority:", data.societyName, "Property Category:", data.plotType],
    ["Measured Area:", data.areaDescription, "GIS Coordinates:", data.gisCoordinates],
  ];

  propRows.forEach(([l1, v1, l2, v2]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(l1, 15, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(v1, 48, y);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(71, 85, 105);
    doc.text(l2, 110, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(v2, 144, y);
    y += 6.5;
  });

  // Section 2: NADRA-Verified Parties & CNIC Hashes
  y += 4;
  doc.setFillColor(6, 78, 59);
  doc.rect(12, y - 5, 186, 7, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("2. COVENANTING PARTIES & PRIVACY-PRESERVING NADRA CNIC HASHES", 15, y);

  y += 8;
  // Seller Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.rect(12, y - 4, 186, 18, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text(
    `TRANSFEROR (SELLER)  —  FBR ATL STATUS: ${data.sellerIsFiler ? "ACTIVE TAXPAYER (FILER - 3%)" : "NON-FILER (6%)"}`,
    15,
    y + 1
  );
  doc.setFont("courier", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Wallet:    ${data.sellerAddress}`, 15, y + 6.5);
  doc.text(`CNIC Hash: ${data.sellerCnicHash}`, 15, y + 11.5);

  y += 21;
  // Buyer Box
  doc.rect(12, y - 4, 186, 18, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text(
    `TRANSFEREE (BUYER / NEW REGISTERED OWNER)  —  FBR ATL STATUS: ${data.buyerIsFiler ? "ACTIVE TAXPAYER (FILER - 3%)" : "NON-FILER (10.5%)"}`,
    15,
    y + 1
  );
  doc.setFont("courier", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Wallet:    ${data.buyerAddress}`, 15, y + 6.5);
  doc.text(`CNIC Hash: ${data.buyerCnicHash}`, 15, y + 11.5);

  // Section 3: Financial & Statutory FBR Tax Split Ledger
  y += 23;
  doc.setFillColor(6, 78, 59);
  doc.rect(12, y - 5, 186, 7, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("3. ATOMIC ESCROW & FBR WITHHOLDING TAX SETTLEMENT STATEMENT", 15, y);

  y += 7;
  const ledgerItems: [string, string, string][] = [
    [
      "Agreed Gross Property Consideration",
      `PKR ${formatPKR(data.grossPricePKR)}`,
      formatPakistaniUnits(data.grossPricePKR),
    ],
    [
      "Stage 1 Earnest Money (10% Biyaana Locked in Escrow)",
      `PKR ${formatPKR(data.biyaanaAmountPKR)}`,
      "Credited toward principal",
    ],
    [
      `FBR Sec. 236C Seller Advance Tax (${data.sellerIsFiler ? "3.0%" : "6.0%"} Withheld -> FBR)`,
      `PKR ${formatPKR(data.sellerTax236CPKR)}`,
      "Auto-remitted to FBR Treasury",
    ],
    [
      "Net Sale Proceeds Released Atomically to Seller",
      `PKR ${formatPKR(data.sellerNetProceedsPKR)}`,
      "Settled in mPKR (1:1 PKR)",
    ],
    [
      `FBR Sec. 236K Buyer Advance Tax (${data.buyerIsFiler ? "3.0%" : "10.5%"} Paid -> FBR)`,
      `PKR ${formatPKR(data.buyerTax236KPKR)}`,
      "Auto-remitted to FBR Treasury",
    ],
    [
      "Housing Authority / Society NOC & Transfer Fee",
      `PKR ${formatPKR(data.societyFeePKR)}`,
      "Auto-remitted to Society",
    ],
    [
      "Middleman / Broker Commission Eliminated (4% Saved)",
      `PKR ${formatPKR(data.brokerSavedPKR)}`,
      "0% Broker Fee via Malkiat P2P",
    ],
  ];

  ledgerItems.forEach(([item, pkrStr, note], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, y - 4, 186, 6.8, "F");
    }
    doc.setFont("helvetica", idx === 3 || idx === 6 ? "bold" : "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(idx === 6 ? 6 : 15, idx === 6 ? 78 : 23, idx === 6 ? 59 : 42);
    doc.text(item, 15, y);
    doc.setFont("helvetica", "bold");
    doc.text(pkrStr, 118, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(note, 156, y);
    y += 6.8;
  });

  // Section 4: QR Verification & Cryptographic Attestation Box
  y += 6;
  doc.setDrawColor(6, 78, 59);
  doc.setLineWidth(0.5);
  doc.setFillColor(240, 253, 244);
  doc.rect(12, y - 3, 186, 50, "FD");

  // Add QR Image on the right
  doc.addImage(qrDataUrl, "PNG", 152, y, 42, 42);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.text("CRYPTOGRAPHICALLY VERIFIED ON AVALANCHE SNOWTRACE", 16, y + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(
    "This Digital Title Deed certifies that ownership of the above property NFT, net seller proceeds,",
    16,
    y + 12
  );
  doc.text(
    "FBR Sections 236C & 236K withholding taxes, and society transfer fees settled atomically in a",
    16,
    y + 17
  );
  doc.text(
    "single deterministic transaction on the Avalanche blockchain with zero double-spending risk.",
    16,
    y + 22
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(6, 78, 59);
  doc.text("Scan QR Code or open Snowtrace Explorer URL:", 16, y + 30);

  doc.setFont("courier", "normal");
  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  const displayUrl = txUrl.length > 78 ? `${txUrl.slice(0, 78)}...` : txUrl;
  doc.textWithLink(displayUrl, 16, y + 35.5, { url: txUrl });

  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "Digitally Sealed by Malkiat AtomicPropertyEscrow Smart Contract — No Manual Patwari / Deed Writer Required.",
    16,
    y + 42.5
  );

  const safeCode = data.propertyCode.replace(/[^a-zA-Z0-9-_]/g, "_");
  doc.save(`Malkiat_Transfer_Deed_${safeCode}_Deal_${String(data.dealId)}.pdf`);
}
