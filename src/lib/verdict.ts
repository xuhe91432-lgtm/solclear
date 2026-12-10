import type {
  PoolSummary,
  SafetyCheck,
  SolanaOnchainProof,
  SwapSimulation,
  TradeStats,
  VerdictLevel,
} from "./types";

export const KNOWN_SAFE_MINTS = new Set<string>([
  "So11111111111111111111111111111111111111112", // Wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

export function formatUsdCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  if (abs >= 0.01) return `$${value.toFixed(2)}`;
  if (abs === 0) return "$0.00";
  return `$${value.toPrecision(2)}`;
}

export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || Number.isNaN(price)) return "N/A";
  if (price >= 1000) return `$${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(4)}`;
  if (price >= 0.01) return `$${price.toFixed(5)}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toExponential(3)}`;
}

export function computePoolAgeDays(createdAt: string | null, nowMs = Date.now()): number | null {
  if (!createdAt) return null;
  const parsed = Date.parse(createdAt);
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, (nowMs - parsed) / (1000 * 60 * 60 * 24));
}

export function simulateSwap(amountUsd: number, primaryPoolReserveUsd: number): SwapSimulation {
  if (!primaryPoolReserveUsd || primaryPoolReserveUsd <= 0) {
    return {
      amountUsd,
      estimatedImpactPct: 100,
      severity: "HIGH",
      plainAdvice: "No measurable pool depth found. Avoid swapping until verified liquidity exists.",
    };
  }
  // Constant-product AMM single-sided depth approximation: half the pool is quote asset.
  const effectiveSideDepth = primaryPoolReserveUsd / 2;
  const impactPct = Math.min(99.9, (amountUsd / (effectiveSideDepth + amountUsd)) * 100);
  const rounded = Number(impactPct.toFixed(2));

  if (rounded < 0.5) {
    return {
      amountUsd,
      estimatedImpactPct: rounded,
      severity: "LOW",
      plainAdvice: `Minimal price impact (~${rounded}%). Safe for a single swap.`,
    };
  }
  if (rounded < 3.0) {
    return {
      amountUsd,
      estimatedImpactPct: rounded,
      severity: "MODERATE",
      plainAdvice: `Noticeable slippage (~${rounded}%). Consider setting tight slippage limits.`,
    };
  }
  return {
    amountUsd,
    estimatedImpactPct: rounded,
    severity: "HIGH",
    plainAdvice: `Heavy price impact (~${rounded}%). Split into smaller trades or skip.`,
  };
}

export interface EvaluateInput {
  mint: string;
  symbol: string;
  totalReserveUsd: number;
  pools: PoolSummary[];
  recentTrades: TradeStats | null;
  onchain: SolanaOnchainProof;
  gtScore: number | null;
  nowMs?: number;
}

export function evaluateTokenSafety(input: EvaluateInput): {
  level: VerdictLevel;
  score: number;
  headline: string;
  summary: string;
  checks: SafetyCheck[];
  simulations: SwapSimulation[];
} {
  const { mint, symbol, totalReserveUsd, pools, recentTrades, onchain, nowMs = Date.now() } = input;
  const isKnownStableOrNative = KNOWN_SAFE_MINTS.has(mint);
  const checks: SafetyCheck[] = [];
  let score = 100;
  let hardDangerTriggers = 0;

  // 1. Mint Authority (Solana RPC)
  if (onchain.mintRevoked === true) {
    checks.push({
      id: "mint-authority",
      label: "Supply Lock (Mint Authority)",
      status: "PASS",
      metric: "Revoked",
      plainEnglish: "Supply is fixed. The creator cannot mint new tokens out of thin air.",
      source: "Solana RPC",
    });
  } else if (onchain.mintRevoked === false) {
    if (isKnownStableOrNative) {
      checks.push({
        id: "mint-authority",
        label: "Supply Lock (Mint Authority)",
        status: "PASS",
        metric: "Managed Issuer",
        plainEnglish: `${symbol} is a recognized regulated/canonical asset whose issuer manages supply.`,
        source: "Solana RPC",
      });
    } else {
      score -= 30;
      hardDangerTriggers += 1;
      checks.push({
        id: "mint-authority",
        label: "Supply Lock (Mint Authority)",
        status: "FAIL",
        metric: "Active",
        plainEnglish:
          "The token creator still controls minting and could print unlimited supply, diluting buyers.",
        source: "Solana RPC",
      });
    }
  } else {
    score -= 8;
    checks.push({
      id: "mint-authority",
      label: "Supply Lock (Mint Authority)",
      status: "UNKNOWN",
      metric: "Unverified",
      plainEnglish: "Could not read on-chain mint authority right now. Verify before swapping.",
      source: "Solana RPC",
    });
  }

  // 2. Freeze Authority (Solana RPC)
  if (onchain.freezeRevoked === true) {
    checks.push({
      id: "freeze-authority",
      label: "Transfer Freedom (Freeze Authority)",
      status: "PASS",
      metric: "Revoked",
      plainEnglish: "No one can freeze your wallet balance or block you from selling this token.",
      source: "Solana RPC",
    });
  } else if (onchain.freezeRevoked === false) {
    if (isKnownStableOrNative) {
      checks.push({
        id: "freeze-authority",
        label: "Transfer Freedom (Freeze Authority)",
        status: "PASS",
        metric: "Issuer Compliance",
        plainEnglish: `${symbol} includes standard regulated issuer compliance controls.`,
        source: "Solana RPC",
      });
    } else {
      score -= 25;
      hardDangerTriggers += 1;
      checks.push({
        id: "freeze-authority",
        label: "Transfer Freedom (Freeze Authority)",
        status: "FAIL",
        metric: "Active",
        plainEnglish:
          "The issuer still holds freeze authority and could lock wallets from selling (honeypot risk).",
        source: "Solana RPC",
      });
    }
  } else {
    score -= 6;
    checks.push({
      id: "freeze-authority",
      label: "Transfer Freedom (Freeze Authority)",
      status: "UNKNOWN",
      metric: "Unverified",
      plainEnglish: "Freeze authority could not be verified on-chain at this moment.",
      source: "Solana RPC",
    });
  }

  // 3. Liquidity Depth (GeckoTerminal / CoinGecko)
  const primaryPool = pools[0] ?? null;
  const effectiveLiquidity = Math.max(totalReserveUsd, primaryPool?.reserveUsd ?? 0);
  if (effectiveLiquidity >= 250_000) {
    checks.push({
      id: "liquidity-depth",
      label: "Liquidity Depth",
      status: "PASS",
      metric: formatUsdCompact(effectiveLiquidity),
      plainEnglish: `Deep trading liquidity (${formatUsdCompact(effectiveLiquidity)}). Everyday trades can enter and exit smoothly.`,
      source: "GeckoTerminal",
    });
  } else if (effectiveLiquidity >= 30_000) {
    score -= 12;
    checks.push({
      id: "liquidity-depth",
      label: "Liquidity Depth",
      status: "WARN",
      metric: formatUsdCompact(effectiveLiquidity),
      plainEnglish: `Moderate liquidity (${formatUsdCompact(effectiveLiquidity)}). Larger swaps over $500 may face visible slippage.`,
      source: "GeckoTerminal",
    });
  } else {
    score -= 30;
    hardDangerTriggers += 1;
    checks.push({
      id: "liquidity-depth",
      label: "Liquidity Depth",
      status: "FAIL",
      metric: formatUsdCompact(effectiveLiquidity),
      plainEnglish: `Thin liquidity (${formatUsdCompact(effectiveLiquidity)}). Even small orders can move the price sharply or trap exits.`,
      source: "GeckoTerminal",
    });
  }

  // 4. Pool Age (GeckoTerminal / CoinGecko)
  const oldestPoolDays = pools.reduce<number | null>((maxAge, pool) => {
    const age = computePoolAgeDays(pool.poolCreatedAt, nowMs);
    if (age === null) return maxAge;
    return maxAge === null ? age : Math.max(maxAge, age);
  }, null);

  if (oldestPoolDays !== null) {
    const labelDays =
      oldestPoolDays >= 30
        ? `${Math.round(oldestPoolDays)} days`
        : oldestPoolDays >= 1
          ? `${oldestPoolDays.toFixed(1)} days`
          : `${Math.max(1, Math.round(oldestPoolDays * 24))} hrs`;

    if (oldestPoolDays >= 30) {
      checks.push({
        id: "pool-age",
        label: "Market Track Record (Pool Age)",
        status: "PASS",
        metric: labelDays,
        plainEnglish: `Established pool active for ${labelDays}, lowering instant rug-pull risk.`,
        source: "GeckoTerminal",
      });
    } else if (oldestPoolDays >= 3) {
      score -= 10;
      checks.push({
        id: "pool-age",
        label: "Market Track Record (Pool Age)",
        status: "WARN",
        metric: labelDays,
        plainEnglish: `Relatively new market (${labelDays} old). Treat with caution and size positions small.`,
        source: "GeckoTerminal",
      });
    } else {
      score -= 22;
      checks.push({
        id: "pool-age",
        label: "Market Track Record (Pool Age)",
        status: "FAIL",
        metric: labelDays,
        plainEnglish: `Brand-new pool (${labelDays} old). Most sudden rug pulls happen in the first 72 hours.`,
        source: "GeckoTerminal",
      });
    }
  } else {
    score -= 4;
    checks.push({
      id: "pool-age",
      label: "Market Track Record (Pool Age)",
      status: "UNKNOWN",
      metric: "Unknown",
      plainEnglish: "Pool creation timestamp was not reported by the DEX feed.",
      source: "GeckoTerminal",
    });
  }

  // 5. Holder Concentration (Solana RPC)
  const top10 = onchain.top10ConcentrationPct;
  if (top10 !== null) {
    const pctText = `${top10.toFixed(1)}%`;
    if (top10 <= 35 || isKnownStableOrNative) {
      checks.push({
        id: "holder-concentration",
        label: "Whale Concentration (Top 10)",
        status: "PASS",
        metric: pctText,
        plainEnglish: isKnownStableOrNative
          ? `Top 10 accounts hold ${pctText} (typical exchange/custody pools for ${symbol}).`
          : `Healthy holder spread — top 10 accounts hold ${pctText} of supply.`,
        source: "Solana RPC",
      });
    } else if (top10 <= 60) {
      score -= 10;
      checks.push({
        id: "holder-concentration",
        label: "Whale Concentration (Top 10)",
        status: "WARN",
        metric: pctText,
        plainEnglish: `Top 10 accounts hold ${pctText} of supply (includes DEX vaults/whales). Watch for sudden dumps.`,
        source: "Solana RPC",
      });
    } else {
      score -= 20;
      checks.push({
        id: "holder-concentration",
        label: "Whale Concentration (Top 10)",
        status: "FAIL",
        metric: pctText,
        plainEnglish: `Highly concentrated — top 10 wallets control ${pctText} of supply. A single seller can crash price.`,
        source: "Solana RPC",
      });
    }
  } else {
    score -= 5;
    checks.push({
      id: "holder-concentration",
      label: "Whale Concentration (Top 10)",
      status: "UNKNOWN",
      metric: "Unavailable",
      plainEnglish: "Top holder distribution was not returned by Solana RPC.",
      source: "Solana RPC",
    });
  }

  // 6. Recent Sell Pressure (GeckoTerminal Trades + 24h txns)
  const totalBuys24h = pools.reduce((acc, p) => acc + p.buys24h, 0);
  const totalSells24h = pools.reduce((acc, p) => acc + p.sells24h, 0);
  const sellPct =
    recentTrades && recentTrades.sampleSize >= 5
      ? recentTrades.sellRatioPct
      : totalBuys24h + totalSells24h > 0
        ? (totalSells24h / (totalBuys24h + totalSells24h)) * 100
        : null;

  if (sellPct !== null) {
    const roundedSell = Math.round(sellPct);
    if (roundedSell <= 58) {
      checks.push({
        id: "sell-pressure",
        label: "Recent Sell Pressure",
        status: "PASS",
        metric: `${roundedSell}% sells`,
        plainEnglish: `Balanced order flow (${100 - roundedSell}% buys vs ${roundedSell}% sells) with no panic dumping.`,
        source: "GeckoTerminal",
      });
    } else if (roundedSell <= 72) {
      score -= 8;
      checks.push({
        id: "sell-pressure",
        label: "Recent Sell Pressure",
        status: "WARN",
        metric: `${roundedSell}% sells`,
        plainEnglish: `Elevated selling (${roundedSell}% of recent trades are sells). Price may still be falling.`,
        source: "GeckoTerminal",
      });
    } else {
      score -= 18;
      checks.push({
        id: "sell-pressure",
        label: "Recent Sell Pressure",
        status: "FAIL",
        metric: `${roundedSell}% sells`,
        plainEnglish: `Heavy sell-off (${roundedSell}% sells). Wait for selling pressure to stabilize before buying.`,
        source: "GeckoTerminal",
      });
    }
  } else {
    score -= 6;
    checks.push({
      id: "sell-pressure",
      label: "Recent Sell Pressure",
      status: "UNKNOWN",
      metric: "Low activity",
      plainEnglish: "Very few recent DEX trades found. Confirm the token is actively traded.",
      source: "GeckoTerminal",
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let level: VerdictLevel = "CLEAR";
  if (hardDangerTriggers >= 1 || score < 50) {
    level = "DANGER";
  } else if (score < 78) {
    level = "CAUTION";
  }

  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const warnCount = checks.filter((c) => c.status === "WARN").length;

  let headline = `${symbol} looks clear for everyday swaps.`;
  let summary = "No critical on-chain traps detected and liquidity is healthy for standard order sizes.";

  if (level === "DANGER") {
    headline = `High risk detected on ${symbol} — pause before swapping.`;
    summary = `${failCount} critical red flag${failCount === 1 ? "" : "s"} found across on-chain controls or pool depth. Review every FAIL item below before risking funds.`;
  } else if (level === "CAUTION") {
    headline = `Proceed carefully with ${symbol}.`;
    const parts: string[] = [];
    if (failCount > 0) parts.push(`${failCount} red flag${failCount === 1 ? "" : "s"}`);
    if (warnCount > 0) parts.push(`${warnCount} caution signal${warnCount === 1 ? "" : "s"}`);
    const flagSummary = parts.length > 0 ? parts.join(" and ") : "Mixed risk signals";
    summary = `${flagSummary} noted (such as pool age, liquidity depth, or sell pressure). Use small order sizes and check slippage below.`;
  }

  const primaryDepth = primaryPool?.reserveUsd || totalReserveUsd;
  const simulations = [50, 100, 500, 1000, 5000].map((amt) => simulateSwap(amt, primaryDepth));

  return { level, score, headline, summary, checks, simulations };
}
