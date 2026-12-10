import { NextResponse } from "next/server";
import { fetchSolanaTokenBundle } from "@/lib/coingecko";
import { isValidSolanaAddress, verifyTokenOnchain } from "@/lib/solana";
import { evaluateTokenSafety } from "@/lib/verdict";
import type { TokenSafetyReport } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint: rawMint } = await context.params;
  const mint = rawMint.trim();

  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json(
      { error: "Invalid Solana token mint address. Please paste a valid Base58 address." },
      { status: 400 }
    );
  }

  try {
    const [bundle, onchain] = await Promise.all([
      fetchSolanaTokenBundle(mint),
      verifyTokenOnchain(mint),
    ]);

    const enrichedOnchain = {
      ...onchain,
      top10ConcentrationPct: onchain.top10ConcentrationPct ?? bundle.gtTop10Pct,
    };

    const evaluation = evaluateTokenSafety({
      mint: bundle.mint,
      symbol: bundle.symbol,
      totalReserveUsd: bundle.totalReserveUsd,
      pools: bundle.pools,
      recentTrades: bundle.recentTrades,
      onchain: enrichedOnchain,
      gtScore: bundle.gtScore,
    });

    const report: TokenSafetyReport = {
      mint: bundle.mint,
      name: bundle.name,
      symbol: bundle.symbol,
      imageUrl: bundle.imageUrl,
      priceUsd: bundle.priceUsd,
      priceChange24hPct: bundle.priceChange24hPct,
      marketCapUsd: bundle.marketCapUsd,
      fdvUsd: bundle.fdvUsd,
      volume24hUsd: bundle.volume24hUsd,
      totalReserveUsd: bundle.totalReserveUsd,
      gtScore: bundle.gtScore,
      coingeckoCoinId: bundle.coingeckoCoinId,
      dataSourceMode: bundle.mode,
      verdict: {
        level: evaluation.level,
        score: evaluation.score,
        headline: evaluation.headline,
        summary: evaluation.summary,
      },
      checks: evaluation.checks,
      pools: bundle.pools,
      recentTrades: bundle.recentTrades,
      ohlcv24h: bundle.ohlcv24h,
      onchain: enrichedOnchain,
      simulations: evaluation.simulations,
      checkedAt: new Date().toISOString(),
    };

    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to inspect token";
    const status = message.includes("404") || message.includes("not found") ? 404 : 502;
    return NextResponse.json(
      {
        error:
          status === 404
            ? "Token was not found on active Solana DEX pools. Verify the mint address."
            : `Unable to fetch live market data right now (${message}). Please retry in a moment.`,
      },
      { status }
    );
  }
}
