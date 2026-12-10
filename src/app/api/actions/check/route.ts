import { NextResponse } from "next/server";
import { fetchSolanaTokenBundle } from "@/lib/coingecko";
import { isValidSolanaAddress, verifyTokenOnchain } from "@/lib/solana";
import { evaluateTokenSafety, formatPrice, formatUsdCompact } from "@/lib/verdict";

export const dynamic = "force-dynamic";

const BLINK_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

const DEFAULT_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: BLINK_HEADERS });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mint = (url.searchParams.get("mint") || DEFAULT_MINT).trim();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;

  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json(
      { message: "Invalid Solana token mint address." },
      { status: 400, headers: BLINK_HEADERS }
    );
  }

  try {
    const [bundle, onchain] = await Promise.all([
      fetchSolanaTokenBundle(mint),
      verifyTokenOnchain(mint),
    ]);

    const evaluation = evaluateTokenSafety({
      mint: bundle.mint,
      symbol: bundle.symbol,
      totalReserveUsd: bundle.totalReserveUsd,
      pools: bundle.pools,
      recentTrades: bundle.recentTrades,
      onchain,
      gtScore: bundle.gtScore,
    });

    const payload = {
      type: "action",
      icon: bundle.imageUrl || `${baseUrl}/icon.svg`,
      title: `SolClear: ${bundle.symbol} — ${evaluation.level} (${evaluation.score}/100)`,
      description: `${evaluation.headline} Price: ${formatPrice(bundle.priceUsd)} · Liquidity: ${formatUsdCompact(bundle.totalReserveUsd)}. Data by CoinGecko / GeckoTerminal + Solana RPC.`,
      label: `Verdict: ${evaluation.level}`,
      links: {
        actions: [
          {
            type: "external-link",
            label: `Open Full Safety Receipt (${evaluation.score}/100)`,
            href: `${baseUrl}/?mint=${encodeURIComponent(mint)}`,
          },
          {
            type: "post",
            label: "Inspect Another Mint",
            href: `${baseUrl}/api/actions/check?mint={mint}`,
            parameters: [
              {
                name: "mint",
                label: "Paste Solana token mint address",
                required: true,
              },
            ],
          },
        ],
      },
    };

    return NextResponse.json(payload, { headers: BLINK_HEADERS });
  } catch (err) {
    return NextResponse.json(
      {
        message: err instanceof Error ? err.message : "Unable to load Blink safety receipt",
      },
      { status: 502, headers: BLINK_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const mint = (url.searchParams.get("mint") || DEFAULT_MINT).trim();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;

  return NextResponse.json(
    {
      type: "external-link",
      externalLink: `${baseUrl}/?mint=${encodeURIComponent(mint)}`,
    },
    { headers: BLINK_HEADERS }
  );
}
