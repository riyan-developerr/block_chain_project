"use client";

import React, { useEffect, useState } from "react";
import {
  useReadContract,
  useWriteContract,
  usePublicClient,
} from "wagmi";
import { parseAbiItem } from "viem";
import {
  Lock,
  CheckCircle2,
  ShieldAlert,
  AlertOctagon,
  Download,
  ExternalLink,
  Loader2,
  Landmark,
  Zap,
  Scale,
  XCircle,
} from "lucide-react";
import {
  CitizenRecord,
  DealRecord,
  PropertyWithOwner,
  TaxAndFeeQuote,
} from "@/types/malkiat";
import {
  formatPKR,
  formatPakistaniUnits,
  shortenAddress,
  shortenHash,
  formatTimestamp,
  DEAL_STATE_LABELS,
} from "@/lib/format";
import {
  MalkiatAddresses,
  ATOMIC_PROPERTY_ESCROW_ABI,
  IDENTITY_REGISTRY_ABI,
  MOCK_PKR_ABI,
  ZERO_ADDRESS,
} from "@/lib/contracts";
import { SNOWTRACE_TX_BASE } from "@/config/wagmi";

interface DealRoomProps {
  deals: DealRecord[];
  selectedDealId: bigint | null;
  onSelectDealId: (id: bigint) => void;
  propertiesMap: Map<string, PropertyWithOwner>;
  connectedAddress?: `0x${string}`;
  citizen?: CitizenRecord;
  pkrBalance?: bigint;
  addresses: MalkiatAddresses;
  activeChainId: number;
  onOpenConnectModal: () => void;
  onRefreshData: () => void;
  onGoToAuthority: () => void;
}

const SETTLED_EVENT = parseAbiItem(
  "event DealAtomicallySettled(uint256 indexed dealId, uint256 indexed tokenId, address indexed buyer, address seller, uint256 grossPricePKR, uint256 sellerNetProceeds, uint256 sellerTax236C, uint256 buyerTax236K, uint256 societyFee)"
);

export function DealRoom({
  deals,
  selectedDealId,
  onSelectDealId,
  propertiesMap,
  connectedAddress,
  citizen,
  pkrBalance = 0n,
  addresses,
  activeChainId,
  onOpenConnectModal,
  onRefreshData,
  onGoToAuthority,
}: DealRoomProps) {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: activeChainId });

  const activeDeal =
    deals.find((d) => d.dealId === selectedDealId) || deals[0] || null;

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [settlementTxHash, setSettlementTxHash] = useState<string>("");

  // Read live tax & closing quote for the active deal
  const { data: rawQuote, refetch: refetchQuote } = useReadContract({
    chainId: activeChainId,
    address: addresses.AtomicPropertyEscrow,
    abi: ATOMIC_PROPERTY_ESCROW_ABI,
    functionName: "getDealQuote",
    args: activeDeal
      ? [activeDeal.dealId, connectedAddress || ZERO_ADDRESS]
      : undefined,
    query: {
      enabled: !!activeDeal && addresses.AtomicPropertyEscrow !== ZERO_ADDRESS,
    },
  });

  // Read mPKR allowance for Escrow
  const { data: rawAllowance, refetch: refetchAllowance } = useReadContract({
    chainId: activeChainId,
    address: addresses.MockPKR,
    abi: MOCK_PKR_ABI,
    functionName: "allowance",
    args:
      connectedAddress && addresses.AtomicPropertyEscrow !== ZERO_ADDRESS
        ? [connectedAddress, addresses.AtomicPropertyEscrow]
        : undefined,
    query: {
      enabled: !!connectedAddress && addresses.MockPKR !== ZERO_ADDRESS,
    },
  });

  // Read Seller & Buyer Citizen records for CNIC hashes on certificate
  const { data: rawSellerCitizen } = useReadContract({
    chainId: activeChainId,
    address: addresses.IdentityRegistry,
    abi: IDENTITY_REGISTRY_ABI,
    functionName: "getCitizen",
    args: activeDeal ? [activeDeal.seller] : undefined,
    query: {
      enabled: !!activeDeal && addresses.IdentityRegistry !== ZERO_ADDRESS,
    },
  });

  const effectiveBuyerAddr =
    activeDeal && activeDeal.buyer !== ZERO_ADDRESS
      ? activeDeal.buyer
      : connectedAddress || ZERO_ADDRESS;

  const { data: rawBuyerCitizen } = useReadContract({
    chainId: activeChainId,
    address: addresses.IdentityRegistry,
    abi: IDENTITY_REGISTRY_ABI,
    functionName: "getCitizen",
    args: effectiveBuyerAddr !== ZERO_ADDRESS ? [effectiveBuyerAddr] : undefined,
    query: {
      enabled:
        effectiveBuyerAddr !== ZERO_ADDRESS &&
        addresses.IdentityRegistry !== ZERO_ADDRESS,
    },
  });

  // Recover settlement txHash from localStorage or on-chain event logs
  useEffect(() => {
    if (!activeDeal) return;
    const storageKey = `malkiat_settled_tx_${activeChainId}_${activeDeal.dealId.toString()}`;
    const cached =
      typeof window !== "undefined" ? window.localStorage.getItem(storageKey) : null;
    if (cached) {
      setSettlementTxHash(cached);
      return;
    }

    if (activeDeal.state === 4 && publicClient && addresses.AtomicPropertyEscrow !== ZERO_ADDRESS) {
      (async () => {
        try {
          const latestBlock = await publicClient.getBlockNumber();
          const fromBlock = latestBlock > 2000n ? latestBlock - 2000n : 0n;
          const logs = await publicClient.getLogs({
            address: addresses.AtomicPropertyEscrow,
            event: SETTLED_EVENT,
            args: { dealId: activeDeal.dealId },
            fromBlock,
            toBlock: "latest",
          });
          if (logs.length > 0 && logs[logs.length - 1].transactionHash) {
            const foundHash = logs[logs.length - 1].transactionHash;
            setSettlementTxHash(foundHash);
            window.localStorage.setItem(storageKey, foundHash);
          }
        } catch {
          // Ignore RPC range limits silently
        }
      })();
    } else {
      setSettlementTxHash("");
    }
  }, [activeDeal, activeChainId, publicClient, addresses.AtomicPropertyEscrow]);

  if (!activeDeal) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
        <Scale className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-900">No Active or Historical Deals Yet</h3>
        <p className="text-sm text-slate-500 mt-1">
          Select a listed property from the Marketplace or list your own title deed in My
          Properties.
        </p>
      </div>
    );
  }

  const prop = propertiesMap.get(activeDeal.tokenId.toString());
  const details = prop?.details;
  const quote = rawQuote as TaxAndFeeQuote | undefined;
  const allowance = (rawAllowance as bigint | undefined) || 0n;
  const sellerCitizen = rawSellerCitizen as CitizenRecord | undefined;
  const buyerCitizen = rawBuyerCitizen as CitizenRecord | undefined;

  const isSeller =
    !!connectedAddress &&
    activeDeal.seller.toLowerCase() === connectedAddress.toLowerCase();
  const isDealBuyer =
    !!connectedAddress &&
    activeDeal.buyer.toLowerCase() === connectedAddress.toLowerCase();

  async function ensureAllowance(requiredAmount: bigint) {
    if (allowance >= requiredAmount) return;
    setStatusMessage("Step 1/2: Approving mPKR Escrow Allowance in Wallet...");
    const approveHash = await writeContractAsync({
      chainId: activeChainId,
      address: addresses.MockPKR,
      abi: MOCK_PKR_ABI,
      functionName: "approve",
      args: [addresses.AtomicPropertyEscrow, requiredAmount],
    });
    if (publicClient) {
      await publicClient.waitForTransactionReceipt({ hash: approveHash });
    }
    await refetchAllowance();
  }

  async function handleQuickTopUp(shortfallWei: bigint) {
    setBusyAction("topup");
    setErrorMessage(null);
    setStatusMessage("Simulating instant SBP Raast PKR escrow deposit...");
    try {
      const depositAmt = shortfallWei + 1_000_000n * 10n ** 18n; // +10 Lakh buffer
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.MockPKR,
        abi: MOCK_PKR_ABI,
        functionName: "simulateRaastDeposit",
        args: [depositAmt, "RAAST-DEALROOM-INSTANT-FUND"],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setStatusMessage("Raast PKR Escrow Balance Funded!");
      onRefreshData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message.slice(0, 140) : "Top-up failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePayBiyaana() {
    if (!activeDeal || !quote) return;
    setBusyAction("biyaana");
    setErrorMessage(null);
    try {
      await ensureAllowance(quote.buyerTotalOutOfPocketPKR);
      setStatusMessage("Locking 10% Biyaana & Freezing Property Title NFT on Chain...");
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.AtomicPropertyEscrow,
        abi: ATOMIC_PROPERTY_ESCROW_ABI,
        functionName: "payBiyaana",
        args: [activeDeal.dealId],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setStatusMessage(
        `Stage 1 Complete! Biyaana Locked & Title NFT #${activeDeal.tokenId.toString()} Frozen Against Double-Selling.`
      );
      onRefreshData();
      refetchQuote();
      refetchAllowance();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message.slice(0, 160) : "Biyaana lock failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleOneClickAtomicSettle() {
    if (!activeDeal || !quote) return;
    setBusyAction("atomicSettle");
    setErrorMessage(null);
    try {
      await ensureAllowance(quote.buyerStage2RequiredPKR);
      setStatusMessage(
        "Executing 1-Click Atomic Settlement (Title Deed + Net Seller PKR + FBR 236C/236K + Society Fee)..."
      );
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.AtomicPropertyEscrow,
        abi: ATOMIC_PROPERTY_ESCROW_ABI,
        functionName: "fundAndSettleAtomically",
        args: [activeDeal.dealId],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });

      const storageKey = `malkiat_settled_tx_${activeChainId}_${activeDeal.dealId.toString()}`;
      window.localStorage.setItem(storageKey, hash);
      setSettlementTxHash(hash);
      setStatusMessage(
        "Atomic Settlement Finalized in <2 Seconds! Property Title Deed & FBR Tax Splits Settled."
      );
      onRefreshData();
      refetchQuote();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message.slice(0, 160) : "Atomic settlement failed"
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleFundOnlyStage2() {
    if (!activeDeal || !quote) return;
    setBusyAction("fundOnly");
    setErrorMessage(null);
    try {
      await ensureAllowance(quote.buyerStage2RequiredPKR);
      setStatusMessage("Funding Stage 2 Balance & FBR Taxes into Escrow...");
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.AtomicPropertyEscrow,
        abi: ATOMIC_PROPERTY_ESCROW_ABI,
        functionName: "fundRemainingBalance",
        args: [activeDeal.dealId],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setStatusMessage("Stage 2 Funded! Ready to trigger final Atomic Settlement.");
      onRefreshData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message.slice(0, 160) : "Stage 2 funding failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSettleFunded() {
    if (!activeDeal) return;
    setBusyAction("settleFunded");
    setErrorMessage(null);
    try {
      setStatusMessage("Triggering Final Atomic Title & Tax Settlement...");
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.AtomicPropertyEscrow,
        abi: ATOMIC_PROPERTY_ESCROW_ABI,
        functionName: "executeAtomicSettlement",
        args: [activeDeal.dealId],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      const storageKey = `malkiat_settled_tx_${activeChainId}_${activeDeal.dealId.toString()}`;
      window.localStorage.setItem(storageKey, hash);
      setSettlementTxHash(hash);
      setStatusMessage("Atomic Settlement Finalized!");
      onRefreshData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message.slice(0, 160) : "Settlement failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCancelAction(
    fnName:
      | "cancelListing"
      | "cancelDueToEncumbrance"
      | "sellerCancelWithFullRefund"
      | "claimExpiredBiyaana"
  ) {
    if (!activeDeal) return;
    setBusyAction(fnName);
    setErrorMessage(null);
    try {
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.AtomicPropertyEscrow,
        abi: ATOMIC_PROPERTY_ESCROW_ABI,
        functionName: fnName,
        args: [activeDeal.dealId],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setStatusMessage("Deal cancellation / refund processed on-chain.");
      onRefreshData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message.slice(0, 160) : "Cancellation failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadCertificate() {
    if (!activeDeal) return;
    setBusyAction("pdf");
    try {
      const { generateTransferCertificatePDF } = await import("@/components/PDFGenerator");
      const brokerSaved = (activeDeal.pricePKR * 400n) / 10000n;
      await generateTransferCertificatePDF({
        dealId: activeDeal.dealId,
        tokenId: activeDeal.tokenId,
        propertyCode: details?.propertyCode || `PK-TITLE-${activeDeal.tokenId.toString()}`,
        societyName: details?.societyName || "Registered Pakistani Housing Authority",
        city: details?.city || "Pakistan",
        plotType: details?.plotType || "Residential Plot",
        areaDescription: details?.areaDescription || "Standard Plot",
        gisCoordinates: details?.gisCoordinates || "N/A",
        sellerAddress: activeDeal.seller,
        buyerAddress: activeDeal.buyer,
        sellerCnicHash:
          sellerCitizen?.cnicHash ||
          "0x0000000000000000000000000000000000000000000000000000000000000000",
        buyerCnicHash:
          buyerCitizen?.cnicHash ||
          "0x0000000000000000000000000000000000000000000000000000000000000000",
        sellerIsFiler: activeDeal.sellerWasFilerAtClose,
        buyerIsFiler: activeDeal.buyerWasFilerAtClose,
        grossPricePKR: activeDeal.pricePKR,
        biyaanaAmountPKR: activeDeal.biyaanaAmount,
        sellerTax236CPKR: activeDeal.sellerTax236C,
        buyerTax236KPKR: activeDeal.buyerTax236K,
        societyFeePKR: activeDeal.societyFee,
        sellerNetProceedsPKR: activeDeal.sellerNetProceeds,
        brokerSavedPKR: brokerSaved,
        settledAt: activeDeal.settledAt,
        txHash: settlementTxHash || undefined,
        chainId: activeChainId,
      });
    } finally {
      setBusyAction(null);
    }
  }

  const steps = [
    { step: 1, title: "1. P2P Listed", desc: "0% Broker Listing" },
    { step: 2, title: "2. Biyaana Locked", desc: "10% Deposit + Title Frozen" },
    { step: 3, title: "3. Taxes & Balance Funded", desc: "90% + FBR 236K + Society" },
    { step: 4, title: "4. Atomically Settled", desc: "Deed + PKR + FBR Split (<2s)" },
  ];

  const stateBadge = DEAL_STATE_LABELS[activeDeal.state] || DEAL_STATE_LABELS[0];

  const stage1Shortfall =
    activeDeal.state === 1 && pkrBalance < activeDeal.biyaanaAmount
      ? activeDeal.biyaanaAmount - pkrBalance
      : 0n;

  const stage2Required = quote?.buyerStage2RequiredPKR || 0n;
  const stage2Shortfall =
    activeDeal.state === 2 && pkrBalance < stage2Required
      ? stage2Required - pkrBalance
      : 0n;

  return (
    <div className="space-y-6">
      {/* Deal Selector Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Active Deal Room:
          </span>
          <select
            value={activeDeal.dealId.toString()}
            onChange={(e) => {
              setStatusMessage(null);
              setErrorMessage(null);
              onSelectDealId(BigInt(e.target.value));
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-900"
          >
            {deals.map((d) => {
              const p = propertiesMap.get(d.tokenId.toString());
              const st = DEAL_STATE_LABELS[d.state]?.label || "DEAL";
              return (
                <option key={d.dealId.toString()} value={d.dealId.toString()}>
                  Deal #{d.dealId.toString()} — {p?.details.propertyCode || `Token #${d.tokenId}`} (
                  {formatPakistaniUnits(d.pricePKR)}) [{st}]
                </option>
              );
            })}
          </select>
        </div>

        <span className={`text-xs font-bold px-3 py-1 rounded-full border ${stateBadge.badgeClass}`}>
          {stateBadge.label}
        </span>
      </div>

      {/* Deterministic 4-Stage Pakistani Closing Stepper */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {steps.map((s) => {
            const isCompleted =
              activeDeal.state !== 5 && activeDeal.state >= s.step;
            const isCurrent =
              activeDeal.state !== 5 &&
              ((activeDeal.state === 1 && s.step === 1) ||
                (activeDeal.state === 2 && s.step === 2) ||
                (activeDeal.state === 3 && s.step === 3) ||
                (activeDeal.state === 4 && s.step === 4));

            return (
              <div
                key={s.step}
                className={`p-3.5 rounded-lg border transition ${
                  isCompleted
                    ? "bg-emerald-50/80 border-[#064E3B]"
                    : "bg-slate-50 border-slate-200 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-xs font-bold ${
                      isCompleted ? "text-[#064E3B]" : "text-slate-500"
                    }`}
                  >
                    {s.title}
                  </span>
                  {isCompleted && <CheckCircle2 className="w-4 h-4 text-[#064E3B]" />}
                </div>
                <p className="text-[11px] text-slate-600">{s.desc}</p>
                {isCurrent && activeDeal.state < 4 && (
                  <span className="inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                    Current Stage
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Closing Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (7 cols): Property Summary & Real-Time FBR Tax Breakdown */}
        <div className="lg:col-span-7 space-y-6">
          {/* Property & Counterparty Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-[#064E3B] bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                  {details?.propertyCode || `TOKEN #${activeDeal.tokenId.toString()}`}
                </span>
                <h2 className="text-xl font-bold text-slate-900 mt-1.5">
                  {details?.societyName || "Pakistani Registered Property"}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {details?.city} • {details?.plotType} • {details?.areaDescription} • GIS:{" "}
                  <span className="font-mono">{details?.gisCoordinates}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="text-[11px] uppercase text-slate-400 font-semibold block">
                  Agreed Sale Price
                </span>
                <span className="text-xl font-bold text-slate-900">
                  {formatPakistaniUnits(activeDeal.pricePKR)}
                </span>
                <span className="text-xs font-mono text-slate-500 block">
                  PKR {formatPKR(activeDeal.pricePKR)}
                </span>
              </div>
            </div>

            {/* Seller & Buyer Identity Verification Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-700">SELLER (TRANSFEROR)</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      (activeDeal.state === 4
                        ? activeDeal.sellerWasFilerAtClose
                        : quote?.sellerIsFiler)
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {(activeDeal.state === 4
                      ? activeDeal.sellerWasFilerAtClose
                      : quote?.sellerIsFiler)
                      ? "FBR FILER (3% 236C)"
                      : "NON-FILER (6% 236C)"}
                  </span>
                </div>
                <div className="font-mono text-slate-900 font-semibold">
                  {shortenAddress(activeDeal.seller, 6)} {isSeller && "(You)"}
                </div>
                <div className="font-mono text-[11px] text-slate-500 mt-1">
                  CNIC Hash: {shortenHash(sellerCitizen?.cnicHash)}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-700">BUYER (TRANSFEREE)</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      (activeDeal.state === 4
                        ? activeDeal.buyerWasFilerAtClose
                        : quote?.buyerIsFiler)
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {(activeDeal.state === 4
                      ? activeDeal.buyerWasFilerAtClose
                      : quote?.buyerIsFiler)
                      ? "FBR FILER (3% 236K)"
                      : "NON-FILER (10.5% 236K)"}
                  </span>
                </div>
                <div className="font-mono text-slate-900 font-semibold">
                  {activeDeal.buyer !== ZERO_ADDRESS
                    ? `${shortenAddress(activeDeal.buyer, 6)}${isDealBuyer ? " (You)" : ""}`
                    : connectedAddress
                    ? `${shortenAddress(connectedAddress, 6)} (Prospective Quote)`
                    : "Open for Any Verified Citizen"}
                </div>
                <div className="font-mono text-[11px] text-slate-500 mt-1">
                  CNIC Hash: {shortenHash(buyerCitizen?.cnicHash)}
                </div>
              </div>
            </div>
          </div>

          {/* Real-Time FBR Tax & Escrow Split Ledger */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Deterministic FBR Section 236C / 236K &amp; Escrow Settlement Ledger
                </h3>
                <p className="text-xs text-slate-500">
                  Live on-chain calculation from <code className="font-mono">AtomicPropertyEscrow.sol</code>. Toggle Filer/Non-Filer in Authority Sandbox to test dynamic tax tiers.
                </p>
              </div>
            </div>

            {quote ? (
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2.5 flex justify-between items-center">
                  <span className="text-slate-600">Gross Agreed Sale Consideration</span>
                  <span className="font-mono font-bold text-slate-900">
                    PKR {formatPKR(quote.grossPricePKR)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center">
                  <span className="text-slate-600">
                    Stage 1 Earnest Money ({(activeDeal.biyaanaBps / 100).toFixed(0)}% Biyaana)
                  </span>
                  <span className="font-mono font-semibold text-amber-800">
                    PKR {formatPKR(quote.biyaanaAmountPKR)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center">
                  <span className="text-slate-600">Stage 2 Remaining Property Principal (90%)</span>
                  <span className="font-mono font-semibold text-slate-800">
                    PKR {formatPKR(quote.remainingPrincipalPKR)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center bg-slate-50/70 px-2 rounded">
                  <span className="text-slate-700 font-medium">
                    + Buyer FBR Advance Tax Sec. 236K (
                    {quote.buyerIsFiler ? "3.0% Filer" : "10.5% Non-Filer"} → FBR Treasury)
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    PKR{" "}
                    {formatPKR(
                      activeDeal.state === 4
                        ? activeDeal.buyerTax236K
                        : quote.buyerTax236KPKR
                    )}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center px-2">
                  <span className="text-slate-700 font-medium">
                    + {details?.societyName || "Housing Society"} Transfer / NOC Fee (
                    {details ? (details.societyTransferFeeBps / 100).toFixed(2) : "0.50"}%)
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    PKR{" "}
                    {formatPKR(
                      activeDeal.state === 4
                        ? activeDeal.societyFee
                        : quote.societyTransferFeePKR
                    )}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center bg-emerald-50/60 px-2.5 rounded font-bold">
                  <span className="text-[#064E3B]">
                    Stage 2 Required Buyer Deposit (90% Principal + 236K + Society Fee)
                  </span>
                  <span className="font-mono text-[#064E3B] text-sm">
                    PKR {formatPKR(quote.buyerStage2RequiredPKR)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center pt-3">
                  <span className="text-slate-600">
                    Less: Seller FBR Advance Tax Sec. 236C (
                    {quote.sellerIsFiler ? "3.0% Filer" : "6.0% Non-Filer"} Withheld → FBR)
                  </span>
                  <span className="font-mono font-semibold text-rose-700">
                    - PKR{" "}
                    {formatPKR(
                      activeDeal.state === 4
                        ? activeDeal.sellerTax236C
                        : quote.sellerTax236CPKR
                    )}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center">
                  <span className="font-bold text-slate-800">
                    Net Proceeds Released Atomically to Seller
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    PKR{" "}
                    {formatPKR(
                      activeDeal.state === 4
                        ? activeDeal.sellerNetProceeds
                        : quote.sellerNetProceedsPKR
                    )}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between items-center text-[#064E3B]">
                  <span className="font-semibold">
                    Traditional 4% Property Broker Commission Eliminated
                  </span>
                  <span className="font-mono font-bold">
                    PKR {formatPKR(quote.brokerCommissionSavedPKR)} SAVED
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Loading on-chain tax quote...</p>
            )}
          </div>
        </div>

        {/* Right Column (5 cols): Interactive Execution Console & QR Certificate */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B]">
                Execution Console
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                {activeDeal.state === 1 && "Stage 1: Pay 10% Biyaana & Lock Title"}
                {activeDeal.state === 2 && "Stage 2: 1-Click Atomic Settlement"}
                {activeDeal.state === 3 && "Stage 2B: Execute Final Atomic Transfer"}
                {activeDeal.state === 4 && "Closing Settled & Title Transferred"}
                {activeDeal.state === 5 && "Deal Cancelled / Refunded"}
              </h3>
            </div>

            {/* Court Stay Emergency Warning */}
            {details?.isEncumbered && activeDeal.state !== 4 && activeDeal.state !== 5 && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 space-y-3">
                <div className="flex items-start gap-2 text-xs text-rose-900">
                  <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
                  <div>
                    <span className="font-bold block">
                      SETTLEMENT BLOCKED BY JUDICIAL STAY ORDER
                    </span>
                    <span className="mt-0.5 block">{details.encumbranceReason}</span>
                  </div>
                </div>
                {(isDealBuyer || isSeller) &&
                  (activeDeal.state === 2 || activeDeal.state === 3) && (
                    <button
                      onClick={() => handleCancelAction("cancelDueToEncumbrance")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 px-4 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition"
                    >
                      Cancel Frozen Deal &amp; Claim 100% Buyer mPKR Refund
                    </button>
                  )}
              </div>
            )}

            {/* Unverified Citizen Prompt */}
            {connectedAddress && !citizen?.isVerified && activeDeal.state < 4 && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5 text-xs text-amber-950">
                <div className="flex items-center gap-2 font-bold">
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                  NADRA Citizen Verification Required
                </div>
                <p>
                  Only NADRA-verified Pakistani citizens (or Overseas NICOP holders) can lock
                  Biyaana or receive a Property Title NFT.
                </p>
                <button
                  onClick={onGoToAuthority}
                  className="bg-amber-800 text-white font-semibold px-3.5 py-2 rounded-lg hover:bg-amber-900 transition"
                >
                  Verify CNIC in Authority Sandbox →
                </button>
              </div>
            )}

            {/* STAGE 1 CONTROLS (LISTED) */}
            {activeDeal.state === 1 && !details?.isEncumbered && (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Required 10% Biyaana:</span>
                    <span className="font-mono font-bold text-slate-900">
                      PKR {formatPKR(activeDeal.biyaanaAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Your Escrowed mPKR Balance:</span>
                    <span className="font-mono font-semibold text-slate-800">
                      PKR {formatPKR(pkrBalance)}
                    </span>
                  </div>
                </div>

                {isSeller ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                      <strong>You are the Seller of this listing.</strong> Switch to a second
                      account in MetaMask / Core Wallet to act as the Buyer, or buy one of the
                      pre-seeded Marketplace plots!
                    </div>
                    <button
                      onClick={() => handleCancelAction("cancelListing")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <XCircle className="w-4 h-4" /> Unlist Property
                    </button>
                  </div>
                ) : (
                  <>
                    {stage1Shortfall > 0n && connectedAddress && (
                      <button
                        onClick={() => handleQuickTopUp(stage1Shortfall)}
                        disabled={!!busyAction}
                        className="w-full py-2.5 px-4 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-[#064E3B] border border-emerald-300 text-xs font-bold flex items-center justify-center gap-2 transition"
                      >
                        <Landmark className="w-4 h-4" />
                        1-Click Simulate Raast Deposit (+{formatPakistaniUnits(stage1Shortfall)})
                      </button>
                    )}

                    {!connectedAddress ? (
                      <button
                        type="button"
                        onClick={onOpenConnectModal}
                        className="w-full py-3 px-4 rounded-xl bg-[#064E3B] hover:bg-emerald-800 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        Connect Wallet to Pay 10% Biyaana &amp; Buy Plot
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePayBiyaana}
                        disabled={
                          !citizen?.isVerified ||
                          stage1Shortfall > 0n ||
                          !!busyAction
                        }
                        className="w-full py-3 px-4 rounded-xl bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        {busyAction === "biyaana" ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Locking Biyaana on Chain...
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4" />
                            Pay 10% Biyaana &amp; Freeze Property Title NFT
                          </>
                        )}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* STAGE 2 CONTROLS (BIYAANA_LOCKED) */}
            {activeDeal.state === 2 && !details?.isEncumbered && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-700" />
                    Title NFT #{activeDeal.tokenId.toString()} Locked in Escrow
                  </div>
                  <p>
                    Double-selling is prevented on-chain. Closing Deadline:{" "}
                    <strong>{formatTimestamp(activeDeal.settlementDeadline)}</strong>
                  </p>
                </div>

                {isDealBuyer ? (
                  <>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Stage 2 Total (90% + 236K + Fee):</span>
                        <span className="font-mono font-bold text-[#064E3B]">
                          PKR {formatPKR(stage2Required)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Your Escrowed mPKR Balance:</span>
                        <span className="font-mono font-semibold text-slate-800">
                          PKR {formatPKR(pkrBalance)}
                        </span>
                      </div>
                    </div>

                    {stage2Shortfall > 0n && (
                      <button
                        onClick={() => handleQuickTopUp(stage2Shortfall)}
                        disabled={!!busyAction}
                        className="w-full py-2.5 px-4 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-[#064E3B] border border-emerald-300 text-xs font-bold flex items-center justify-center gap-2 transition"
                      >
                        <Landmark className="w-4 h-4" />
                        Simulate Raast Deposit for Stage 2 (+
                        {formatPakistaniUnits(stage2Shortfall)})
                      </button>
                    )}

                    <button
                      onClick={handleOneClickAtomicSettle}
                      disabled={stage2Shortfall > 0n || !!busyAction}
                      className="w-full py-3.5 px-4 rounded-xl bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition"
                    >
                      {busyAction === "atomicSettle" ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Settling Atomically on
                          Avalanche...
                        </>
                      ) : (
                        <>
                          <Zap className="w-4 h-4" />
                          1-Click Atomic Settlement (Title + PKR + FBR Split)
                        </>
                      )}
                    </button>

                    <button
                      onClick={handleFundOnlyStage2}
                      disabled={stage2Shortfall > 0n || !!busyAction}
                      className="w-full py-2 px-3 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition"
                    >
                      Or Step-by-Step: Deposit Stage 2 Funds First (Inspect FUNDED State)
                    </button>
                  </>
                ) : isSeller ? (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Awaiting Buyer (<code className="font-mono">{shortenAddress(activeDeal.buyer)}</code>)
                      to execute Stage 2 Atomic Settlement.
                    </p>
                    <button
                      onClick={() => handleCancelAction("sellerCancelWithFullRefund")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                    >
                      Amicable Cancel &amp; Refund Buyer 100% Biyaana
                    </button>
                    <button
                      onClick={() => handleCancelAction("claimExpiredBiyaana")}
                      disabled={!!busyAction}
                      className="w-full py-2 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-50 text-xs font-semibold"
                    >
                      Claim Forfeited Biyaana (Only After Deadline Expiry)
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    This property is locked exclusively for Buyer{" "}
                    <code className="font-mono font-semibold">
                      {shortenAddress(activeDeal.buyer)}
                    </code>
                    .
                  </p>
                )}
              </div>
            )}

            {/* STAGE 2B (FUNDED -> SETTLED) */}
            {activeDeal.state === 3 && !details?.isEncumbered && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-950">
                  100% of Property Price, FBR 236K Tax, and Society Fee are verified in Escrow.
                  Either Buyer or Seller may trigger final atomic settlement.
                </div>
                {(isDealBuyer || isSeller) && (
                  <button
                    onClick={handleSettleFunded}
                    disabled={!!busyAction}
                    className="w-full py-3 rounded-xl bg-[#064E3B] hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-2"
                  >
                    {busyAction === "settleFunded" ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Finalizing Transfer...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" /> Execute Atomic Settlement Now
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* STAGE 4: SETTLED — QR-VERIFIED DIGITAL DEED DOWNLOAD */}
            {activeDeal.state === 4 && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border-2 border-[#064E3B] space-y-2">
                  <div className="flex items-center gap-2 text-[#064E3B] font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    Title &amp; FBR Tax Splits Settled Atomically
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Ownership of <strong>{details?.propertyCode}</strong> is now registered on-chain
                    to <code className="font-mono font-bold">{shortenAddress(activeDeal.buyer)}</code>
                    . FBR Sections 236C &amp; 236K were remitted in the exact same transaction.
                  </p>
                  <div className="text-[11px] text-slate-500 pt-1">
                    Settled At: {formatTimestamp(activeDeal.settledAt)}
                  </div>
                  {settlementTxHash && (
                    <a
                      href={`${SNOWTRACE_TX_BASE}/${settlementTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] hover:underline pt-1"
                    >
                      Verify Live Tx on Snowtrace ({settlementTxHash.slice(0, 12)}...)
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <button
                  onClick={handleDownloadCertificate}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#064E3B] hover:bg-emerald-800 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition"
                >
                  <Download className="w-4 h-4" />
                  Download QR-Verified Transfer Certificate (PDF)
                </button>
              </div>
            )}

            {/* Status / Error Feedback */}
            {statusMessage && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#064E3B] shrink-0 mt-0.5" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 break-words">
                <strong>Transaction Notice:</strong> {errorMessage}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
