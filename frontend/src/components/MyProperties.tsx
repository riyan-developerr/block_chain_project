"use client";

import React, { useState } from "react";
import { useWriteContract, usePublicClient, useReadContract } from "wagmi";
import {
  FileText,
  History,
  Lock,
  AlertOctagon,
  Tag,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  ArrowUpRight,
  ExternalLink,
  CheckCircle,
} from "lucide-react";
import { CitizenRecord, OwnershipRecord, PropertyWithOwner } from "@/types/malkiat";
import {
  formatPKR,
  formatPakistaniUnits,
  parsePKRInput,
  shortenAddress,
  shortenHash,
  formatTimestamp,
} from "@/lib/format";
import {
  MalkiatAddresses,
  ATOMIC_PROPERTY_ESCROW_ABI,
  PROPERTY_TITLE_NFT_ABI,
  ZERO_ADDRESS,
} from "@/lib/contracts";
import { isAddress } from "viem";

interface MyPropertiesProps {
  allProperties: PropertyWithOwner[];
  connectedAddress?: `0x${string}`;
  citizen?: CitizenRecord;
  addresses: MalkiatAddresses;
  activeChainId: number;
  onOpenConnectModal: () => void;
  onRefreshData: () => void;
  onSelectDeal: (dealId: bigint) => void;
  onGoToAuthority: () => void;
}

export function MyProperties({
  allProperties,
  connectedAddress,
  citizen,
  addresses,
  activeChainId,
  onOpenConnectModal,
  onRefreshData,
  onSelectDeal,
  onGoToAuthority,
}: MyPropertiesProps) {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: activeChainId });

  const [selectedListTokenId, setSelectedListTokenId] = useState<bigint | null>(null);
  const [priceInputPKR, setPriceInputPKR] = useState("35000000");
  const [biyaanaPercent, setBiyaanaPercent] = useState("10");
  const [closingDays, setClosingDays] = useState("14");
  const [designatedBuyer, setDesignatedBuyer] = useState("");
  const [isListing, setIsListing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [lineageTokenId, setLineageTokenId] = useState<bigint>(
    allProperties[0]?.details.tokenId || 1n
  );

  const { data: lineageRecords } = useReadContract({
    chainId: activeChainId,
    address: addresses.PropertyTitleNFT,
    abi: PROPERTY_TITLE_NFT_ABI,
    functionName: "getOwnershipHistory",
    args: [lineageTokenId],
    query: {
      enabled:
        addresses.PropertyTitleNFT !== ZERO_ADDRESS && allProperties.length > 0,
    },
  });

  const ownedProperties = connectedAddress
    ? allProperties.filter(
        (p) => p.owner.toLowerCase() === connectedAddress.toLowerCase()
      )
    : [];

  const parsedPriceWei = parsePKRInput(priceInputPKR);
  const brokerSavedPreview = (parsedPriceWei * 400n) / 10000n;
  const sellerTaxBps = citizen?.isTaxFiler ? 300n : 600n;
  const sellerTaxPreview = (parsedPriceWei * sellerTaxBps) / 10000n;
  const sellerNetPreview =
    parsedPriceWei > sellerTaxPreview ? parsedPriceWei - sellerTaxPreview : 0n;

  async function handleListProperty(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedListTokenId || parsedPriceWei === 0n) return;
    setFeedback(null);

    const buyerTarget = designatedBuyer.trim()
      ? designatedBuyer.trim()
      : ZERO_ADDRESS;
    if (buyerTarget !== ZERO_ADDRESS && !isAddress(buyerTarget)) {
      setFeedback("Error: Invalid Designated Buyer wallet address.");
      return;
    }

    setIsListing(true);
    try {
      const biyaanaBps = Math.round(Number(biyaanaPercent) * 100);
      const windowSecs = BigInt(Number(closingDays) * 24 * 3600);

      const hash = await writeContractAsync({
        chainId: activeChainId,
        address: addresses.AtomicPropertyEscrow,
        abi: ATOMIC_PROPERTY_ESCROW_ABI,
        functionName: "listProperty",
        args: [
          selectedListTokenId,
          parsedPriceWei,
          biyaanaBps,
          windowSecs,
          buyerTarget as `0x${string}`,
        ],
      });

      if (publicClient) {
        await publicClient.waitForTransactionReceipt({ hash });
      }
      setFeedback(`Property #${selectedListTokenId.toString()} listed on P2P Marketplace!`);
      setSelectedListTokenId(null);
      onRefreshData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Listing failed";
      setFeedback(`Error: ${msg.slice(0, 140)}`);
    } finally {
      setIsListing(false);
    }
  }

  const typedLineage = (lineageRecords as OwnershipRecord[] | undefined) || [];
  const selectedLineageProperty = allProperties.find(
    (p) => p.details.tokenId === lineageTokenId
  );

  return (
    <div className="space-y-8">
      {/* Owned Titles Section */}
      <section
        aria-label="My Registered Property Deeds"
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-institutional"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-navy-700 bg-navy-50 px-2.5 py-0.5 rounded border border-navy-200">
              Custodial Title Portfolio
            </span>
            <h1 className="text-xl font-bold text-slate-900 mt-1.5">
              My Registered Pakistani Property Deeds ({ownedProperties.length})
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Restricted ERC-721 title deeds held by your NADRA-verified wallet. List directly P2P
              to eliminate 2%–4% broker fees.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToAuthority}
            className="text-xs font-bold px-4 py-2.5 rounded-xl bg-navy-50 text-navy-900 border border-navy-200 hover:bg-navy-100 transition cursor-pointer"
          >
            + Mint Demo Plot in Regulator Sandbox
          </button>
        </div>

        {!connectedAddress ? (
          <div className="p-10 text-center bg-slate-50 rounded-2xl border border-slate-200 text-sm text-slate-700 space-y-3">
            <p className="font-medium">
              Connect an Instant Sandbox Wallet or Core Wallet / MetaMask to view your Property
              Title Deeds.
            </p>
            <button
              type="button"
              onClick={onOpenConnectModal}
              className="bg-navy-800 text-white text-xs font-bold px-5 py-2.5 rounded-xl hover:bg-navy-700 cursor-pointer shadow-xs"
            >
              Connect Execution Wallet Now
            </button>
          </div>
        ) : ownedProperties.length === 0 ? (
          <div className="p-10 text-center bg-slate-50 rounded-2xl border border-slate-200">
            <FileText className="w-9 h-9 text-navy-600 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-900">
              No Property Title Deeds Owned by {shortenAddress(connectedAddress)} Yet
            </p>
            <p className="text-xs text-slate-600 mt-1 mb-5 max-w-md mx-auto">
              Mint a pre-filled DHA, Bahria Town, or CDA title deed in the Regulator Sandbox, or
              acquire a listed property from the P2P Marketplace.
            </p>
            <button
              type="button"
              onClick={onGoToAuthority}
              className="bg-navy-800 text-white text-xs font-bold px-5 py-2.5 rounded-xl hover:bg-navy-700 cursor-pointer shadow-xs"
            >
              Mint Verified Property Title →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {ownedProperties.map(({ details }) => (
              <article
                key={details.tokenId.toString()}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="px-4 py-3 bg-navy-900 text-white flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-navy-800 border border-navy-600 text-white">
                      {details.propertyCode}
                    </span>
                    <span className="text-xs text-emerald-300 font-mono font-semibold">
                      Deed NFT #{details.tokenId.toString()}
                    </span>
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-bold text-base text-slate-900">
                          {details.societyName}
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {details.city} • {details.plotType} • {details.areaDescription}
                        </p>
                      </div>
                      {!details.isEncumbered && !details.isLockedInEscrow && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                          <CheckCircle className="w-3 h-3 text-emerald-600" /> Clear Title
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/70">
                      <span>GIS: {details.gisCoordinates}</span>
                      <span>
                        NOC Fee: {(details.societyTransferFeeBps / 100).toFixed(2)}%
                      </span>
                    </div>

                    {details.isEncumbered && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 flex items-center gap-2 font-medium"
                      >
                        <AlertOctagon className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
                        <span>Frozen by Judicial Stay: {details.encumbranceReason}</span>
                      </div>
                    )}

                    {details.isLockedInEscrow && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Lock className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                          Locked in Active Escrow (Deal #{details.activeDealId.toString()})
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectDeal(details.activeDealId)}
                          className="font-bold text-navy-800 underline cursor-pointer"
                        >
                          Open Deal Room →
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setLineageTokenId(details.tokenId)}
                    className="text-xs font-bold text-navy-700 hover:text-navy-900 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Inspect Chain of Custody</span>
                  </button>

                  {!details.isLockedInEscrow && !details.isEncumbered && (
                    <button
                      type="button"
                      onClick={() => setSelectedListTokenId(details.tokenId)}
                      className="bg-navy-800 hover:bg-navy-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                    >
                      <Tag className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      <span>List Property P2P</span>
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 flex items-center gap-2 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Direct P2P Listing Form Drawer */}
        {selectedListTokenId !== null && (
          <form
            onSubmit={handleListProperty}
            className="mt-6 p-6 rounded-2xl bg-navy-50/50 border-2 border-navy-300 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-navy-200/70 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-navy-700">
                  Direct P2P Escrow Origination
                </span>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  Create Direct P2P Listing for Title Deed #{selectedListTokenId.toString()}
                </h2>
                <p className="text-xs text-slate-600">
                  Zero middleman commission. Title freezes automatically once Buyer locks Stage 1
                  Biyaana.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedListTokenId(null)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="list-asking-price"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Agreed Asking Consideration (PKR)
                </label>
                <input
                  id="list-asking-price"
                  type="number"
                  min="100000"
                  value={priceInputPKR}
                  onChange={(e) => setPriceInputPKR(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums"
                  required
                />
                <span className="text-[11px] text-emerald-800 font-bold mt-1 block">
                  {formatPakistaniUnits(parsedPriceWei)}
                </span>
              </div>

              <div>
                <label
                  htmlFor="list-biyaana-pct"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Stage 1 Biyaana Earnest Deposit (%)
                </label>
                <select
                  id="list-biyaana-pct"
                  value={biyaanaPercent}
                  onChange={(e) => setBiyaanaPercent(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
                >
                  <option value="10">10% Standard Pakistani Biyaana</option>
                  <option value="15">15% Earnest Deposit</option>
                  <option value="20">20% Earnest Deposit</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="list-closing-days"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Stage 2 Closing Window
                </label>
                <select
                  id="list-closing-days"
                  value={closingDays}
                  onChange={(e) => setClosingDays(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
                >
                  <option value="7">7 Calendar Days</option>
                  <option value="14">14 Calendar Days (Standard)</option>
                  <option value="30">30 Calendar Days</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="list-designated-buyer"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Optional Designated Buyer Wallet (Leave blank for Open Marketplace Listing)
              </label>
              <input
                id="list-designated-buyer"
                type="text"
                placeholder="0x... (optional private OTC deal counterparty)"
                value={designatedBuyer}
                onChange={(e) => setDesignatedBuyer(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
              />
            </div>

            {/* Live Seller Proceeds & Broker Savings Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-white border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">
                  Your FBR Sec. 236C Withholding (
                  {citizen?.isTaxFiler ? "3.0% Filer" : "6.0% Non-Filer"})
                </span>
                <span className="font-bold text-rose-700 font-mono text-sm tabular-nums mt-0.5 block">
                  - PKR {formatPKR(sellerTaxPreview)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Your Net Proceeds at Settlement</span>
                <span className="font-bold text-navy-900 font-mono text-sm tabular-nums mt-0.5 block">
                  PKR {formatPKR(sellerNetPreview)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Broker Commission Eliminated (4%)</span>
                <span className="font-bold text-emerald-700 font-mono text-sm tabular-nums mt-0.5 block">
                  PKR {formatPKR(brokerSavedPreview)} Saved
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isListing || !citizen?.isVerified}
              className="bg-navy-900 hover:bg-navy-800 disabled:opacity-50 text-white text-sm font-bold px-6 py-3 rounded-xl inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              {isListing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Publishing Listing on Avalanche...</span>
                </>
              ) : (
                <>
                  <span>Publish Direct P2P Listing</span>
                  <ArrowUpRight className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        )}
      </section>

      {/* Immutable On-Chain Ownership Lineage Explorer (Fard-e-Malkiat Chain of Custody) */}
      <section
        aria-label="Immutable On-Chain Title Lineage"
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-institutional space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
              Cryptographic Provenance • Fard-e-Malkiat
            </span>
            <h2 className="text-lg font-bold text-slate-900 mt-1.5 flex items-center gap-2">
              <History className="w-5 h-5 text-navy-700" aria-hidden="true" />
              <span>Immutable On-Chain Title Lineage (Chain of Custody)</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Inspect verifiable historical ownership from initial authority allotment through
              every atomic P2P closing or consortium biometric recovery.
            </p>
          </div>

          {allProperties.length > 0 && (
            <div>
              <label
                htmlFor="lineage-property-selector"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                Select Registered Deed
              </label>
              <select
                id="lineage-property-selector"
                value={lineageTokenId.toString()}
                onChange={(e) => setLineageTokenId(BigInt(e.target.value))}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50 text-slate-900"
              >
                {allProperties.map((p) => (
                  <option
                    key={p.details.tokenId.toString()}
                    value={p.details.tokenId.toString()}
                  >
                    Deed #{p.details.tokenId.toString()} — {p.details.propertyCode} (
                    {p.details.societyName})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Selected Title Particulars Summary */}
        {selectedLineageProperty && (
          <div className="p-4 rounded-xl bg-navy-900 text-white flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold block">
                Active Registered Title Holder
              </span>
              <span className="font-mono font-bold text-sm">
                {selectedLineageProperty.owner}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-300 block">
                  Jurisdiction &amp; Area
                </span>
                <span className="font-semibold">
                  {selectedLineageProperty.details.city} •{" "}
                  {selectedLineageProperty.details.areaDescription}
                </span>
              </div>
              {selectedLineageProperty.details.gisCoordinates && (
                <a
                  href={`https://www.google.com/maps?q=${encodeURIComponent(
                    selectedLineageProperty.details.gisCoordinates
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-600 text-emerald-300 font-mono text-xs inline-flex items-center gap-1"
                >
                  GIS Map <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}

        {typedLineage.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No lineage records found on-chain.</p>
        ) : (
          <div className="relative pl-6 border-l-2 border-navy-200 space-y-4">
            {typedLineage.map((entry, idx) => {
              const isLatest = idx === typedLineage.length - 1;
              return (
                <div
                  key={`${entry.timestamp.toString()}-${idx}`}
                  className={`relative p-4 rounded-xl border transition text-xs ${
                    isLatest
                      ? "bg-emerald-50/60 border-emerald-300 shadow-xs"
                      : "bg-slate-50/80 border-slate-200"
                  }`}
                >
                  <span
                    className={`absolute -left-[33px] top-4 w-4 h-4 rounded-full border-2 border-white shadow-xs ${
                      isLatest ? "bg-emerald-600" : "bg-navy-700"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-navy-900 text-white">
                          ENTRY #{idx + 1}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">
                          {entry.transferType}
                        </span>
                        {isLatest && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-[10px] uppercase">
                            Current Registered Owner
                          </span>
                        )}
                        {entry.dealId > 0n && (
                          <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-800 border border-navy-200 font-mono font-semibold text-[10px]">
                            Escrow Deal #{entry.dealId.toString()}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-700 font-mono pt-1">
                        <strong>Registered Wallet:</strong> {entry.owner}
                      </div>
                      <div className="text-slate-500 font-mono">
                        <strong>NADRA CNIC Keccak256:</strong> {shortenHash(entry.cnicHash, 14)}
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <div className="font-bold text-slate-900 text-sm tabular-nums">
                        {entry.pricePKR > 0n
                          ? formatPakistaniUnits(entry.pricePKR)
                          : "Consortium Biometric Re-Binding"}
                      </div>
                      <div className="text-slate-600 inline-flex items-center gap-1 mt-1">
                        <ShieldCheck
                          className="w-3.5 h-3.5 text-emerald-700"
                          aria-hidden="true"
                        />
                        <span>{formatTimestamp(entry.timestamp)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
