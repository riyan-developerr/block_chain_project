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
  ShieldCheck,
  FileText,
  Copy,
  Check,
  ArrowRight,
  Building2,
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
  const [txPhaseLabel, setTxPhaseLabel] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [settlementTxHash, setSettlementTxHash] = useState<string>("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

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

  function copyToClipboard(label: string, value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    }
  }

  if (!activeDeal) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-institutional">
        <Scale className="w-10 h-10 text-navy-600 mx-auto mb-3" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">No Active or Historical Deals Yet</h2>
        <p className="text-sm text-slate-600 mt-1">
          Select a listed property from the Marketplace or list your own title deed in My Deeds.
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
    setTxPhaseLabel("Sub-Step 1 of 2: Authorizing ERC-20 mPKR Escrow Allowance...");
    setStatusMessage("Step 1/2: Approving mPKR Escrow Allowance in Signer Wallet...");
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
    setTxPhaseLabel("Minting SBP Raast Escrowed PKR Liquidity...");
    setStatusMessage("Simulating instant SBP Raast PKR escrow deposit...");
    try {
      const depositAmt = shortfallWei + 1_000_000n * 10n ** 18n;
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.MockPKR,
        abi: MOCK_PKR_ABI,
        functionName: "simulateRaastDeposit",
        args: [depositAmt, "RAAST-DEALROOM-INSTANT-FUND"],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setStatusMessage("Raast PKR Escrow Balance Funded! You may now execute the closing stage.");
      onRefreshData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message.slice(0, 140) : "Top-up failed");
    } finally {
      setBusyAction(null);
      setTxPhaseLabel(null);
    }
  }

  async function handlePayBiyaana() {
    if (!activeDeal || !quote) return;
    setBusyAction("biyaana");
    setErrorMessage(null);
    try {
      await ensureAllowance(quote.buyerTotalOutOfPocketPKR);
      setTxPhaseLabel("Sub-Step 2 of 2: Locking 10% Biyaana & Freezing Title Deed NFT...");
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
      setTxPhaseLabel(null);
    }
  }

  async function handleOneClickAtomicSettle() {
    if (!activeDeal || !quote) return;
    setBusyAction("atomicSettle");
    setErrorMessage(null);
    try {
      await ensureAllowance(quote.buyerStage2RequiredPKR);
      setTxPhaseLabel("Sub-Step 2 of 2: Executing 4-Way Atomic Settlement on Avalanche...");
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
      setTxPhaseLabel(null);
    }
  }

  async function handleFundOnlyStage2() {
    if (!activeDeal || !quote) return;
    setBusyAction("fundOnly");
    setErrorMessage(null);
    try {
      await ensureAllowance(quote.buyerStage2RequiredPKR);
      setTxPhaseLabel("Sub-Step 2 of 2: Depositing Stage 2 Principal & Taxes into Escrow...");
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
      setTxPhaseLabel(null);
    }
  }

  async function handleSettleFunded() {
    if (!activeDeal) return;
    setBusyAction("settleFunded");
    setErrorMessage(null);
    try {
      setTxPhaseLabel("Executing Final Atomic Settlement...");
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
      setTxPhaseLabel(null);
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
        buyerAddress:
          activeDeal.buyer !== ZERO_ADDRESS
            ? activeDeal.buyer
            : connectedAddress || ZERO_ADDRESS,
        sellerCnicHash:
          sellerCitizen?.cnicHash ||
          "0x0000000000000000000000000000000000000000000000000000000000000000",
        buyerCnicHash:
          buyerCitizen?.cnicHash ||
          "0x0000000000000000000000000000000000000000000000000000000000000000",
        sellerIsFiler:
          activeDeal.state === 4
            ? activeDeal.sellerWasFilerAtClose
            : Boolean(quote?.sellerIsFiler),
        buyerIsFiler:
          activeDeal.state === 4
            ? activeDeal.buyerWasFilerAtClose
            : Boolean(quote?.buyerIsFiler),
        grossPricePKR: activeDeal.pricePKR,
        biyaanaAmountPKR: activeDeal.biyaanaAmount,
        sellerTax236CPKR:
          activeDeal.state === 4 ? activeDeal.sellerTax236C : quote?.sellerTax236CPKR || 0n,
        buyerTax236KPKR:
          activeDeal.state === 4 ? activeDeal.buyerTax236K : quote?.buyerTax236KPKR || 0n,
        societyFeePKR:
          activeDeal.state === 4 ? activeDeal.societyFee : quote?.societyTransferFeePKR || 0n,
        sellerNetProceedsPKR:
          activeDeal.state === 4
            ? activeDeal.sellerNetProceeds
            : quote?.sellerNetProceedsPKR || 0n,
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
    {
      step: 1,
      code: "STAGE 01",
      title: "P2P Deed Listed",
      desc: "0% Broker • Seller Terms Signed",
    },
    {
      step: 2,
      code: "STAGE 02",
      title: "10% Biyaana & Title Freeze",
      desc: "Earnest Escrowed • NFT Locked",
    },
    {
      step: 3,
      code: "STAGE 03",
      title: "90% Balance & FBR Taxes",
      desc: "Principal + Sec. 236K + NOC Fee",
    },
    {
      step: 4,
      code: "STAGE 04",
      title: "Atomically Settled (<2s)",
      desc: "4-Leg Split & Digital Deed Issued",
    },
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

  const activeRequiredPKR =
    activeDeal.state === 1
      ? activeDeal.biyaanaAmount
      : activeDeal.state === 2
      ? stage2Required
      : 0n;

  const activeShortfall =
    activeDeal.state === 1 ? stage1Shortfall : activeDeal.state === 2 ? stage2Shortfall : 0n;

  const progressPercentage =
    activeDeal.state === 1
      ? 25
      : activeDeal.state === 2
      ? 50
      : activeDeal.state === 3
      ? 75
      : activeDeal.state === 4
      ? 100
      : 0;

  const sellerFilerEffective =
    activeDeal.state === 4 ? activeDeal.sellerWasFilerAtClose : Boolean(quote?.sellerIsFiler);
  const buyerFilerEffective =
    activeDeal.state === 4 ? activeDeal.buyerWasFilerAtClose : Boolean(quote?.buyerIsFiler);

  const effectiveSeller236C =
    activeDeal.state === 4 ? activeDeal.sellerTax236C : quote?.sellerTax236CPKR || 0n;
  const effectiveBuyer236K =
    activeDeal.state === 4 ? activeDeal.buyerTax236K : quote?.buyerTax236KPKR || 0n;
  const effectiveSocietyFee =
    activeDeal.state === 4 ? activeDeal.societyFee : quote?.societyTransferFeePKR || 0n;
  const effectiveSellerNet =
    activeDeal.state === 4 ? activeDeal.sellerNetProceeds : quote?.sellerNetProceedsPKR || 0n;
  const effectiveBrokerSaved = (activeDeal.pricePKR * 400n) / 10000n;

  return (
    <div className="space-y-6">
      {/* Top Deal Selector & Counterparty Role Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-institutional flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="deal-room-selector"
            className="text-xs font-bold uppercase tracking-wider text-navy-900"
          >
            Active Escrow Deal Room:
          </label>
          <select
            id="deal-room-selector"
            value={activeDeal.dealId.toString()}
            onChange={(e) => {
              setStatusMessage(null);
              setErrorMessage(null);
              onSelectDealId(BigInt(e.target.value));
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm font-bold text-slate-900 focus:bg-white"
          >
            {deals.map((d) => {
              const p = propertiesMap.get(d.tokenId.toString());
              const st = DEAL_STATE_LABELS[d.state]?.shortLabel || "DEAL";
              return (
                <option key={d.dealId.toString()} value={d.dealId.toString()}>
                  Deal #{d.dealId.toString()} — {p?.details.propertyCode || `Token #${d.tokenId}`} (
                  {formatPakistaniUnits(d.pricePKR)}) [{st}]
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {connectedAddress && (
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
              Role:{" "}
              <strong>
                {isSeller
                  ? "Registered Seller"
                  : isDealBuyer
                  ? "Locked Escrow Buyer"
                  : "Prospective Transferee"}
              </strong>
            </span>
          )}
          <span
            className={`text-xs font-bold px-3.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${stateBadge.badgeClass}`}
          >
            <span className={`w-2 h-2 rounded-full ${stateBadge.dotClass}`} />
            {stateBadge.label}
          </span>
        </div>
      </div>

      {/* Deterministic 4-Stage Pakistani Closing Pipeline */}
      <section
        aria-label="Deterministic 4-Stage Closing Progress"
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-institutional space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-navy-700">
              Multi-Step Blockchain State Machine
            </span>
            <h2 className="text-base font-bold text-slate-900">
              Deterministic 2-Stage Pakistani Real Estate Closing Pipeline
            </h2>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
            Completion: {progressPercentage}%
          </span>
        </div>

        {/* Continuous Progress Bar */}
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
          <div
            className={`h-full transition-all duration-500 ${
              activeDeal.state === 4 ? "bg-emerald-600" : "bg-navy-700"
            }`}
            style={{ width: `${progressPercentage}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {steps.map((s) => {
            const isCompleted = activeDeal.state !== 5 && activeDeal.state >= s.step;
            const isNextAction =
              activeDeal.state !== 5 &&
              ((activeDeal.state === 1 && s.step === 2) ||
                (activeDeal.state === 2 && s.step === 3) ||
                (activeDeal.state === 3 && s.step === 4));

            return (
              <div
                key={s.step}
                className={`p-4 rounded-xl border transition relative ${
                  isCompleted
                    ? s.step === 4
                      ? "bg-emerald-50/90 border-emerald-600 shadow-xs"
                      : "bg-navy-50/70 border-navy-600"
                    : isNextAction
                    ? "bg-white border-2 border-emerald-600 shadow-xs"
                    : "bg-slate-50/70 border-slate-200 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                      isCompleted
                        ? s.step === 4
                          ? "bg-emerald-700 text-white"
                          : "bg-navy-800 text-white"
                        : isNextAction
                        ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {s.code}
                  </span>
                  {isCompleted ? (
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        s.step === 4 ? "text-emerald-700" : "text-navy-700"
                      }`}
                      aria-hidden="true"
                    />
                  ) : isNextAction ? (
                    <span className="text-[10px] font-bold text-emerald-800 uppercase">
                      Active Step →
                    </span>
                  ) : null}
                </div>
                <div className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5">
                  {s.title}
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Two-Column Closing Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (7 cols): Property Particulars, 4-Way Atomic Split & FBR Tax Ledger */}
        <div className="lg:col-span-7 space-y-6">
          {/* Property & Counterparty Identity Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-institutional space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-navy-900 bg-navy-50 px-2.5 py-1 rounded border border-navy-200">
                    {details?.propertyCode || `TOKEN #${activeDeal.tokenId.toString()}`}
                  </span>
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                    Restricted Title NFT #{activeDeal.tokenId.toString()}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-2">
                  {details?.societyName || "Pakistani Registered Property"}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {details?.city} • {details?.plotType} • {details?.areaDescription} • GIS:{" "}
                  <span className="font-mono font-semibold">{details?.gisCoordinates}</span>
                </p>
              </div>
              <div className="text-left sm:text-right bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                  Agreed Gross Sale Price
                </span>
                <span className="text-xl font-bold text-navy-900 tabular-nums">
                  {formatPakistaniUnits(activeDeal.pricePKR)}
                </span>
                <span className="text-xs font-mono text-slate-600 block tabular-nums">
                  PKR {formatPKR(activeDeal.pricePKR)}
                </span>
              </div>
            </div>

            {/* Counterparty NADRA KYC & FBR ATL Verification Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-navy-900 uppercase tracking-wider text-[11px]">
                    Transferor (Seller)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      sellerFilerEffective
                        ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                        : "bg-amber-50 text-amber-900 border-amber-300"
                    }`}
                  >
                    {sellerFilerEffective ? "FBR FILER (3% 236C)" : "NON-FILER (6% 236C)"}
                  </span>
                </div>
                <div className="font-mono text-slate-900 font-bold flex items-center justify-between">
                  <span>
                    {shortenAddress(activeDeal.seller, 6)} {isSeller && "(You)"}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard("sellerAddr", activeDeal.seller)}
                    className="text-navy-600 hover:text-navy-800 inline-flex items-center gap-1 text-[11px] font-sans font-semibold cursor-pointer"
                  >
                    {copiedField === "sellerAddr" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="font-mono text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                  NADRA CNIC Hash: {shortenHash(sellerCitizen?.cnicHash, 10)}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-navy-900 uppercase tracking-wider text-[11px]">
                    Transferee (Buyer)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      buyerFilerEffective
                        ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                        : "bg-amber-50 text-amber-900 border-amber-300"
                    }`}
                  >
                    {buyerFilerEffective ? "FBR FILER (3% 236K)" : "NON-FILER (10.5% 236K)"}
                  </span>
                </div>
                <div className="font-mono text-slate-900 font-bold flex items-center justify-between">
                  <span>
                    {activeDeal.buyer !== ZERO_ADDRESS
                      ? `${shortenAddress(activeDeal.buyer, 6)}${isDealBuyer ? " (You)" : ""}`
                      : connectedAddress
                      ? `${shortenAddress(connectedAddress, 6)} (Prospective)`
                      : "Open for Any Verified Citizen"}
                  </span>
                  {effectiveBuyerAddr !== ZERO_ADDRESS && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard("buyerAddr", effectiveBuyerAddr)}
                      className="text-navy-600 hover:text-navy-800 inline-flex items-center gap-1 text-[11px] font-sans font-semibold cursor-pointer"
                    >
                      {copiedField === "buyerAddr" ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  )}
                </div>
                <div className="font-mono text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                  NADRA CNIC Hash: {shortenHash(buyerCitizen?.cnicHash, 10)}
                </div>
              </div>
            </div>

            {/* Visual 4-Leg Atomic Settlement Architecture Strip */}
            <div className="p-4 rounded-xl bg-navy-950 text-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  4-Leg Simultaneous Atomic Settlement Architecture
                </span>
                <span className="text-[11px] text-slate-300 font-mono">
                  AtomicPropertyEscrow.sol
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-navy-900 border border-navy-700">
                  <span className="text-[10px] uppercase text-emerald-300 font-bold block">
                    Leg 1 • Title Deed NFT
                  </span>
                  <span className="font-bold text-white block mt-0.5">
                    Deed #{activeDeal.tokenId.toString()} → Buyer
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-navy-900 border border-navy-700">
                  <span className="text-[10px] uppercase text-emerald-300 font-bold block">
                    Leg 2 • Net Seller Proceeds
                  </span>
                  <span className="font-bold text-white block mt-0.5 tabular-nums">
                    {formatPakistaniUnits(effectiveSellerNet)}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-navy-900 border border-navy-700">
                  <span className="text-[10px] uppercase text-emerald-300 font-bold block">
                    Leg 3 • FBR 236C + 236K
                  </span>
                  <span className="font-bold text-white block mt-0.5 tabular-nums">
                    {formatPakistaniUnits(effectiveSeller236C + effectiveBuyer236K)}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-navy-900 border border-navy-700">
                  <span className="text-[10px] uppercase text-emerald-300 font-bold block">
                    Leg 4 • Society NOC Fee
                  </span>
                  <span className="font-bold text-white block mt-0.5 tabular-nums">
                    {formatPakistaniUnits(effectiveSocietyFee)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Deterministic FBR Section 236C / 236K & Escrow Settlement Ledger */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-institutional">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-navy-700">
                  Statutory Tax &amp; Escrow Accounting
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Deterministic FBR Section 236C / 236K &amp; Escrow Settlement Ledger
                </h3>
                <p className="text-xs text-slate-500">
                  Live on-chain computation from{" "}
                  <code className="font-mono">AtomicPropertyEscrow.sol</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToAuthority}
                className="text-xs font-semibold text-navy-700 bg-navy-50 hover:bg-navy-100 border border-navy-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                Simulate Filer / Non-Filer Shift →
              </button>
            </div>

            {quote ? (
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-3 flex justify-between items-center">
                  <span className="text-slate-700 font-medium">
                    Gross Agreed Property Sale Consideration
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    PKR {formatPKR(quote.grossPricePKR)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center">
                  <span className="text-slate-700">
                    Stage 1 Earnest Deposit ({(activeDeal.biyaanaBps / 100).toFixed(0)}%{" "}
                    <em>Biyaana</em> — Locks Title Deed NFT)
                  </span>
                  <span className="font-mono font-bold text-amber-800 tabular-nums">
                    PKR {formatPKR(quote.biyaanaAmountPKR)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center">
                  <span className="text-slate-700">
                    Stage 2 Remaining Property Principal (90%)
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    PKR {formatPKR(quote.remainingPrincipalPKR)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center bg-navy-50/50 px-3 rounded-lg">
                  <span className="text-navy-950 font-semibold">
                    + Buyer FBR Advance Tax Sec. 236K (
                    {buyerFilerEffective ? "3.00% ATL Filer" : "10.50% Non-Filer"} → FBR Treasury)
                  </span>
                  <span className="font-mono font-bold text-navy-950 tabular-nums">
                    PKR {formatPKR(effectiveBuyer236K)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center px-3">
                  <span className="text-slate-700 font-medium">
                    + {details?.societyName || "Housing Authority"} Transfer &amp; NOC Fee (
                    {details ? (details.societyTransferFeeBps / 100).toFixed(2) : "0.50"}%)
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    PKR {formatPKR(effectiveSocietyFee)}
                  </span>
                </div>
                <div className="py-3.5 flex justify-between items-center bg-navy-900 text-white px-3.5 rounded-xl font-bold my-1">
                  <span>
                    Stage 2 Total Required Buyer Remittance (90% Principal + 236K + NOC)
                  </span>
                  <span className="font-mono text-emerald-300 text-sm tabular-nums">
                    PKR {formatPKR(quote.buyerStage2RequiredPKR)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center pt-3">
                  <span className="text-slate-700">
                    Less: Seller FBR Advance Tax Sec. 236C (
                    {sellerFilerEffective ? "3.00% ATL Filer" : "6.00% Non-Filer"} Withheld → FBR)
                  </span>
                  <span className="font-mono font-bold text-rose-700 tabular-nums">
                    - PKR {formatPKR(effectiveSeller236C)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center bg-slate-50 px-3 rounded-lg">
                  <span className="font-bold text-slate-900">
                    Net Sale Proceeds Released Atomically to Seller
                  </span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    PKR {formatPKR(effectiveSellerNet)}
                  </span>
                </div>
                <div className="py-3 flex justify-between items-center bg-emerald-50/80 px-3 rounded-lg text-emerald-900 mt-1">
                  <span className="font-bold">
                    Traditional 4.00% Property Broker Commission Eliminated
                  </span>
                  <span className="font-mono font-bold text-emerald-800 tabular-nums">
                    PKR {formatPKR(quote.brokerCommissionSavedPKR)} SAVED
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4">
                Computing deterministic on-chain FBR tax quote...
              </p>
            )}
          </div>
        </div>

        {/* Right Column (5 cols): Pre-Flight Compliance Checklist & Interactive Execution Console */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-institutional space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-navy-700 bg-navy-50 px-2.5 py-0.5 rounded border border-navy-200">
                  Institutional Execution Console
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  Chain ID: {activeChainId}
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-2">
                {activeDeal.state === 1 && "Stage 1: Pay 10% Biyaana & Freeze Title Deed"}
                {activeDeal.state === 2 && "Stage 2: 1-Click Atomic 4-Leg Settlement"}
                {activeDeal.state === 3 && "Stage 2B: Trigger Final Atomic Settlement"}
                {activeDeal.state === 4 && "Closing Finalized & Digital Title Issued"}
                {activeDeal.state === 5 && "Escrow Cancelled / Funds Refunded"}
              </h3>
            </div>

            {/* Pre-Flight Compliance & Security Gate Checklist */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-navy-900">
                  Pre-Flight Regulatory &amp; Security Gates
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Auto-verified on-chain
                </span>
              </div>

              <ul className="space-y-2 text-xs">
                {/* Gate 1: Judicial Encumbrance */}
                <li className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    {details?.isEncumbered ? (
                      <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    1. High Court Stay / Lien Check
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      details?.isEncumbered
                        ? "bg-rose-100 text-rose-900"
                        : "bg-emerald-100 text-emerald-900"
                    }`}
                  >
                    {details?.isEncumbered ? "STAY ACTIVE" : "TITLE CLEAR"}
                  </span>
                </li>

                {/* Gate 2: NADRA KYC */}
                <li className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    {citizen?.isVerified ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    2. NADRA CNIC Keccak256 KYC
                  </span>
                  {citizen?.isVerified ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                      VERIFIED
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToAuthority}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Verify Now →
                    </button>
                  )}
                </li>

                {/* Gate 3: FBR ATL Tier */}
                <li className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    3. FBR Sec. 236C &amp; 236K Oracle
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-navy-100 text-navy-900">
                    {buyerFilerEffective ? "3% FILER TIER" : "10.5% NON-FILER"}
                  </span>
                </li>

                {/* Gate 4: SBP Raast Liquidity */}
                {activeDeal.state < 3 && (
                  <li className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      {activeShortfall === 0n && connectedAddress ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Landmark className="w-4 h-4 text-navy-700 shrink-0" />
                      )}
                      4. Raast Escrow Liquidity
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        activeShortfall === 0n && connectedAddress
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {activeShortfall === 0n && connectedAddress
                        ? "FUNDED"
                        : `REQ: ${formatPakistaniUnits(activeRequiredPKR)}`}
                    </span>
                  </li>
                )}
              </ul>
            </div>

            {/* Judicial Court Stay Emergency Alert */}
            {details?.isEncumbered && activeDeal.state !== 4 && activeDeal.state !== 5 && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 space-y-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-rose-950">
                  <AlertOctagon className="w-5 h-5 text-rose-700 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="font-bold block">
                      SETTLEMENT FROZEN BY JUDICIAL HIGH COURT STAY ORDER
                    </span>
                    <span className="mt-0.5 block">{details.encumbranceReason}</span>
                  </div>
                </div>
                {(isDealBuyer || isSeller) &&
                  (activeDeal.state === 2 || activeDeal.state === 3) && (
                    <button
                      type="button"
                      onClick={() => handleCancelAction("cancelDueToEncumbrance")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition cursor-pointer"
                    >
                      Cancel Frozen Deal &amp; Claim 100% Buyer mPKR Refund
                    </button>
                  )}
              </div>
            )}

            {/* Unverified Citizen Prompt */}
            {connectedAddress && !citizen?.isVerified && activeDeal.state < 4 && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5 text-xs text-amber-950"
              >
                <div className="flex items-center gap-2 font-bold">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>NADRA Citizen Identity Verification Required</span>
                </div>
                <p className="leading-relaxed">
                  Only NADRA-verified Pakistani citizens (or Overseas NICOP holders) can lock
                  Biyaana or receive a Restricted Property Title Deed.
                </p>
                <button
                  type="button"
                  onClick={onGoToAuthority}
                  className="bg-amber-800 text-white font-bold px-3.5 py-2 rounded-lg hover:bg-amber-900 transition cursor-pointer"
                >
                  Verify CNIC in Authority Sandbox →
                </button>
              </div>
            )}

            {/* STAGE 1 CONTROLS (LISTED) */}
            {activeDeal.state === 1 && !details?.isEncumbered && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-navy-50/50 border border-navy-200 text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 font-medium">
                      Required Stage 1 Biyaana (10%):
                    </span>
                    <span className="font-mono font-bold text-navy-950 tabular-nums">
                      PKR {formatPKR(activeDeal.biyaanaAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 font-medium">
                      Your Available Raast mPKR:
                    </span>
                    <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                      PKR {formatPKR(pkrBalance)}
                    </span>
                  </div>
                </div>

                {isSeller ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-navy-50 border border-navy-200 text-xs text-navy-950 leading-relaxed">
                      <strong>You are the Seller of this listing.</strong> Switch to a Buyer
                      wallet (e.g. Instant Demo Buyer Wallet) to lock Stage 1 Biyaana, or purchase
                      one of the pre-seeded Marketplace properties.
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelAction("cancelListing")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Unlist Property from Marketplace</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {stage1Shortfall > 0n && connectedAddress && (
                      <button
                        type="button"
                        onClick={() => handleQuickTopUp(stage1Shortfall)}
                        disabled={!!busyAction}
                        className="w-full py-3 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-2 border-emerald-400 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Landmark className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                        <span>
                          1-Click Fund Shortfall via Raast (+
                          {formatPakistaniUnits(stage1Shortfall)})
                        </span>
                      </button>
                    )}

                    {!connectedAddress ? (
                      <button
                        type="button"
                        onClick={onOpenConnectModal}
                        className="w-full py-3.5 px-4 rounded-xl bg-navy-800 hover:bg-navy-700 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <span>Connect Wallet to Lock 10% Biyaana &amp; Freeze Title</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handlePayBiyaana}
                          disabled={
                            !citizen?.isVerified ||
                            stage1Shortfall > 0n ||
                            !!busyAction
                          }
                          className="w-full py-3.5 px-4 rounded-xl bg-navy-800 hover:bg-navy-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          {busyAction === "biyaana" ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>{txPhaseLabel || "Locking Biyaana on Chain..."}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                              <span>Pay 10% Biyaana &amp; Freeze Property Title NFT</span>
                            </>
                          )}
                        </button>
                        <p className="text-[11px] text-slate-500 text-center">
                          Executes: (1) ERC-20 Escrow Allowance → (2) On-Chain Title Freeze
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* STAGE 2 CONTROLS (BIYAANA_LOCKED) */}
            {activeDeal.state === 2 && !details?.isEncumbered && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-700" aria-hidden="true" />
                    <span>
                      Title NFT #{activeDeal.tokenId.toString()} Cryptographically Frozen in Escrow
                    </span>
                  </div>
                  <p>
                    Double-selling is impossible. Settlement Window Deadline:{" "}
                    <strong>{formatTimestamp(activeDeal.settlementDeadline)}</strong>
                  </p>
                </div>

                {isDealBuyer ? (
                  <>
                    <div className="p-4 rounded-xl bg-navy-50/50 border border-navy-200 text-xs space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600 font-medium">
                          Stage 2 Total (90% + FBR 236K + NOC):
                        </span>
                        <span className="font-mono font-bold text-navy-950 tabular-nums">
                          PKR {formatPKR(stage2Required)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600 font-medium">
                          Your Available Raast mPKR:
                        </span>
                        <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                          PKR {formatPKR(pkrBalance)}
                        </span>
                      </div>
                    </div>

                    {stage2Shortfall > 0n && (
                      <button
                        type="button"
                        onClick={() => handleQuickTopUp(stage2Shortfall)}
                        disabled={!!busyAction}
                        className="w-full py-3 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-2 border-emerald-400 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Landmark className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                        <span>
                          1-Click Fund Stage 2 via Raast (+
                          {formatPakistaniUnits(stage2Shortfall)})
                        </span>
                      </button>
                    )}

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={handleOneClickAtomicSettle}
                        disabled={stage2Shortfall > 0n || !!busyAction}
                        className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        {busyAction === "atomicSettle" ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>{txPhaseLabel || "Settling Atomically on Avalanche..."}</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-4 h-4" aria-hidden="true" />
                            <span>1-Click Atomic Settlement (Deed + PKR + FBR Split)</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleFundOnlyStage2}
                        disabled={stage2Shortfall > 0n || !!busyAction}
                        className="w-full py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition cursor-pointer"
                      >
                        Or Two-Step Mode: Deposit Stage 2 Funds First (Inspect FUNDED State)
                      </button>
                    </div>
                  </>
                ) : isSeller ? (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Awaiting Locked Buyer (
                      <code className="font-mono font-bold">
                        {shortenAddress(activeDeal.buyer)}
                      </code>
                      ) to execute Stage 2 Atomic Settlement.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCancelAction("sellerCancelWithFullRefund")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                    >
                      Amicable Cancel &amp; Refund Buyer 100% Biyaana
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelAction("claimExpiredBiyaana")}
                      disabled={!!busyAction}
                      className="w-full py-2.5 rounded-xl border border-amber-300 text-amber-900 hover:bg-amber-50 text-xs font-semibold cursor-pointer"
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
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950">
                  100% of Property Principal, FBR 236K Tax, and Society Fee are verified in Escrow.
                  Either Buyer or Seller may trigger final atomic settlement.
                </div>
                {(isDealBuyer || isSeller) && (
                  <button
                    type="button"
                    onClick={handleSettleFunded}
                    disabled={!!busyAction}
                    className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyAction === "settleFunded" ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Finalizing Transfer...</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" aria-hidden="true" />
                        <span>Execute Final Atomic Settlement Now</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* STAGE 4: SETTLED — QR-VERIFIED DIGITAL DEED DOWNLOAD */}
            {activeDeal.state === 4 && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-600 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                    <span>Title Deed &amp; FBR Tax Splits Settled Atomically</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Legal title to <strong>{details?.propertyCode}</strong> is now registered
                    on-chain to{" "}
                    <code className="font-mono font-bold">{shortenAddress(activeDeal.buyer)}</code>
                    . FBR Sections 236C &amp; 236K were remitted in the same deterministic
                    transaction.
                  </p>
                  <div className="text-[11px] text-slate-600 font-mono pt-1">
                    Finalized: {formatTimestamp(activeDeal.settledAt)}
                  </div>
                  {settlementTxHash && (
                    <a
                      href={`${SNOWTRACE_TX_BASE}/${settlementTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-navy-700 hover:underline pt-1"
                    >
                      Verify Settlement Tx on Snowtrace ({settlementTxHash.slice(0, 14)}...)
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadCertificate}
                  disabled={busyAction === "pdf"}
                  className="w-full py-3.5 px-4 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span>Download QR-Verified Transfer Certificate (PDF)</span>
                </button>
              </div>
            )}

            {/* Live Accessible Status / Error Feedback */}
            {statusMessage && (
              <div
                role="status"
                aria-live="polite"
                className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 flex items-start gap-2 font-medium"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-950 break-words"
              >
                <strong>Transaction Notice:</strong> {errorMessage}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* High-Readability Legal Documentation & Digital Transfer Instrument (Fard-e-Malkiat) */}
      <section
        aria-label="Official Legal Documentation and Statutory Covenants"
        className="bg-white rounded-2xl border-2 border-navy-900/15 shadow-institutional-md overflow-hidden"
      >
        {/* Document Header Banner */}
        <div className="bg-navy-900 text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b-4 border-b-emerald-600">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                Statutory Legal Instrument • Fard-e-Malkiat &amp; Tax Clearance Deed
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                  activeDeal.state === 4
                    ? "bg-emerald-500 text-navy-950"
                    : "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                }`}
              >
                {activeDeal.state === 4
                  ? "FINAL EXECUTED INSTRUMENT"
                  : "PRE-CLOSING STATUTORY COVENANT DRAFT"}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white font-serif">
              Deed of Atomic Immovable Property Conveyance &amp; FBR Withholding Certificate
            </h2>
          </div>

          <button
            type="button"
            onClick={handleDownloadCertificate}
            disabled={busyAction === "pdf"}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-2 transition cursor-pointer shadow-xs shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>
              {activeDeal.state === 4
                ? "Export Official QR Deed (PDF)"
                : "Export Pro-Forma Deed Schedule (PDF)"}
            </span>
          </button>
        </div>

        {/* High-Readability Legal Body */}
        <div className="p-6 sm:p-8 lg:p-10 bg-[#FCFDFE] space-y-8">
          {/* Instrument Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Instrument Reference
              </span>
              <span className="font-mono font-bold text-navy-900 mt-0.5 block">
                MLK-PK-{activeDeal.dealId.toString().padStart(5, "0")}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Title Deed Token &amp; Code
              </span>
              <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                #{activeDeal.tokenId.toString()} • {details?.propertyCode}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Jurisdiction &amp; Authority
              </span>
              <span className="font-semibold text-slate-900 mt-0.5 block">
                {details?.city} • {details?.societyName}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Execution Timestamp
              </span>
              <span className="font-mono font-semibold text-emerald-800 mt-0.5 block">
                {activeDeal.state === 4
                  ? formatTimestamp(activeDeal.settledAt)
                  : "Pending Final Stage 2 Execution"}
              </span>
            </div>
          </div>

          {/* Readable Legal Clauses (Optimal Line Length & Serif Typography) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 legal-document-prose text-sm sm:text-[15px] space-y-5 max-w-prose">
              <div>
                <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-navy-800 mb-1.5">
                  Article I — Statutory Conveyance &amp; Title Perfection
                </h3>
                <p>
                  Pursuant to <strong>Section 54 of the Transfer of Property Act, 1882</strong> and{" "}
                  <strong>Section 3 of the Electronic Transactions Ordinance, 2002</strong>, this
                  Digital Title Instrument attests the deterministic conveyance of all rights,
                  title, and interest in immovable property{" "}
                  <strong>{details?.propertyCode}</strong> ({details?.areaDescription},{" "}
                  {details?.plotType}), situated within <strong>{details?.societyName}</strong>,{" "}
                  <strong>{details?.city}</strong> (GIS Coordinates:{" "}
                  <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                    {details?.gisCoordinates}
                  </code>
                  ), from the Transferor to the Transferee.
                </p>
              </div>

              <div>
                <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-navy-800 mb-1.5">
                  Article II — Anti-Double-Selling (Biyaana) Escrow Covenant
                </h3>
                <p>
                  Upon deposit of Stage 1 Earnest Money (<em>Biyaana</em>) of{" "}
                  <strong>PKR {formatPKR(activeDeal.biyaanaAmount)}</strong> (
                  {(activeDeal.biyaanaBps / 100).toFixed(0)}% of gross consideration), the
                  underlying ERC-721 Title Deed Token{" "}
                  <strong>#{activeDeal.tokenId.toString()}</strong> is cryptographically frozen
                  inside <code className="font-mono text-xs">AtomicPropertyEscrow.sol</code>,
                  mathematically preventing parallel sale agreements, backdated stamp papers, or
                  manual registry alteration.
                </p>
              </div>

              <div>
                <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-navy-800 mb-1.5">
                  Article III — Automated FBR Withholding Tax Clearance (Sec. 236C &amp; 236K)
                </h3>
                <p>
                  In compliance with the <strong>Income Tax Ordinance, 2001</strong>, the smart
                  contract queries the on-chain Active Taxpayer List (ATL) Oracle at settlement and
                  atomically withholds and remits{" "}
                  <strong>PKR {formatPKR(effectiveSeller236C)}</strong> under{" "}
                  <strong>Section 236C</strong> (Advance Tax on Seller at{" "}
                  {sellerFilerEffective ? "3.00% Filer" : "6.00% Non-Filer"} rate) and{" "}
                  <strong>PKR {formatPKR(effectiveBuyer236K)}</strong> under{" "}
                  <strong>Section 236K</strong> (Advance Tax on Buyer at{" "}
                  {buyerFilerEffective ? "3.00% Filer" : "10.50% Non-Filer"} rate) directly to the
                  Federal Board of Revenue (FBR) Treasury in the exact same block as title transfer.
                </p>
              </div>
            </div>

            {/* Right Sub-Column: Cryptographic Attestation & Full Hash Ledger */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="font-bold text-navy-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    Cryptographic Attestation Schedule
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">Keccak256 / EVM</span>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    Transferor (Seller) Wallet &amp; NADRA CNIC Hash:
                  </span>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 break-all space-y-1">
                    <div>
                      <strong className="text-navy-800">Wallet:</strong> {activeDeal.seller}
                    </div>
                    <div>
                      <strong className="text-navy-800">CNIC Hash:</strong>{" "}
                      {sellerCitizen?.cnicHash || "Unregistered"}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    Transferee (Buyer) Wallet &amp; NADRA CNIC Hash:
                  </span>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 break-all space-y-1">
                    <div>
                      <strong className="text-navy-800">Wallet:</strong>{" "}
                      {effectiveBuyerAddr !== ZERO_ADDRESS
                        ? effectiveBuyerAddr
                        : "Awaiting Buyer Execution"}
                    </div>
                    <div>
                      <strong className="text-navy-800">CNIC Hash:</strong>{" "}
                      {buyerCitizen?.cnicHash || "Awaiting Buyer KYC"}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    Escrow &amp; Title Registry Smart Contracts:
                  </span>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 break-all space-y-1">
                    <div>
                      <strong className="text-navy-800">Escrow:</strong>{" "}
                      {addresses.AtomicPropertyEscrow}
                    </div>
                    <div>
                      <strong className="text-navy-800">Title NFT:</strong>{" "}
                      {addresses.PropertyTitleNFT}
                    </div>
                  </div>
                </div>

                {settlementTxHash && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 block">
                      On-Chain Settlement Transaction Hash
                    </span>
                    <div className="font-mono text-[11px] text-emerald-950 break-all">
                      {settlementTxHash}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-navy-700" aria-hidden="true" />
                     Broker Fee Saved: PKR {formatPKR(effectiveBrokerSaved)}
                  </span>
                  <span className="font-semibold text-emerald-800">Zero-PII Verified</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
