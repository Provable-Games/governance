// One owner-signed Game Account write: plan it, then sign it, but only while the account that
// started it is still the connected one. Its effects are injected so every branch is testable
// without a node, a wallet or the SDK's account.
import { SessionAccountError } from "@provable-games/oz-session-account";
import type { UniversalDetails } from "starknet";
import { GameAccountError } from "./errors";
import { type PlanReads, planWrite } from "./plan";
import type { GameAccountNotice } from "./store";

export interface OwnerWriteDeps<T> {
  address: string;
  reads: PlanReads;
  /** Whether `address` is still the connected Game Account. */
  isCurrent(): boolean;
  notify(notice?: GameAccountNotice): void;
  markDeployed(deployed: boolean): void;
  /** Signs and sends at the plan's nonce, bounds and tip. */
  execute(details: UniversalDetails): Promise<T>;
  /** Turns a signing error into plain words. */
  mapError(error: unknown): unknown;
}

/**
 * Notices from a write whose account is no longer connected are dropped (they would show another
 * account's funding address), and such a write never reaches the wallet. The approval notice is
 * cleared however signing ends, unless a newer account's notice has replaced it.
 */
export async function ownerWrite<T>(deps: OwnerWriteDeps<T>, details: UniversalDetails = {}): Promise<T> {
  const notify = (notice?: GameAccountNotice) => {
    if (deps.isCurrent()) deps.notify(notice);
  };
  const switched = () =>
    new GameAccountError(
      "wallet-disconnected",
      "Your wallet changed before this was signed, so nothing was sent. Try again.",
    );
  let plan: Awaited<ReturnType<typeof planWrite>>;
  try {
    plan = await planWrite(deps.address, deps.reads, notify, deps.markDeployed);
  } catch (error) {
    // A refusal for an account that's gone (e.g. "send STRK to <its address>") is for nobody now.
    throw deps.isCurrent() ? error : switched();
  }
  if (!deps.isCurrent()) throw switched();
  notify({ kind: "approve", maxFeeFri: plan.bound });
  try {
    // The plan wins over anything the caller passed: it is what the STRK check covered.
    return await deps.execute({
      ...details,
      nonce: plan.nonce,
      resourceBounds: plan.resourceBounds,
      tip: plan.tip,
    });
  } catch (error) {
    throw deps.mapError(error);
  } finally {
    notify(undefined);
  }
}

/** The SDK's signing errors in plain words; anything else passes through unchanged. */
export function friendlySigningError(error: unknown, owner: string): unknown {
  if (error instanceof SessionAccountError) {
    if (error.code === "wallet-rejected")
      return new GameAccountError("unavailable", "You cancelled the request in your wallet.", {
        cause: error,
      });
    if (error.code === "owner-mismatch")
      return new GameAccountError(
        "wrong-wallet",
        `Your wallet signed with another address. Switch back to ${owner} in your wallet and try again.`,
        { cause: error },
      );
    if (error.code === "invalid-wallet-response")
      return new GameAccountError(
        "wrong-wallet",
        "Your wallet didn't return a usable signature. Smart-contract wallets can't sign for a Game Account.",
        { cause: error },
      );
  }
  return error;
}
