import { useSyncExternalStore } from "react";
import { isConfirming, subscribeConfirming } from "@/lib/tx";

/** Busy-button copy: wallet prompt first, then the wait for Starknet after signing. */
export function useTxBusyLabel(): string {
  const confirming = useSyncExternalStore(subscribeConfirming, isConfirming);
  return confirming ? "Waiting for Starknet to confirm…" : "Confirm in your wallet…";
}
