import { NextResponse } from "next/server";
import { fetchMultiSolanaTokens } from "@/lib/coingecko";
import { fetchSolanaWalletBalances, isValidSolanaAddress } from "@/lib/solana";
import { formatUsdCompact, KNOWN_SAFE_MINTS } from "@/lib/verdict";
import type { VerdictLevel, WalletHealthReport, WalletHoldingReport } from "@/lib/types";

export const dynamic = "force-dynamic";

const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";

export async function GET(
  _req: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address: rawAddr } = await context.params;
  const address = rawAddr.trim();

  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Invalid Solana wallet address. Please enter a valid Base58 public key." },
      { status: 400 }
    );
  }

  try {
    const { solBalance, tokens } = await fetchSolanaWalletBalances(address);
    const mintsToQuery = [WRAPPED_SOL_MINT, ...tokens.map((t) => t.mint)];
    let marketMap = new Map<
      string,
      {
        name: string;
        symbol: string;
        imageUrl: string | null;
        priceUsd: number | null;
        reserveUsd: number | null;
        volume24hUsd: number | null;
      }
    >();
    try {
      marketMap = await fetchMultiSolanaTokens(mintsToQuery);
    } catch {
      // If cloud shared IP is rate-limited without an API key, return on-chain balances gracefully
    }

    const solMarket = marketMap.get(WRAPPED_SOL_MINT);
    const solPriceUsd = solMarket?.priceUsd ?? null;
    const solValueUsd = solPriceUsd !== null ? Number((solBalance * solPriceUsd).toFixed(2)) : null;

    const holdings: WalletHoldingReport[] = tokens.map((item) => {
      const m = marketMap.get(item.mint);
      const priceUsd = m?.priceUsd ?? null;
      const valueUsd = priceUsd !== null ? Number((item.balance * priceUsd).toFixed(2)) : null;
      const reserveUsd = m?.reserveUsd ?? null;

      let riskLevel: VerdictLevel | "UNKNOWN" = "CLEAR";
      let riskReason = "Deep DEX liquidity; easily exitable.";

      if (KNOWN_SAFE_MINTS.has(item.mint)) {
        riskLevel = "CLEAR";
        riskReason = "Canonical Solana stablecoin or wrapped SOL.";
      } else if (!m || priceUsd === null) {
        riskLevel = "DANGER";
        riskReason = "No active DEX market found — possible spam airdrop or dead token.";
      } else if (reserveUsd !== null && reserveUsd < 30_000) {
        riskLevel = "DANGER";
        riskReason = `Very thin liquidity (${formatUsdCompact(reserveUsd)}) — hard to sell without heavy slippage.`;
      } else if (reserveUsd !== null && reserveUsd < 250_000) {
        riskLevel = "CAUTION";
        riskReason = `Moderate liquidity (${formatUsdCompact(reserveUsd)}) — inspect full safety receipt before adding more.`;
      }

      return {
        mint: item.mint,
        symbol: m?.symbol || `${item.mint.slice(0, 4)}…`,
        name: m?.name || "Unlisted SPL Token",
        imageUrl: m?.imageUrl ?? null,
        balance: Number(item.balance.toFixed(6)),
        priceUsd,
        valueUsd,
        priceChange24hPct: null,
        reserveUsd,
        riskLevel,
        riskReason,
      };
    });

    // Sort by USD value descending, then flagged items first for visibility
    holdings.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

    const tokenValueSum = holdings.reduce((acc, h) => acc + (h.valueUsd ?? 0), 0);
    const totalPortfolioUsd = Number(((solValueUsd ?? 0) + tokenValueSum).toFixed(2));
    const dangerCount = holdings.filter((h) => h.riskLevel === "DANGER").length;
    const cautionCount = holdings.filter((h) => h.riskLevel === "CAUTION").length;
    const flaggedCount = dangerCount + cautionCount;

    let overallLevel: VerdictLevel = "CLEAR";
    let headline = "Wallet holdings look clean and liquid.";
    if (dangerCount > 0) {
      overallLevel = "DANGER";
      headline = `${dangerCount} high-risk or illiquid token${dangerCount === 1 ? "" : "s"} detected in this wallet.`;
    } else if (cautionCount > 0) {
      overallLevel = "CAUTION";
      headline = `${cautionCount} holding${cautionCount === 1 ? "" : "s"} have moderate liquidity — click any row to run a full receipt.`;
    }

    const report: WalletHealthReport = {
      address,
      solBalance,
      solPriceUsd,
      solValueUsd,
      totalPortfolioUsd,
      tokenCount: holdings.length,
      flaggedCount,
      overallLevel,
      headline,
      holdings,
      checkedAt: new Date().toISOString(),
    };

    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Could not audit wallet right now (${err.message}).`
            : "Could not audit wallet right now.",
      },
      { status: 502 }
    );
  }
}
