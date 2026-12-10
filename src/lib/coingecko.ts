import { getCached, setCached } from "./cache";
import type { OhlcvPoint, PoolSummary, TradeStats, TrendingTokenCard } from "./types";

const GECKOTERMINAL_BASE = "https://api.geckoterminal.com/api/v2";
const COINGECKO_PRO_ONCHAIN_BASE = "https://pro-api.coingecko.com/api/v3/onchain";
const COINGECKO_DEMO_ONCHAIN_BASE = "https://api.coingecko.com/api/v3/onchain";

export type DataSourceMode = "coingecko-pro" | "coingecko-demo" | "geckoterminal-public";

function resolveEndpointConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  mode: DataSourceMode;
} {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();

  if (apiKey && tier === "pro") {
    return {
      baseUrl: COINGECKO_PRO_ONCHAIN_BASE,
      headers: {
        Accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      mode: "coingecko-pro",
    };
  }
  if (apiKey && tier === "demo") {
    return {
      baseUrl: COINGECKO_DEMO_ONCHAIN_BASE,
      headers: {
        Accept: "application/json",
        "x-cg-demo-api-key": apiKey,
      },
      mode: "coingecko-demo",
    };
  }
  return {
    baseUrl: GECKOTERMINAL_BASE,
    headers: {
      Accept: "application/json;version=20230302",
    },
    mode: "geckoterminal-public",
  };
}

async function fetchOnchainJson<T>(
  path: string,
  ttlMs = 30_000
): Promise<{ data: T; mode: DataSourceMode }> {
  const cacheKey = `cg:${path}`;
  const cached = getCached<{ data: T; mode: DataSourceMode }>(cacheKey);
  if (cached) return cached;

  const primary = resolveEndpointConfig();
  const attempt = async (baseUrl: string, headers: Record<string, string>, mode: DataSourceMode) => {
    const res = await fetch(`${baseUrl}${path}`, {
      headers,
      next: { revalidate: Math.floor(ttlMs / 1000) },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as T;
    return { data: json, mode };
  };

  try {
    const result = await attempt(primary.baseUrl, primary.headers, primary.mode);
    setCached(cacheKey, result, ttlMs);
    return result;
  } catch (err) {
    if (primary.mode !== "geckoterminal-public") {
      const fallback = await attempt(
        GECKOTERMINAL_BASE,
        { Accept: "application/json;version=20230302" },
        "geckoterminal-public"
      );
      setCached(cacheKey, fallback, ttlMs);
      return fallback;
    }
    throw err;
  }
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export interface RawTokenBundle {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  totalReserveUsd: number;
  gtScore: number | null;
  gtTop10Pct: number | null;
  coingeckoCoinId: string | null;
  pools: PoolSummary[];
  recentTrades: TradeStats | null;
  ohlcv24h: OhlcvPoint[];
  mode: DataSourceMode;
}

export async function fetchSolanaTokenBundle(mint: string): Promise<RawTokenBundle> {
  const { data: tokenRes, mode } = await fetchOnchainJson<{
    data?: {
      attributes?: Record<string, unknown>;
    };
    included?: Array<{
      id?: string;
      type?: string;
      attributes?: Record<string, unknown>;
      relationships?: Record<string, { data?: { id?: string } }>;
    }>;
  }>(`/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`, 30_000);

  const attrs = tokenRes?.data?.attributes;
  if (!attrs) {
    throw new Error("Token not found on Solana DEX pools.");
  }

  const includedPools = (tokenRes.included || []).filter((item) => item.type === "pool");
  const pools: PoolSummary[] = includedPools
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

  const primaryPoolAddress = pools[0]?.address;

  // Fetch token info, recent trades, and 24h OHLCV in parallel (non-fatal if rate-limited)
  const [infoResult, tradesResult, ohlcvResult] = await Promise.allSettled([
    fetchOnchainJson<{ data?: { attributes?: Record<string, unknown> } }>(
      `/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
      120_000
    ),
    primaryPoolAddress
      ? fetchOnchainJson<{
          data?: Array<{ attributes?: Record<string, unknown> }>;
        }>(`/networks/solana/pools/${encodeURIComponent(primaryPoolAddress)}/trades`, 20_000)
      : Promise.resolve(null),
    primaryPoolAddress
      ? fetchOnchainJson<{
          data?: { attributes?: { ohlcv_list?: number[][] } };
        }>(`/networks/solana/pools/${encodeURIComponent(primaryPoolAddress)}/ohlcv/hour?limit=24`, 60_000)
      : Promise.resolve(null),
  ]);

  let gtScore: number | null = null;
  let gtTop10Pct: number | null = null;
  let infoImage: string | null = null;
  if (infoResult.status === "fulfilled" && infoResult.value?.data?.data?.attributes) {
    const ia = infoResult.value.data.data.attributes;
    gtScore = toNum(ia.gt_score);
    infoImage = typeof ia.image_url === "string" ? ia.image_url : null;
    const holders = ia.holders as
      | { distribution_percentage?: { top_10?: string | number } }
      | undefined;
    gtTop10Pct = toNum(holders?.distribution_percentage?.top_10);
  }

  let recentTrades: TradeStats | null = null;
  if (tradesResult.status === "fulfilled" && tradesResult.value && tradesResult.value.data?.data) {
    const items = tradesResult.value.data.data;
    let buys = 0;
    let sells = 0;
    let buyVolumeUsd = 0;
    let sellVolumeUsd = 0;
    for (const item of items) {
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
  if (ohlcvResult.status === "fulfilled" && ohlcvResult.value?.data?.data?.attributes?.ohlcv_list) {
    const raw = ohlcvResult.value.data.data.attributes.ohlcv_list;
    ohlcv24h = raw
      .map((row) => ({
        ts: Number(row[0]) * 1000,
        close: Number(row[4]),
        volume: Number(row[5]),
      }))
      .filter((pt) => Number.isFinite(pt.close))
      .reverse();
  }

  const volObj = attrs.volume_usd as Record<string, string> | undefined;
  const priceChange24hPct = pools[0]?.priceChange24h ?? null;

  const poolReserveSum = pools.reduce((sum, p) => sum + p.reserveUsd, 0);
  const effectiveTotalReserve = Math.max(toNum(attrs.total_reserve_in_usd) ?? 0, poolReserveSum);

  return {
    mint,
    name: String(attrs.name || "Unknown Token"),
    symbol: String(attrs.symbol || "TOKEN"),
    imageUrl:
      (typeof attrs.image_url === "string" && attrs.image_url !== "missing.png" ? attrs.image_url : null) ||
      infoImage,
    priceUsd: toNum(attrs.price_usd),
    priceChange24hPct,
    marketCapUsd: toNum(attrs.market_cap_usd),
    fdvUsd: toNum(attrs.fdv_usd),
    volume24hUsd: toNum(volObj?.h24),
    totalReserveUsd: effectiveTotalReserve,
    gtScore,
    gtTop10Pct,
    coingeckoCoinId: typeof attrs.coingecko_coin_id === "string" ? attrs.coingecko_coin_id : null,
    pools,
    recentTrades,
    ohlcv24h,
    mode,
  };
}

export async function fetchMultiSolanaTokens(
  mints: string[]
): Promise<
  Map<
    string,
    {
      name: string;
      symbol: string;
      imageUrl: string | null;
      priceUsd: number | null;
      reserveUsd: number | null;
      volume24hUsd: number | null;
    }
  >
> {
  const result = new Map<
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

  if (mints.length === 0) return result;
  const unique = Array.from(new Set(mints)).slice(0, 30);
  const { data } = await fetchOnchainJson<{
    data?: Array<{ attributes?: Record<string, unknown> }>;
  }>(`/networks/solana/tokens/multi/${unique.map(encodeURIComponent).join(",")}`, 30_000);

  for (const item of data?.data || []) {
    const a = item.attributes || {};
    const addr = String(a.address || "");
    if (!addr) continue;
    const volObj = a.volume_usd as Record<string, string> | undefined;
    result.set(addr, {
      name: String(a.name || "Unknown"),
      symbol: String(a.symbol || "TOKEN"),
      imageUrl: typeof a.image_url === "string" && a.image_url !== "missing.png" ? a.image_url : null,
      priceUsd: toNum(a.price_usd),
      reserveUsd: toNum(a.total_reserve_in_usd),
      volume24hUsd: toNum(volObj?.h24),
    });
  }
  return result;
}

export async function fetchTrendingSolanaTokens(): Promise<TrendingTokenCard[]> {
  const { data } = await fetchOnchainJson<{
    data?: Array<{
      attributes?: Record<string, unknown>;
      relationships?: {
        base_token?: { data?: { id?: string } };
        dex?: { data?: { id?: string } };
      };
    }>;
    included?: Array<{
      id?: string;
      type?: string;
      attributes?: Record<string, unknown>;
    }>;
  }>("/networks/solana/trending_pools?include=base_token,dex&page=1", 60_000);

  const tokenMap = new Map<string, Record<string, unknown>>();
  for (const inc of data?.included || []) {
    if (inc.type === "token" && inc.id && inc.attributes) {
      tokenMap.set(inc.id, inc.attributes);
    }
  }

  const seenMints = new Set<string>();
  const cards: TrendingTokenCard[] = [];

  for (const pool of data?.data || []) {
    const pa = pool.attributes || {};
    const baseTokenId = pool.relationships?.base_token?.data?.id;
    if (!baseTokenId) continue;
    const mint = baseTokenId.replace(/^solana_/, "");
    if (!mint || seenMints.has(mint)) continue;
    seenMints.add(mint);

    const ta = tokenMap.get(baseTokenId) || {};
    const pct = (pa.price_change_percentage as Record<string, string> | undefined)?.h24;
    const vol = (pa.volume_usd as Record<string, string> | undefined)?.h24;
    const reserveUsd = toNum(pa.reserve_in_usd) ?? 0;
    const dex = (pool.relationships?.dex?.data?.id || "SOLANA DEX").replace(/-/g, " ").toUpperCase();

    cards.push({
      mint,
      name: String(ta.name || pa.name || "Solana Token"),
      symbol: String(ta.symbol || String(pa.name || "").split("/")[0]?.trim() || "TOKEN"),
      imageUrl: typeof ta.image_url === "string" && ta.image_url !== "missing.png" ? ta.image_url : null,
      priceUsd: toNum(pa.base_token_price_usd),
      priceChange24hPct: toNum(pct),
      reserveUsd,
      volume24hUsd: toNum(vol) ?? 0,
      dex,
      tag: reserveUsd >= 1_000_000 ? "BLUECHIP" : reserveUsd < 80_000 ? "HIGH_VOL" : "TRENDING",
    });

    if (cards.length >= 6) break;
  }

  return cards;
}
