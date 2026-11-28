"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAccount, useReadContract } from "wagmi";
import {
  Building2,
  Scale,
  FolderKanban,
  ShieldCheck,
  Zap,
  TrendingDown,
  AlertCircle,
  Terminal,
  Wallet,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Marketplace } from "@/components/Marketplace";
import { DealRoom } from "@/components/DealRoom";
import { MyProperties } from "@/components/MyProperties";
import { AuthorityPanel } from "@/components/AuthorityPanel";
import {
  getContractAddresses,
  isProtocolDeployedOnChain,
  IDENTITY_REGISTRY_ABI,
  MOCK_PKR_ABI,
  PROPERTY_TITLE_NFT_ABI,
  ATOMIC_PROPERTY_ESCROW_ABI,
} from "@/lib/contracts";
import {
  CitizenRecord,
  DealRecord,
  PropertyDetails,
  PropertyWithOwner,
} from "@/types/malkiat";
import { formatPakistaniUnits } from "@/lib/format";

type ActiveTab = "marketplace" | "dealroom" | "properties" | "authority";

export default function HomePage() {
  const { address, chainId: walletChainId, isConnected } = useAccount();

  // Default to Fuji (43113) if deployed there; otherwise default to Live Local EVM (31337) so the app works immediately out-of-the-box!
  const initialDefaultChain = useMemo(() => {
    const fujiAddrs = getContractAddresses(43113);
    if (isProtocolDeployedOnChain(fujiAddrs)) return 43113;
    const localAddrs = getContractAddresses(31337);
    if (isProtocolDeployedOnChain(localAddrs)) return 31337;
    return 43113;
  }, []);

  const [selectedChainId, setSelectedChainId] = useState<number>(initialDefaultChain);
  const [showWalletModal, setShowWalletModal] = useState<boolean>(false);
  const [isClient, setIsClient] = useState<boolean>(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (walletChainId === 43113 || walletChainId === 31337) {
      setSelectedChainId(walletChainId);
    }
  }, [walletChainId]);

  const activeChainId = selectedChainId;
  const addresses = useMemo(() => getContractAddresses(activeChainId), [activeChainId]);
  const deployed = isProtocolDeployedOnChain(addresses);

  const [activeTab, setActiveTab] = useState<ActiveTab>("marketplace");
  const [selectedDealId, setSelectedDealId] = useState<bigint | null>(null);

  // Read Connected Citizen KYC & FBR Status (explicitly pinned to activeChainId!)
  const { data: rawCitizen, refetch: refetchCitizen } = useReadContract({
    chainId: activeChainId,
    address: addresses.IdentityRegistry,
    abi: IDENTITY_REGISTRY_ABI,
    functionName: "getCitizen",
    args: address ? [address] : undefined,
    query: {
      enabled: isClient && !!address && deployed,
    },
  });

  // Read Connected Wallet mPKR Balance
  const { data: rawPkrBalance, refetch: refetchPkr } = useReadContract({
    chainId: activeChainId,
    address: addresses.MockPKR,
    abi: MOCK_PKR_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: {
      enabled: isClient && !!address && deployed,
    },
  });

  // Batch Read All Properties
  const { data: rawAllProperties, refetch: refetchProperties } = useReadContract({
    chainId: activeChainId,
    address: addresses.PropertyTitleNFT,
    abi: PROPERTY_TITLE_NFT_ABI,
    functionName: "getAllProperties",
    query: {
      enabled: isClient && deployed,
    },
  });

  // Batch Read All Deals
  const { data: rawAllDeals, refetch: refetchDeals } = useReadContract({
    chainId: activeChainId,
    address: addresses.AtomicPropertyEscrow,
    abi: ATOMIC_PROPERTY_ESCROW_ABI,
    functionName: "getAllDeals",
    query: {
      enabled: isClient && deployed,
    },
  });

  function refreshAll() {
    refetchCitizen();
    refetchPkr();
    refetchProperties();
    refetchDeals();
  }

  const citizen = rawCitizen as CitizenRecord | undefined;
  const pkrBalance = rawPkrBalance as bigint | undefined;

  const { allProperties, propertiesMap } = useMemo(() => {
    const list: PropertyWithOwner[] = [];
    const map = new Map<string, PropertyWithOwner>();
    if (rawAllProperties && Array.isArray(rawAllProperties) && rawAllProperties.length === 2) {
      const detailsArr = rawAllProperties[0] as PropertyDetails[];
      const ownersArr = rawAllProperties[1] as `0x${string}`[];
      detailsArr.forEach((det, idx) => {
        const item: PropertyWithOwner = {
          details: det,
          owner: ownersArr[idx],
        };
        list.push(item);
        map.set(det.tokenId.toString(), item);
      });
    }
    return { allProperties: list, propertiesMap: map };
  }, [rawAllProperties]);

  const deals = useMemo(() => {
    return ((rawAllDeals as DealRecord[] | undefined) || []).slice().reverse();
  }, [rawAllDeals]);

  const totalBrokerSaved = useMemo(() => {
    return deals
      .filter((d) => d.state !== 5)
      .reduce((acc, d) => acc + (d.pricePKR * 400n) / 10000n, 0n);
  }, [deals]);

  const activeEscrowsCount = deals.filter(
    (d) => d.state === 1 || d.state === 2 || d.state === 3
  ).length;

  function handleOpenDeal(dealId: bigint) {
    setSelectedDealId(dealId);
    setActiveTab("dealroom");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        citizen={citizen}
        pkrBalance={pkrBalance}
        addresses={addresses}
        activeChainId={activeChainId}
        onSelectChainId={setSelectedChainId}
        showWalletModal={showWalletModal}
        setShowWalletModal={setShowWalletModal}
        onRefreshData={refreshAll}
        onNavigateTab={setActiveTab}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Quick Start Connect Banner when not connected */}
        {!isConnected && deployed && (
          <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-emerald-950">
              <strong className="text-sm block text-[#064E3B]">
                Live Smart Contracts Ready ({allProperties.length} Seeded Pakistani Plots Loaded)
              </strong>
              Connect an <strong>Instant Demo Wallet</strong> (zero browser extensions needed) or{" "}
              <strong>Core Wallet / MetaMask</strong> to pay 10% Biyaana, settle Stage 2 atomically,
              and download your QR-verified Transfer Deed PDF!
            </div>
            <button
              type="button"
              onClick={() => setShowWalletModal(true)}
              className="bg-[#064E3B] hover:bg-emerald-800 text-white text-xs font-bold px-4 py-2.5 rounded-lg inline-flex items-center gap-2 transition cursor-pointer shrink-0"
            >
              <Wallet className="w-4 h-4" />
              Connect Wallet Now
            </button>
          </div>
        )}

        {/* Deployment Guidance Banner if Fuji Selected Before Deploying */}
        {!deployed && (
          <div className="bg-white rounded-xl border-2 border-amber-300 p-5 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Avalanche Fuji (43113) Contracts Not Yet Deployed — Or Use Live Local EVM (31337) Now!
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 max-w-3xl">
                    To deploy to public Avalanche Fuji Testnet, add <code className="font-mono">PRIVATE_KEY</code> in{" "}
                    <code className="font-mono">contracts/.env</code> and run the command below. To
                    test the live contracts immediately right now, click{" "}
                    <strong>Use Live Local EVM (31337)</strong>!
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedChainId(31337)}
                className="px-4 py-2 rounded-lg bg-[#064E3B] text-white text-xs font-bold hover:bg-emerald-800 shrink-0 cursor-pointer"
              >
                Use Live Local EVM (31337) Now →
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs flex items-center gap-2 overflow-x-auto">
              <Terminal className="w-4 h-4 shrink-0 text-slate-400" />
              <span>cd contracts &amp;&amp; npx hardhat run scripts/deploy.ts --network fuji</span>
            </div>
          </div>
        )}

        {/* Executive Institutional Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Digitized Property Deeds
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">{allProperties.length}</span>
              <span className="text-xs text-[#064E3B] font-semibold">Restricted ERC-721</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active P2P Closing Escrows
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">{activeEscrowsCount}</span>
              <span className="text-xs text-amber-800 font-semibold">Biyaana Anti-Fraud Lock</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-[#064E3B]" />
              Broker Commissions Saved
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xl font-bold text-[#064E3B]">
                {formatPakistaniUnits(totalBrokerSaved)}
              </span>
              <span className="text-xs text-slate-500">0% Middlemen</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-[#064E3B]" />
              Settlement Finality
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">&lt; 2.0 sec</span>
              <span className="text-xs text-[#064E3B] font-semibold">236C &amp; 236K Auto-Split</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-xs flex flex-wrap gap-1.5">
          {[
            {
              id: "marketplace" as const,
              label: "1. P2P Property Marketplace",
              icon: Building2,
            },
            {
              id: "dealroom" as const,
              label: "2. 2-Stage Atomic Deal Room",
              icon: Scale,
            },
            {
              id: "properties" as const,
              label: "3. My Deeds & Lineage",
              icon: FolderKanban,
            },
            {
              id: "authority" as const,
              label: "4. Authority & Regulator Sandbox",
              icon: ShieldCheck,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[200px] py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                  active
                    ? "bg-[#064E3B] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === "marketplace" && (
          <Marketplace
            deals={deals}
            propertiesMap={propertiesMap}
            connectedAddress={address}
            onSelectDeal={handleOpenDeal}
            onGoToAuthority={() => setActiveTab("authority")}
          />
        )}

        {activeTab === "dealroom" && (
          <DealRoom
            deals={deals}
            selectedDealId={selectedDealId}
            onSelectDealId={setSelectedDealId}
            propertiesMap={propertiesMap}
            connectedAddress={address}
            citizen={citizen}
            pkrBalance={pkrBalance}
            addresses={addresses}
            activeChainId={activeChainId}
            onOpenConnectModal={() => setShowWalletModal(true)}
            onRefreshData={refreshAll}
            onGoToAuthority={() => setActiveTab("authority")}
          />
        )}

        {activeTab === "properties" && (
          <MyProperties
            allProperties={allProperties}
            connectedAddress={address}
            citizen={citizen}
            addresses={addresses}
            activeChainId={activeChainId}
            onOpenConnectModal={() => setShowWalletModal(true)}
            onRefreshData={refreshAll}
            onSelectDeal={handleOpenDeal}
            onGoToAuthority={() => setActiveTab("authority")}
          />
        )}

        {activeTab === "authority" && (
          <AuthorityPanel
            connectedAddress={address}
            citizen={citizen}
            allProperties={allProperties}
            addresses={addresses}
            activeChainId={activeChainId}
            onOpenConnectModal={() => setShowWalletModal(true)}
            onRefreshData={refreshAll}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 mt-12 py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <strong className="text-slate-800">Malkiat Protocol</strong> — Atomic P2P Real Estate
            Closing &amp; FBR Tax Settlement Engine for Pakistan (Avalanche Fuji Testnet • 43113)
          </div>
          <div>
            Production Migration Path: Permissioned Sovereign Avalanche L1 (ACP-77) + Teleporter ICM
          </div>
        </div>
      </footer>
    </div>
  );
}
