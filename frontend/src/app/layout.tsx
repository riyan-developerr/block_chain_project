import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Malkiat — Institutional Real Estate Closing & FBR Settlement Protocol | Pakistan",
  description:
    "Institutional GovTech/FinTech Real Estate Registry & 2-Stage Atomic Closing Engine on Avalanche Fuji Testnet (Chain ID: 43113) with FBR Section 236C/236K Tax Auto-Splitting.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F4F7FB] text-slate-900 font-sans antialiased selection:bg-navy-700 selection:text-white">
        <a
          href="#main-workspace"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-navy-900 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:text-xs focus:font-bold focus:shadow-lg"
        >
          Skip to main workspace
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
