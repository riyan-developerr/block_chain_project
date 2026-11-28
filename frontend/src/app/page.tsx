"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAccount, useReadContract } from "wagmi";
import {
  ShieldCheck,
  Lock,
  Landmark,
  Gavel,
  AlertCircle,
  Terminal,
  FolderKanban,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { HowItWorks } from "@/components/HowItWorks";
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

type WorkspacePanel = "my-deeds" | "authority";

export default function HomePage() {
  const { address, chainId: walletChainId, isConnected } = useAccount();

  const initialDefaultChain = useMemo(() => {
    const fujiAddrs = getContractAddresses(43113);
    if (isProtocolDeployedOnChain(fujiAddrs)) return 43113;
    const localAddrs = getContractAddresses(31337);
    if (isProtocolDeployedOnChain(localAddrs)) return 31337;
    return 43113;
  }, []);

  const [selectedChainId, setSelectedChainId] = useState<number>(initialDefaultChain);
  const [showWalletModal, setShowWalletModal] = useState<boolean>(false);
  const [showRaastModal, setShowRaastModal] = useState<boolean>(false);
  const [workspacePanel, setWorkspacePanel] = useState<WorkspacePanel>("my-deeds");
  const [selectedDealId, setSelectedDealId] = useState<bigint | null>(null);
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

  // On-Chain Reads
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

  const { data: rawAllProperties, refetch: refetchProperties } = useReadContract({
    chainId: activeChainId,
    address: addresses.PropertyTitleNFT,
    abi: PROPERTY_TITLE_NFT_ABI,
    functionName: "getAllProperties",
    query: {
      enabled: isClient && deployed,
    },
  });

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

  const settledDealsCount = deals.filter((d) => d.state === 4).length;

  function scrollToId(id: string) {
    if (typeof window !== "undefined") {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    }
  }

  function handleNavigateSection(
    section: "how-it-works" | "properties" | "deal-room" | "my-deeds" | "authority"
  ) {
    if (section === "my-deeds") {
      setWorkspacePanel("my-deeds");
      scrollToId("workspace");
      return;
    }
    if (section === "authority") {
      setWorkspacePanel("authority");
      scrollToId("workspace");
      return;
    }
    scrollToId(section);
  }

  function handleSelectDealFromCard(dealId: bigint) {
    setSelectedDealId(dealId);
    scrollToId("deal-room");
  }

  function handleGoToAuthority() {
    setWorkspacePanel("authority");
    scrollToId("workspace");
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        citizen={citizen}
        pkrBalance={pkrBalance}
        addresses={addresses}
        activeChainId={activeChainId}
        onSelectChainId={setSelectedChainId}
        showWalletModal={showWalletModal}
        setShowWalletModal={setShowWalletModal}
        showRaastModal={showRaastModal}
        setShowRaastModal={setShowRaastModal}
        onRefreshData={refreshAll}
        onNavigateSection={handleNavigateSection}
      />

      {/* 1. Hero Section */}
      <Hero
        totalDeeds={allProperties.length}
        onExplore={() => scrollToId("properties")}
        onHowItWorks={() => scrollToId("how-it-works")}
      />

      {/* Optional Undeployed Chain Alert */}
      {!deployed && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-8">
          <div
            role="alert"
            className="bg-white rounded-2xl border border-amber-300 p-5 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Selected Network Has No Deployed Contracts Yet
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Switch to Avalanche Fuji (43113) or deploy locally using{" "}
                  <code className="font-mono">npx hardhat run scripts/deploy.ts</code>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedChainId(43113)}
              className="px-4 py-2 rounded-full bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer"
            >
              Switch to Avalanche Fuji (43113)
            </button>
          </div>
        </div>
      )}

      {/* 2. Sequential 4-Step Protocol Guide */}
      <HowItWorks
        isConnected={isConnected}
        citizen={citizen}
        pkrBalance={pkrBalance}
        settledCount={settledDealsCount}
        onConnect={() => setShowWalletModal(true)}
        onOpenRaast={() => setShowRaastModal(true)}
        onGoToRegulator={handleGoToAuthority}
        onGoToDealRoom={() => scrollToId("deal-room")}
      />

      {/* 3. Direct P2P Properties Marketplace Section */}
      <section id="properties" className="scroll-mt-16 py-16 sm:py-20 border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Section 01 • Direct P2P Marketplace
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Verified Pakistani Properties
              </h2>
              <p className="mt-1.5 text-sm sm:text-base text-slate-600 max-w-2xl">
                Every listed deed is verified on-chain against court stays and double-selling. Pick
                a property to review its live FBR tax split and close directly.
              </p>
            </div>
            {totalBrokerSaved > 0n && (
              <div className="text-left sm:text-right">
                <span className="text-xs text-slate-500 block">
                  Broker Commissions Saved Across Listings
                </span>
                <span className="text-lg font-bold text-emerald-700 tabular-nums">
                  {formatPakistaniUnits(totalBrokerSaved)}
                </span>
              </div>
            )}
          </div>

          <Marketplace
            deals={deals}
            propertiesMap={propertiesMap}
            connectedAddress={address}
            onSelectDeal={handleSelectDealFromCard}
            onGoToAuthority={handleGoToAuthority}
          />
        </div>
      </section>

      {/* 4. 2-Stage Atomic Closing & Escrow Room Section */}
      <section
        id="deal-room"
        className="scroll-mt-16 py-16 sm:py-20 bg-white border-b border-slate-200/80"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
              Section 02 • Atomic Escrow Engine
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              2-Stage Property Closing Room
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 max-w-2xl">
              Execute Stage 1 (10% Biyaana title lock) and Stage 2 (1-click atomic settlement of
              principal, FBR Section 236C/236K taxes, Society NOC fee, and digital Title Deed).
            </p>
          </div>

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
            onGoToAuthority={handleGoToAuthority}
          />
        </div>
      </section>

      {/* 5. Citizen Portfolio & Regulator Sandbox Section */}
      <section id="workspace" className="scroll-mt-16 py-16 sm:py-20 border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Section 03 • Ownership &amp; Governance
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {workspacePanel === "my-deeds"
                  ? "My Property Deeds & Title Lineage"
                  : "Regulator & Authority Sandbox"}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 max-w-xl">
                {workspacePanel === "my-deeds"
                  ? "Inspect immutable Fard-e-Malkiat chain-of-custody history or list your owned title deeds directly P2P."
                  : "Verify NADRA CNIC hashes, toggle FBR Filer/Non-Filer status, mint demo DHA/Bahria/CDA plots, or test judicial stays and key recovery."}
              </p>
            </div>

            {/* Clean 2-Option Segmented Pill Switcher */}
            <div
              role="tablist"
              aria-label="Ownership and Regulator Tools"
              className="inline-flex rounded-full bg-slate-200/80 p-1 self-start sm:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={workspacePanel === "my-deeds"}
                onClick={() => setWorkspacePanel("my-deeds")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  workspacePanel === "my-deeds"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FolderKanban className="w-4 h-4" aria-hidden="true" />
                <span>My Deeds &amp; Lineage</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workspacePanel === "authority"}
                onClick={() => setWorkspacePanel("authority")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  workspacePanel === "authority"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Regulator Sandbox</span>
              </button>
            </div>
          </div>

          {workspacePanel === "my-deeds" ? (
            <MyProperties
              allProperties={allProperties}
              connectedAddress={address}
              citizen={citizen}
              addresses={addresses}
              activeChainId={activeChainId}
              onOpenConnectModal={() => setShowWalletModal(true)}
              onRefreshData={refreshAll}
              onSelectDeal={handleSelectDealFromCard}
              onGoToAuthority={() => setWorkspacePanel("authority")}
            />
          ) : (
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
        </div>
      </section>

      {/* 6. Institutional Architecture & Security Guarantees */}
      <section className="py-16 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Anti-Double-Selling Protection
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Off-escrow ERC-721 transfers are blocked at the smart contract level. Once a buyer
                locks 10% Biyaana, the title cannot be pledged or sold to anyone else.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Landmark className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Automated FBR 236C &amp; 236K Splits
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Withholding taxes for Filers and Non-Filers, plus Housing Society NOC fees, are
                calculated on-chain and routed to treasury addresses in the same block as title
                transfer.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Gavel className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Judicial Stay &amp; Key Recovery
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                High Court stay orders freeze disputed deeds immediately and unlock 100% buyer
                refunds, while biometric consortium recovery protects citizens who lose wallet keys.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Minimalist Institutional Footer */}
      <footer className="bg-navy-950 text-slate-400 border-t border-white/10 py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-emerald-500 text-navy-950 font-bold flex items-center justify-center text-xs">
              M
            </span>
            <span className="text-slate-300">
              <strong className="text-white">Malkiat</strong> — Atomic Real Estate Closing Protocol
              for Pakistan (Avalanche Fuji • 43113)
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
            <Terminal className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Fuji C-Chain MVP → Sovereign Permissioned Avalanche L1 (ACP-77)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
