"use client";

import { useState } from "react";
import { ArrowRight, Loader2, Search, ShieldAlert, ShieldCheck, Wallet } from "lucide-react";
import type { WalletHealthReport } from "@/lib/types";
import { formatPrice, formatUsdCompact } from "@/lib/verdict";

interface WalletAuditViewProps {
  connectedWallet: string | null;
  onConnectWallet: () => void;
  onInspectMint: (mint: string) => void;
}

const SAMPLE_WALLETS = [
  {
    label: "Jupiter Treasury Sample",
    address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    note: "Inspect public Solana address",
  },
  {
    label: "Active Solana Wallet",
    address: "EsQhDyQLFJXSHdUnLAHexzs645icCZXhj7KZreHxh1Dk",
    note: "Live SOL + USDC wallet",
  },
];

export function WalletAuditView({
  connectedWallet,
  onConnectWallet,
  onInspectMint,
}: WalletAuditViewProps) {
  const [address, setAddress] = useState(connectedWallet || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<WalletHealthReport | null>(null);

  const runAudit = async (targetAddr?: string) => {
    const query = (targetAddr ?? address).trim();
    if (!query) return;
    setAddress(query);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(query)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to audit wallet");
      }
      setReport(data as WalletHealthReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to audit wallet");
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="instrument-card p-5 md:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="text-[10px] font-mono-num font-semibold uppercase tracking-widest text-[#7c828a]">
              READ-ONLY SOLANA WALLET HEALTH CHECK
            </span>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#111315]">
              Scan any wallet for illiquid or risky tokens
            </h2>
            <p className="mt-1 text-sm text-[#565c63]">
              Connect Phantom/Solflare or paste any public Solana address. No signing required.
            </p>
          </div>
          {connectedWallet ? (
            <button
              type="button"
              onClick={() => runAudit(connectedWallet)}
              className="inline-flex items-center gap-2 border border-[#0b7a53] bg-[#e7f5ef] px-3.5 py-2 font-mono-num text-xs font-semibold text-[#0b7a53] cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" />
              AUDIT MY WALLET ({connectedWallet.slice(0, 4)}…{connectedWallet.slice(-4)})
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectWallet}
              className="inline-flex items-center gap-2 border border-[#111315] bg-white px-3.5 py-2 font-mono-num text-xs font-medium text-[#111315] transition hover:bg-[#111315] hover:text-white cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" />
              CONNECT PHANTOM / SOLFLARE
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAudit();
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7c828a]" />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Paste any Solana wallet address (e.g. EsQhDy...)"
              className="w-full border border-[#111315] bg-[#fafaf7] py-3 pl-10 pr-4 font-mono-num text-sm text-[#111315] placeholder:text-[#7c828a] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="inline-flex items-center justify-center gap-2 bg-[#111315] px-6 py-3 font-mono-num text-xs font-semibold uppercase tracking-widest text-white transition hover:bg-[#2a2e33] disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? "SCANNING..." : "AUDIT WALLET"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono-num uppercase text-[#7c828a]">TRY SAMPLE:</span>
          {SAMPLE_WALLETS.map((s) => (
            <button
              key={s.address}
              type="button"
              onClick={() => runAudit(s.address)}
              className="border border-[#dcdcd4] bg-[#fafaf7] px-2.5 py-1 font-mono-num text-[11px] text-[#111315] transition hover:border-[#111315] cursor-pointer"
            >
              {s.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 border border-[#f2bdbd] bg-[#fdecec] px-4 py-3 text-xs text-[#c62828]">
            {error}
          </div>
        )}
      </div>

      {report && (
        <div className="instrument-card overflow-hidden">
          <div className="grid grid-cols-2 divide-y divide-[#dcdcd4] border-b border-[#dcdcd4] md:grid-cols-4 md:divide-x md:divide-y-0">
            <div className="p-4">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
                PORTFOLIO VALUE
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#111315]">
                {formatUsdCompact(report.totalPortfolioUsd)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
                NATIVE SOL
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#111315]">
                {report.solBalance} SOL
              </div>
              <div className="font-mono-num text-[11px] text-[#7c828a]">
                {formatUsdCompact(report.solValueUsd)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
                SPL TOKENS FOUND
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#111315]">
                {report.tokenCount}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#7c828a]">
                HEALTH SUMMARY
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono-num text-sm font-semibold">
                {report.overallLevel === "CLEAR" ? (
                  <ShieldCheck className="h-4 w-4 text-[#0b7a53]" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-[#c62828]" />
                )}
                <span>{report.overallLevel}</span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#565c63]">{report.headline}</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#dcdcd4] bg-[#f5f5f0] font-mono-num text-[10px] uppercase tracking-wider text-[#565c63]">
                <tr>
                  <th className="px-4 py-2.5">TOKEN</th>
                  <th className="px-4 py-2.5 text-right">BALANCE</th>
                  <th className="px-4 py-2.5 text-right">VALUE (USD)</th>
                  <th className="px-4 py-2.5">PLAIN-ENGLISH STATUS</th>
                  <th className="px-4 py-2.5 text-right">DEEP CHECK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5de]">
                {report.holdings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#7c828a]">
                      No fungible SPL token balances found in this wallet (only SOL or empty).
                    </td>
                  </tr>
                ) : (
                  report.holdings.map((h) => (
                    <tr key={h.mint} className="bg-white transition hover:bg-[#fafaf7]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#111315]">{h.symbol}</div>
                        <div className="font-mono-num text-[10px] text-[#7c828a]">
                          {h.mint.slice(0, 6)}…{h.mint.slice(-6)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-[#111315]">
                        <div>{h.balance.toLocaleString()}</div>
                        <div className="text-[10px] text-[#7c828a]">{formatPrice(h.priceUsd)}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#111315]">
                        {formatUsdCompact(h.valueUsd)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`mr-2 inline-block border px-1.5 py-0.5 font-mono-num text-[10px] font-semibold uppercase ${
                            h.riskLevel === "CLEAR"
                              ? "border-[#b7e2d1] bg-[#e7f5ef] text-[#0b7a53]"
                              : h.riskLevel === "CAUTION"
                                ? "border-[#edd2a4] bg-[#fcf3e3] text-[#b4690e]"
                                : "border-[#f2bdbd] bg-[#fdecec] text-[#c62828]"
                          }`}
                        >
                          {h.riskLevel}
                        </span>
                        <span className="text-[#565c63]">{h.riskReason}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectMint(h.mint)}
                          className="inline-flex items-center gap-1 border border-[#111315] px-2.5 py-1 font-mono-num text-[11px] font-medium text-[#111315] transition hover:bg-[#111315] hover:text-white cursor-pointer"
                        >
                          RECEIPT <ArrowRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#dcdcd4] bg-[#fafaf7] px-4 py-3 text-[11px] text-[#565c63]">
            Wallet balances read live from Solana Mainnet RPC · Pricing & liquidity provided by{" "}
            <a
              href="https://www.geckoterminal.com/?utm_source=solclear&utm_medium=referral"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#111315] underline"
            >
              GeckoTerminal
            </a>{" "}
            /{" "}
            <a
              href="https://www.coingecko.com/en/api/?utm_source=solclear&utm_medium=referral"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#111315] underline"
            >
              CoinGecko API
            </a>
            .
          </div>
        </div>
      )}
    </section>
  );
}
