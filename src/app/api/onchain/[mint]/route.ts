import { NextResponse } from "next/server";
import { isValidSolanaAddress, verifyTokenOnchain } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint: rawMint } = await context.params;
  const mint = rawMint.trim();

  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json({ error: "Invalid Solana token mint address." }, { status: 400 });
  }

  const proof = await verifyTokenOnchain(mint);
  return NextResponse.json(proof, {
    headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
  });
}
