import { BlockTag, RpcProvider, type RpcProviderOptions } from "starknet";

import { GAME_ACCOUNT_RPC_URL } from "./config";

/**
 * The Game Account's own provider. Every read defaults to the pre-confirmed block: Loot Survivor's
 * session transactions share the account's nonce and STRK, so the deployment check, nonce, fee
 * estimate and balance must all see one that is still pre-confirmed, or the estimate fails on a
 * stale nonce and the balance misses recent spending. Estimates arrive as the node gave them
 * (`resourceBoundsOverhead: false`): `withMargins` adds the only padding.
 */
export function createGameAccountProvider(options: Partial<RpcProviderOptions> = {}): RpcProvider {
  return new RpcProvider({
    nodeUrl: GAME_ACCOUNT_RPC_URL,
    blockIdentifier: BlockTag.PRE_CONFIRMED,
    resourceBoundsOverhead: false,
    ...options,
  });
}
