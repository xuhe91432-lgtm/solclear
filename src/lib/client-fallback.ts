"use client";

import type {
  OhlcvPoint,
  PoolSummary,
  SolanaOnchainProof,
  TokenSafetyReport,
  TradeStats,
  TrendingTokenCard,
} from "./types";
import { evaluateTokenSafety } from "./verdict";

const GT_PUBLIC = "https://api.geckoterminal.com/api/v2";

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function fetchGt<T>(path: string): Promise<T> {
  const res = await fetch(`${GT_PUBLIC}${path}`, {
    headers: { Accept: "application/json;version=20230302" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchTokenReportClientFallback(mint: string): Promise<TokenSafetyReport> {
  const [tokenRes, onchainRes] = await Promise.all([
    fetchGt<{
      data?: { attributes?: Record<string, unknown> };
      included?: Array<{
        id?: string;
        type?: string;
        attributes?: Record<string, unknown>;
        relationships?: Record<string, { data?: { id?: string } }>;
      }>;
    }>(`/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`),
    fetch(`/api/onchain/${encodeURIComponent(mint)}`)
      .then((r) => (r.ok ? (r.json() as Promise<SolanaOnchainProof>) : null))
      .catch(() => null),
  ]);

  const attrs = tokenRes?.data?.attributes;
  if (!attrs) throw new Error("Token not found on Solana DEX pools.");

  const pools: PoolSummary[] = (tokenRes.included || [])
    .filter((i) => i.type === "pool")
    .map((pool) => {
      const pa = pool.attributes || {};
      const txns = (pa.transactions as Record<string, { buys?: number; sells?: number }> | undefined)?.h24;
      const pct = (pa.price_change_percentage as Record<string, string> | undefined)?.h24;
      const vol = (pa.volume_usd as Record<string, string> | undefined)?.h24;
      const dexId = pool.relationships?.dex?.data?.id || "Solana DEX";
      return {
        address: String(pa.address || pool.id?.replace("solana_", "") || ""),
        name: String(pa.name || "Solana Pool"),
        dex: dexId.replace(/-/g, " ").toUpperCase(),
        reserveUsd: toNum(pa.reserve_in_usd) ?? 0,
        volume24hUsd: toNum(vol) ?? 0,
        priceChange24h: toNum(pct),
        poolCreatedAt: typeof pa.pool_created_at === "string" ? pa.pool_created_at : null,
        buys24h: Number(txns?.buys ?? 0),
        sells24h: Number(txns?.sells ?? 0),
      };
    })
    .sort((a, b) => b.reserveUsd - a.reserveUsd)
    .slice(0, 5);

  const primaryPool = pools[0]?.address;
  const [infoRes, tradesRes, ohlcvRes] = await Promise.allSettled([
    fetchGt<{ data?: { attributes?: Record<string, unknown> } }>(
      `/networks/solana/tokens/${encodeURIComponent(mint)}/info`
    ),
    primaryPool
      ? fetchGt<{ data?: Array<{ attributes?: Record<string, unknown> }> }>(
          `/networks/solana/pools/${encodeURIComponent(primaryPool)}/trades`
        )
      : Promise.resolve(null),
    primaryPool
      ? fetchGt<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(
          `/networks/solana/pools/${encodeURIComponent(primaryPool)}/ohlcv/hour?limit=24`
        )
      : Promise.resolve(null),
  ]);

  let gtScore: number | null = null;
  let gtTop10Pct: number | null = null;
  let infoImage: string | null = null;
  if (infoRes.status === "fulfilled" && infoRes.value?.data?.attributes) {
    const ia = infoRes.value.data.attributes;
    gtScore = toNum(ia.gt_score);
    infoImage = typeof ia.image_url === "string" ? ia.image_url : null;
    const holders = ia.holders as
      | { distribution_percentage?: { top_10?: string | number } }
      | undefined;
    gtTop10Pct = toNum(holders?.distribution_percentage?.top_10);
  }

  let recentTrades: TradeStats | null = null;
  if (tradesRes.status === "fulfilled" && tradesRes.value?.data) {
    let buys = 0;
    let sells = 0;
    let buyVolumeUsd = 0;
    let sellVolumeUsd = 0;
    for (const item of tradesRes.value.data) {
      const ta = item.attributes || {};
      const kind = String(ta.kind || "").toLowerCase();
      const vol = toNum(ta.volume_in_usd) ?? 0;
      if (kind === "sell") {
        sells += 1;
        sellVolumeUsd += vol;
      } else if (kind === "buy") {
        buys += 1;
        buyVolumeUsd += vol;
      }
    }
    const sampleSize = buys + sells;
    if (sampleSize > 0) {
      recentTrades = {
        sampleSize,
        buys,
        sells,
        buyVolumeUsd,
        sellVolumeUsd,
        sellRatioPct: Number(((sells / sampleSize) * 100).toFixed(1)),
      };
    }
  }

  let ohlcv24h: OhlcvPoint[] = [];
  if (ohlcvRes.status === "fulfilled" && ohlcvRes.value?.data?.attributes?.ohlcv_list) {
    ohlcv24h = ohlcvRes.value.data.attributes.ohlcv_list
      .map((row) => ({ ts: Number(row[0]) * 1000, close: Number(row[4]), volume: Number(row[5]) }))
      .filter((pt) => Number.isFinite(pt.close))
      .reverse();
  }

  const onchain: SolanaOnchainProof = onchainRes
    ? {
        ...onchainRes,
        top10ConcentrationPct: onchainRes.top10ConcentrationPct ?? gtTop10Pct,
      }
    : {
        verified: false,
        rpcEndpoint: "api.mainnet-beta.solana.com",
        decimals: null,
        supplyFormatted: null,
        mintAuthority: null,
        freezeAuthority: null,
        mintRevoked: null,
        freezeRevoked: null,
        top10ConcentrationPct: gtTop10Pct,
        topHoldersSampled: 0,
      };

  const poolSum = pools.reduce((s, p) => s + p.reserveUsd, 0);
  const totalReserveUsd = Math.max(toNum(attrs.total_reserve_in_usd) ?? 0, poolSum);
  const symbol = String(attrs.symbol || "TOKEN");

  const evaluation = evaluateTokenSafety({
    mint,
    symbol,
    totalReserveUsd,
    pools,
    recentTrades,
    onchain,
    gtScore,
  });

  const volObj = attrs.volume_usd as Record<string, string> | undefined;

  return {
    mint,
    name: String(attrs.name || "Unknown Token"),
    symbol,
    imageUrl:
      (typeof attrs.image_url === "string" && attrs.image_url !== "missing.png" ? attrs.image_url : null) ||
      infoImage,
    priceUsd: toNum(attrs.price_usd),
    priceChange24hPct: pools[0]?.priceChange24h ?? null,
    marketCapUsd: toNum(attrs.market_cap_usd),
    fdvUsd: toNum(attrs.fdv_usd),
    volume24hUsd: toNum(volObj?.h24),
    totalReserveUsd,
    gtScore,
    coingeckoCoinId: typeof attrs.coingecko_coin_id === "string" ? attrs.coingecko_coin_id : null,
    dataSourceMode: "geckoterminal-public",
    verdict: {
      level: evaluation.level,
      score: evaluation.score,
      headline: evaluation.headline,
      summary: evaluation.summary,
    },
    checks: evaluation.checks,
    pools,
    recentTrades,
    ohlcv24h,
    onchain,
    simulations: evaluation.simulations,
    checkedAt: new Date().toISOString(),
  };
}

export async function fetchTrendingClientFallback(): Promise<TrendingTokenCard[]> {
  const data = await fetchGt<{
    data?: Array<{
      attributes?: Record<string, unknown>;
      relationships?: {
        base_token?: { data?: { id?: string } };
        dex?: { data?: { id?: string } };
      };
    }>;
    included?: Array<{ id?: string; type?: string; attributes?: Record<string, unknown> }>;
  }>("/networks/solana/trending_pools?include=base_token,dex&page=1");

  const tokenMap = new Map<string, Record<string, unknown>>();
  for (const inc of data?.included || []) {
    if (inc.type === "token" && inc.id && inc.attributes) tokenMap.set(inc.id, inc.attributes);
  }

  const seen = new Set<string>();
  const cards: TrendingTokenCard[] = [];
  for (const pool of data?.data || []) {
    const pa = pool.attributes || {};
    const baseId = pool.relationships?.base_token?.data?.id;
    if (!baseId) continue;
    const mint = baseId.replace(/^solana_/, "");
    if (!mint || seen.has(mint)) continue;
    seen.add(mint);
    const ta = tokenMap.get(baseId) || {};
    const pct = (pa.price_change_percentage as Record<string, string> | undefined)?.h24;
    const vol = (pa.volume_usd as Record<string, string> | undefined)?.h24;
    const reserveUsd = toNum(pa.reserve_in_usd) ?? 0;
    cards.push({
      mint,
      name: String(ta.name || pa.name || "Solana Token"),
      symbol: String(ta.symbol || String(pa.name || "").split("/")[0]?.trim() || "TOKEN"),
      imageUrl: typeof ta.image_url === "string" && ta.image_url !== "missing.png" ? ta.image_url : null,
      priceUsd: toNum(pa.base_token_price_usd),
      priceChange24hPct: toNum(pct),
      reserveUsd,
      volume24hUsd: toNum(vol) ?? 0,
      dex: (pool.relationships?.dex?.data?.id || "SOLANA DEX").replace(/-/g, " ").toUpperCase(),
      tag: reserveUsd >= 1_000_000 ? "BLUECHIP" : reserveUsd < 80_000 ? "HIGH_VOL" : "TRENDING",
    });
    if (cards.length >= 6) break;
  }
  return cards;
}
