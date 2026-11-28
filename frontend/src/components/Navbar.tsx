"use client";

import React, { useEffect, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
  useWriteContract,
  usePublicClient,
} from "wagmi";
import {
  ShieldCheck,
  ShieldAlert,
  Wallet,
  Landmark,
  AlertTriangle,
  Settings,
  ExternalLink,
  LogOut,
  CheckCircle2,
  Loader2,
  X,
  Zap,
} from "lucide-react";
import { CitizenRecord } from "@/types/malkiat";
import { formatPKR, formatPakistaniUnits, shortenAddress } from "@/lib/format";
import {
  MalkiatAddresses,
  MOCK_PKR_ABI,
  saveRuntimeAddressOverrides,
  clearRuntimeAddressOverrides,
  isProtocolDeployedOnChain,
} from "@/lib/contracts";
import { parseUnits } from "viem";
import { SNOWTRACE_ADDRESS_BASE } from "@/config/wagmi";

interface NavbarProps {
  citizen?: CitizenRecord;
  pkrBalance?: bigint;
  addresses: MalkiatAddresses;
  activeChainId: number;
  onSelectChainId: (chainId: number) => void;
  showWalletModal: boolean;
  setShowWalletModal: (open: boolean) => void;
  showRaastModal?: boolean;
  setShowRaastModal?: (open: boolean) => void;
  onRefreshData: () => void;
  onNavigateSection: (
    section: "how-it-works" | "properties" | "deal-room" | "my-deeds" | "authority"
  ) => void;
}

export function Navbar({
  citizen,
  pkrBalance,
  addresses,
  activeChainId,
  onSelectChainId,
  showWalletModal,
  setShowWalletModal,
  showRaastModal: externalShowRaast,
  setShowRaastModal: externalSetShowRaast,
  onRefreshData,
  onNavigateSection,
}: NavbarProps) {
  const { address, isConnected, chainId: walletChainId, connector: activeConnector } = useAccount();
  const { connectors, connectAsync, isPending: isConnecting } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: activeChainId });

  const [internalShowRaast, setInternalShowRaast] = useState(false);
  const showRaastModal = externalShowRaast !== undefined ? externalShowRaast : internalShowRaast;
  const setShowRaastModal = externalSetShowRaast || setInternalShowRaast;

  const [showRegistryModal, setShowRegistryModal] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [raastAmountPKR, setRaastAmountPKR] = useState("50000000");
  const [raastIban, setRaastIban] = useState("PK36MEZN0002145987654321");
  const [isDepositing, setIsDepositing] = useState(false);
  const [txNotice, setTxNotice] = useState<string | null>(null);

  const [overrideIdentity, setOverrideIdentity] = useState(addresses.IdentityRegistry);
  const [overridePkr, setOverridePkr] = useState(addresses.MockPKR);
  const [overrideNft, setOverrideNft] = useState(addresses.PropertyTitleNFT);
  const [overrideEscrow, setOverrideEscrow] = useState(addresses.AtomicPropertyEscrow);

  const isSupportedChain = walletChainId === 43113 || walletChainId === 31337;
  const deployed = isProtocolDeployedOnChain(addresses);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (showWalletModal) setShowWalletModal(false);
        if (showRaastModal) setShowRaastModal(false);
        if (showRegistryModal) setShowRegistryModal(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showWalletModal, showRaastModal, showRegistryModal, setShowWalletModal, setShowRaastModal]);

  const isSandboxConnector = (id: string) =>
    id === "fujiDirectBuyer" || id === "sandboxBuyer" || id === "sandboxRegistrar";

  const browserConnectors = connectors.filter(
    (c, idx, arr) =>
      !isSandboxConnector(c.id) && arr.findIndex((x) => x.name === c.name) === idx
  );
  const sandboxConnectors = connectors.filter((c) => isSandboxConnector(c.id));

  async function handleConnectConnector(connectorId: string, targetChain: number) {
    setWalletError(null);
    const chosen = connectors.find((c) => c.id === connectorId || c.name === connectorId);
    if (!chosen) {
      setWalletError(
        "Browser extension not detected. Choose 'Instant Avalanche Fuji Wallet' above to transact immediately without extensions."
      );
      return;
    }
    try {
      if (isConnected) {
        await disconnectAsync();
      }
      await connectAsync({ connector: chosen, chainId: targetChain });
      onSelectChainId(targetChain);
      setShowWalletModal(false);
      setTimeout(() => onRefreshData(), 250);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Connection failed";
      if (
        msg.toLowerCase().includes("provider not found") ||
        msg.toLowerCase().includes("not found")
      ) {
        setWalletError(
          "No browser extension found. Select 'Instant Avalanche Fuji Wallet' above to transact right away."
        );
      } else {
        setWalletError(msg.slice(0, 160));
      }
    }
  }

  async function handleSimulateRaastDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!address) {
      setShowRaastModal(false);
      setShowWalletModal(true);
      return;
    }
    if (!deployed) {
      setTxNotice("Switch to Fuji (43113) or Local Chain (31337) first.");
      return;
    }
    setIsDepositing(true);
    setTxNotice(null);
    try {
      const amountWei = parseUnits(raastAmountPKR.replace(/,/g, ""), 18);
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.MockPKR,
        abi: MOCK_PKR_ABI,
        functionName: "simulateRaastDeposit",
        args: [amountWei, `RAAST-${raastIban}`],
      });
      if (publicClient) {
        await publicClient.waitForTransactionReceipt({ hash });
      }
      setTxNotice(`Raast PKR Deposit Confirmed (${hash.slice(0, 10)}...)`);
      onRefreshData();
      setTimeout(() => {
        setShowRaastModal(false);
        setTxNotice(null);
      }, 900);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Transaction rejected";
      setTxNotice(`Error: ${msg.slice(0, 140)}`);
    } finally {
      setIsDepositing(false);
    }
  }

  function handleSaveAddressOverrides(e: React.FormEvent) {
    e.preventDefault();
    saveRuntimeAddressOverrides(activeChainId, {
      IdentityRegistry: overrideIdentity as `0x${string}`,
      MockPKR: overridePkr as `0x${string}`,
      PropertyTitleNFT: overrideNft as `0x${string}`,
      AtomicPropertyEscrow: overrideEscrow as `0x${string}`,
    });
    window.location.reload();
  }

  return (
    <>
      {isConnected && !isSupportedChain && (
        <div
          role="alert"
          className="bg-amber-600 text-white px-4 py-2 text-xs font-medium border-b border-amber-700"
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              Wrong network (Chain {walletChainId}). Switch to Avalanche Fuji Testnet (43113).
            </span>
            <button
              type="button"
              onClick={() => switchChain({ chainId: 43113 })}
              className="bg-white text-amber-950 px-3 py-1 rounded-full text-xs font-semibold hover:bg-amber-50 transition cursor-pointer"
            >
              Switch to Fuji
            </button>
          </div>
        </div>
      )}

      {/* Minimalist Single-Row Sticky Navigation */}
      <header className="sticky top-0 z-40 bg-navy-950/95 backdrop-blur-md border-b border-white/10 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Clean Brand + Section Navigation */}
          <div className="flex items-center gap-8">
            <a
              href="#top"
              className="flex items-center gap-2.5 group focus:outline-none"
            >
              <span className="w-8 h-8 rounded-lg bg-emerald-500 text-navy-950 font-bold text-sm flex items-center justify-center tracking-tight">
                M
              </span>
              <span className="text-base font-bold tracking-tight text-white">
                Malkiat
              </span>
            </a>

            <nav aria-label="Page sections" className="hidden lg:flex items-center gap-6 text-sm text-slate-300">
              <button
                type="button"
                onClick={() => onNavigateSection("how-it-works")}
                className="hover:text-white transition cursor-pointer"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("properties")}
                className="hover:text-white transition cursor-pointer"
              >
                Properties
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("deal-room")}
                className="hover:text-white transition cursor-pointer"
              >
                Closing Room
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("my-deeds")}
                className="hover:text-white transition cursor-pointer"
              >
                My Deeds
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("authority")}
                className="hover:text-white transition cursor-pointer"
              >
                Regulator
              </button>
            </nav>
          </div>

          {/* Right: Compact Chain Toggle + Balance + Wallet */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Subtle Chain Switcher */}
            <div
              role="group"
              aria-label="Network"
              className="hidden sm:inline-flex items-center rounded-full bg-white/5 p-0.5 border border-white/10 text-[11px]"
            >
              <button
                type="button"
                onClick={() => {
                  onSelectChainId(43113);
                  if (isConnected && !isSandboxConnector(activeConnector?.id || "")) {
                    switchChain({ chainId: 43113 });
                  }
                }}
                className={`px-2.5 py-1 rounded-full font-medium transition cursor-pointer ${
                  activeChainId === 43113
                    ? "bg-emerald-500 text-navy-950 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Fuji 43113
              </button>
              <button
                type="button"
                onClick={() => onSelectChainId(31337)}
                className={`px-2.5 py-1 rounded-full font-medium transition cursor-pointer ${
                  activeChainId === 31337
                    ? "bg-emerald-500 text-navy-950 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Local
              </button>
            </div>

            {isConnected && (
              <>
                {/* Compact KYC Badge */}
                <button
                  type="button"
                  onClick={() => onNavigateSection("authority")}
                  title="Manage NADRA KYC & FBR Tax Status"
                  className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                    citizen?.isVerified
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
                      : "bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25"
                  }`}
                >
                  {citizen?.isVerified ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{citizen.isTaxFiler ? "Filer 3%" : "Non-Filer"}</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Verify CNIC</span>
                    </>
                  )}
                </button>

                {/* Compact Raast PKR Pill */}
                <button
                  type="button"
                  onClick={() => setShowRaastModal(true)}
                  title="Deposit Escrowed mPKR via Simulated Raast"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium transition cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    {formatPakistaniUnits(pkrBalance)}
                  </span>
                  <span className="text-emerald-400 font-bold">+</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setOverrideIdentity(addresses.IdentityRegistry);
                setOverridePkr(addresses.MockPKR);
                setOverrideNft(addresses.PropertyTitleNFT);
                setOverrideEscrow(addresses.AtomicPropertyEscrow);
                setShowRegistryModal(true);
              }}
              aria-label="Inspect Smart Contract Addresses"
              className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            {!isConnected ? (
              <button
                type="button"
                onClick={() => {
                  setWalletError(null);
                  setShowWalletModal(true);
                }}
                className="bg-emerald-500 hover:bg-emerald-400 text-navy-950 font-semibold text-xs sm:text-sm px-4 py-2 rounded-full inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Connect Wallet</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 bg-white text-slate-900 pl-3 pr-2 py-1.5 rounded-full text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <button
                  type="button"
                  onClick={() => setShowWalletModal(true)}
                  className="font-mono hover:text-emerald-700 cursor-pointer"
                  title="Switch Wallet"
                >
                  {shortenAddress(address)}
                </button>
                <button
                  type="button"
                  onClick={() => disconnectAsync()}
                  aria-label="Disconnect Wallet"
                  className="p-0.5 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Connect Wallet Modal */}
      {showWalletModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-modal-title"
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="wallet-modal-title" className="text-lg font-bold text-slate-900">
                  Connect Wallet
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Transact instantly on Avalanche Fuji (43113) or connect your browser extension.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWalletModal(false)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {walletError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                {walletError}
              </div>
            )}

            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 block">
                Instant Wallets (Zero Extension Needed)
              </span>
              {sandboxConnectors.map((connector) => {
                const targetChain = connector.id === "fujiDirectBuyer" ? 43113 : 31337;
                return (
                  <button
                    type="button"
                    key={connector.uid}
                    disabled={isConnecting}
                    onClick={() => handleConnectConnector(connector.id, targetChain)}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 hover:border-emerald-500 transition text-left cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{connector.name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {connector.id === "fujiDirectBuyer"
                          ? "Live Avalanche Fuji (43113) • Verified CNIC & Pre-Funded PKR"
                          : connector.id === "sandboxBuyer"
                          ? "Local Chain Buyer • 10 Crore mPKR"
                          : "Local Chain Seller & Registrar"}
                      </div>
                    </div>
                    <Zap className="w-4 h-4 text-emerald-700 shrink-0 ml-3" />
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Browser Extensions (Core Wallet &amp; MetaMask)
              </span>
              {browserConnectors.map((connector) => (
                <button
                  type="button"
                  key={connector.uid}
                  disabled={isConnecting}
                  onClick={() => handleConnectConnector(connector.id, 43113)}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-slate-200 hover:border-slate-400 hover:bg-slate-50 transition text-left cursor-pointer"
                >
                  <span className="font-medium text-sm text-slate-800">{connector.name}</span>
                  <Wallet className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Raast Escrow PKR Deposit Modal */}
      {showRaastModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="raast-modal-title"
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  SBP Raast Escrow Simulator
                </span>
                <h2 id="raast-modal-title" className="text-lg font-bold text-slate-900 mt-0.5">
                  Deposit Bank-Escrowed PKR
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRaastModal(false)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Mints 1:1 Rupee-pegged <code className="font-mono font-semibold">mPKR</code> so property
              closings settle in stable Pakistani Rupees without crypto volatility.
            </p>

            <form onSubmit={handleSimulateRaastDeposit} className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "2.5 Crore", val: "25000000" },
                  { label: "5.0 Crore", val: "50000000" },
                  { label: "10 Crore", val: "100000000" },
                ].map((preset) => (
                  <button
                    type="button"
                    key={preset.val}
                    onClick={() => setRaastAmountPKR(preset.val)}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      raastAmountPKR === preset.val
                        ? "bg-navy-900 text-white border-navy-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Amount (PKR)
                </label>
                <input
                  type="number"
                  min="10000"
                  max="500000000"
                  value={raastAmountPKR}
                  onChange={(e) => setRaastAmountPKR(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:border-emerald-600"
                  required
                />
                <div className="text-xs text-emerald-700 font-medium mt-1">
                  {raastAmountPKR && Number(raastAmountPKR) > 0
                    ? `${formatPakistaniUnits(parseUnits(raastAmountPKR, 18))} (PKR ${formatPKR(
                        parseUnits(raastAmountPKR, 18)
                      )})`
                    : "PKR 0"}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Source Bank IBAN Reference
                </label>
                <input
                  type="text"
                  value={raastIban}
                  onChange={(e) => setRaastIban(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              {txNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="break-all">{txNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isDepositing}
                className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isDepositing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Confirming Deposit...
                  </>
                ) : (
                  <>
                    <Landmark className="w-4 h-4" />
                    Deposit Escrowed PKR
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Smart Contract Registry Modal */}
      {showRegistryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="registry-modal-title"
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="registry-modal-title" className="text-lg font-bold text-slate-900">
                  Deployed Smart Contracts (Chain {activeChainId})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified contract addresses active for this session.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegistryModal(false)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAddressOverrides} className="space-y-3">
              {[
                {
                  label: "IdentityRegistry.sol",
                  val: overrideIdentity,
                  set: setOverrideIdentity,
                },
                {
                  label: "PropertyTitleNFT.sol",
                  val: overrideNft,
                  set: setOverrideNft,
                },
                {
                  label: "MockPKR.sol",
                  val: overridePkr,
                  set: setOverridePkr,
                },
                {
                  label: "AtomicPropertyEscrow.sol",
                  val: overrideEscrow,
                  set: setOverrideEscrow,
                },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">{item.label}</label>
                    {activeChainId === 43113 &&
                      item.val !== "0x0000000000000000000000000000000000000000" && (
                        <a
                          href={`${SNOWTRACE_ADDRESS_BASE}/${item.val}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-emerald-700 font-medium hover:underline inline-flex items-center gap-1"
                        >
                          Snowtrace <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                  </div>
                  <input
                    type="text"
                    value={item.val}
                    onChange={(e) => item.set(e.target.value as `0x${string}`)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                  />
                </div>
              ))}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    clearRuntimeAddressOverrides(activeChainId);
                    window.location.reload();
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl cursor-pointer"
                >
                  Reset Defaults
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-navy-900 text-white rounded-xl hover:bg-navy-800 cursor-pointer"
                >
                  Save Addresses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
