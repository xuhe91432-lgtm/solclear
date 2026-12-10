import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SolClear — Pre-Swap Token Safety Receipt for Solana",
  description:
    "Check any Solana token or wallet in plain English before you swap. Powered by CoinGecko & GeckoTerminal API + Solana Mainnet RPC.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen swiss-grid-bg text-[#111315]">{children}</body>
    </html>
  );
}
