import { useCallback, useEffect, useState } from "react";
import { ACCOUNT_REFRESH_EVENT, readAccountTokenData, type AccountTokenData } from "@/lib/token";

/** Balance, voting power and delegate for `account` (null while loading). */
export function useAccountToken(account: string | undefined) {
  const [data, setData] = useState<AccountTokenData | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!account) {
      setData(null);
      return;
    }
    let cancelled = false;
    setError(false);
    readAccountTokenData(account)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [account, attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  // Any component can ask every reader to refresh after a delegation.
  useEffect(() => {
    window.addEventListener(ACCOUNT_REFRESH_EVENT, reload);
    return () => window.removeEventListener(ACCOUNT_REFRESH_EVENT, reload);
  }, [reload]);

  return { data, error, loading: !!account && !data && !error, reload };
}
