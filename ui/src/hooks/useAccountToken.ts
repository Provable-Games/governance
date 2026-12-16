import { useCallback, useEffect, useState } from "react";
import { ACCOUNT_REFRESH_EVENT, readAccountTokenData, type AccountTokenData } from "@/lib/token";

/**
 * Balance, voting power and delegate for `account` (null while loading).
 * Data is stored with the account it was read for, so after a wallet switch
 * the previous account's numbers are never returned.
 */
export function useAccountToken(account: string | undefined) {
  const [result, setResult] = useState<{ account: string; data: AccountTokenData | null; error: boolean } | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!account) return;
    let cancelled = false;
    readAccountTokenData(account)
      .then((d) => !cancelled && setResult({ account, data: d, error: false }))
      .catch(
        () =>
          !cancelled &&
          setResult((prev) => ({ account, data: prev?.account === account ? prev.data : null, error: true })),
      );
    return () => {
      cancelled = true;
    };
  }, [account, attempt]);

  const current = account && result?.account === account ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? false;

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  // Any component can ask every reader to refresh after a delegation.
  useEffect(() => {
    window.addEventListener(ACCOUNT_REFRESH_EVENT, reload);
    return () => window.removeEventListener(ACCOUNT_REFRESH_EVENT, reload);
  }, [reload]);

  return { data, error, loading: !!account && !data && !error, reload };
}
