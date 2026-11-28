"use client";

import React, { useState } from "react";
import {
  MapPin,
  ShieldCheck,
  Lock,
  ArrowRight,
  Building2,
  AlertOctagon,
  TrendingDown,
  ExternalLink,
} from "lucide-react";
import { DealRecord, PropertyWithOwner } from "@/types/malkiat";
import {
  formatPKR,
  formatPakistaniUnits,
  shortenAddress,
  DEAL_STATE_LABELS,
} from "@/lib/format";

interface MarketplaceProps {
  deals: DealRecord[];
  propertiesMap: Map<string, PropertyWithOwner>;
  connectedAddress?: `0x${string}`;
  onSelectDeal: (dealId: bigint) => void;
  onGoToAuthority: () => void;
}

export function Marketplace({
  deals,
  propertiesMap,
  connectedAddress,
  onSelectDeal,
  onGoToAuthority,
}: MarketplaceProps) {
  const [cityFilter, setCityFilter] = useState<string>("ALL");
  const [showSettled, setShowSettled] = useState<boolean>(false);

  const visibleDeals = deals.filter((d) => {
    if (d.state === 5 || d.state === 0) return false; // Hide cancelled
    if (!showSettled && d.state === 4) return false;
    const prop = propertiesMap.get(d.tokenId.toString());
    if (cityFilter !== "ALL" && prop && prop.details.city.toUpperCase() !== cityFilter) {
      return false;
    }
    return true;
  });

  const cities = ["ALL", "LAHORE", "RAWALPINDI", "ISLAMABAD", "KARACHI"];

  return (
    <div className="space-y-6">
      {/* Value Proposition & Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#064E3B] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
              Direct P2P Registry Marketplace
            </span>
            <span className="text-xs text-slate-500">• 0% Broker Commission</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            Verified Pakistani Property Titles Ready for Atomic Closing
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Every listed title is cryptographically verified against double-selling, court stays, and
            manual Patwari tampering.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cities.map((c) => (
            <button
              key={c}
              onClick={() => setCityFilter(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                cityFilter === c
                  ? "bg-[#064E3B] text-white border-[#064E3B]"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {c === "ALL" ? "All Cities" : c.charAt(0) + c.slice(1).toLowerCase()}
            </button>
          ))}
          <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSettled}
              onChange={(e) => setShowSettled(e.target.checked)}
              className="rounded border-slate-300 text-[#064E3B] focus:ring-[#064E3B]"
            />
            Include Settled Deals
          </label>
        </div>
      </div>

      {/* Listings Grid */}
      {visibleDeals.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <Building2 className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900">No Matching Active P2P Listings</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 mb-5">
            Mint a verified DHA, Bahria Town, or CDA plot in the Regulator &amp; Authority Sandbox
            and list it directly P2P.
          </p>
          <button
            onClick={onGoToAuthority}
            className="bg-[#064E3B] text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-emerald-800 transition"
          >
            Open Authority Sandbox to Mint Title
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {visibleDeals.map((deal) => {
            const prop = propertiesMap.get(deal.tokenId.toString());
            const details = prop?.details;
            const brokerSaved = (deal.pricePKR * 400n) / 10000n; // 4% total broker commission saved
            const stateMeta = DEAL_STATE_LABELS[deal.state] || DEAL_STATE_LABELS[0];
            const isSeller =
              connectedAddress &&
              deal.seller.toLowerCase() === connectedAddress.toLowerCase();
            const isBuyer =
              connectedAddress &&
              deal.buyer.toLowerCase() === connectedAddress.toLowerCase();

            return (
              <div
                key={deal.dealId.toString()}
                className="bg-white rounded-xl border border-slate-200 shadow-xs hover:border-[#064E3B]/50 transition flex flex-col justify-between overflow-hidden"
              >
                {/* Top Header Strip */}
                <div>
                  <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-800 bg-white px-2.5 py-1 rounded border border-slate-200">
                        {details?.propertyCode || `TOKEN #${deal.tokenId.toString()}`}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">
                        Deal #{deal.dealId.toString()}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${stateMeta.badgeClass}`}
                    >
                      {stateMeta.label}
                    </span>
                  </div>

                  {/* Body */}
                  <div className="p-5 space-y-4">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900">
                            {details?.societyName || "Registered Pakistani Property"}
                          </h3>
                          <div className="flex items-center gap-3 text-xs text-slate-600 mt-1">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-[#064E3B]" />
                              {details?.city} • {details?.areaDescription}
                            </span>
                            {details?.gisCoordinates && (
                              <a
                                href={`https://www.google.com/maps?q=${encodeURIComponent(
                                  details.gisCoordinates
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#064E3B] hover:underline inline-flex items-center gap-0.5 font-mono"
                              >
                                GIS ({details.gisCoordinates})
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700 shrink-0">
                          {details?.plotType || "Plot"}
                        </span>
                      </div>
                    </div>

                    {/* Encumbrance / Anti-Double-Selling Badges */}
                    {details?.isEncumbered && (
                      <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
                        <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block">JUDICIAL COURT STAY ACTIVE</span>
                          <span>{details.encumbranceReason}</span>
                        </div>
                      </div>
                    )}

                    {deal.state === 2 && (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                        <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          <strong>Anti-Double-Selling Lock Engaged:</strong> 10% Biyaana is escrowed
                          and Title NFT #{deal.tokenId.toString()} is cryptographically frozen for Buyer{" "}
                          <code className="font-mono">{shortenAddress(deal.buyer)}</code>.
                        </span>
                      </div>
                    )}

                    {/* Price & Broker Commission Saved Grid */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                        <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold block">
                          Direct P2P Price
                        </span>
                        <span className="text-lg font-bold text-slate-900 block mt-0.5">
                          {formatPakistaniUnits(deal.pricePKR)}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          PKR {formatPKR(deal.pricePKR)}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                        <span className="text-[11px] uppercase tracking-wider text-[#064E3B] font-semibold flex items-center gap-1">
                          <TrendingDown className="w-3.5 h-3.5" />
                          Broker Fee Saved (4%)
                        </span>
                        <span className="text-lg font-bold text-[#064E3B] block mt-0.5">
                          {formatPakistaniUnits(brokerSaved)}
                        </span>
                        <span className="text-xs font-mono text-emerald-800">
                          PKR {formatPKR(brokerSaved)} Kept
                        </span>
                      </div>
                    </div>

                    {/* Deal Terms */}
                    <div className="grid grid-cols-3 gap-2 text-xs text-slate-600 pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-slate-400 block">Stage 1 Biyaana</span>
                        <span className="font-semibold text-slate-800">
                          {(deal.biyaanaBps / 100).toFixed(0)}% ({formatPakistaniUnits(deal.biyaanaAmount)})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Society NOC Fee</span>
                        <span className="font-semibold text-slate-800">
                          {details ? (details.societyTransferFeeBps / 100).toFixed(2) : "0.50"}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Verified Seller</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {shortenAddress(deal.seller)}
                          {isSeller && " (You)"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer CTA */}
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <ShieldCheck className="w-4 h-4 text-[#064E3B]" />
                    <span>
                      {isSeller
                        ? "You are the Seller"
                        : isBuyer
                        ? "You locked Stage 1 Biyaana"
                        : "FBR 236C & 236K Auto-Split"}
                    </span>
                  </div>
                  <button
                    onClick={() => onSelectDeal(deal.dealId)}
                    className="bg-[#064E3B] hover:bg-emerald-800 text-white text-xs font-semibold px-4 py-2 rounded-lg inline-flex items-center gap-1.5 transition"
                  >
                    {deal.state === 1
                      ? "Open 2-Stage Deal Room"
                      : deal.state === 2
                      ? "Complete Stage 2 Closing"
                      : "Inspect Deal & Certificate"}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
