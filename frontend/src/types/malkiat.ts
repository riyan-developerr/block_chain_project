export interface CitizenRecord {
  cnicHash: `0x${string}`;
  isVerified: boolean;
  isTaxFiler: boolean;
  registeredAt: bigint;
  updatedAt: bigint;
}

export interface PropertyDetails {
  tokenId: bigint;
  propertyCode: string;
  societyName: string;
  city: string;
  plotType: string;
  areaDescription: string;
  gisCoordinates: string;
  societyTreasury: `0x${string}`;
  societyTransferFeeBps: number;
  isEncumbered: boolean;
  encumbranceReason: string;
  isLockedInEscrow: boolean;
  activeDealId: bigint;
  metadataURI: string;
  mintedAt: bigint;
}

export interface PropertyWithOwner {
  details: PropertyDetails;
  owner: `0x${string}`;
}

export interface OwnershipRecord {
  owner: `0x${string}`;
  cnicHash: `0x${string}`;
  pricePKR: bigint;
  timestamp: bigint;
  transferType: string;
  dealId: bigint;
}

export interface DealRecord {
  dealId: bigint;
  tokenId: bigint;
  seller: `0x${string}`;
  buyer: `0x${string}`;
  designatedBuyer: `0x${string}`;
  pricePKR: bigint;
  biyaanaBps: number;
  biyaanaAmount: bigint;
  buyerTotalDeposited: bigint;
  sellerTax236C: bigint;
  buyerTax236K: bigint;
  societyFee: bigint;
  sellerNetProceeds: bigint;
  sellerWasFilerAtClose: boolean;
  buyerWasFilerAtClose: boolean;
  createdAt: bigint;
  biyaanaPaidAt: bigint;
  closingWindowSeconds: bigint;
  settlementDeadline: bigint;
  settledAt: bigint;
  state: number;
}

export interface TaxAndFeeQuote {
  grossPricePKR: bigint;
  biyaanaAmountPKR: bigint;
  remainingPrincipalPKR: bigint;
  sellerIsFiler: boolean;
  buyerIsFiler: boolean;
  sellerTax236CPKR: bigint;
  buyerTax236KPKR: bigint;
  societyTransferFeePKR: bigint;
  sellerNetProceedsPKR: bigint;
  buyerStage2RequiredPKR: bigint;
  buyerTotalOutOfPocketPKR: bigint;
  brokerCommissionSavedPKR: bigint;
}
