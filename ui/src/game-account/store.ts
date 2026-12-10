// Small shared state for the Game Account, readable from React without loading the runtime.
import { useSyncExternalStore } from "react";

export interface GameAccountIdentity {
  /** The Ethereum owner, lower case. */
  owner: string;
  /** The derived Starknet account address (0x + 64 hex). */
  address: string;
  /** Known once checked after connecting: undefined until then. */
  deployed?: boolean;
}

/** What the notice at the bottom of the screen shows. */
export type GameAccountNotice =
  | { kind: "approve"; action?: string; maxFeeFri: bigint }
  | { kind: "needs-gas"; address: string; neededFri: bigint; balanceFri: bigint }
  | { kind: "not-deployed"; address: string };

interface State {
  identity?: GameAccountIdentity;
  notice?: GameAccountNotice;
}

let state: State = {};
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const setGameAccountIdentity = (identity?: GameAccountIdentity) => set({ identity });
export const gameAccountIdentity = () => state.identity;
export function markGameAccountDeployed(address: string, deployed: boolean) {
  if (state.identity?.address === address) set({ identity: { ...state.identity, deployed } });
}

export const showGameAccountNotice = (notice?: GameAccountNotice) => set({ notice });

/** The connected Game Account, or undefined when another wallet (or none) is connected. */
export function useGameAccountIdentity(): GameAccountIdentity | undefined {
  return useSyncExternalStore(subscribe, () => state.identity);
}
export function useGameAccountNotice(): GameAccountNotice | undefined {
  return useSyncExternalStore(subscribe, () => state.notice);
}

// The owner this browser last connected, for a silent restore on reload. Only the owner is kept:
// the address is derived from it, and nothing here authorizes anything; the restore succeeds only
// if the Ethereum wallet itself still reports this owner as connected.
const SAVED_OWNER_KEY = "survivor-dao:game-account-owner";

export function savedGameAccountOwner(): string | undefined {
  try {
    const value = window.localStorage.getItem(SAVED_OWNER_KEY);
    return value && /^0x[0-9a-f]{40}$/.test(value) ? value : undefined;
  } catch {
    return undefined;
  }
}
export function saveGameAccountOwner(owner: string) {
  try {
    window.localStorage.setItem(SAVED_OWNER_KEY, owner.toLowerCase());
  } catch {
    // Storage blocked: the next visit asks again.
  }
}
export function clearSavedGameAccountOwner() {
  try {
    window.localStorage.removeItem(SAVED_OWNER_KEY);
  } catch {
    // Nothing was saved.
  }
}
