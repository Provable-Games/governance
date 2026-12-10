import { QueryClient } from "@tanstack/react-query";

/**
 * One cache for every API and RPC read, shared by all pages, so moving
 * between pages reuses data instead of refetching it, and identical requests
 * made at the same time are sent once.
 *
 * StarknetConfig wraps the app in its own QueryClientProvider, so hooks pass
 * this client explicitly (useQuery(options, queryClient)) rather than
 * relying on context.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Shown instantly on revisit; refetched in the background once stale.
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: 1,
      // Refetch stale data when the tab regains focus. Intervals only run
      // while the tab is visible (refetchIntervalInBackground is false).
      refetchOnWindowFocus: true,
    },
  },
});
