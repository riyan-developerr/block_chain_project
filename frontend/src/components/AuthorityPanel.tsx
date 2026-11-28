"use client";

import React, { useEffect, useState } from "react";
import { useWriteContract, usePublicClient } from "wagmi";
import { isAddress, parseUnits } from "viem";
import {
  Fingerprint,
  Building,
  Gavel,
  KeyRound,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Lock,
} from "lucide-react";
import { CitizenRecord, PropertyWithOwner } from "@/types/malkiat";
import {
  formatCnicInput,
  isValidCnic,
  computeCnicHash,
  shortenAddress,
} from "@/lib/format";
import {
  MalkiatAddresses,
  IDENTITY_REGISTRY_ABI,
  PROPERTY_TITLE_NFT_ABI,
} from "@/lib/contracts";

interface AuthorityPanelProps {
  connectedAddress?: `0x${string}`;
  citizen?: CitizenRecord;
  allProperties: PropertyWithOwner[];
  addresses: MalkiatAddresses;
  activeChainId: number;
  onOpenConnectModal: () => void;
  onRefreshData: () => void;
}

const SOCIETY_TEMPLATES = [
  {
    id: "dha-lhr",
    label: "DHA Lahore Phase 6 (1 Kanal Plot)",
    prefix: "PK-LHR-DHA6-C",
    societyName: "DHA Lahore Phase 6",
    city: "Lahore",
    plotType: "Residential Plot",
    areaDescription: "1 Kanal (500 Sq. Yards)",
    gisCoordinates: "31.4697, 74.4422",
    feeBps: 50,
    valuationPKR: "45000000",
    treasuryKey: "dhaTreasury" as const,
  },
  {
    id: "bahria-rwp",
    label: "Bahria Town Phase 8 Rawalpindi (10 Marla)",
    prefix: "PK-RWP-BT8-B",
    societyName: "Bahria Town Phase 8",
    city: "Rawalpindi",
    plotType: "Residential Plot",
    areaDescription: "10 Marla (250 Sq. Yards)",
    gisCoordinates: "33.4952, 73.0914",
    feeBps: 50,
    valuationPKR: "18500000",
    treasuryKey: "bahriaTreasury" as const,
  },
  {
    id: "cda-isb",
    label: "CDA Sector F-7/2 Islamabad (600 Sq. Yds)",
    prefix: "PK-ISB-CDA-F72",
    societyName: "CDA Sector F-7/2 Islamabad",
    city: "Islamabad",
    plotType: "Residential House/Plot",
    areaDescription: "600 Sq. Yards (1.2 Kanal)",
    gisCoordinates: "33.7215, 73.0581",
    feeBps: 75,
    valuationPKR: "95000000",
    treasuryKey: "cdaTreasury" as const,
  },
  {
    id: "dha-khi",
    label: "DHA Karachi Phase 8 Zone B (500 Sq. Yds)",
    prefix: "PK-KHI-DHA8-ZB",
    societyName: "DHA Karachi Phase 8",
    city: "Karachi",
    plotType: "Commercial / Residential Plot",
    areaDescription: "500 Sq. Yards",
    gisCoordinates: "24.7936, 67.0642",
    feeBps: 50,
    valuationPKR: "68000000",
    treasuryKey: "dhaTreasury" as const,
  },
];

function makeRandomCode(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 8999);
  return `${prefix}-${num}`;
}

export function AuthorityPanel({
  connectedAddress,
  citizen,
  allProperties,
  addresses,
  activeChainId,
  onOpenConnectModal,
  onRefreshData,
}: AuthorityPanelProps) {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: activeChainId });

  // 1. KYC & FBR State
  const [kycWallet, setKycWallet] = useState<string>(connectedAddress || "");
  const [cnicFormatted, setCnicFormatted] = useState<string>("35202-5839201-7");
  const [isFilerSelect, setIsFilerSelect] = useState<boolean>(true);

  // 2. Mint Plot State
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("dha-lhr");
  const [mintOwner, setMintOwner] = useState<string>(connectedAddress || "");
  const [propertyCode, setPropertyCode] = useState<string>("PK-LHR-DHA6-C-2048");
  const [societyName, setSocietyName] = useState<string>("DHA Lahore Phase 6");
  const [city, setCity] = useState<string>("Lahore");
  const [plotType, setPlotType] = useState<string>("Residential Plot");
  const [areaDesc, setAreaDesc] = useState<string>("1 Kanal (500 Sq. Yards)");
  const [gisCoords, setGisCoords] = useState<string>("31.4697, 74.4422");
  const [feeBps, setFeeBps] = useState<number>(50);
  const [valuationPKR, setValuationPKR] = useState<string>("45000000");

  // 3. Court Stay State
  const [stayTokenId, setStayTokenId] = useState<string>("1");
  const [stayReason, setStayReason] = useState<string>(
    "Lahore High Court Civil Stay Order #WP-4412/2026"
  );

  // 4. Lost Wallet Recovery State
  const [recoverTokenId, setRecoverTokenId] = useState<string>("1");
  const [newRecoveryWallet, setNewRecoveryWallet] = useState<string>("");
  const [recoveryOrderRef, setRecoveryOrderRef] = useState<string>(
    "PLRA-BIOMETRIC-RECOVERY-2026-108"
  );

  const [busyCard, setBusyCard] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (connectedAddress) {
      if (!kycWallet) setKycWallet(connectedAddress);
      if (!mintOwner) setMintOwner(connectedAddress);
    }
  }, [connectedAddress, kycWallet, mintOwner]);

  function applyTemplate(templateId: string) {
    setSelectedTemplateId(templateId);
    const tpl = SOCIETY_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setPropertyCode(makeRandomCode(tpl.prefix));
    setSocietyName(tpl.societyName);
    setCity(tpl.city);
    setPlotType(tpl.plotType);
    setAreaDesc(tpl.areaDescription);
    setGisCoords(tpl.gisCoordinates);
    setFeeBps(tpl.feeBps);
    setValuationPKR(tpl.valuationPKR);
  }

  function generateRandomCnic() {
    const p1 = String(Math.floor(31000 + Math.random() * 30000));
    const p2 = String(Math.floor(1000000 + Math.random() * 8999999));
    const p3 = String(Math.floor(1 + Math.random() * 8));
    setCnicFormatted(`${p1}-${p2}-${p3}`);
  }

  const cnicHashPreview = isValidCnic(cnicFormatted)
    ? computeCnicHash(cnicFormatted)
    : null;

  async function handleRegisterCitizen(e: React.FormEvent) {
    e.preventDefault();
    if (!connectedAddress) {
      onOpenConnectModal();
      return;
    }
    if (!isAddress(kycWallet) || !cnicHashPreview) {
      setToast("Error: Enter a valid wallet address and 13-digit CNIC.");
      return;
    }
    setBusyCard("kyc");
    setToast(null);
    try {
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.IdentityRegistry,
        abi: IDENTITY_REGISTRY_ABI,
        functionName: "registerCitizen",
        args: [kycWallet as `0x${string}`, cnicHashPreview, isFilerSelect],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setToast(
        `Citizen verified on-chain (${isFilerSelect ? "FBR Filer" : "Non-Filer"})! Tx: ${hash.slice(0, 10)}...`
      );
      onRefreshData();
    } catch (err: unknown) {
      setToast(`Error: ${err instanceof Error ? err.message.slice(0, 140) : "Failed"}`);
    } finally {
      setBusyCard(null);
    }
  }

  async function handleToggleConnectedFiler() {
    if (!connectedAddress) {
      onOpenConnectModal();
      return;
    }
    if (!citizen?.isVerified) return;
    setBusyCard("toggleFiler");
    setToast(null);
    try {
      const nextStatus = !citizen.isTaxFiler;
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.IdentityRegistry,
        abi: IDENTITY_REGISTRY_ABI,
        functionName: "setTaxFilerStatus",
        args: [connectedAddress, nextStatus],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setToast(
        `FBR Active Taxpayer Status switched to ${
          nextStatus ? "FILER (3% 236C / 3% 236K)" : "NON-FILER (6% 236C / 10.5% 236K)"
        }!`
      );
      onRefreshData();
    } catch (err: unknown) {
      setToast(`Error: ${err instanceof Error ? err.message.slice(0, 140) : "Failed"}`);
    } finally {
      setBusyCard(null);
    }
  }

  async function handleMintPlot(e: React.FormEvent) {
    e.preventDefault();
    if (!connectedAddress) {
      onOpenConnectModal();
      return;
    }
    if (!isAddress(mintOwner)) {
      setToast("Error: Enter a valid recipient wallet address.");
      return;
    }
    setBusyCard("mint");
    setToast(null);
    try {
      const tpl =
        SOCIETY_TEMPLATES.find((t) => t.id === selectedTemplateId) || SOCIETY_TEMPLATES[0];
      const societyTreasury = addresses[tpl.treasuryKey];
      const metaJson = JSON.stringify({
        name: `${propertyCode} — ${societyName}`,
        description: `${areaDesc} ${plotType} in ${societyName}, ${city}, Pakistan.`,
        attributes: [
          { trait_type: "Property Code", value: propertyCode },
          { trait_type: "Society", value: societyName },
          { trait_type: "City", value: city },
          { trait_type: "Area", value: areaDesc },
          { trait_type: "GIS", value: gisCoords },
        ],
      });
      const metadataURI = `data:application/json;base64,${btoa(metaJson)}`;

      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.PropertyTitleNFT,
        abi: PROPERTY_TITLE_NFT_ABI,
        functionName: "mintPropertyTitle",
        args: [
          {
            initialOwner: mintOwner as `0x${string}`,
            propertyCode,
            societyName,
            city,
            plotType,
            areaDescription: areaDesc,
            gisCoordinates: gisCoords,
            societyTreasury,
            societyTransferFeeBps: feeBps,
            initialValuationPKR: parseUnits(valuationPKR, 18),
            metadataURI,
          },
        ],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setToast(`Minted Property Title Deed ${propertyCode} to ${shortenAddress(mintOwner)}!`);
      setPropertyCode(makeRandomCode(tpl.prefix));
      onRefreshData();
    } catch (err: unknown) {
      setToast(`Error: ${err instanceof Error ? err.message.slice(0, 150) : "Mint failed"}`);
    } finally {
      setBusyCard(null);
    }
  }

  async function handleSetEncumbrance(encumbered: boolean) {
    if (!connectedAddress) {
      onOpenConnectModal();
      return;
    }
    setBusyCard("stay");
    setToast(null);
    try {
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.PropertyTitleNFT,
        abi: PROPERTY_TITLE_NFT_ABI,
        functionName: "setEncumbrance",
        args: [BigInt(stayTokenId), encumbered, encumbered ? stayReason : ""],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setToast(
        encumbered
          ? `High Court Stay Order placed on Title #${stayTokenId}! All transfers blocked.`
          : `Court Stay lifted on Title #${stayTokenId}.`
      );
      onRefreshData();
    } catch (err: unknown) {
      setToast(`Error: ${err instanceof Error ? err.message.slice(0, 140) : "Action failed"}`);
    } finally {
      setBusyCard(null);
    }
  }

  async function handleLostWalletRecovery(e: React.FormEvent) {
    e.preventDefault();
    if (!connectedAddress) {
      onOpenConnectModal();
      return;
    }
    if (!isAddress(newRecoveryWallet)) {
      setToast("Error: Enter a valid NADRA-verified destination wallet.");
      return;
    }
    setBusyCard("recovery");
    setToast(null);
    try {
      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.PropertyTitleNFT,
        abi: PROPERTY_TITLE_NFT_ABI,
        functionName: "recoverLostWalletTitle",
        args: [
          BigInt(recoverTokenId),
          newRecoveryWallet as `0x${string}`,
          recoveryOrderRef,
        ],
      });
      if (publicClient) await publicClient.waitForTransactionReceipt({ hash });
      setToast(
        `Consortium Key Recovery executed! Title #${recoverTokenId} transferred to ${shortenAddress(
          newRecoveryWallet
        )}.`
      );
      onRefreshData();
    } catch (err: unknown) {
      setToast(`Error: ${err instanceof Error ? err.message.slice(0, 150) : "Recovery failed"}`);
    } finally {
      setBusyCard(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Institutional Regulator & Governance Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-institutional flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-navy-800 bg-navy-50 border border-navy-200 px-2.5 py-0.5 rounded">
              Sovereign Consortium Governance Console
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
              Reviewer Sandbox Unlocked
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            NADRA KYC, FBR Active Taxpayer Oracle, Title Minting &amp; Judicial Controls
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            In production on the Permissioned Avalanche L1 (ACP-77), these operations require
            multi-agency validator consensus (PLRA, FBR, NADRA, High Court Registrar). On Testnet,
            sandbox permissions allow auditors to test every compliance state directly.
          </p>
        </div>

        {connectedAddress && citizen?.isVerified && (
          <button
            type="button"
            onClick={handleToggleConnectedFiler}
            disabled={busyCard === "toggleFiler"}
            className="bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold px-4 py-3 rounded-xl inline-flex items-center gap-2 transition cursor-pointer shadow-xs shrink-0"
          >
            {busyCard === "toggleFiler" ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            )}
            <span>
              1-Click Toggle My FBR ATL Tier (
              {citizen.isTaxFiler ? "Switch to Non-Filer" : "Switch to Filer"})
            </span>
          </button>
        )}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 flex items-center gap-2.5 font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span className="break-all">{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: NADRA Verisys Citizen KYC & FBR Status */}
        <form
          onSubmit={handleRegisterCitizen}
          className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-institutional flex flex-col justify-between"
        >
          <div>
            <div className="bg-navy-900 text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <Fingerprint className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">
                    1. NADRA Citizen KYC &amp; FBR ATL Registration
                  </h2>
                </div>
              </div>
              <span className="text-[10px] font-mono text-emerald-300 uppercase">
                IdentityRegistry.sol
              </span>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Hashes the 13-digit CNIC client-side (<code className="font-mono">keccak256</code>)
                so zero plaintext PII is ever stored on the blockchain while enforcing 1-CNIC-per-wallet
                anti-Sybil uniqueness.
              </p>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="kyc-wallet-input" className="text-xs font-semibold text-slate-700">
                    Target Citizen Wallet Address
                  </label>
                  {connectedAddress && (
                    <button
                      type="button"
                      onClick={() => setKycWallet(connectedAddress)}
                      className="text-[11px] font-bold text-navy-700 hover:underline cursor-pointer"
                    >
                      Use My Connected Wallet
                    </button>
                  )}
                </div>
                <input
                  id="kyc-wallet-input"
                  type="text"
                  value={kycWallet}
                  onChange={(e) => setKycWallet(e.target.value)}
                  placeholder="0x..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="kyc-cnic-input" className="text-xs font-semibold text-slate-700">
                      Pakistani CNIC (13 Digits)
                    </label>
                    <button
                      type="button"
                      onClick={generateRandomCnic}
                      className="text-[11px] font-bold text-navy-700 hover:underline cursor-pointer"
                    >
                      Generate Sample CNIC
                    </button>
                  </div>
                  <input
                    id="kyc-cnic-input"
                    type="text"
                    value={cnicFormatted}
                    onChange={(e) => setCnicFormatted(formatCnicInput(e.target.value))}
                    placeholder="35202-1234567-1"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="kyc-atl-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    FBR Active Taxpayer List (ATL)
                  </label>
                  <select
                    id="kyc-atl-select"
                    value={isFilerSelect ? "filer" : "nonfiler"}
                    onChange={(e) => setIsFilerSelect(e.target.value === "filer")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="filer">FILER — 3% Seller (236C) / 3% Buyer (236K)</option>
                    <option value="nonfiler">
                      NON-FILER — 6% Seller (236C) / 10.5% Buyer (236K)
                    </option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-700 break-all">
                <span className="font-sans font-bold text-navy-900 flex items-center gap-1.5 mb-1">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Client-Side Privacy Hash Preview (keccak256):
                </span>
                {cnicHashPreview || "Enter full 13-digit CNIC (XXXXX-XXXXXXX-X)"}
              </div>
            </div>
          </div>

          <div className="px-6 pb-6">
            <button
              type="submit"
              disabled={busyCard === "kyc" || !cnicHashPreview}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
            >
              {busyCard === "kyc" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Recording On-Chain KYC Attestation...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Register &amp; Verify Citizen Identity</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Card 2: Land Registrar Property Title Minting */}
        <form
          onSubmit={handleMintPlot}
          className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-institutional flex flex-col justify-between"
        >
          <div>
            <div className="bg-navy-900 text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-navy-700 text-emerald-300 border border-navy-600">
                  <Building className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">
                    2. Land Registrar — Mint Verified Property Title Deed
                  </h2>
                </div>
              </div>
              <span className="text-[10px] font-mono text-emerald-300 uppercase">
                PropertyTitleNFT.sol
              </span>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Allot a verified DHA, Bahria Town, or CDA property title deed (recipient wallet
                must be NADRA verified in Card 1).
              </p>

              <div>
                <label
                  htmlFor="mint-template-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Housing Authority Preset Template
                </label>
                <select
                  id="mint-template-select"
                  value={selectedTemplateId}
                  onChange={(e) => applyTemplate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50"
                >
                  {SOCIETY_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="mint-owner-input" className="text-xs font-semibold text-slate-700">
                      Initial Title Allottee Wallet
                    </label>
                    {connectedAddress && (
                      <button
                        type="button"
                        onClick={() => setMintOwner(connectedAddress)}
                        className="text-[11px] font-bold text-navy-700 hover:underline cursor-pointer"
                      >
                        Use Mine
                      </button>
                    )}
                  </div>
                  <input
                    id="mint-owner-input"
                    type="text"
                    value={mintOwner}
                    onChange={(e) => setMintOwner(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="mint-code-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Unique Land Registry Code
                  </label>
                  <input
                    id="mint-code-input"
                    type="text"
                    value={propertyCode}
                    onChange={(e) => setPropertyCode(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label htmlFor="mint-city-input" className="block text-slate-700 font-semibold mb-1">
                    City
                  </label>
                  <input
                    id="mint-city-input"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label htmlFor="mint-area-input" className="block text-slate-700 font-semibold mb-1">
                    Measured Area
                  </label>
                  <input
                    id="mint-area-input"
                    type="text"
                    value={areaDesc}
                    onChange={(e) => setAreaDesc(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="mint-gis-input" className="block text-slate-700 font-semibold mb-1">
                    GIS Coordinates
                  </label>
                  <input
                    id="mint-gis-input"
                    type="text"
                    value={gisCoords}
                    onChange={(e) => setGisCoords(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6">
            <button
              type="submit"
              disabled={busyCard === "mint"}
              className="w-full py-3 rounded-xl bg-navy-800 hover:bg-navy-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
            >
              {busyCard === "mint" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Minting Property Title Deed NFT...</span>
                </>
              ) : (
                <>
                  <Building className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                  <span>Mint Official Pakistani Property Title NFT</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Card 3: High Court Stay / Encumbrance Freeze */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-institutional flex flex-col justify-between">
          <div>
            <div className="bg-navy-900 text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  <Gavel className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">
                    3. Judicial High Court Stay / Encumbrance Freeze
                  </h2>
                </div>
              </div>
              <span className="text-[10px] font-mono text-rose-300 uppercase">
                LEGAL_STAY_ROLE
              </span>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Places an immediate on-chain judicial injunction on disputed properties, blocking
                closing settlement and enabling 100% Buyer escrow refund protection.
              </p>

              <div>
                <label htmlFor="stay-token-select" className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Registered Property Title
                </label>
                <select
                  id="stay-token-select"
                  value={stayTokenId}
                  onChange={(e) => setStayTokenId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50"
                >
                  {allProperties.map((p) => (
                    <option key={p.details.tokenId.toString()} value={p.details.tokenId.toString()}>
                      Deed #{p.details.tokenId.toString()} — {p.details.propertyCode}{" "}
                      {p.details.isEncumbered ? "[JUDICIAL STAY FROZEN]" : "[CLEAR TITLE]"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="stay-reason-input" className="block text-xs font-semibold text-slate-700 mb-1">
                  High Court Writ / NAB Reference / Mortgage Lien Citation
                </label>
                <input
                  id="stay-reason-input"
                  type="text"
                  value={stayReason}
                  onChange={(e) => setStayReason(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="px-6 pb-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSetEncumbrance(true)}
              disabled={busyCard === "stay" || allProperties.length === 0}
              className="py-3 px-3 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shadow-xs"
            >
              Place Court Stay Freeze
            </button>
            <button
              type="button"
              onClick={() => handleSetEncumbrance(false)}
              disabled={busyCard === "stay" || allProperties.length === 0}
              className="py-3 px-3 rounded-xl border-2 border-emerald-700 text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 text-xs font-bold transition cursor-pointer"
            >
              Lift Court Stay (Clear Title)
            </button>
          </div>
        </div>

        {/* Card 4: Consortium Lost-Wallet Key Recovery */}
        <form
          onSubmit={handleLostWalletRecovery}
          className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-institutional flex flex-col justify-between"
        >
          <div>
            <div className="bg-navy-900 text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">
                    4. Consortium Biometric Lost-Wallet Key Recovery
                  </h2>
                </div>
              </div>
              <span className="text-[10px] font-mono text-amber-300 uppercase">
                RECOVERY_ROLE
              </span>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Restores property deed custody if a citizen loses private keys following in-person
                NADRA biometric verification, recording an immutable{" "}
                <code className="font-mono">CONSORTIUM_RECOVERY</code> entry in the title lineage.
              </p>

              <div>
                <label htmlFor="recover-token-select" className="block text-xs font-semibold text-slate-700 mb-1">
                  Property Title to Recover (Must Not Be Locked in Active Escrow)
                </label>
                <select
                  id="recover-token-select"
                  value={recoverTokenId}
                  onChange={(e) => setRecoverTokenId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50"
                >
                  {allProperties.map((p) => (
                    <option key={p.details.tokenId.toString()} value={p.details.tokenId.toString()}>
                      Deed #{p.details.tokenId.toString()} — {p.details.propertyCode} (Owner:{" "}
                      {shortenAddress(p.owner)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="recover-wallet-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    New NADRA-Verified Wallet
                  </label>
                  <input
                    id="recover-wallet-input"
                    type="text"
                    value={newRecoveryWallet}
                    onChange={(e) => setNewRecoveryWallet(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="recover-order-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Registrar Recovery Order ID
                  </label>
                  <input
                    id="recover-order-input"
                    type="text"
                    value={recoveryOrderRef}
                    onChange={(e) => setRecoveryOrderRef(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6">
            <button
              type="submit"
              disabled={busyCard === "recovery" || allProperties.length === 0}
              className="w-full py-3 rounded-xl bg-navy-900 hover:bg-navy-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
            >
              {busyCard === "recovery" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Executing Consortium Recovery...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>Recover Property Title to Verified Wallet</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
