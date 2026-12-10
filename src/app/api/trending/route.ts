import { NextResponse } from "next/server";
import { fetchTrendingSolanaTokens } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tokens = await fetchTrendingSolanaTokens();
    return NextResponse.json(
      { tokens, updatedAt: new Date().toISOString() },
      {
        headers: {
          "Cache-Control": "public, s-maxage=45, stale-while-revalidate=90",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        tokens: [],
        error: err instanceof Error ? err.message : "Failed to load trending pools",
      },
      { status: 502 }
    );
  }
}
