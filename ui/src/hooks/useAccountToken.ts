import { useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ACCOUNT_REFRESH_EVENT, readAccountTokenData } from "@/lib/token";
import { normalizeAddress } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";

const accountKey = (account: string) => ["account-token", normalizeAddress(account)] as const;

/**
 * Balance, voting power and delegate for `account` (null while loading).
 * The header and the page read the same account, so the read is shared.
 */
export function useAccountToken(account: string | undefined) {
  const query = useQuery(
    {
      queryKey: accountKey(account ?? "0x0"),
      queryFn: () => readAccountTokenData(account!),
      enabled: !!account,
      staleTime: 30_000,
    },
    queryClient,
  );

  const reload = useCallback(() => {
    if (account) void queryClient.invalidateQueries({ queryKey: accountKey(account) });
  }, [account]);

  // Any component can ask every reader to refresh after a delegation.
  useEffect(() => {
    window.addEventListener(ACCOUNT_REFRESH_EVENT, reload);
    return () => window.removeEventListener(ACCOUNT_REFRESH_EVENT, reload);
  }, [reload]);

  const data = account ? (query.data ?? null) : null;
  const error = !!account && !query.data && query.isError;
  return { data, error, loading: !!account && !data && !error, reload };
}
