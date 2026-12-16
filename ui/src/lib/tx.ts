/**
 * How many signed transactions are waiting for Starknet confirmation. Busy
 * labels read it to say "waiting for Starknet" instead of "confirm in your
 * wallet" once the user has signed.
 */
let confirming = 0;
const listeners = new Set<() => void>();
function setConfirming(delta: number) {
  confirming += delta;
  listeners.forEach((l) => l());
}
export function subscribeConfirming(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const isConfirming = () => confirming > 0;

/**
 * Waits for a transaction and throws unless it executed successfully.
 *
 * `waitForTransaction` resolves for any accepted transaction, including one
 * that was accepted on L2 but REVERTED. A reverted vote, queue, execute or
 * delegation changed nothing on-chain, so callers must treat it as a failure.
 */
export async function waitForSuccess(
  provider: { waitForTransaction: (hash: string) => Promise<unknown> },
  hash: string,
): Promise<void> {
  setConfirming(+1);
  let receipt: { execution_status?: string; revert_reason?: string };
  try {
    receipt = (await provider.waitForTransaction(hash)) as typeof receipt;
  } finally {
    setConfirming(-1);
  }
  if (receipt?.execution_status !== "SUCCEEDED") {
    const reason = receipt?.revert_reason?.trim();
    throw new AppError(
      `The transaction reverted on-chain, so nothing changed.${reason ? ` Reason: ${reason}` : ""}`,
    );
  }
}

/** An error whose message is written for users and must be shown as is. */
export class AppError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AppError";
  }
}

/** User-facing text for a failed write. Only a wallet's own error is read as a cancellation. */
export function txErrorMessage(err: unknown, max = 180): string {
  if (err instanceof AppError) return err.message;
  const msg = err instanceof Error ? err.message : String(err);
  // Wallets word rejections differently (Argent "User abort", Cartridge, Braavos…),
  // so match broadly; our own messages never reach this as they are AppErrors.
  if (/reject|denied|cancel|abort/i.test(msg)) {
    return "You cancelled the request in your wallet.";
  }
  return msg.length > max ? `${msg.slice(0, max)}…` : msg;
}
