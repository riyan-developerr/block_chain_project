"use client";

import React, { useState } from "react";
import {
  MapPin,
  Lock,
  ArrowRight,
  Building2,
  AlertOctagon,
  ExternalLink,
  CheckCircle2,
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

/** Subtle architectural blueprint illustration header tailored by city. */
function PropertyVisualHeader({
  city,
  propertyCode,
  stateBadge,
  dotClass,
}: {
  city?: string;
  propertyCode: string;
  stateBadge: string;
  dotClass: string;
}) {
  const norm = (city || "").toUpperCase();
  const gradient =
    norm === "LAHORE"
      ? "from-navy-950 via-navy-900 to-emerald-950"
      : norm === "ISLAMABAD"
      ? "from-emerald-950 via-navy-900 to-slate-900"
      : norm === "KARACHI"
      ? "from-slate-900 via-navy-900 to-navy-800"
      : "from-navy-900 via-slate-900 to-emerald-950";

  return (
    <div className={`relative h-40 bg-gradient-to-br ${gradient} overflow-hidden p-5 flex flex-col justify-between`}>
      {/* Architectural Blueprint Grid & Plot Silhouette */}
      <svg
        viewBox="0 0 400 160"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${propertyCode}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#94a3b8" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="400" height="160" fill={`url(#grid-${propertyCode})`} />
        {/* Minimalist Modern Elevation */}
        <path
          d="M250 140 L250 68 L305 42 L360 68 L360 140 Z"
          fill="none"
          stroke="#34d399"
          strokeWidth="2"
        />
        <rect x="268" y="82" width="24" height="24" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
        <rect x="315" y="82" width="28" height="58" fill="none" stroke="#34d399" strokeWidth="1.5" />
        <line x1="220" y1="140" x2="385" y2="140" stroke="#6ee7b7" strokeWidth="2" />
      </svg>

      {/* Top Row: Registry ID + Deal State */}
      <div className="relative flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-white/95 bg-white/10 backdrop-blur-xs px-2.5 py-1 rounded-md border border-white/15">
          {propertyCode}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/95 text-slate-900 shadow-xs">
          <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
          {stateBadge}
        </span>
      </div>

      {/* Bottom Row: City Pill */}
      <div className="relative flex items-center justify-between text-xs text-emerald-200/90">
        <span className="inline-flex items-center gap-1 font-medium">
          <MapPin className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          {city || "Pakistan"}
        </span>
        <span className="font-mono text-[11px] text-slate-300">On-Chain Verified Title</span>
      </div>
    </div>
  );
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
    if (d.state === 5 || d.state === 0) return false;
    if (!showSettled && d.state === 4) return false;
    const prop = propertiesMap.get(d.tokenId.toString());
    if (cityFilter !== "ALL" && prop && prop.details.city.toUpperCase() !== cityFilter) {
      return false;
    }
    return true;
  });

  const cities = ["ALL", "LAHORE", "RAWALPINDI", "ISLAMABAD", "KARACHI"];

  return (
    <div className="space-y-8">
      {/* Clean Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Filter properties by city"
          className="flex flex-wrap items-center gap-1.5"
        >
          {cities.map((c) => {
            const active = cityFilter === c;
            return (
              <button
                type="button"
                key={c}
                aria-pressed={active}
                onClick={() => setCityFilter(c)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-navy-900 text-white"
                    : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                {c === "ALL" ? "All Cities" : c.charAt(0) + c.slice(1).toLowerCase()}
              </button>
            );
          })}
        </div>

        <label
          htmlFor="toggle-settled-deals"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none"
        >
          <input
            id="toggle-settled-deals"
            type="checkbox"
            checked={showSettled}
            onChange={(e) => setShowSettled(e.target.checked)}
            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
          />
          <span>Show settled deals</span>
        </label>
      </div>

      {/* Property Cards Grid */}
      {visibleDeals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-600">
            <Building2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            No Matching Property Listings
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 mb-5">
            Mint a verified DHA, Bahria Town, or CDA plot in the Regulator Sandbox below and list it
            directly P2P.
          </p>
          <button
            type="button"
            onClick={onGoToAuthority}
            className="bg-navy-900 text-white text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-navy-800 transition cursor-pointer"
          >
            Mint Demo Plot in Regulator Sandbox
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {visibleDeals.map((deal) => {
            const prop = propertiesMap.get(deal.tokenId.toString());
            const details = prop?.details;
            const brokerSaved = (deal.pricePKR * 400n) / 10000n;
            const stateMeta = DEAL_STATE_LABELS[deal.state] || DEAL_STATE_LABELS[0];
            const isSeller =
              connectedAddress &&
              deal.seller.toLowerCase() === connectedAddress.toLowerCase();
            const isBuyer =
              connectedAddress &&
              deal.buyer.toLowerCase() === connectedAddress.toLowerCase();

            return (
              <article
                key={deal.dealId.toString()}
                className="group bg-white rounded-2xl border border-slate-200 hover:border-slate-300 hover:shadow-lg transition overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <PropertyVisualHeader
                    city={details?.city}
                    propertyCode={details?.propertyCode || `DEED #${deal.tokenId.toString()}`}
                    stateBadge={stateMeta.shortLabel}
                    dotClass={stateMeta.dotClass}
                  />

                  <div className="p-6 space-y-5">
                    {/* Title & Spec Subtitle */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 leading-snug">
                          {details?.societyName || "Registered Pakistani Property"}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">
                          {details?.areaDescription} • {details?.plotType || "Residential Plot"}
                        </p>
                      </div>
                      {details?.gisCoordinates && (
                        <a
                          href={`https://www.google.com/maps?q=${encodeURIComponent(
                            details.gisCoordinates
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-slate-500 hover:text-emerald-700 inline-flex items-center gap-1 shrink-0 mt-1"
                        >
                          <span>Map</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>

                    {/* Encumbrance or Biyaana Lock Banner (only when relevant) */}
                    {details?.isEncumbered && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2"
                      >
                        <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>Court Stay Active:</strong> {details.encumbranceReason}
                        </span>
                      </div>
                    )}

                    {deal.state === 2 && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                        <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          <strong>Title Locked:</strong> 10% Biyaana escrowed for Buyer{" "}
                          <code className="font-mono">{shortenAddress(deal.buyer)}</code>.
                        </span>
                      </div>
                    )}

                    {/* Clean Price & Savings Row */}
                    <div className="pt-4 border-t border-slate-100 flex items-baseline justify-between gap-4">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                          Asking Price
                        </span>
                        <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                          {formatPakistaniUnits(deal.pricePKR)}
                        </span>
                        <span className="block text-xs font-mono text-slate-400 tabular-nums">
                          PKR {formatPKR(deal.pricePKR)}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="text-[11px] uppercase tracking-wider text-emerald-700 font-semibold block">
                          4% Broker Fee Saved
                        </span>
                        <span className="text-base sm:text-lg font-bold text-emerald-700 tabular-nums">
                          {formatPakistaniUnits(brokerSaved)}
                        </span>
                        <span className="block text-xs text-slate-400">0% commission</span>
                      </div>
                    </div>

                    {/* Compact Terms Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-3 border-t border-slate-100">
                      <span>
                        Biyaana:{" "}
                        <strong className="text-slate-800">
                          {(deal.biyaanaBps / 100).toFixed(0)}% (
                          {formatPakistaniUnits(deal.biyaanaAmount)})
                        </strong>
                      </span>
                      <span>
                        NOC Fee:{" "}
                        <strong className="text-slate-800">
                          {details ? (details.societyTransferFeeBps / 100).toFixed(2) : "0.50"}%
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {isSeller ? "Your Listing" : isBuyer ? "Your Escrow" : "Clear Deed"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Clean Full-Width Card Footer CTA */}
                <div className="px-6 pb-6">
                  <button
                    type="button"
                    onClick={() => onSelectDeal(deal.dealId)}
                    className="w-full py-3 px-4 rounded-xl bg-navy-900 hover:bg-emerald-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <span>
                      {deal.state === 1
                        ? "Open in 2-Stage Closing Room"
                        : deal.state === 2
                        ? "Complete Stage 2 Settlement"
                        : "View Closing & Download Deed"}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
