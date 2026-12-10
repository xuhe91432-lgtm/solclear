import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getCached, setCached } from "./cache";
import type { SolanaOnchainProof } from "./types";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

export function getSolanaRpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || DEFAULT_RPC;
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address.trim());
    return true;
  } catch {
    return false;
  }
}

export async function verifyTokenOnchain(mintAddress: string): Promise<SolanaOnchainProof> {
  const rpcEndpoint = getSolanaRpcUrl();
  const cacheKey = `sol:mint:${mintAddress}`;
  const cached = getCached<SolanaOnchainProof>(cacheKey);
  if (cached) return cached;

  try {
    const connection = new Connection(rpcEndpoint, "confirmed");
    const mintPubkey = new PublicKey(mintAddress);

    const [parsedAccount, largestAccountsRes] = await Promise.allSettled([
      connection.getParsedAccountInfo(mintPubkey),
      connection.getTokenLargestAccounts(mintPubkey),
    ]);

    let decimals: number | null = null;
    let supplyRaw = 0;
    let supplyFormatted: number | null = null;
    let mintAuthority: string | null = null;
    let freezeAuthority: string | null = null;
    let mintRevoked: boolean | null = null;
    let freezeRevoked: boolean | null = null;
    let verified = false;

    if (parsedAccount.status === "fulfilled" && parsedAccount.value.value) {
      const data = parsedAccount.value.value.data;
      if (typeof data === "object" && "parsed" in data) {
        const info = (data.parsed as { info?: Record<string, unknown> })?.info;
        if (info) {
          verified = true;
          decimals = typeof info.decimals === "number" ? info.decimals : null;
          supplyRaw = Number(info.supply || 0);
          if (decimals !== null && Number.isFinite(supplyRaw)) {
            supplyFormatted = supplyRaw / Math.pow(10, decimals);
          }
          mintAuthority = typeof info.mintAuthority === "string" ? info.mintAuthority : null;
          freezeAuthority = typeof info.freezeAuthority === "string" ? info.freezeAuthority : null;
          mintRevoked = mintAuthority === null;
          freezeRevoked = freezeAuthority === null;
        }
      }
    }

    let top10ConcentrationPct: number | null = null;
    let topHoldersSampled = 0;

    if (largestAccountsRes.status === "fulfilled" && supplyRaw > 0) {
      const holders = largestAccountsRes.value.value || [];
      const top10 = holders.slice(0, 10);
      topHoldersSampled = top10.length;
      const top10Sum = top10.reduce((sum, h) => sum + Number(h.amount || 0), 0);
      if (top10Sum >= 0) {
        top10ConcentrationPct = Math.min(100, Number(((top10Sum / supplyRaw) * 100).toFixed(2)));
      }
    }

    const proof: SolanaOnchainProof = {
      verified,
      rpcEndpoint: new URL(rpcEndpoint).hostname,
      decimals,
      supplyFormatted,
      mintAuthority,
      freezeAuthority,
      mintRevoked,
      freezeRevoked,
      top10ConcentrationPct,
      topHoldersSampled,
    };

    setCached(cacheKey, proof, 60_000);
    return proof;
  } catch (err) {
    return {
      verified: false,
      rpcEndpoint: "mainnet-beta.solana.com",
      decimals: null,
      supplyFormatted: null,
      mintAuthority: null,
      freezeAuthority: null,
      mintRevoked: null,
      freezeRevoked: null,
      top10ConcentrationPct: null,
      topHoldersSampled: 0,
      error: err instanceof Error ? err.message : "RPC verification failed",
    };
  }
}

export interface RawWalletHolding {
  mint: string;
  balance: number;
  decimals: number;
}

export async function fetchSolanaWalletBalances(ownerAddress: string): Promise<{
  solBalance: number;
  tokens: RawWalletHolding[];
}> {
  const cacheKey = `sol:wallet:${ownerAddress}`;
  const cached = getCached<{ solBalance: number; tokens: RawWalletHolding[] }>(cacheKey);
  if (cached) return cached;

  const connection = new Connection(getSolanaRpcUrl(), "confirmed");
  const owner = new PublicKey(ownerAddress);

  const [lamports, splAccounts, spl2022Accounts] = await Promise.allSettled([
    connection.getBalance(owner),
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }),
  ]);

  const solBalance =
    lamports.status === "fulfilled" ? Number((lamports.value / LAMPORTS_PER_SOL).toFixed(6)) : 0;

  const merged = new Map<string, RawWalletHolding>();

  const collect = (
    res: PromiseSettledResult<Awaited<ReturnType<Connection["getParsedTokenAccountsByOwner"]>>>
  ) => {
    if (res.status !== "fulfilled") return;
    for (const acc of res.value.value) {
      const parsed = acc.account.data.parsed as {
        info?: {
          mint?: string;
          tokenAmount?: { uiAmount?: number | null; decimals?: number };
        };
      };
      const mint = parsed?.info?.mint;
      const amount = parsed?.info?.tokenAmount?.uiAmount ?? 0;
      const decimals = parsed?.info?.tokenAmount?.decimals ?? 0;
      if (!mint || !amount || amount <= 0) continue;
      // Skip NFTs (decimals 0 and amount 1)
      if (decimals === 0 && amount === 1) continue;
      const prev = merged.get(mint);
      merged.set(mint, {
        mint,
        balance: (prev?.balance ?? 0) + amount,
        decimals,
      });
    }
  };

  collect(splAccounts);
  collect(spl2022Accounts);

  const output = {
    solBalance,
    tokens: Array.from(merged.values()).slice(0, 25),
  };

  setCached(cacheKey, output, 30_000);
  return output;
}
