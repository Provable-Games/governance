import { useState, useEffect, useCallback, useRef } from "react";
import { addAddressPadding } from "starknet";
import { useLatestRef } from "./useLatestRef";
import { queryClient } from "@/lib/queryClient";

export interface TokenPrices {
  [address: string]: number | undefined;
}

interface TokenLoadingStates {
  [address: string]: boolean;
}

interface TokenErrorStates {
  [address: string]: boolean;
}

interface PriceResult {
  tokenAddress: string;
  price: number | undefined;
  timedOut: boolean;
  error: boolean;
}

interface UseEkuboPricesProps {
  tokens: string[]; // Array of token addresses
  timeoutMs?: number; // Optional timeout parameter
  // Decimals per token address. The quoter prices an amount in base units,
  // so one whole token is 10^decimals; defaults to 18 when not given.
  decimals?: Record<string, number>;
  // Change this to re-fetch every quote even when the token set is the same.
  refreshKey?: number;
}

const EKUBO_API_BASE = "https://prod-api-quoter.ekubo.org";
const CHAIN_ID_DECIMAL = "23448594291968334"; // SN_MAIN in decimal
// USDC address for quotes
const USDC_ADDRESS = "0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb";

// Known USDC addresses (always price = 1)
const USDC_ADDRESSES = [
  "0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb",
  "0x053c91253bc9682c04929ca02ed00b3e423f6710d2ee7e0d5ebb06f3ecf368a8",
];

/** USD price of one whole token from the Ekubo quoter. */
async function fetchQuote(normalizedAddress: string, decimals: number): Promise<number> {
  // Quoter API format: /{chainId}/{amount}/{tokenAddress}/{quoteToken}
  const oneToken = (10n ** BigInt(decimals)).toString();
  const apiUrl = `${EKUBO_API_BASE}/${CHAIN_ID_DECIMAL}/${oneToken}/${normalizedAddress}/${USDC_ADDRESS}`;
  const result = await fetch(apiUrl);

  if (!result.ok) {
    throw new Error(`HTTP error! status: ${result.status}`);
  }

  const contentType = result.headers.get("content-type");
  if (!contentType || !contentType.includes("application/json")) {
    throw new Error("API did not return JSON");
  }

  const quoteResponse = await result.json();

  // The quoter returns the amount of USDC we'd get for the input amount
  // USDC has 6 decimals, so divide by 10^6 to get the dollar price
  if (!quoteResponse.total_calculated) {
    throw new Error("No quote data available");
  }

  return Number(quoteResponse.total_calculated) / 1e6;
}

// Quotes are reused for a minute when moving between pages; a refreshKey
// change always fetches new ones.
const PRICE_STALE_MS = 60_000;
const priceKey = (tokenAddress: string, decimals: number) =>
  ["ekubo-price", addAddressPadding(tokenAddress).toLowerCase(), decimals] as const;

/** Fresh cached prices for every token, or null if any is missing. */
function cachedPrices(tokens: string[], decimals: Record<string, number>): TokenPrices | null {
  if (tokens.length === 0) return null;
  const out: TokenPrices = {};
  for (const t of tokens) {
    if (USDC_ADDRESSES.includes(addAddressPadding(t).toLowerCase())) {
      out[t] = 1;
      continue;
    }
    const key = priceKey(t, decimals[t] ?? 18);
    const state = queryClient.getQueryState<number>(key);
    if (!state || state.data === undefined || Date.now() - state.dataUpdatedAt > PRICE_STALE_MS) return null;
    out[t] = state.data;
  }
  return out;
}

export const useEkuboPrices = ({
  tokens,
  timeoutMs = 10000,
  decimals = {},
  refreshKey = 0,
}: UseEkuboPricesProps) => {
  // Returning to the page within a minute shows the cached quotes at once.
  const [initial] = useState(() => cachedPrices(tokens, decimals));
  const [prices, setPrices] = useState<TokenPrices>(initial ?? {});
  const [isLoading, setIsLoading] = useState(!initial);

  // Initialize loading states to true for all tokens
  const [tokenLoadingStates, setTokenLoadingStates] =
    useState<TokenLoadingStates>(() =>
      tokens.reduce((acc, address) => ({ ...acc, [address]: !initial }), {})
    );

  const [tokenErrorStates, setTokenErrorStates] = useState<TokenErrorStates>(
    () => tokens.reduce((acc, address) => ({ ...acc, [address]: false }), {})
  );

  // Sort token addresses to ensure consistent key regardless of order
  const tokensKey = JSON.stringify([...tokens].sort());
  const decimalsKey = JSON.stringify(
    [...tokens].sort().map((t) => decimals[t] ?? 18)
  );
  // Callers may pass new arrays/objects with the same content on every
  // render; the fetch effect is keyed on tokensKey/decimalsKey and reads the
  // current values through these refs.
  const tokensRef = useLatestRef(tokens);
  const decimalsRef = useLatestRef(decimals);
  // A refreshKey change bypasses the cache.
  const lastRefreshKey = useRef(refreshKey);

  // Safe check if a token is available (has price, not loading, no error)
  const isTokenAvailable = useCallback(
    (tokenAddress: string): boolean => {
      // If the token isn't in our list, it's not available
      if (!tokens.includes(tokenAddress)) return false;

      // If it's loading, it's not available yet
      if (tokenLoadingStates[tokenAddress] === true) return false;

      // If it has an error, it's not available
      if (tokenErrorStates[tokenAddress] === true) return false;

      // If it doesn't have a price, it's not available
      if (prices[tokenAddress] === undefined) return false;

      // Otherwise, it's available
      return true;
    },
    [tokens, tokenLoadingStates, tokenErrorStates, prices]
  );

  // Helper function that considers a token loading if it's marked as loading
  const isTokenLoading = useCallback(
    (tokenAddress: string): boolean => {
      // If the token isn't in our list, consider it loading
      if (!tokens.includes(tokenAddress)) return true;

      return tokenLoadingStates[tokenAddress] === true;
    },
    [tokens, tokenLoadingStates]
  );

  // Helper function to check if a token has an error
  const hasTokenError = useCallback(
    (tokenAddress: string): boolean => {
      // If the token isn't in our list, it doesn't have an error yet
      if (!tokens.includes(tokenAddress)) return false;

      return tokenErrorStates[tokenAddress] === true;
    },
    [tokens, tokenErrorStates]
  );

  // Safe getter that only returns a price if the token is available
  const getPrice = useCallback(
    (tokenAddress: string): number | undefined => {
      if (!isTokenAvailable(tokenAddress)) {
        return undefined;
      }

      return prices[tokenAddress];
    },
    [isTokenAvailable, prices]
  );

  useEffect(() => {
    const tokens = tokensRef.current;
    const decimals = decimalsRef.current;

    // Skip if no tokens
    if (!tokens || tokens.length === 0) {
      setIsLoading(false);
      setPrices({});
      setTokenLoadingStates({});
      setTokenErrorStates({});
      return;
    }

    const force = lastRefreshKey.current !== refreshKey;
    lastRefreshKey.current = refreshKey;

    const cached = force ? null : cachedPrices(tokens, decimals);
    if (cached) {
      setPrices(cached);
      setTokenLoadingStates(
        tokens.reduce((acc, address) => ({ ...acc, [address]: false }), {})
      );
      setTokenErrorStates(
        tokens.reduce((acc, address) => ({ ...acc, [address]: false }), {})
      );
      setIsLoading(false);
      return;
    }

    // Reset all states when tokens change
    setIsLoading(true);

    // Initialize all tokens as loading and not in error state
    setTokenLoadingStates(
      tokens.reduce((acc, address) => ({ ...acc, [address]: true }), {})
    );

    setTokenErrorStates(
      tokens.reduce((acc, address) => ({ ...acc, [address]: false }), {})
    );

    const fetchPrices = async () => {
      try {
        const pricePromises = tokens.map(async (tokenAddress) => {
          // Normalize address
          const normalizedAddress = addAddressPadding(tokenAddress).toLowerCase();

          // Manual override for USDC - always return price of 1
          if (USDC_ADDRESSES.includes(normalizedAddress)) {
            return { tokenAddress, price: 1, timedOut: false, error: false };
          }

          // Create a timeout promise
          const timeoutPromise = new Promise<PriceResult>((resolve) => {
            setTimeout(() => {
              resolve({
                tokenAddress,
                price: undefined,
                timedOut: true,
                error: true,
              });
            }, timeoutMs);
          });

          // Create the fetch promise
          const fetchPromise = (async () => {
            try {
              const tokenDecimals = decimals[tokenAddress] ?? 18;
              const price = await queryClient.fetchQuery({
                queryKey: priceKey(tokenAddress, tokenDecimals),
                queryFn: () => fetchQuote(normalizedAddress, tokenDecimals),
                staleTime: force ? 0 : PRICE_STALE_MS,
              });
              return { tokenAddress, price, timedOut: false, error: false };
            } catch (error) {
              console.error(`Error fetching ${tokenAddress} price:`, error);
              return {
                tokenAddress,
                price: undefined,
                timedOut: false,
                error: true,
              };
            }
          })();

          // Race between the timeout and the fetch
          return Promise.race([fetchPromise, timeoutPromise]);
        });

        const results = await Promise.all(pricePromises);
        const newPrices: TokenPrices = {};
        const newLoadingStates: TokenLoadingStates = {};
        const newErrorStates: TokenErrorStates = {};

        // Process all results at once to avoid multiple re-renders
        results.forEach(({ tokenAddress, price, error }) => {
          newPrices[tokenAddress] = price;
          newLoadingStates[tokenAddress] = false;
          newErrorStates[tokenAddress] = error;
        });

        setPrices(newPrices); // Replace entirely instead of merging
        setTokenLoadingStates(newLoadingStates);
        setTokenErrorStates(newErrorStates);
      } catch (error) {
        console.error("Error fetching prices:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPrices();
  }, [tokensKey, decimalsKey, timeoutMs, refreshKey, tokensRef, decimalsRef]);

  return {
    prices,
    isLoading,
    isTokenLoading,
    hasTokenError,
    isTokenAvailable,
    getPrice,
  };
};
