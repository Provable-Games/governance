import { mainnetTokens } from "./mainnetTokens";

// Formatting helpers live in ./tokenFormat so code that only formats amounts
// does not download the mainnet token list.
export {
  formatTokenAmount,
  formatVotingPower,
  formatTokenAmountCompact,
  parseTokenAmount,
} from "./tokenFormat";

/**
 * Find token by address from mainnetTokens
 * @param address - Token address (can be hex string or bigint)
 * @returns Token info or null if not found
 */
export function findTokenByAddress(address: string | bigint) {
  // Normalize address to lowercase hex string
  let normalizedAddress: string;
  if (typeof address === "bigint") {
    normalizedAddress = "0x" + address.toString(16).padStart(64, "0");
  } else {
    // Remove 0x prefix if present, pad to 64 chars, add 0x back
    const hex = address.toLowerCase().replace(/^0x/, "");
    normalizedAddress = "0x" + hex.padStart(64, "0");
  }

  return (
    mainnetTokens.find((token) => {
      const tokenAddress = token.l2_token_address
        .toLowerCase()
        .replace(/^0x/, "");
      const paddedTokenAddress = "0x" + tokenAddress.padStart(64, "0");
      return paddedTokenAddress === normalizedAddress;
    }) || null
  );
}
