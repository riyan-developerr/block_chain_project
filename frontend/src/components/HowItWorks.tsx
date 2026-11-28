"use client";

import React from "react";
import {
  Fingerprint,
  Landmark,
  Lock,
  FileCheck2,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { CitizenRecord } from "@/types/malkiat";
import { formatPakistaniUnits } from "@/lib/format";

interface HowItWorksProps {
  isConnected: boolean;
  citizen?: CitizenRecord;
  pkrBalance?: bigint;
  settledCount: number;
  onConnect: () => void;
  onOpenRaast: () => void;
  onGoToRegulator: () => void;
  onGoToDealRoom: () => void;
}

export function HowItWorks({
  isConnected,
  citizen,
  pkrBalance,
  settledCount,
  onConnect,
  onOpenRaast,
  onGoToRegulator,
  onGoToDealRoom,
}: HowItWorksProps) {
  const hasFunds = !!pkrBalance && pkrBalance > 0n;

  const steps = [
    {
      num: "01",
      title: "Verify Citizen Identity",
      desc: "Connect a wallet and link a privacy-preserving keccak256(CNIC) hash with live FBR Filer (3%) or Non-Filer tax status.",
      icon: Fingerprint,
      done: isConnected && !!citizen?.isVerified,
      statusText: !isConnected
        ? "Wallet not connected"
        : citizen?.isVerified
        ? `Verified • ${citizen.isTaxFiler ? "FBR Filer" : "Non-Filer"}`
        : "CNIC verification needed",
      actionLabel: !isConnected
        ? "Connect Wallet"
        : citizen?.isVerified
        ? "Manage KYC"
        : "Verify CNIC",
      onAction: !isConnected ? onConnect : onGoToRegulator,
    },
    {
      num: "02",
      title: "Fund Escrowed PKR",
      desc: "Deposit 1:1 Rupee-pegged mPKR via the simulated SBP Raast gateway so closings happen in PKR without crypto volatility.",
      icon: Landmark,
      done: hasFunds,
      statusText: hasFunds ? `${formatPakistaniUnits(pkrBalance)} available` : "PKR 0 in escrow wallet",
      actionLabel: "+ Deposit PKR",
      onAction: !isConnected ? onConnect : onOpenRaast,
    },
    {
      num: "03",
      title: "Stage 1: Lock 10% Biyaana",
      desc: "Pay 10% earnest money on a listed plot. The smart contract immediately freezes the Seller's Title NFT against double-selling.",
      icon: Lock,
      done: false,
      statusText: "Instant anti-fraud title freeze",
      actionLabel: "View Closing Room",
      onAction: onGoToDealRoom,
    },
    {
      num: "04",
      title: "Stage 2: Atomic Settlement",
      desc: "In one click, remaining principal, FBR 236C & 236K taxes, Society fee, and the digital Title Deed settle together in < 2 seconds.",
      icon: FileCheck2,
      done: settledCount > 0,
      statusText:
        settledCount > 0
          ? `${settledCount} deed${settledCount > 1 ? "s" : ""} settled on-chain`
          : "Generates QR-verified PDF deed",
      actionLabel: "Open Closing Room",
      onAction: onGoToDealRoom,
    },
  ];

  return (
    <section
      id="how-it-works"
      className="scroll-mt-16 bg-white border-b border-slate-200/80 py-16 sm:py-20"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            How Malkiat Works
          </span>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Four deterministic steps from listing to legal title.
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            Every rule of a traditional Pakistani property sale — earnest money, tax withholding,
            and title transfer — enforced automatically by smart contracts.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-200 bg-slate-50/50 p-6 flex flex-col justify-between hover:border-slate-300 hover:bg-white transition"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-slate-400">
                      STEP {step.num}
                    </span>
                    {step.done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-label="Completed" />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-navy-900">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <h3 className="mt-4 text-base font-bold text-slate-900">{step.title}</h3>
                  <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {step.desc}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500 truncate">
                    {step.statusText}
                  </span>
                  <button
                    type="button"
                    onClick={step.onAction}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
                  >
                    <span>{step.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
