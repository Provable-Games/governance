import { useState, useEffect, useCallback } from "react";
import { addAddressPadding, RpcProvider } from "starknet";
import { TREASURY_TOKENS } from "@/lib/constants";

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
  refetch: () => void;
}

// Own provider rather than starknet-react's: that one changes identity after
// mount, which made the page fetch twice. batch: 0 sends every call made in
// the same tick as one JSON-RPC batch, so a load is a single HTTP request.
const provider = new RpcProvider({
  nodeUrl: import.meta.env.VITE_RPC_URL || "https://rpc.provable.games/rpc",
  batch: 0,
});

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
  const [balances, setBalances] = useState<TreasuryTokenBalance[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchBalances = useCallback(async () => {
    if (!holder) return;

    setLoading(true);
    setError(null);

    const owner = addAddressPadding(holder).toLowerCase();

    // Cairo 1 tokens expose balance_of; older ones only balanceOf.
    const readBalance = async (token: string): Promise<bigint> => {
      let result: string[];
      try {
        result = await provider.callContract({
          contractAddress: token,
          entrypoint: "balance_of",
          calldata: [owner],
        });
      } catch {
        result = await provider.callContract({
          contractAddress: token,
          entrypoint: "balanceOf",
          calldata: [owner],
        });
      }
      const low = BigInt(result[0] ?? 0);
      const high = BigInt(result[1] ?? 0);
      return low + (high << 128n);
    };

    try {
      const results = await Promise.allSettled(
        TREASURY_TOKENS.map((t) => readBalance(t.address))
      );

      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length === results.length) {
        throw (failed[0] as PromiseRejectedResult).reason;
      }

      const next: TreasuryTokenBalance[] = [];
      results.forEach((r, i) => {
        if (r.status !== "fulfilled") {
          console.error(
            `Failed to read ${TREASURY_TOKENS[i].symbol} balance:`,
            r.reason
          );
          return;
        }
        if (r.value === 0n) return;
        const token = TREASURY_TOKENS[i];
        next.push({
          tokenAddress: token.address,
          balance: r.value.toString(),
          decimals: token.decimals,
          name: token.name,
          symbol: token.symbol,
          logo: token.logo,
        });
      });

      setBalances(next);
    } catch (err) {
      console.error("Error fetching treasury balances:", err);
      setError(
        err instanceof Error ? err : new Error("Failed to read balances")
      );
      setBalances([]);
    } finally {
      setLoading(false);
    }
  }, [holder]);

  useEffect(() => {
    fetchBalances();
  }, [fetchBalances]);

  return { balances, loading, error, refetch: fetchBalances };
};
