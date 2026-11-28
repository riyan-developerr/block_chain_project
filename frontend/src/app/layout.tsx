import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Malkiat — Atomic P2P Real Estate Closing Protocol | Pakistan (Avalanche Fuji)",
  description:
    "Institutional GovTech/FinTech Real Estate Registry & 2-Stage Atomic Closing Engine on Avalanche Fuji Testnet (Chain ID: 43113) with FBR 236C/236K Tax Auto-Splitting.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
