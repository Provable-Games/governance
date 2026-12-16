import { RpcProvider } from "starknet";

/**
 * Shared read-only RPC provider. `batch: 0` sends every call made in the
 * same tick as one JSON-RPC batch request.
 */
export const rpc = new RpcProvider({
  nodeUrl: import.meta.env.VITE_RPC_URL || "https://rpc.provable.games/rpc",
  batch: 0,
});
