"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  Link2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { CheckStatus, TokenSafetyReport, VerdictLevel } from "@/lib/types";
import { formatPrice, formatUsdCompact } from "@/lib/verdict";
import { Sparkline } from "./Sparkline";

interface SafetyReceiptProps {
  report: TokenSafetyReport;
}

function verdictPalette(level: VerdictLevel) {
  if (level === "CLEAR") {
    return {
      badgeBg: "bg-[#0b7a53]",
      softBg: "bg-[#e7f5ef]",
      border: "border-[#0b7a53]",
      text: "text-[#0b7a53]",
      bar: "bg-[#0b7a53]",
      Icon: ShieldCheck,
    };
  }
  if (level === "CAUTION") {
    return {
      badgeBg: "bg-[#b4690e]",
      softBg: "bg-[#fcf3e3]",
      border: "border-[#b4690e]",
      text: "text-[#b4690e]",
      bar: "bg-[#b4690e]",
      Icon: AlertTriangle,
    };
  }
  return {
    badgeBg: "bg-[#c62828]",
    softBg: "bg-[#fdecec]",
    border: "border-[#c62828]",
    text: "text-[#c62828]",
    bar: "bg-[#c62828]",
    Icon: ShieldAlert,
  };
}

function checkStatusStyle(status: CheckStatus) {
  if (status === "PASS") {
    return {
      chip: "bg-[#e7f5ef] text-[#0b7a53] border-[#b7e2d1]",
      Icon: CheckCircle2,
    };
  }
  if (status === "WARN") {
    return {
      chip: "bg-[#fcf3e3] text-[#b4690e] border-[#edd2a4]",
      Icon: AlertTriangle,
    };
  }
  if (status === "FAIL") {
    return {
      chip: "bg-[#fdecec] text-[#c62828] border-[#f2bdbd]",
      Icon: ShieldAlert,
    };
  }
  return {
    chip: "bg-[#eeeee8] text-[#565c63] border-[#dcdcd4]",
    Icon: HelpCircle,
  };
}

export function SafetyReceipt({ report }: SafetyReceiptProps) {
  const [selectedSimIdx, setSelectedSimIdx] = useState(1); // default $100
  const [copiedType, setCopiedType] = useState<"link" | "blink" | null>(null);

  const palette = verdictPalette(report.verdict.level);
  const VerdictIcon = palette.Icon;
  const activeSim = report.simulations[selectedSimIdx] ?? report.simulations[0];

  const handleCopy = async (kind: "link" | "blink") => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const target =
      kind === "link"
        ? `${origin}/?mint=${report.mint}`
        : `solana-action:${origin}/api/actions/check?mint=${report.mint}`;
    try {
      await navigator.clipboard.writeText(target);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const pctChange = report.priceChange24hPct;
  const pctFormatted =
    pctChange === null ? "N/A" : `${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%`;

  return (
    <section className="space-y-4">
      {/* Primary Verdict Strip */}
      <div className="instrument-card overflow-hidden">
        <div className={`border-b-2 ${palette.border} ${palette.softBg} px-5 py-4 md:px-6`}>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3.5">
              <div
                className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center ${palette.badgeBg} text-white`}
              >
                <VerdictIcon className="h-6 w-6" strokeWidth={2} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono-num font-semibold uppercase tracking-widest text-white ${palette.badgeBg}`}
                  >
                    VERDICT · {report.verdict.level}
                  </span>
                  <span className="text-xs font-mono-num text-[#565c63]">
                    SCORE {report.verdict.score}/100
                  </span>
                  {report.onchain.verified && (
                    <span className="border border-[#dcdcd4] bg-white px-2 py-0.5 text-[10px] font-mono-num uppercase tracking-wider text-[#111315]">
                      SOLANA RPC VERIFIED
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-[#111315] md:text-xl">
                  {report.verdict.headline}
                </h2>
                <p className="mt-0.5 text-sm text-[#565c63]">{report.verdict.summary}</p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy("link")}
                className="inline-flex items-center gap-1.5 border border-[#111315] bg-white px-3 py-2 text-xs font-mono-num font-medium text-[#111315] transition hover:bg-[#111315] hover:text-white cursor-pointer"
              >
                {copiedType === "link" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedType === "link" ? "RECEIPT COPIED" : "SHARE RECEIPT"}
              </button>
              <button
                type="button"
                onClick={() => handleCopy("blink")}
                className="inline-flex items-center gap-1.5 border border-[#dcdcd4] bg-white px-3 py-2 text-xs font-mono-num font-medium text-[#111315] transition hover:border-[#111315] cursor-pointer"
                title="Copy Solana Action / Blink URL"
              >
                {copiedType === "blink" ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                {copiedType === "blink" ? "BLINK COPIED" : "COPY BLINK"}
              </button>
            </div>
          </div>

          {/* Precision Score Meter */}
          <div className="mt-4">
            <div className="h-1.5 w-full bg-white/90">
              <div
                className={`h-full transition-all duration-300 ${palette.bar}`}
                style={{ width: `${report.verdict.score}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] font-mono-num uppercase tracking-wider text-[#565c63]">
              <span>0 · DANGER</span>
              <span>50 · CAUTION</span>
              <span>78 · CLEAR</span>
              <span>100</span>
            </div>
          </div>
        </div>

        {/* Token Identity & Core Telemetry Bar */}
        <div className="grid grid-cols-2 divide-y divide-[#dcdcd4] border-b border-[#dcdcd4] md:grid-cols-6 md:divide-x md:divide-y-0">
          <div className="col-span-2 flex items-center gap-3 p-4">
            {report.imageUrl ? (
              <img
                src={report.imageUrl}
                alt={report.symbol}
                className="h-10 w-10 rounded-full border border-[#dcdcd4] object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center border border-[#dcdcd4] bg-[#f5f5f0] font-mono-num text-xs font-bold">
                {report.symbol.slice(0, 3)}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-semibold text-[#111315]">{report.name}</span>
                <span className="border border-[#dcdcd4] bg-[#f5f5f0] px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-[#111315]">
                  {report.symbol}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono-num text-[11px] text-[#7c828a]">
                <span className="truncate">
                  {report.mint.slice(0, 6)}…{report.mint.slice(-6)}
                </span>
                <a
                  href={`https://solscan.io/token/${report.mint}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center text-[#565c63] hover:text-[#111315]"
                  title="Inspect on Solscan"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          <div className="p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
              LIVE PRICE
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-[#111315]">
              {formatPrice(report.priceUsd)}
            </div>
            <div
              className={`font-mono-num text-[11px] ${
                pctChange !== null && pctChange < 0 ? "text-[#c62828]" : "text-[#0b7a53]"
              }`}
            >
              24H {pctFormatted}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
              LIQUIDITY
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-[#111315]">
              {formatUsdCompact(report.totalReserveUsd)}
            </div>
            <div className="font-mono-num text-[11px] text-[#7c828a]">
              {report.pools.length} ACTIVE POOL{report.pools.length === 1 ? "" : "S"}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
              24H VOLUME
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-[#111315]">
              {formatUsdCompact(report.volume24hUsd)}
            </div>
            <div className="font-mono-num text-[11px] text-[#7c828a]">
              MCAP {formatUsdCompact(report.marketCapUsd ?? report.fdvUsd)}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
              GT SCORE
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-[#111315]">
              {report.gtScore !== null ? `${report.gtScore.toFixed(0)} / 100` : "N/A"}
            </div>
            <div className="font-mono-num text-[11px] text-[#7c828a]">
              {report.coingeckoCoinId ? "COINGECKO LISTED" : "ON-CHAIN ONLY"}
            </div>
          </div>
        </div>

        {/* 6 Plain-English Checks Grid */}
        <div className="p-5 md:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-mono-num font-semibold uppercase tracking-widest text-[#111315]">
              6-POINT PLAIN-ENGLISH SAFETY CHECK
            </h3>
            <span className="text-[11px] font-mono-num text-[#7c828a]">
              CROSS-CHECKED: COINGECKO ONCHAIN + SOLANA RPC
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {report.checks.map((check) => {
              const st = checkStatusStyle(check.status);
              const StatusIcon = st.Icon;
              return (
                <div
                  key={check.id}
                  className="flex flex-col justify-between border border-[#dcdcd4] bg-[#fafaf7] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111315]">{check.label}</span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-mono-num text-[10px] font-semibold uppercase tracking-wider ${st.chip}`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {check.status}
                      </span>
                    </div>
                    <div className="mt-2 font-mono-num text-lg font-semibold text-[#111315]">
                      {check.metric}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#565c63]">
                      {check.plainEnglish}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#e5e5de] pt-2 text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
                    <span>SOURCE</span>
                    <span>{check.source}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Split: Swap Impact Simulator + Chart & Pools */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Swap Simulator */}
        <div className="instrument-card p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono-num font-semibold uppercase tracking-widest text-[#111315]">
              WHAT HAPPENS IF YOU BUY?
            </h3>
            <span className="text-[10px] font-mono-num uppercase text-[#7c828a]">
              SLIPPAGE ESTIMATE
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#565c63]">
            Pick an order size to see how much your trade would push the price in the main Solana pool.
          </p>

          <div className="mt-4 grid grid-cols-5 gap-1.5">
            {report.simulations.map((sim, idx) => (
              <button
                key={sim.amountUsd}
                type="button"
                onClick={() => setSelectedSimIdx(idx)}
                className={`border py-2 text-center font-mono-num text-xs font-medium transition cursor-pointer ${
                  idx === selectedSimIdx
                    ? "border-[#111315] bg-[#111315] text-white"
                    : "border-[#dcdcd4] bg-[#fafaf7] text-[#111315] hover:border-[#111315]"
                }`}
              >
                ${sim.amountUsd >= 1000 ? `${sim.amountUsd / 1000}K` : sim.amountUsd}
              </button>
            ))}
          </div>

          {activeSim && (
            <div className="mt-4 border border-[#dcdcd4] bg-[#fafaf7] p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-mono-num uppercase text-[#565c63]">
                  EST. PRICE IMPACT FOR ${activeSim.amountUsd.toLocaleString()}
                </span>
                <span
                  className={`font-mono-num text-2xl font-bold ${
                    activeSim.severity === "LOW"
                      ? "text-[#0b7a53]"
                      : activeSim.severity === "MODERATE"
                        ? "text-[#b4690e]"
                        : "text-[#c62828]"
                  }`}
                >
                  ~{activeSim.estimatedImpactPct}%
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#565c63]">{activeSim.plainAdvice}</p>
            </div>
          )}

          {/* On-Chain Raw Proof Box */}
          <div className="mt-4 border-t border-[#dcdcd4] pt-4">
            <div className="text-[10px] font-mono-num font-semibold uppercase tracking-widest text-[#7c828a]">
              SOLANA MAINNET ON-CHAIN PROOF
            </div>
            <div className="mt-2 space-y-1.5 font-mono-num text-[11px] text-[#565c63]">
              <div className="flex justify-between">
                <span>RPC Node</span>
                <span className="text-[#111315]">{report.onchain.rpcEndpoint}</span>
              </div>
              <div className="flex justify-between">
                <span>Mint Authority</span>
                <span className="text-[#111315]">
                  {report.onchain.mintRevoked
                    ? "NULL (Revoked)"
                    : report.onchain.mintAuthority
                      ? `${report.onchain.mintAuthority.slice(0, 6)}…`
                      : "Unavailable"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Freeze Authority</span>
                <span className="text-[#111315]">
                  {report.onchain.freezeRevoked
                    ? "NULL (Revoked)"
                    : report.onchain.freezeAuthority
                      ? `${report.onchain.freezeAuthority.slice(0, 6)}…`
                      : "Unavailable"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Decimals / Top 10</span>
                <span className="text-[#111315]">
                  {report.onchain.decimals ?? "—"} /{" "}
                  {report.onchain.top10ConcentrationPct !== null
                    ? `${report.onchain.top10ConcentrationPct.toFixed(1)}%`
                    : "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Chart + Top Pools */}
        <div className="instrument-card flex flex-col justify-between p-5 lg:col-span-7">
          <div>
            <Sparkline points={report.ohlcv24h} />

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-mono-num font-semibold uppercase tracking-widest text-[#111315]">
                  TOP SOLANA LIQUIDITY POOLS
                </h3>
                {report.recentTrades && (
                  <span className="font-mono-num text-[11px] text-[#565c63]">
                    RECENT {report.recentTrades.sampleSize} TRADES: {report.recentTrades.buys}B /{" "}
                    {report.recentTrades.sells}S
                  </span>
                )}
              </div>

              <div className="overflow-x-auto border border-[#dcdcd4]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#dcdcd4] bg-[#f5f5f0] font-mono-num text-[10px] uppercase tracking-wider text-[#565c63]">
                    <tr>
                      <th className="px-3 py-2">POOL / DEX</th>
                      <th className="px-3 py-2 text-right">LIQUIDITY</th>
                      <th className="px-3 py-2 text-right">24H VOL</th>
                      <th className="px-3 py-2 text-right">24H B/S</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e5de] font-mono-num">
                    {report.pools.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-[#7c828a]">
                          No active Solana pools indexed.
                        </td>
                      </tr>
                    ) : (
                      report.pools.slice(0, 4).map((pool) => (
                        <tr key={pool.address} className="bg-white">
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-[#111315]">{pool.name}</div>
                            <div className="text-[10px] text-[#7c828a]">{pool.dex}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right text-[#111315]">
                            {formatUsdCompact(pool.reserveUsd)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-[#565c63]">
                            {formatUsdCompact(pool.volume24hUsd)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-[#565c63]">
                            <span className="text-[#0b7a53]">{pool.buys24h}</span> /{" "}
                            <span className="text-[#c62828]">{pool.sells24h}</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Official CoinGecko / GeckoTerminal Attribution Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#dcdcd4] pt-3 text-[11px] text-[#565c63]">
            <div>
              On-chain data provided by{" "}
              <a
                href="https://www.geckoterminal.com/?utm_source=solclear&utm_medium=referral"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#111315] underline decoration-[#dcdcd4] underline-offset-2 hover:decoration-[#111315]"
              >
                GeckoTerminal
              </a>{" "}
              · Powered by{" "}
              <a
                href="https://www.coingecko.com/en/api/?utm_source=solclear&utm_medium=referral"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#111315] underline decoration-[#dcdcd4] underline-offset-2 hover:decoration-[#111315]"
              >
                CoinGecko API
              </a>
            </div>
            <span className="font-mono-num text-[10px] uppercase text-[#7c828a]">
              CHECKED {new Date(report.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
