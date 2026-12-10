import { describe, expect, it } from "vitest";
import {
  computePoolAgeDays,
  evaluateTokenSafety,
  formatPrice,
  formatUsdCompact,
  simulateSwap,
} from "../verdict";
import type { PoolSummary, SolanaOnchainProof } from "../types";

const NOW_MS = Date.parse("2026-12-10T16:00:00.000Z");

const HEALTHY_ONCHAIN: SolanaOnchainProof = {
  verified: true,
  rpcEndpoint: "api.mainnet-beta.solana.com",
  decimals: 6,
  supplyFormatted: 10_000_000_000,
  mintAuthority: null,
  freezeAuthority: null,
  mintRevoked: true,
  freezeRevoked: true,
  top10ConcentrationPct: 22.4,
  topHoldersSampled: 10,
};

const HEALTHY_POOL: PoolSummary = {
  address: "pool-healthy-1",
  name: "JUP / SOL",
  dex: "METEORA",
  reserveUsd: 8_400_000,
  volume24hUsd: 12_500_000,
  priceChange24h: 3.2,
  poolCreatedAt: "2024-01-31T15:00:00.000Z",
  buys24h: 5200,
  sells24h: 4800,
};

describe("evaluateTokenSafety", () => {
  it("returns CLEAR with high score for a healthy, deep, revoked token", () => {
    const result = evaluateTokenSafety({
      mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
      symbol: "JUP",
      totalReserveUsd: 8_400_000,
      pools: [HEALTHY_POOL],
      recentTrades: {
        sampleSize: 30,
        buys: 17,
        sells: 13,
        buyVolumeUsd: 24_000,
        sellVolumeUsd: 18_000,
        sellRatioPct: 43.3,
      },
      onchain: HEALTHY_ONCHAIN,
      gtScore: 95,
      nowMs: NOW_MS,
    });

    expect(result.level).toBe("CLEAR");
    expect(result.score).toBe(100);
    expect(result.checks.every((c) => c.status === "PASS")).toBe(true);
    expect(result.simulations).toHaveLength(5);
    expect(result.simulations[1].severity).toBe("LOW");
  });

  it("flags DANGER when mint authority and freeze authority are active on an unknown token", () => {
    const riskyOnchain: SolanaOnchainProof = {
      ...HEALTHY_ONCHAIN,
      mintAuthority: "SomeCreatorPubkey11111111111111111111111111",
      freezeAuthority: "SomeCreatorPubkey11111111111111111111111111",
      mintRevoked: false,
      freezeRevoked: false,
      top10ConcentrationPct: 78.5,
    };
    const thinPool: PoolSummary = {
      ...HEALTHY_POOL,
      reserveUsd: 9_500,
      poolCreatedAt: "2026-12-10T10:00:00.000Z",
      buys24h: 10,
      sells24h: 45,
    };

    const result = evaluateTokenSafety({
      mint: "FakeRugMint11111111111111111111111111111111",
      symbol: "RUGX",
      totalReserveUsd: 9_500,
      pools: [thinPool],
      recentTrades: {
        sampleSize: 20,
        buys: 3,
        sells: 17,
        buyVolumeUsd: 400,
        sellVolumeUsd: 6_200,
        sellRatioPct: 85,
      },
      onchain: riskyOnchain,
      gtScore: 12,
      nowMs: NOW_MS,
    });

    expect(result.level).toBe("DANGER");
    expect(result.score).toBeLessThan(30);
    expect(result.checks.filter((c) => c.status === "FAIL").length).toBeGreaterThanOrEqual(5);
  });

  it("does not penalize canonical USDC for regulated issuer mint/freeze controls", () => {
    const usdcOnchain: SolanaOnchainProof = {
      ...HEALTHY_ONCHAIN,
      mintAuthority: "BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG",
      freezeAuthority: "3sNBr7kMccME5D55xNgsmYpZnzPgP2g12CixAajXypn6",
      mintRevoked: false,
      freezeRevoked: false,
      top10ConcentrationPct: 52,
    };

    const result = evaluateTokenSafety({
      mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      symbol: "USDC",
      totalReserveUsd: 120_000_000,
      pools: [HEALTHY_POOL],
      recentTrades: null,
      onchain: usdcOnchain,
      gtScore: 100,
      nowMs: NOW_MS,
    });

    expect(result.level).toBe("CLEAR");
    expect(result.score).toBe(100);
  });

  it("returns CAUTION for moderate liquidity and young pool without hard traps", () => {
    const youngPool: PoolSummary = {
      ...HEALTHY_POOL,
      reserveUsd: 85_000,
      poolCreatedAt: "2026-12-02T12:00:00.000Z",
    };

    const result = evaluateTokenSafety({
      mint: "MidCapToken11111111111111111111111111111111",
      symbol: "MID",
      totalReserveUsd: 85_000,
      pools: [youngPool],
      recentTrades: {
        sampleSize: 20,
        buys: 8,
        sells: 12,
        buyVolumeUsd: 3_000,
        sellVolumeUsd: 4_100,
        sellRatioPct: 60,
      },
      onchain: { ...HEALTHY_ONCHAIN, top10ConcentrationPct: 45 },
      gtScore: 68,
      nowMs: NOW_MS,
    });

    expect(result.level).toBe("CAUTION");
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.score).toBeLessThan(78);
  });
});

describe("simulateSwap & formatters", () => {
  it("calculates low slippage on deep pools and high slippage on thin pools", () => {
    const low = simulateSwap(100, 1_000_000);
    expect(low.severity).toBe("LOW");
    expect(low.estimatedImpactPct).toBeLessThan(0.1);

    const high = simulateSwap(500, 10_000);
    expect(high.severity).toBe("HIGH");
    expect(high.estimatedImpactPct).toBeGreaterThan(5);
  });

  it("formats USD values, prices, and pool age cleanly", () => {
    expect(formatUsdCompact(2_450_000)).toBe("$2.45M");
    expect(formatUsdCompact(45_200)).toBe("$45.2K");
    expect(formatPrice(0.20051)).toBe("$0.20051");
    expect(computePoolAgeDays("2026-12-05T16:00:00.000Z", NOW_MS)).toBeCloseTo(5, 1);
  });
});
