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
  const [priceInputPKR, setPriceInputPKR] = useState("35000000"); // 3.5 Crore PKR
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

  return (
    <div className="space-y-8">
      {/* Owned Titles Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              My Registered Pakistani Property Deeds ({ownedProperties.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Restricted ERC-721 titles held by your NADRA-verified wallet. List directly P2P to
              save 2%–4% broker fees.
            </p>
          </div>
          <button
            onClick={onGoToAuthority}
            className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-emerald-50 text-[#064E3B] border border-emerald-200 hover:bg-emerald-100 transition"
          >
            + Mint Demo Plot in Authority Panel
          </button>
        </div>

        {!connectedAddress ? (
          <div className="p-8 text-center bg-slate-50 rounded-lg border border-slate-200 text-sm text-slate-600 space-y-3">
            <p>Connect an Instant Demo Wallet or Core Wallet / MetaMask to view your Property Title NFTs.</p>
            <button
              type="button"
              onClick={onOpenConnectModal}
              className="bg-[#064E3B] text-white text-xs font-bold px-4 py-2 rounded-lg hover:bg-emerald-800 cursor-pointer"
            >
              Connect Wallet Now
            </button>
          </div>
        ) : ownedProperties.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-lg border border-slate-200">
            <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">
              No Property Title Deeds Owned by {shortenAddress(connectedAddress)} Yet
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Mint a pre-filled DHA, Bahria Town, or CDA title in the Authority Sandbox, or buy a
              listed plot from the Marketplace!
            </p>
            <button
              onClick={onGoToAuthority}
              className="bg-[#064E3B] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-emerald-800"
            >
              Mint Verified Property Title
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ownedProperties.map(({ details }) => (
              <div
                key={details.tokenId.toString()}
                className="rounded-xl border border-slate-200 p-4 bg-slate-50/50 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-white border border-slate-200 text-slate-900">
                      {details.propertyCode}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      Deed NFT #{details.tokenId.toString()}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-slate-900">{details.societyName}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {details.city} • {details.plotType} • {details.areaDescription}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 mt-1">
                    GIS: {details.gisCoordinates} | Society Fee:{" "}
                    {(details.societyTransferFeeBps / 100).toFixed(2)}%
                  </p>

                  {details.isEncumbered && (
                    <div className="mt-3 p-2.5 rounded bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                      <AlertOctagon className="w-4 h-4 shrink-0" />
                      <span>Frozen by Court Stay: {details.encumbranceReason}</span>
                    </div>
                  )}

                  {details.isLockedInEscrow && (
                    <div className="mt-3 p-2.5 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        Locked in Escrow (Deal #{details.activeDealId.toString()})
                      </span>
                      <button
                        onClick={() => onSelectDeal(details.activeDealId)}
                        className="font-bold underline"
                      >
                        View Deal
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200/70">
                  <button
                    onClick={() => setLineageTokenId(details.tokenId)}
                    className="text-xs font-semibold text-slate-600 hover:text-[#064E3B] inline-flex items-center gap-1"
                  >
                    <History className="w-3.5 h-3.5" /> Inspect Lineage
                  </button>

                  {!details.isLockedInEscrow && !details.isEncumbered && (
                    <button
                      onClick={() => setSelectedListTokenId(details.tokenId)}
                      className="bg-[#064E3B] hover:bg-emerald-800 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition"
                    >
                      <Tag className="w-3.5 h-3.5" /> List Property P2P
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {feedback && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#064E3B]" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Direct P2P Listing Form Drawer */}
        {selectedListTokenId !== null && (
          <form
            onSubmit={handleListProperty}
            className="mt-6 p-5 rounded-xl bg-emerald-50/50 border-2 border-[#064E3B]/30 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Create Direct P2P Listing for Title Deed #{selectedListTokenId.toString()}
                </h3>
                <p className="text-xs text-slate-600">
                  Zero middleman commission. Title locks automatically once Buyer deposits Biyaana.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedListTokenId(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Asking Price (PKR)
                </label>
                <input
                  type="number"
                  min="100000"
                  value={priceInputPKR}
                  onChange={(e) => setPriceInputPKR(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                  required
                />
                <span className="text-[11px] text-[#064E3B] font-semibold mt-1 block">
                  {formatPakistaniUnits(parsedPriceWei)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stage 1 Biyaana Earnest Deposit (%)
                </label>
                <select
                  value={biyaanaPercent}
                  onChange={(e) => setBiyaanaPercent(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="10">10% Standard Pakistani Biyaana</option>
                  <option value="15">15% Earnest Deposit</option>
                  <option value="20">20% Earnest Deposit</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stage 2 Closing Window
                </label>
                <select
                  value={closingDays}
                  onChange={(e) => setClosingDays(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="7">7 Days</option>
                  <option value="14">14 Days (Standard)</option>
                  <option value="30">30 Days</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Designated Buyer Wallet (Leave blank for Open Marketplace Listing)
              </label>
              <input
                type="text"
                placeholder="0x... (optional private P2P deal counterparty)"
                value={designatedBuyer}
                onChange={(e) => setDesignatedBuyer(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
              />
            </div>

            {/* Live Seller Proceeds & Broker Savings Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg bg-white border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">
                  Your FBR 236C Tax ({citizen?.isTaxFiler ? "3% Filer" : "6% Non-Filer"})
                </span>
                <span className="font-bold text-slate-900 font-mono">
                  PKR {formatPKR(sellerTaxPreview)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Your Net Proceeds at Closing</span>
                <span className="font-bold text-[#064E3B] font-mono">
                  PKR {formatPKR(sellerNetPreview)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Broker Commission Eliminated (4%)</span>
                <span className="font-bold text-emerald-700 font-mono">
                  PKR {formatPKR(brokerSavedPreview)} Saved
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isListing || !citizen?.isVerified}
              className="bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-lg inline-flex items-center gap-2"
            >
              {isListing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Publishing Listing on Avalanche...
                </>
              ) : (
                <>
                  Publish Direct P2P Listing <ArrowUpRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>

      {/* On-Chain Ownership Lineage Explorer */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-[#064E3B]" />
              Immutable On-Chain Title Lineage (Chain of Custody / Fard-e-Malkiat)
            </h3>
            <p className="text-xs text-slate-500">
              Inspect cryptographic provenance from initial authority allotment through every atomic
              closing or consortium key recovery.
            </p>
          </div>

          {allProperties.length > 0 && (
            <select
              value={lineageTokenId.toString()}
              onChange={(e) => setLineageTokenId(BigInt(e.target.value))}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-slate-50"
            >
              {allProperties.map((p) => (
                <option key={p.details.tokenId.toString()} value={p.details.tokenId.toString()}>
                  #{p.details.tokenId.toString()} — {p.details.propertyCode} ({p.details.societyName})
                </option>
              ))}
            </select>
          )}
        </div>

        {typedLineage.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No lineage records found.</p>
        ) : (
          <div className="space-y-3">
            {typedLineage.map((entry, idx) => (
              <div
                key={`${entry.timestamp.toString()}-${idx}`}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#064E3B] text-white font-bold flex items-center justify-center text-[11px]">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{entry.transferType}</span>
                      {entry.dealId > 0n && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#064E3B] border border-emerald-200 font-mono text-[10px]">
                          Deal #{entry.dealId.toString()}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600 font-mono mt-0.5">
                      Owner: {shortenAddress(entry.owner, 6)} | CNIC Hash:{" "}
                      {shortenHash(entry.cnicHash, 8)}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    {entry.pricePKR > 0n
                      ? formatPakistaniUnits(entry.pricePKR)
                      : "Consortium Recovery"}
                  </div>
                  <div className="text-slate-500 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B]" />
                    {formatTimestamp(entry.timestamp)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
