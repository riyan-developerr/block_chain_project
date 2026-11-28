"use client";

import React, { useState } from "react";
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
  onRefreshData: () => void;
  onNavigateTab: (tab: "marketplace" | "dealroom" | "properties" | "authority") => void;
}

export function Navbar({
  citizen,
  pkrBalance,
  addresses,
  activeChainId,
  onSelectChainId,
  showWalletModal,
  setShowWalletModal,
  onRefreshData,
  onNavigateTab,
}: NavbarProps) {
  const { address, isConnected, chainId: walletChainId, connector: activeConnector } = useAccount();
  const { connectors, connectAsync, isPending: isConnecting } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: activeChainId });

  const [showRaastModal, setShowRaastModal] = useState(false);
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

  async function handleConnectConnector(connectorId: string, targetChain: number) {
    setWalletError(null);
    const chosen = connectors.find((c) => c.id === connectorId || c.name === connectorId);
    if (!chosen) {
      setWalletError(
        "Browser wallet extension not detected! Install Core Wallet or MetaMask below, OR click one of the 'Instant Demo Wallets' below to test right now with zero extensions."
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
      if (msg.toLowerCase().includes("provider not found") || msg.toLowerCase().includes("not found")) {
        setWalletError(
          "No Core Wallet or MetaMask extension found in this browser. Install an extension OR click 'Instant Demo Buyer Wallet' below to use the app immediately!"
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
      setTxNotice("Switch to Live Local Chain (31337) or deploy to Fuji first.");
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
      setTxNotice(`Raast Escrow Deposit Settled! Tx: ${hash.slice(0, 12)}...`);
      onRefreshData();
      setTimeout(() => {
        setShowRaastModal(false);
        setTxNotice(null);
      }, 1000);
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

  const isSandboxConnector = (id: string) =>
    id === "fujiDirectBuyer" || id === "sandboxBuyer" || id === "sandboxRegistrar";

  const browserConnectors = connectors.filter(
    (c, idx, arr) =>
      !isSandboxConnector(c.id) && arr.findIndex((x) => x.name === c.name) === idx
  );
  const sandboxConnectors = connectors.filter((c) => isSandboxConnector(c.id));

  return (
    <>
      {isConnected && !isSupportedChain && (
        <div className="bg-amber-600 text-white px-4 py-2.5 text-sm font-medium">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full justify-between">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Connected wallet is on Chain ID {walletChainId}. Switch to Avalanche Fuji (43113).
            </span>
            <button
              type="button"
              onClick={() => switchChain({ chainId: 43113 })}
              className="bg-white text-amber-900 px-3 py-1 rounded text-xs font-semibold hover:bg-amber-50 transition cursor-pointer"
            >
              Switch to Avalanche Fuji (43113)
            </button>
          </div>
        </div>
      )}

      <header className="bg-[#064E3B] text-white border-b border-emerald-950 shadow-sm lg:sticky lg:top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          {/* Brand + Chain Selector */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center font-bold text-lg tracking-tight text-emerald-100">
              M
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-white">MALKIAT</span>
                <div className="inline-flex rounded-md bg-emerald-950/70 p-0.5 border border-emerald-700/60 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectChainId(43113);
                      if (isConnected && !isSandboxConnector(activeConnector?.id || "")) {
                        switchChain({ chainId: 43113 });
                      }
                    }}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      activeChainId === 43113
                        ? "bg-emerald-500 text-emerald-950"
                        : "text-emerald-200 hover:text-white"
                    }`}
                  >
                    Fuji • 43113
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectChainId(31337)}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      activeChainId === 31337
                        ? "bg-emerald-500 text-emerald-950"
                        : "text-emerald-200 hover:text-white"
                    }`}
                  >
                    Live Local EVM • 31337
                  </button>
                </div>
              </div>
              <p className="text-xs text-emerald-100/80">
                Atomic P2P Real Estate Registry &amp; FBR Tax Settlement Engine — Pakistan
              </p>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isConnected && (
              <button
                type="button"
                onClick={() => onNavigateTab("authority")}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-700/60 hover:bg-emerald-950 transition text-xs cursor-pointer"
              >
                {citizen?.isVerified ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <span className="text-emerald-100 font-medium">NADRA Verified</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        citizen.isTaxFiler
                          ? "bg-emerald-400/20 text-emerald-200 border border-emerald-400/40"
                          : "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                      }`}
                    >
                      {citizen.isTaxFiler ? "FBR FILER (3%)" : "NON-FILER (6%/10.5%)"}
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4 text-amber-300" />
                    <span className="text-amber-200 font-medium">Unverified CNIC — Verify Now</span>
                  </>
                )}
              </button>
            )}

            {isConnected && (
              <div className="flex items-center rounded-lg bg-white/10 border border-white/15 overflow-hidden">
                <div className="px-3 py-1.5 text-xs">
                  <span className="text-emerald-200/80 block text-[10px] uppercase tracking-wider">
                    Raast Escrow Balance
                  </span>
                  <span className="font-mono font-semibold text-white">
                    PKR {formatPKR(pkrBalance)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRaastModal(true)}
                  className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-semibold text-xs px-3 py-2.5 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  + Raast Deposit
                </button>
              </div>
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
              title="Inspect Contract Addresses"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-emerald-100 transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            {!isConnected ? (
              <button
                type="button"
                onClick={() => {
                  setWalletError(null);
                  setShowWalletModal(true);
                }}
                className="bg-white text-[#064E3B] hover:bg-emerald-50 font-bold text-sm px-4 py-2 rounded-lg shadow-sm flex items-center gap-2 transition cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                Connect Wallet
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-white text-slate-900 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <button
                  type="button"
                  onClick={() => setShowWalletModal(true)}
                  className="font-mono hover:text-[#064E3B] cursor-pointer"
                  title="Switch Wallet"
                >
                  {shortenAddress(address)}
                </button>
                <button
                  type="button"
                  onClick={() => disconnectAsync()}
                  title="Disconnect Wallet"
                  className="ml-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Wallet Selection Modal */}
      {showWalletModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Connect Wallet</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Use an Instant Sandbox Wallet right away, or connect Core Wallet / MetaMask on
                  Avalanche Fuji (43113).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWalletModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {walletError && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950">
                {walletError}
              </div>
            )}

            {/* Instant Zero-Extension Wallets (Works Out-of-the-Box!) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B]">
                Option A: Instant Live EVM Wallets (Zero Browser Extensions Required)
              </div>
              {sandboxConnectors.map((connector) => {
                const targetChain = connector.id === "fujiDirectBuyer" ? 43113 : 31337;
                return (
                  <button
                    type="button"
                    key={connector.uid}
                    disabled={isConnecting}
                    onClick={() => handleConnectConnector(connector.id, targetChain)}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-lg border-2 border-[#064E3B]/30 bg-emerald-50/50 hover:bg-emerald-50 hover:border-[#064E3B] transition text-left cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#064E3B]">{connector.name}</div>
                      <div className="text-xs text-slate-600">
                        {connector.id === "fujiDirectBuyer"
                          ? "Executes REAL transactions on public Avalanche Fuji Testnet (43113) & Snowtrace!"
                          : connector.id === "sandboxBuyer"
                          ? "Pre-funded with 10 Crore mPKR & Verified CNIC on Local Hardhat EVM"
                          : "Land Registrar & Seller Role on Local Hardhat EVM"}
                      </div>
                    </div>
                    <Zap className="w-5 h-5 text-[#064E3B] shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* Browser Extension Wallets (Core Wallet & MetaMask for Avalanche Fuji 43113) */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Option B: Browser Extension Wallets (Avalanche Fuji Testnet • 43113)
              </div>
              {browserConnectors.length > 0 ? (
                browserConnectors.map((connector) => (
                  <button
                    type="button"
                    key={connector.uid}
                    disabled={isConnecting}
                    onClick={() => handleConnectConnector(connector.id, 43113)}
                    className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg border border-slate-200 hover:border-[#064E3B] hover:bg-slate-50 transition text-left cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{connector.name}</div>
                      <div className="text-xs text-slate-500">
                        Connect to Avalanche Fuji C-Chain (43113)
                      </div>
                    </div>
                    <Wallet className="w-4 h-4 text-slate-700" />
                  </button>
                ))
              ) : (
                <div className="text-xs text-slate-500 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  No browser extension detected yet. Install{" "}
                  <a
                    href="https://core.app"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#064E3B] font-semibold underline"
                  >
                    Core Wallet
                  </a>{" "}
                  or{" "}
                  <a
                    href="https://metamask.io"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#064E3B] font-semibold underline"
                  >
                    MetaMask
                  </a>{" "}
                  for Fuji Testnet, or use Option A above right now!
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
              <span>Need Fuji Testnet AVAX?</span>
              <a
                href="https://core.app/tools/testnet-faucet/"
                target="_blank"
                rel="noreferrer"
                className="text-[#064E3B] font-semibold hover:underline inline-flex items-center gap-1"
              >
                Avalanche Fuji Faucet <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Simulated SBP Raast PKR Deposit Modal */}
      {showRaastModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  SBP Raast / 1LINK Escrow Gateway Simulator
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1.5">
                  Deposit Bank-Escrowed PKR (mPKR)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRaastModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSimulateRaastDeposit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quick Amount Presets
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2.5">
                  {[
                    { label: "2.5 Crore PKR", val: "25000000" },
                    { label: "5.0 Crore PKR", val: "50000000" },
                    { label: "12.0 Crore PKR", val: "120000000" },
                  ].map((preset) => (
                    <button
                      type="button"
                      key={preset.val}
                      onClick={() => setRaastAmountPKR(preset.val)}
                      className={`py-2 px-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                        raastAmountPKR === preset.val
                          ? "bg-[#064E3B] text-white border-[#064E3B]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <input
                  type="number"
                  min="10000"
                  max="500000000"
                  value={raastAmountPKR}
                  onChange={(e) => setRaastAmountPKR(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#064E3B]"
                  required
                />
                <div className="text-xs text-[#064E3B] font-medium mt-1">
                  Equivalent:{" "}
                  {raastAmountPKR && Number(raastAmountPKR) > 0
                    ? formatPakistaniUnits(parseUnits(raastAmountPKR, 18))
                    : "PKR 0"}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Simulated Source Bank IBAN (Meezan / HBL / UBL)
                </label>
                <input
                  type="text"
                  value={raastIban}
                  onChange={(e) => setRaastIban(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-[#064E3B]"
                  required
                />
              </div>

              {txNotice && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#064E3B] shrink-0" />
                  <span className="break-all">{txNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isDepositing}
                className="w-full bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isDepositing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Minting Escrowed mPKR via Raast...
                  </>
                ) : (
                  <>
                    <Landmark className="w-4 h-4" />
                    Simulate Instant Raast Deposit
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Contract Registry Modal */}
      {showRegistryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  On-Chain Smart Contract Registry (Chain ID: {activeChainId})
                </h3>
                <p className="text-xs text-slate-500">
                  Loaded from <code className="font-mono">deployedAddresses.json</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegistryModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAddressOverrides} className="space-y-3">
              {[
                {
                  label: "IdentityRegistry.sol (NADRA KYC & FBR ATL)",
                  val: overrideIdentity,
                  set: setOverrideIdentity,
                },
                {
                  label: "PropertyTitleNFT.sol (Restricted Title Deed ERC-721)",
                  val: overrideNft,
                  set: setOverrideNft,
                },
                {
                  label: "MockPKR.sol (Raast Escrowed PKR ERC-20)",
                  val: overridePkr,
                  set: setOverridePkr,
                },
                {
                  label: "AtomicPropertyEscrow.sol (2-Stage Closing Engine)",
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
                          className="text-[11px] text-[#064E3B] hover:underline inline-flex items-center gap-1"
                        >
                          Snowtrace <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                  </div>
                  <input
                    type="text"
                    value={item.val}
                    onChange={(e) => item.set(e.target.value as `0x${string}`)}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 font-mono text-xs"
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
                  className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Reset to Default JSON
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#064E3B] text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  Save Contract Addresses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
