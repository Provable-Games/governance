/** A Game Account write refused before the wallet opened, or a connection problem, in plain words. */
export type GameAccountErrorCode =
  | "not-deployed"
  | "needs-gas"
  | "cannot-price"
  | "wallet-disconnected"
  | "wrong-wallet"
  | "unavailable";

export class GameAccountError extends Error {
  readonly code: GameAccountErrorCode;
  constructor(code: GameAccountErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GameAccountError";
    this.code = code;
  }
}

export const isGameAccountError = (error: unknown): error is GameAccountError =>
  error instanceof GameAccountError;

/** The first readable Cairo short string in a revert, e.g. "GOV: already voted". */
export function revertReason(error: unknown): string | undefined {
  const text = error instanceof Error ? error.message : String(error);
  const quoted = [...text.matchAll(/\('([^'\n]{2,80})'\)/g)]
    .map((match) => match[1])
    .filter((reason) => !/ENTRYPOINT_FAILED|argent\/|^0x/i.test(reason));
  return quoted[0];
}
