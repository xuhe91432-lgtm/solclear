"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Loader2, Search, Shield, Wallet } from "lucide-react";
import type { TokenSafetyReport, TrendingTokenCard } from "@/lib/types";
import { formatPrice, formatUsdCompact } from "@/lib/verdict";
import {
  fetchTokenReportClientFallback,
  fetchTrendingClientFallback,
} from "@/lib/client-fallback";
import { SafetyReceipt } from "./SafetyReceipt";
import { WalletAuditView } from "./WalletAuditView";

interface PhantomProvider {
  isPhantom?: boolean;
  connect: () => Promise<{ publicKey: { toString: () => string } }>;
}

declare global {
  interface Window {
    solana?: PhantomProvider;
  }
}

const PRESET_TOKENS = [
  {
    symbol: "JUP",
    label: "Jupiter",
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  },
  {
    symbol: "BONK",
    label: "Bonk",
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  },
  {
    symbol: "WIF",
    label: "dogwifhat",
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  },
  {
    symbol: "USDC",
    label: "USD Coin",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
];

export function SolClearApp({ initialMint }: { initialMint?: string }) {
  const [mode, setMode] = useState<"token" | "wallet">("token");
  const [mintInput, setMintInput] = useState(initialMint || PRESET_TOKENS[0].mint);
  const [report, setReport] = useState<TokenSafetyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trending, setTrending] = useState<TrendingTokenCard[]>([]);
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const inspectToken = useCallback(async (targetMint: string) => {
    const cleaned = targetMint.trim();
    if (!cleaned) return;
    setMode("token");
    setMintInput(cleaned);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/token/${encodeURIComponent(cleaned)}`);
      let reportData: TokenSafetyReport;
      if (res.ok) {
        reportData = (await res.json()) as TokenSafetyReport;
      } else if (res.status === 502 || res.status === 429) {
        // Cloud shared-IP rate-limit fallback: query GeckoTerminal CORS API directly from client + server Solana RPC
        reportData = await fetchTokenReportClientFallback(cleaned);
      } else {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "Could not load token safety receipt");
      }
      setReport(reportData);
      if (typeof window !== "undefined") {
        const nextUrl = `${window.location.pathname}?mint=${encodeURIComponent(cleaned)}`;
        window.history.replaceState(null, "", nextUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    inspectToken(initialMint || PRESET_TOKENS[0].mint);
    fetch("/api/trending")
      .then(async (r) => {
        if (r.ok) {
          const d = await r.json();
          if (Array.isArray(d.tokens) && d.tokens.length > 0) return d.tokens as TrendingTokenCard[];
        }
        return fetchTrendingClientFallback();
      })
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setTrending(list);
      })
      .catch(() => {});
  }, [initialMint, inspectToken]);

  const handleConnectWallet = async () => {
    setWalletNotice(null);
    if (typeof window !== "undefined" && window.solana?.connect) {
      try {
        const res = await window.solana.connect();
        setConnectedWallet(res.publicKey.toString());
        setMode("wallet");
      } catch {
        setWalletNotice("Wallet connection was cancelled.");
      }
    } else {
      setMode("wallet");
      setWalletNotice("No browser wallet detected — paste any public Solana address below for read-only audit.");
    }
  };

  return (
    <div className="min-h-screen">
      {/* Top Precision Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-[#dcdcd4] bg-[#f5f5f0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center bg-[#111315] text-white">
              <Shield className="h-4 w-4 text-[#18b87e]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-sm font-bold tracking-widest text-[#111315]">
                  SOLCLEAR
                </span>
                <span className="hidden border border-[#dcdcd4] bg-white px-1.5 py-0.5 font-mono-num text-[10px] text-[#565c63] sm:inline">
                  PRE-SWAP RECEIPT
                </span>
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1 border border-[#dcdcd4] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMode("token")}
              className={`px-3 py-1.5 font-mono-num text-xs font-medium transition cursor-pointer ${
                mode === "token" ? "bg-[#111315] text-white" : "text-[#565c63] hover:text-[#111315]"
              }`}
            >
              TOKEN CHECK
            </button>
            <button
              type="button"
              onClick={() => setMode("wallet")}
              className={`px-3 py-1.5 font-mono-num text-xs font-medium transition cursor-pointer ${
                mode === "wallet" ? "bg-[#111315] text-white" : "text-[#565c63] hover:text-[#111315]"
              }`}
            >
              WALLET CHECK
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-wider text-[#0b7a53] md:flex">
              <span className="h-2 w-2 rounded-full bg-[#0b7a53]" />
              SOLANA MAINNET
            </div>
            <button
              type="button"
              onClick={handleConnectWallet}
              className="inline-flex items-center gap-1.5 border border-[#111315] bg-white px-3 py-1.5 font-mono-num text-xs font-medium text-[#111315] transition hover:bg-[#111315] hover:text-white cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" />
              {connectedWallet
                ? `${connectedWallet.slice(0, 4)}…${connectedWallet.slice(-4)}`
                : "CONNECT"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        {walletNotice && (
          <div className="mb-4 border border-[#edd2a4] bg-[#fcf3e3] px-4 py-2.5 text-xs text-[#b4690e]">
            {walletNotice}
          </div>
        )}

        {mode === "token" ? (
          <div className="space-y-6">
            {/* Hero Input Panel */}
            <div className="instrument-card p-5 md:p-6">
              <div className="max-w-2xl">
                <div className="font-mono-num text-[11px] font-semibold uppercase tracking-widest text-[#0b7a53]">
                  ZERO-JARGON SOLANA PRE-SWAP CHECK
                </div>
                <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#111315] md:text-3xl">
                  Know if a Solana token is safe — before you swap.
                </h1>
                <p className="mt-1.5 text-sm text-[#565c63]">
                  Paste any Solana token address for an instant plain-English receipt: supply locks,
                  freeze risk, pool depth, whale concentration, and real trade slippage.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  inspectToken(mintInput);
                }}
                className="mt-5 flex flex-col gap-2 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7c828a]" />
                  <input
                    type="text"
                    value={mintInput}
                    onChange={(e) => setMintInput(e.target.value)}
                    placeholder="Paste Solana token mint address..."
                    className="w-full border border-[#111315] bg-[#fafaf7] py-3 pl-10 pr-4 font-mono-num text-sm text-[#111315] placeholder:text-[#7c828a] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !mintInput.trim()}
                  className="inline-flex items-center justify-center gap-2 bg-[#111315] px-6 py-3 font-mono-num text-xs font-semibold uppercase tracking-widest text-white transition hover:bg-[#2a2e33] disabled:opacity-50 cursor-pointer"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {loading ? "CHECKING..." : "CHECK TOKEN"}
                </button>
              </form>

              {/* Quick Presets */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <span className="font-mono-num text-[11px] uppercase tracking-wider text-[#7c828a]">
                  BENCHMARKS:
                </span>
                {PRESET_TOKENS.map((t) => {
                  const active = report?.mint === t.mint;
                  return (
                    <button
                      key={t.mint}
                      type="button"
                      onClick={() => inspectToken(t.mint)}
                      className={`border px-2.5 py-1 font-mono-num text-xs transition cursor-pointer ${
                        active
                          ? "border-[#111315] bg-[#111315] text-white"
                          : "border-[#dcdcd4] bg-[#fafaf7] text-[#111315] hover:border-[#111315]"
                      }`}
                    >
                      {t.symbol} · {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="border border-[#f2bdbd] bg-[#fdecec] px-5 py-4 text-sm text-[#c62828]">
                {error}
              </div>
            )}

            {loading && !report && (
              <div className="instrument-card flex items-center justify-center gap-3 py-16 font-mono-num text-xs uppercase tracking-widest text-[#565c63]">
                <Loader2 className="h-4 w-4 animate-spin text-[#111315]" />
                QUERYING COINGECKO ONCHAIN + SOLANA MAINNET RPC...
              </div>
            )}

            {report && <SafetyReceipt report={report} />}

            {/* Live Trending Solana Pools for Instant Discovery */}
            {trending.length > 0 && (
              <div className="instrument-card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#0b7a53]" />
                    <h3 className="font-mono-num text-xs font-semibold uppercase tracking-widest text-[#111315]">
                      LIVE TRENDING ON SOLANA — CLICK TO INSPECT
                    </h3>
                  </div>
                  <span className="font-mono-num text-[10px] uppercase text-[#7c828a]">
                    SOURCE: GECKOTERMINAL
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {trending.map((item) => (
                    <button
                      key={item.mint}
                      type="button"
                      onClick={() => inspectToken(item.mint)}
                      className="flex items-center justify-between border border-[#dcdcd4] bg-[#fafaf7] p-3 text-left transition hover:border-[#111315] hover:bg-white cursor-pointer"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-mono-num text-xs font-bold text-[#111315]">
                            {item.symbol}
                          </span>
                          <span className="border border-[#dcdcd4] bg-white px-1 py-0.5 font-mono-num text-[9px] text-[#565c63]">
                            {item.dex}
                          </span>
                        </div>
                        <div className="mt-1 font-mono-num text-[11px] text-[#565c63]">
                          LIQ {formatUsdCompact(item.reserveUsd)} · VOL{" "}
                          {formatUsdCompact(item.volume24hUsd)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono-num">
                        <div className="text-xs font-semibold text-[#111315]">
                          {formatPrice(item.priceUsd)}
                        </div>
                        <div
                          className={`text-[10px] ${
                            (item.priceChange24hPct ?? 0) < 0 ? "text-[#c62828]" : "text-[#0b7a53]"
                          }`}
                        >
                          {item.priceChange24hPct !== null
                            ? `${item.priceChange24hPct >= 0 ? "+" : ""}${item.priceChange24hPct.toFixed(1)}%`
                            : "—"}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <WalletAuditView
            connectedWallet={connectedWallet}
            onConnectWallet={handleConnectWallet}
            onInspectMint={(mint) => inspectToken(mint)}
          />
        )}

        {/* Footer */}
        <footer className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-[#dcdcd4] pt-4 text-[11px] text-[#7c828a] sm:flex-row sm:items-center">
          <div className="font-mono-num">
            SOLCLEAR · BUILT FOR LONG TAIL SOLANA HACKATHON · NOT FINANCIAL ADVICE
          </div>
          <div>
            Data provided by{" "}
            <a
              href="https://www.coingecko.com/en/api/?utm_source=solclear&utm_medium=referral"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#111315]"
            >
              CoinGecko API
            </a>{" "}
            &{" "}
            <a
              href="https://www.geckoterminal.com/?utm_source=solclear&utm_medium=referral"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#111315]"
            >
              GeckoTerminal
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
