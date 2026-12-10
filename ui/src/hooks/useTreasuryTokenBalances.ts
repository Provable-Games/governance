import { useState, useEffect, useCallback } from "react";
import { addAddressPadding } from "starknet";
import { TREASURY_TOKENS } from "@/lib/constants";
import { findTokenByAddress } from "@/lib/utils/tokenUtils";
import { rpc as provider } from "@/lib/rpc";
import { queryClient } from "@/lib/queryClient";

export interface TreasuryTokenBalance {
  tokenAddress: string;
  balance: string;
  decimals: number;
  name?: string;
  symbol?: string;
  logo?: string;
  usdBalance?: number;
}

interface UseTreasuryTokenBalancesResult {
  balances: TreasuryTokenBalance[];
  loading: boolean;
  error: Error | null;
  // Symbols of tracked tokens whose balance could not be read. When this is
  // non-empty the balances (and any total built from them) are incomplete.
  failedSymbols: string[];
  refetch: () => void;
}

// The shared read-only provider (not starknet-react's: that one changes
// identity after mount, which made the page fetch twice). It batches calls
// made in the same tick, so a load is a single HTTP request.

// Balances are reused for a minute when moving between pages; Refresh
// always reads the chain again.
const BALANCES_STALE_MS = 60_000;
const balancesKey = (holder: string) => ["treasury-balances", holder] as const;

interface BalancesResult {
  balances: TreasuryTokenBalance[];
  failedSymbols: string[];
}

async function readBalances(holder: string): Promise<BalancesResult> {
  const owner = addAddressPadding(holder).toLowerCase();

  // Every listed token implements balance_of (checked on mainnet). A token
  // that only has balanceOf would need its own entrypoint in the list.
  const U128 = 1n << 128n;
  const readBalance = async (token: string): Promise<bigint> => {
    const result = await provider.callContract({
      contractAddress: token,
      entrypoint: "balance_of",
      calldata: [owner],
    });
    // u256 = exactly two u128 limbs; anything else is a bad response.
    if (result.length !== 2) {
      throw new Error(`Unexpected balance_of result: ${JSON.stringify(result)}`);
    }
    const [low, high] = result.map((x) => BigInt(x));
    if (low < 0n || low >= U128 || high < 0n || high >= U128) {
      throw new Error(`balance_of limbs out of range: ${JSON.stringify(result)}`);
    }
    return low + (high << 128n);
  };

  const results = await Promise.allSettled(
    TREASURY_TOKENS.map((t) => readBalance(t.address))
  );

  const rejected = results.filter((r) => r.status === "rejected");
  if (rejected.length === results.length) {
    throw (rejected[0] as PromiseRejectedResult).reason;
  }

  const balances: TreasuryTokenBalance[] = [];
  const failedSymbols: string[] = [];
  results.forEach((r, i) => {
    if (r.status !== "fulfilled") {
      console.error(
        `Failed to read ${TREASURY_TOKENS[i].symbol} balance:`,
        r.reason
      );
      failedSymbols.push(TREASURY_TOKENS[i].symbol);
      return;
    }
    if (r.value === 0n) return;
    const token = TREASURY_TOKENS[i];
    balances.push({
      tokenAddress: token.address,
      balance: r.value.toString(),
      decimals: token.decimals,
      name: token.name,
      symbol: token.symbol,
      logo: token.logo ?? findTokenByAddress(token.address)?.logo_url,
    });
  });
  return { balances, failedSymbols };
}

/**
 * Reads ERC-20 balances of `holder` for the known treasury tokens straight
 * from Starknet RPC. Replaces the Voyager token-balances API, whose key was
 * revoked (403) and which needed a proxy to keep the key out of the browser.
 *
 * Only tokens in TREASURY_TOKENS are shown; add a token there if the DAO
 * starts holding something new.
 */
export const useTreasuryTokenBalances = (
  holder: string
): UseTreasuryTokenBalancesResult => {
  const cached = holder
    ? queryClient.getQueryData<BalancesResult>(balancesKey(holder))
    : undefined;
  const [balances, setBalances] = useState<TreasuryTokenBalance[]>(cached?.balances ?? []);
  const [loading, setLoading] = useState<boolean>(!cached);
  const [error, setError] = useState<Error | null>(null);
  const [failedSymbols, setFailedSymbols] = useState<string[]>(cached?.failedSymbols ?? []);

  const fetchBalances = useCallback(async (force = false) => {
    if (!holder) return;

    // With cached balances, keep showing them while they revalidate.
    if (force || !queryClient.getQueryData(balancesKey(holder))) setLoading(true);
    setError(null);

    try {
      const result = await queryClient.fetchQuery({
        queryKey: balancesKey(holder),
        queryFn: () => readBalances(holder),
        staleTime: force ? 0 : BALANCES_STALE_MS,
      });
      setBalances(result.balances);
      setFailedSymbols(result.failedSymbols);
    } catch (err) {
      console.error("Error fetching treasury balances:", err);
      setError(
        err instanceof Error ? err : new Error("Failed to read balances")
      );
      setBalances([]);
      setFailedSymbols([]);
    } finally {
      setLoading(false);
    }
  }, [holder]);

  useEffect(() => {
    fetchBalances();
  }, [fetchBalances]);

  const refetch = useCallback(() => void fetchBalances(true), [fetchBalances]);

  return { balances, loading, error, failedSymbols, refetch };
};
