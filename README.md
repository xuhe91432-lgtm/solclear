# SolClear — Zero-Jargon Pre-Swap Safety Receipt for Solana

> **Know if a Solana token is safe — before you swap.**  
> Built for **Long Tail: Consumer Apps with CoinGecko Data** (CoinGecko API × Superteam Solana Hackathon).  
> **Live App**: [https://solclear.onrender.com](https://solclear.onrender.com) · **Demo Video (1080p)**: [Watch on YouTube](https://youtu.be/RfcGvkdpnAo)

SolClear turns raw Solana DEX pools, order flow, and SPL token authorities into a **plain-English Pre-Swap Safety Receipt** (`CLEAR` / `CAUTION` / `DANGER`) that even a first-time crypto user can read in 10 seconds — no ten-tab trading terminal, no wallet signing required.

---

## Key Features

- **6-Point Plain-English Safety Receipt**: Instant `CLEAR` / `CAUTION` / `DANGER` verdict and `0–100` score translating mint authority, freeze authority, pool liquidity depth, pool age, top-10 whale concentration, and recent sell pressure into clear everyday sentences.
- **Interactive Swap Impact Simulator**: Click `$50`, `$100`, `$500`, `$1,000`, or `$5,000` to see estimated AMM price impact against the token's live primary Solana pool.
- **Read-Only Solana Wallet Health Check**: Connect Phantom/Solflare or paste *any* public Solana wallet address to audit live SOL + SPL/Token-2022 holdings and flag illiquid or unindexed tokens — with one-click deep receipt inspection.
- **Native Solana Actions / Blinks**: Every token receipt exposes a standards-compliant Solana Action endpoint (`/api/actions/check?mint=<MINT>` + `/actions.json`) so safety verdicts can be shared and rendered as interactive Blinks.
- **Live Trending Solana Discovery**: Browse live trending Solana pools and immediately compare blue-chip tokens (`JUP`, `BONK`, `USDC`) against volatile new launches.

---

## Screenshots

| Token Pre-Swap Safety Receipt (`CLEAR`) | Live Trending / Caution Comparison | Solana Wallet Health Audit |
| :---: | :---: | :---: |
| ![Token Safety Receipt](docs/screenshots/01-token-receipt.png) | ![Trending & Simulator](docs/screenshots/02-trending-caution.png) | ![Wallet Audit](docs/screenshots/03-wallet-audit.png) |

---

## How Coingecko API is used

SolClear uses the **CoinGecko Onchain / GeckoTerminal Solana API** (`src/lib/coingecko.ts`) as the market and DEX intelligence backbone across every screen:

1. **Token & Top Pools (`/networks/solana/tokens/{mint}?include=top_pools`)**: Fetches live USD price, 24h price change, market cap/FDV, 24h volume, total liquidity reserve, DEX names, pool creation timestamps (for rug-pull age checks), and 24h buy/sell transaction counts.
2. **Token Info (`/networks/solana/tokens/{mint}/info`)**: Pulls `gt_score`, metadata, and verified asset imagery.
3. **Recent Pool Trades (`/networks/solana/pools/{pool}/trades`)**: Samples recent DEX swaps on the primary pool to measure real-time sell pressure vs. buy volume.
4. **24-Hour OHLCV (`/networks/solana/pools/{pool}/ohlcv/hour?limit=24`)**: Powers the 24-hour real price pulse sparkline.
5. **Multi-Token Batch Valuation (`/networks/solana/tokens/multi/{addresses}`)**: Prices every SPL token held inside a scanned Solana wallet in a single batched request.
6. **Live Trending Pools (`/networks/solana/trending_pools?include=base_token,dex`)**: Populates the live Solana discovery strip.

All requests run through server-side Next.js API routes with TTL caching (`src/lib/cache.ts`). Setting `COINGECKO_API_KEY` + `COINGECKO_API_TIER=pro` (or `demo`) automatically routes to `pro-api.coingecko.com/api/v3/onchain` (or `api.coingecko.com/api/v3/onchain`) with graceful fallback to public GeckoTerminal endpoints so judges can run the project immediately with zero key friction.

---

## How Solana is used

SolClear integrates directly with **Solana Mainnet** (`src/lib/solana.ts`) via `@solana/web3.js`:

1. **Live SPL Mint Verification (`getParsedAccountInfo`)**: Reads the mint account directly on Solana Mainnet to verify whether `mintAuthority` and `freezeAuthority` are revoked (`null`) or still controlled by the issuer.
2. **On-Chain Holder Concentration (`getTokenLargestAccounts`)**: Computes live Top-10 holder concentration directly from Solana RPC and cross-checks it alongside CoinGecko market data.
3. **SPL & Token-2022 Wallet Scanner (`getBalance` + `getParsedTokenAccountsByOwner`)**: Scans both classic SPL Token and Token-2022 balances for any connected Phantom/Solflare wallet or pasted public address.
4. **Solana Actions / Blinks (`/actions.json` & `/api/actions/check`)**: Serves CORS-enabled Solana Actions v2.1.3 JSON payloads (`X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`) with live token verdicts.

---

## Local Setup & Verification

### Prerequisites
- Node.js `>= 20`
- npm `>= 10`

### Run Locally

```bash
git clone https://github.com/xuhe91432-lgtm/solclear.git
cd solclear
cp .env.example .env.local   # Optional: add your COINGECKO_API_KEY
npm install
npm run dev
```

Open [http://localhost:3090](http://localhost:3090).

### Run Tests & Production Build

```bash
npm test
npm run build
npm start
```

---

## Attribution

On-chain DEX data provided by [GeckoTerminal](https://www.geckoterminal.com/?utm_source=solclear&utm_medium=referral). Market data powered by [CoinGecko API](https://www.coingecko.com/en/api/?utm_source=solclear&utm_medium=referral).
