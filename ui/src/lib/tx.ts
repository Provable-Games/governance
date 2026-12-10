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
  const receipt = (await provider.waitForTransaction(hash)) as {
    execution_status?: string;
    revert_reason?: string;
  };
  if (receipt?.execution_status !== "SUCCEEDED") {
    const reason = receipt?.revert_reason?.trim();
    throw new Error(
      `The transaction reverted on-chain, so nothing changed.${reason ? ` Reason: ${reason}` : ""}`,
    );
  }
}
