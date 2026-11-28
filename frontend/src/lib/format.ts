import { formatUnits, parseUnits, keccak256, toBytes } from "viem";

/**
 * Formats an 18-decimal mPKR bigint into comma-separated PKR string (e.g. "45,000,000").
 */
export function formatPKR(amountWei: bigint | undefined | null): string {
  if (amountWei === undefined || amountWei === null) return "0";
  const whole = Number(formatUnits(amountWei, 18));
  return new Intl.NumberFormat("en-PK", {
    maximumFractionDigits: 0,
  }).format(whole);
}

/**
 * Converts an 18-decimal mPKR bigint into Pakistani Crore / Lakh shorthand (e.g. "4.50 Crore PKR").
 */
export function formatPakistaniUnits(amountWei: bigint | undefined | null): string {
  if (!amountWei || amountWei === 0n) return "PKR 0";
  const num = Number(formatUnits(amountWei, 18));
  if (num >= 10_000_000) {
    const crores = num / 10_000_000;
    return `${crores.toFixed(crores % 1 === 0 ? 0 : 2)} Crore PKR`;
  }
  if (num >= 100_000) {
    const lakhs = num / 100_000;
    return `${lakhs.toFixed(lakhs % 1 === 0 ? 0 : 2)} Lakh PKR`;
  }
  return `PKR ${new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(num)}`;
}

/**
 * Parses a human PKR numeric string (e.g. "45000000") into 18-decimal wei bigint.
 */
export function parsePKRInput(input: string): bigint {
  const cleaned = input.replace(/,/g, "").trim();
  if (!cleaned || isNaN(Number(cleaned)) || Number(cleaned) <= 0) return 0n;
  return parseUnits(cleaned, 18);
}

/**
 * Auto-formats raw digits into standard Pakistani NADRA 13-digit CNIC format: XXXXX-XXXXXXX-X.
 */
export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
}

export function isValidCnic(formatted: string): boolean {
  return /^\d{5}-\d{7}-\d{1}$/.test(formatted.trim());
}

/**
 * Computes privacy-preserving keccak256 hash of normalized CNIC string on the client.
 */
export function computeCnicHash(formattedCnic: string): `0x${string}` {
  return keccak256(toBytes(formattedCnic.trim()));
}

export function shortenAddress(addr?: string, chars = 4): string {
  if (!addr) return "—";
  return `${addr.slice(0, chars + 2)}...${addr.slice(-chars)}`;
}

export function shortenHash(hash?: string, chars = 8): string {
  if (!hash) return "—";
  if (hash === "0x0000000000000000000000000000000000000000000000000000000000000000") {
    return "Unregistered";
  }
  return `${hash.slice(0, chars + 2)}...${hash.slice(-6)}`;
}

export function formatTimestamp(tsSeconds: bigint | number): string {
  const n = Number(tsSeconds);
  if (!n) return "—";
  return new Date(n * 1000).toLocaleString("en-PK", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const DEAL_STATE_LABELS: Record<
  number,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  0: {
    label: "UNLISTED",
    shortLabel: "Unlisted",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-400",
  },
  1: {
    label: "STAGE 1 READY • OPEN P2P LISTING",
    shortLabel: "Listed (Stage 1 Open)",
    badgeClass: "bg-navy-50 text-navy-900 border-navy-200",
    dotClass: "bg-navy-600",
  },
  2: {
    label: "STAGE 1 LOCKED • BIYAANA & TITLE FROZEN",
    shortLabel: "Biyaana Locked (Stage 2 Ready)",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-300",
    dotClass: "bg-amber-600",
  },
  3: {
    label: "STAGE 2 FUNDED • READY FOR FINAL SETTLEMENT",
    shortLabel: "Escrow 100% Funded",
    badgeClass: "bg-blue-50 text-blue-900 border-blue-300",
    dotClass: "bg-blue-600",
  },
  4: {
    label: "SETTLED ATOMICALLY • DEED & TAXES CLEARED",
    shortLabel: "Settled Atomically",
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-300",
    dotClass: "bg-emerald-600",
  },
  5: {
    label: "CANCELLED / ESCROW REFUNDED",
    shortLabel: "Cancelled / Refunded",
    badgeClass: "bg-rose-50 text-rose-900 border-rose-300",
    dotClass: "bg-rose-600",
  },
};
