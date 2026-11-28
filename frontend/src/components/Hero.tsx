"use client";

import React from "react";
import { ArrowDown } from "lucide-react";

interface HeroProps {
  onExplore: () => void;
  onHowItWorks: () => void;
  totalDeeds: number;
}

/** Margin-confined ambient shapes (hidden on small screens so they never touch text). */
const AMBIENT_SHAPES: Array<{
  left: string;
  top: string;
  shape: "bar" | "dot";
  color: string;
  rotate: number;
  delay: number;
}> = [
  { left: "5%", top: "18%", shape: "bar", color: "#f59e0b", rotate: 28, delay: 0 },
  { left: "9%", top: "52%", shape: "dot", color: "#34d399", rotate: 0, delay: 1.1 },
  { left: "13%", top: "28%", shape: "dot", color: "#fbbf24", rotate: 0, delay: 0.5 },
  { left: "7%", top: "78%", shape: "bar", color: "#6ee7b7", rotate: -22, delay: 1.9 },
  { left: "16%", top: "68%", shape: "dot", color: "#10b981", rotate: 0, delay: 2.4 },
  { left: "19%", top: "14%", shape: "bar", color: "#fcd34d", rotate: -38, delay: 0.7 },
  { left: "81%", top: "15%", shape: "bar", color: "#34d399", rotate: -28, delay: 0.9 },
  { left: "86%", top: "34%", shape: "dot", color: "#fbbf24", rotate: 0, delay: 2.1 },
  { left: "91%", top: "20%", shape: "dot", color: "#6ee7b7", rotate: 0, delay: 0.3 },
  { left: "84%", top: "66%", shape: "bar", color: "#f59e0b", rotate: 44, delay: 1.4 },
  { left: "93%", top: "54%", shape: "dot", color: "#34d399", rotate: 0, delay: 0.8 },
  { left: "88%", top: "82%", shape: "bar", color: "#fcd34d", rotate: -32, delay: 1.7 },
];

/**
 * Architectural Real Estate & Digital Title Emblem:
 * Depicts a modern Pakistani residence paired with an escrowed smart-contract deed seal.
 */
function RealEstateVisual() {
  return (
    <div className="relative flex items-center justify-center">
      {/* Subtle radial glow behind emblem */}
      <div
        className="pointer-events-none absolute w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl"
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 260 210"
        className="relative w-44 h-36 sm:w-56 sm:h-44"
        role="img"
        aria-label="Modern residence split between seller and buyer with an on-chain verified deed seal"
      >
        <defs>
          <pattern
            id="hero-stripes"
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="10" height="10" fill="#f59e0b" />
            <rect width="4" height="10" fill="#b45309" />
          </pattern>
          <pattern id="hero-dots" width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#059669" />
            <circle cx="7" cy="7" r="3" fill="#6ee7b7" />
          </pattern>
          <clipPath id="hero-villa">
            <path d="M130 20 L226 96 L206 96 L206 188 L54 188 L54 96 L34 96 Z" />
          </clipPath>
        </defs>

        {/* Ground architectural plinth */}
        <rect x="34" y="186" width="192" height="6" rx="3" fill="#1e293b" />

        {/* Chimney */}
        <rect x="170" y="38" width="16" height="36" rx="2" fill="#f59e0b" />

        {/* Split Residence: Seller Half (Amber) + Buyer Half (Emerald) */}
        <g clipPath="url(#hero-villa)">
          <rect x="0" y="0" width="130" height="210" fill="url(#hero-stripes)" />
          <rect x="130" y="0" width="130" height="210" fill="url(#hero-dots)" />
        </g>

        {/* Center Atomic Seam */}
        <line x1="130" y1="20" x2="130" y2="188" stroke="#061022" strokeWidth="5" />

        {/* Escrow Vault Archway */}
        <rect x="110" y="128" width="40" height="60" rx="20" ry="20" fill="#061022" />
        <circle cx="130" cy="151" r="6" fill="#fcd34d" />
        <rect x="127" y="154" width="6" height="15" rx="2" fill="#fcd34d" />

        {/* Verified On-Chain Deed Badge */}
        <circle cx="198" cy="166" r="25" fill="#061022" />
        <circle cx="198" cy="166" r="20" fill="#10b981" />
        <path
          d="M188 166 L195 173 L209 158"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function Hero({ onExplore, onHowItWorks, totalDeeds }: HeroProps) {
  return (
    <section id="top" className="relative overflow-hidden bg-navy-950 text-white border-b border-white/10">
      {/* Margin-only decorative confetti on desktop */}
      <div className="pointer-events-none hidden md:block absolute inset-0" aria-hidden="true">
        {AMBIENT_SHAPES.map((c, i) => (
          <span
            key={i}
            className="malkiat-float absolute opacity-75"
            style={
              {
                left: c.left,
                top: c.top,
                width: c.shape === "bar" ? "14px" : "8px",
                height: c.shape === "bar" ? "4px" : "8px",
                borderRadius: c.shape === "bar" ? "2px" : "9999px",
                backgroundColor: c.color,
                animationDelay: `${c.delay}s`,
                "--r": `${c.rotate}deg`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="relative max-w-4xl mx-auto px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 flex flex-col items-center text-center">
        <RealEstateVisual />

        <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-xs font-medium text-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Avalanche Fuji Blockchain • {totalDeeds > 0 ? `${totalDeeds} Verified Titles Live` : "Atomic Real Estate Protocol"}
        </span>

        <h1 className="mt-5 text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.08] max-w-3xl">
          Direct Property Closings.
          <br />
          <span className="text-emerald-400">Settled in Seconds.</span>
        </h1>

        <p className="mt-5 max-w-2xl text-sm sm:text-lg text-slate-300 leading-relaxed">
          Malkiat connects verified Pakistani property buyers and sellers directly on-chain —
          eliminating 4% broker commissions, weeks of manual paperwork, and double-selling fraud.
          Lock a plot with a 10% Biyaana deposit, auto-split FBR taxes, and receive a QR-verified
          digital title deed in a single atomic transaction.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onExplore}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-navy-950 font-semibold text-sm sm:text-base px-6 py-3 transition cursor-pointer shadow-lg shadow-emerald-500/15"
          >
            Browse Properties
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onHowItWorks}
            className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white font-medium text-sm sm:text-base px-6 py-3 transition cursor-pointer"
          >
            How It Works
          </button>
        </div>

        {/* Clean 4-Metric Proof Strip */}
        <dl className="mt-12 pt-8 border-t border-white/10 w-full grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-400">Broker Fee</dt>
            <dd className="mt-1 text-xl sm:text-2xl font-bold text-white">0%</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-400">Stage 1 Lock</dt>
            <dd className="mt-1 text-xl sm:text-2xl font-bold text-white">10% Biyaana</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-400">Tax Compliance</dt>
            <dd className="mt-1 text-xl sm:text-2xl font-bold text-white">FBR 236C/K</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-400">Finality</dt>
            <dd className="mt-1 text-xl sm:text-2xl font-bold text-emerald-400">&lt; 2 Sec</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
