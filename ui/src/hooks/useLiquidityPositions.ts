import { useEffect, useState } from "react";
import { fetchLiquidityPositions, type LiquidityPosition } from "@/lib/ekuboPositions";

interface Result {
  positions: LiquidityPosition[];
  loading: boolean;
  error: Error | null;
}

/** Open Ekubo positions owned by `owner`. Changing `refreshKey` reads them again. */
export function useLiquidityPositions(owner: string, refreshKey = 0): Result {
  const [state, setState] = useState<Result>({ positions: [], loading: true, error: null });

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchLiquidityPositions(owner, controller.signal)
      .then((positions) => setState({ positions, loading: false, error: null }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ positions: [], loading: false, error: error instanceof Error ? error : new Error(String(error)) });
      });
    return () => controller.abort();
  }, [owner, refreshKey]);

  return state;
}
