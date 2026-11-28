import {
  DEPLOYED_ADDRESSES,
  IDENTITY_REGISTRY_ABI,
  MOCK_PKR_ABI,
  PROPERTY_TITLE_NFT_ABI,
  ATOMIC_PROPERTY_ESCROW_ABI,
} from "@/contracts";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

export interface MalkiatAddresses {
  IdentityRegistry: `0x${string}`;
  MockPKR: `0x${string}`;
  PropertyTitleNFT: `0x${string}`;
  AtomicPropertyEscrow: `0x${string}`;
  fbrTreasury: `0x${string}`;
  dhaTreasury: `0x${string}`;
  bahriaTreasury: `0x${string}`;
  cdaTreasury: `0x${string}`;
}

const STORAGE_OVERRIDE_KEY = "malkiat_address_overrides_v1";

export function getRuntimeAddressOverrides(chainId: number): Partial<MalkiatAddresses> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${STORAGE_OVERRIDE_KEY}_${chainId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveRuntimeAddressOverrides(
  chainId: number,
  overrides: Partial<MalkiatAddresses>
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(`${STORAGE_OVERRIDE_KEY}_${chainId}`, JSON.stringify(overrides));
}

export function clearRuntimeAddressOverrides(chainId: number): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(`${STORAGE_OVERRIDE_KEY}_${chainId}`);
}

export function getContractAddresses(chainId: number = 43113): MalkiatAddresses {
  const record = DEPLOYED_ADDRESSES[String(chainId)] || DEPLOYED_ADDRESSES["43113"];
  const overrides = getRuntimeAddressOverrides(chainId);

  const envIdentity = process.env.NEXT_PUBLIC_IDENTITY_REGISTRY_ADDRESS as
    | `0x${string}`
    | undefined;
  const envPkr = process.env.NEXT_PUBLIC_MOCK_PKR_ADDRESS as `0x${string}` | undefined;
  const envNft = process.env.NEXT_PUBLIC_PROPERTY_NFT_ADDRESS as `0x${string}` | undefined;
  const envEscrow = process.env.NEXT_PUBLIC_ESCROW_ADDRESS as `0x${string}` | undefined;

  const useEnv = chainId === 43113;

  return {
    IdentityRegistry:
      overrides.IdentityRegistry ||
      (useEnv && envIdentity ? envIdentity : undefined) ||
      record?.IdentityRegistry ||
      ZERO_ADDRESS,
    MockPKR:
      overrides.MockPKR ||
      (useEnv && envPkr ? envPkr : undefined) ||
      record?.MockPKR ||
      ZERO_ADDRESS,
    PropertyTitleNFT:
      overrides.PropertyTitleNFT ||
      (useEnv && envNft ? envNft : undefined) ||
      record?.PropertyTitleNFT ||
      ZERO_ADDRESS,
    AtomicPropertyEscrow:
      overrides.AtomicPropertyEscrow ||
      (useEnv && envEscrow ? envEscrow : undefined) ||
      record?.AtomicPropertyEscrow ||
      ZERO_ADDRESS,
    fbrTreasury:
      record?.fbrTreasury || "0x7Fb2222222222222222222222222222222222222",
    dhaTreasury:
      record?.dhaTreasury || "0xDba1111111111111111111111111111111111111",
    bahriaTreasury:
      record?.bahriaTreasury || "0xBa81111111111111111111111111111111111111",
    cdaTreasury:
      record?.cdaTreasury || "0xCda1111111111111111111111111111111111111",
  };
}

export function isProtocolDeployedOnChain(addresses: MalkiatAddresses): boolean {
  return (
    addresses.IdentityRegistry !== ZERO_ADDRESS &&
    addresses.MockPKR !== ZERO_ADDRESS &&
    addresses.PropertyTitleNFT !== ZERO_ADDRESS &&
    addresses.AtomicPropertyEscrow !== ZERO_ADDRESS
  );
}

export {
  IDENTITY_REGISTRY_ABI,
  MOCK_PKR_ABI,
  PROPERTY_TITLE_NFT_ABI,
  ATOMIC_PROPERTY_ESCROW_ABI,
};
