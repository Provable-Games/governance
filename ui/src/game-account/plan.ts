// The checks an owner-signed, account-paid write passes before the wallet opens, with its reads
// injected so every branch is testable without a node or a wallet.
import { GameAccountError, isExecutionFailure, revertReason } from "./errors";
import { feeBound, formatStrk, GAME_ACCOUNT_TIP_FRI, type ResourceBounds, toBounds, withMargins } from "./fees";
import type { GameAccountNotice } from "./store";

type LooseBounds = Parameters<typeof toBounds>[0];

export interface PlanReads {
  isDeployed(): Promise<boolean>;
  nonce(): Promise<bigint>;
  /** The node's unpadded estimate at `nonce`, priced with the SDK's placeholder signature. */
  estimate(nonce: bigint, tip: bigint): Promise<{ unit: string; resourceBounds: LooseBounds }>;
  strkBalance(): Promise<bigint>;
}

export interface WritePlan {
  nonce: bigint;
  resourceBounds: ResourceBounds;
  tip: bigint;
  /** The most the write may charge, in fri. */
  bound: bigint;
}

const cannotPrice = (cause: unknown) =>
  new GameAccountError("cannot-price", "Couldn't price this transaction. Try again.", { cause });

/** A read the plan needs: if it fails, the player sees "try again", not a raw RPC error. */
async function read<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw cannotPrice(error);
  }
}

/**
 * Refuses, with a notice and a plain message, an account that isn't deployed (it's set up by
 * playing Loot Survivor; the DAO never deploys it), a write that would revert, and a fee bound the
 * account's STRK can't cover. Otherwise returns what to sign: the nonce, the bounds with margins
 * and the 1 fri tip.
 */
export async function planWrite(
  address: string,
  reads: PlanReads,
  notify: (notice?: GameAccountNotice) => void,
  onDeployed?: (deployed: boolean) => void,
): Promise<WritePlan> {
  notify(undefined);
  let deployed: boolean;
  try {
    deployed = await reads.isDeployed();
  } catch (error) {
    throw new GameAccountError("cannot-price", "Couldn't check your Game Account. Try again.", {
      cause: error,
    });
  }
  onDeployed?.(deployed);
  if (!deployed) {
    notify({ kind: "not-deployed", address });
    throw new GameAccountError(
      "not-deployed",
      "Your Game Account isn't set up yet. It's created the first time you play Loot Survivor with this wallet: play once, then come back.",
    );
  }
  const tip = GAME_ACCOUNT_TIP_FRI;
  const nonce = await read(reads.nonce);
  let estimate: Awaited<ReturnType<PlanReads["estimate"]>>;
  try {
    estimate = await reads.estimate(nonce, tip);
  } catch (error) {
    // Say "would fail" only when the node said so; an outage is just "try again".
    if (!isExecutionFailure(error)) throw cannotPrice(error);
    const reason = revertReason(error);
    throw new GameAccountError(
      "cannot-price",
      `This transaction would fail, so your wallet wasn't asked to sign it${reason ? `: ${reason}` : "."}`,
      { cause: error },
    );
  }
  if (estimate.unit !== "FRI")
    throw new GameAccountError("cannot-price", "Couldn't price this transaction in STRK. Try again.");
  const resourceBounds = withMargins(toBounds(estimate.resourceBounds));
  const bound = feeBound(resourceBounds, tip);
  const balance = await read(reads.strkBalance);
  if (balance < bound) {
    notify({ kind: "needs-gas", address, neededFri: bound, balanceFri: balance });
    throw new GameAccountError(
      "needs-gas",
      `Your Game Account needs STRK for gas: up to ${formatStrk(bound, "up")} STRK, and it has ${formatStrk(balance, "down")}. Send STRK on Starknet to your Game Account (${address.slice(0, 8)}…${address.slice(-6)}), then try again.`,
    );
  }
  return { nonce, resourceBounds, tip, bound };
}
