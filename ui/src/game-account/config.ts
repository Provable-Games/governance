// Game Account configuration. Everything here is cheap and safe to import from the main bundle:
// the SDK, Reown AppKit, wagmi and viem load only from `runtime.ts`, on demand.
//
// The Game Account is the immutable OZ account on Starknet owned by one Ethereum key, the account
// Loot Survivor players get when they sign in with an EVM wallet (Ronin, MetaMask, Rabby...). Its
// address is derived from the owner alone (`deriveAccountAddress`), so the DAO shows the same
// address the game does, deployed or not.

export const GAME_ACCOUNT_CONNECTOR_ID = "game-account";

/** SN_MAIN. The SDK's owner signer is pinned to one chain. */
export const GAME_ACCOUNT_CHAIN_ID = "0x534e5f4d41494e";

/** STRK: the account pays its own gas in it. */
export const STRK_ADDRESS = "0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d";

/** The same Starknet node as the rest of the site. */
export const GAME_ACCOUNT_RPC_URL: string =
  import.meta.env.VITE_RPC_URL || "https://rpc.provable.games/rpc";

/**
 * The Reown (WalletConnect) project id, under the name death-mountain-client uses. Unset, the
 * EVM rows are hidden and every other wallet keeps working.
 */
export function walletConnectProjectId(): string | undefined {
  const id = import.meta.env.VITE_PUBLIC_WALLETCONNECT_PROJECT_ID;
  return typeof id === "string" && id.trim() ? id.trim() : undefined;
}

/**
 * Whether the Game Account is offered: a project id is configured and the kill switch
 * `VITE_PUBLIC_GAME_ACCOUNT_ENABLED` isn't "false".
 */
export function isGameAccountEnabled(): boolean {
  if (import.meta.env.VITE_PUBLIC_GAME_ACCOUNT_ENABLED === "false") return false;
  return walletConnectProjectId() !== undefined;
}
