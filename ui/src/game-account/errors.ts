import { AppError } from "@/lib/tx";

/** A Game Account write refused before the wallet opened, or a connection problem, in plain words. */
export type GameAccountErrorCode =
  | "not-deployed"
  | "needs-gas"
  | "cannot-price"
  | "wallet-disconnected"
  | "wrong-wallet"
  | "unavailable";

// An AppError, so txErrorMessage shows these as written: they are ours, never a wallet's
// rejection, even when the text says "cancel".
export class GameAccountError extends AppError {
  readonly code: GameAccountErrorCode;
  constructor(code: GameAccountErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GameAccountError";
    this.code = code;
  }
}

export const isGameAccountError = (error: unknown): error is GameAccountError =>
  error instanceof GameAccountError;

/**
 * Whether an estimate failed because the transaction itself fails: a revert, or the node's
 * CONTRACT_ERROR (40) or TRANSACTION_EXECUTION_ERROR (41). Anything else (unreachable node, 429,
 * 5xx, timeout) says nothing about the transaction.
 */
export function isExecutionFailure(error: unknown): boolean {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return code === 40 || code === 41 || revertReason(error) !== undefined;
}

/** The first readable Cairo short string in a revert, e.g. "GOV: already voted". */
export function revertReason(error: unknown): string | undefined {
  const text = error instanceof Error ? error.message : String(error);
  const quoted = [...text.matchAll(/\('([^'\n]{2,80})'\)/g)]
    .map((match) => match[1])
    .filter((reason) => !/ENTRYPOINT_FAILED|argent\/|^0x/i.test(reason));
  return quoted[0];
}
