export type VerdictLevel = "CLEAR" | "CAUTION" | "DANGER";
export type CheckStatus = "PASS" | "WARN" | "FAIL" | "UNKNOWN";

export interface SafetyCheck {
  id:
    | "mint-authority"
    | "freeze-authority"
    | "liquidity-depth"
    | "pool-age"
    | "holder-concentration"
    | "sell-pressure";
  label: string;
  status: CheckStatus;
  metric: string;
  plainEnglish: string;
  source: "Solana RPC" | "GeckoTerminal" | "CoinGecko";
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24h: number | null;
  poolCreatedAt: string | null;
  buys24h: number;
  sells24h: number;
}

export interface TradeStats {
  sampleSize: number;
  buys: number;
  sells: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  sellRatioPct: number;
}

export interface OhlcvPoint {
  ts: number;
  close: number;
  volume: number;
}

export interface SolanaOnchainProof {
  verified: boolean;
  rpcEndpoint: string;
  decimals: number | null;
  supplyFormatted: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  mintRevoked: boolean | null;
  freezeRevoked: boolean | null;
  top10ConcentrationPct: number | null;
  topHoldersSampled: number;
  error?: string;
}

export interface SwapSimulation {
  amountUsd: number;
  estimatedImpactPct: number;
  severity: "LOW" | "MODERATE" | "HIGH";
  plainAdvice: string;
}

export interface TokenSafetyReport {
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
  coingeckoCoinId: string | null;
  dataSourceMode: "coingecko-pro" | "coingecko-demo" | "geckoterminal-public";
  verdict: {
    level: VerdictLevel;
    score: number;
    headline: string;
    summary: string;
  };
  checks: SafetyCheck[];
  pools: PoolSummary[];
  recentTrades: TradeStats | null;
  ohlcv24h: OhlcvPoint[];
  onchain: SolanaOnchainProof;
  simulations: SwapSimulation[];
  checkedAt: string;
}

export interface TrendingTokenCard {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  dex: string;
  tag: "BLUECHIP" | "TRENDING" | "HIGH_VOL";
}

export interface WalletHoldingReport {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  priceChange24hPct: number | null;
  reserveUsd: number | null;
  riskLevel: VerdictLevel | "UNKNOWN";
  riskReason: string;
}

export interface WalletHealthReport {
  address: string;
  solBalance: number;
  solPriceUsd: number | null;
  solValueUsd: number | null;
  totalPortfolioUsd: number;
  tokenCount: number;
  flaggedCount: number;
  overallLevel: VerdictLevel;
  headline: string;
  holdings: WalletHoldingReport[];
  checkedAt: string;
}
