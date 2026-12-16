import { bigintToHex } from "@/lib/utils";
import { mainnetTokens } from "@/lib/utils/mainnetTokens";
import type { ProposalCall } from "@/lib/db";
import { getContractName, getEntrypointName } from "@/lib/contractMappings";
import type { BigNumberish, Call } from "starknet";

/**
 * A call as rendered by these helpers. Two shapes reach them:
 * - an indexed proposal call from the API (`to_address` / `selector`), on the
 *   proposal page;
 * - a starknet.js `Call` drafted on the create page, whose `entrypoint`
 *   already holds the hashed selector.
 */
export type DisplayCall =
  | Pick<ProposalCall, "to_address" | "selector" | "calldata">
  | Call;

export function getCallTarget(call: DisplayCall): string {
  return "to_address" in call ? call.to_address : call.contractAddress;
}

export function getCallSelector(call: DisplayCall): string {
  return "selector" in call ? call.selector : call.entrypoint;
}

function isFelt(value: unknown): value is BigNumberish {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint"
  );
}

/**
 * The calldata as a flat list of felts. Indexed calls and calls built by the
 * create form always are; a structured starknet.js RawArgs value is not
 * decoded and yields undefined.
 */
export function getCalldataFelts(call: DisplayCall): BigNumberish[] | undefined {
  if (!Array.isArray(call.calldata)) return undefined;
  const items: unknown[] = call.calldata;
  return items.every(isFelt) ? items : undefined;
}

// Selector hashes for different call types
const TRANSFER_SELECTOR =
  "0x83afd3f4caedc6eebf44246fe54e38c95e3179a5ec9ea81740eca5b482d12e";
const APPROVE_SELECTOR =
  "0x219209e083275171774dab1df80982e9df2096516f06319c5c6d71ae0a8480c";
const EKUBO_MINT_SELECTOR =
  "0x38c3244e92da3bec5e017783c62779e3fd5d13827570dc093ab2a55f16d41b9";
const EKUBO_CLEAR_SELECTOR =
  "0x292f3f4df7749c2ae1fdc3379303c2e6caa9bbc3033ee67709fde5b77f65836";

// Helper: Get token info from mainnetTokens
export function getTokenInfo(address: string) {
  const normalizeAddress = (addr: string) => {
    return addr.toLowerCase().replace(/^0x0+/, "0x");
  };

  const normalizedAddress = normalizeAddress(address);
  const token = mainnetTokens.find(
    (t) => normalizeAddress(t.l2_token_address) === normalizedAddress,
  );

  if (token) {
    return {
      name: token.name,
      symbol: token.symbol,
      decimals: token.decimals,
      logo: token.logo_url,
    };
  }

  return {
    name: "Unknown Token",
    symbol: "???",
    decimals: 18,
    logo: undefined,
  };
}

// Helper: Format address for display
export function formatAddress(addr: string) {
  if (addr.length <= 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// Helper: Format token amount
export function formatTokenAmount(
  amount: bigint,
  decimals: number,
  displayDecimals: number = 2,
): string {
  const divisor = BigInt(10 ** decimals);
  const amountInTokens = amount / divisor;
  const remainder = amount % divisor;

  if (remainder === 0n) {
    return amountInTokens.toLocaleString();
  }

  const remainderStr = remainder.toString().padStart(decimals, "0");
  const truncated = remainderStr.slice(0, displayDecimals);
  return `${amountInTokens.toLocaleString()}.${truncated}`;
}

// Detection functions
export function isTransferCall(call: DisplayCall) {
  const selectorValue = getCallSelector(call);
  if (!selectorValue) return false;
  const selector = bigintToHex(selectorValue)
    .toLowerCase()
    .replace(/^0x0+/, "0x");
  const targetSelector = TRANSFER_SELECTOR.toLowerCase().replace(/^0x0+/, "0x");
  return selector === targetSelector;
}

export function isApprovalCall(call: DisplayCall) {
  const selectorValue = getCallSelector(call);
  if (!selectorValue) return false;
  const selector = bigintToHex(selectorValue)
    .toLowerCase()
    .replace(/^0x0+/, "0x");
  const targetSelector = APPROVE_SELECTOR.toLowerCase().replace(/^0x0+/, "0x");
  return selector === targetSelector;
}

export function isEkuboMintCall(call: DisplayCall) {
  const selectorValue = getCallSelector(call);
  if (!selectorValue) return false;
  const selector = bigintToHex(selectorValue)
    .toLowerCase()
    .replace(/^0x0+/, "0x");
  const targetSelector = EKUBO_MINT_SELECTOR.toLowerCase().replace(
    /^0x0+/,
    "0x",
  );
  return selector === targetSelector;
}

export function isEkuboClearCall(call: DisplayCall) {
  const selectorValue = getCallSelector(call);
  if (!selectorValue) return false;
  const selector = bigintToHex(selectorValue)
    .toLowerCase()
    .replace(/^0x0+/, "0x");
  const targetSelector = EKUBO_CLEAR_SELECTOR.toLowerCase().replace(
    /^0x0+/,
    "0x",
  );
  return selector === targetSelector;
}

// Parsing functions
export function parseTransferCall(call: DisplayCall) {
  try {
    const calldata = getCalldataFelts(call);
    if (!calldata || calldata.length < 3) return null;

    const recipient = bigintToHex(calldata[0]);
    const amountLow = BigInt(calldata[1]);
    const amountHigh = BigInt(calldata[2]);
    const amount = amountLow + (amountHigh << 128n);

    const tokenAddress = bigintToHex(getCallTarget(call));
    const tokenInfo = getTokenInfo(tokenAddress);

    return { recipient, amount, tokenInfo };
  } catch (error) {
    console.error("Error parsing transfer call:", error);
    return null;
  }
}

export function parseApprovalCall(call: DisplayCall) {
  try {
    const calldata = getCalldataFelts(call);
    if (!calldata || calldata.length < 3) return null;

    const spender = bigintToHex(calldata[0]);
    const amountLow = BigInt(calldata[1]);
    const amountHigh = BigInt(calldata[2]);
    const amount = amountLow + (amountHigh << 128n);

    const tokenAddress = bigintToHex(getCallTarget(call));
    const tokenInfo = getTokenInfo(tokenAddress);

    const maxU256 = BigInt("0xffffffffffffffffffffffffffffffff");
    const isUnlimited = amountLow === maxU256 && amountHigh === maxU256;

    return { spender, amount, tokenInfo, isUnlimited };
  } catch (error) {
    console.error("Error parsing approval call:", error);
    return null;
  }
}

export function parseEkuboMintCall(call: DisplayCall) {
  try {
    const calldata = getCalldataFelts(call);
    if (!calldata || calldata.length < 10) return null;

    const token0Address = bigintToHex(calldata[0]);
    const token1Address = bigintToHex(calldata[1]);
    const fee = String(calldata[2]);
    const tickSpacing = String(calldata[3]);
    const extensionHex = bigintToHex(calldata[4]);
    const lowerMagHex = bigintToHex(calldata[5]);
    const lowerSign = String(calldata[6]);
    const upperMagHex = bigintToHex(calldata[7]);
    const upperSign = String(calldata[8]);
    const minLiquidity = String(calldata[9]);

    const token0Info = getTokenInfo(token0Address);
    const token1Info = getTokenInfo(token1Address);

    const feeNum = BigInt(fee);
    const divisor = BigInt(2) ** BigInt(128);
    const feeDecimal = Number(feeNum) / Number(divisor);
    const feePercent = (feeDecimal * 100).toFixed(2);

    // Check if full range (both bounds are 0x54463ec)
    const fullRangeBound = "0x54463ec";
    const lowerMagNormalized = lowerMagHex.toLowerCase().replace(/^0x0*/, "0x");
    const upperMagNormalized = upperMagHex.toLowerCase().replace(/^0x0*/, "0x");
    const isFullRange =
      lowerMagNormalized === fullRangeBound &&
      upperMagNormalized === fullRangeBound;

    // Check if DCA enabled
    const dcaExtension =
      "0x43e4f09c32d13d43a880e85f69f7de93ceda62d6cf2581a582c6db635548fdc";
    const extensionNormalized = extensionHex.toLowerCase();
    const isDcaEnabled = extensionNormalized === dcaExtension;

    return {
      token0: { address: token0Address, ...token0Info },
      token1: { address: token1Address, ...token1Info },
      fee: feePercent,
      tickSpacing,
      extension: extensionHex,
      bounds: {
        lower: { mag: lowerMagHex, sign: lowerSign },
        upper: { mag: upperMagHex, sign: upperSign },
      },
      minLiquidity,
      isFullRange,
      isDcaEnabled,
    };
  } catch (error) {
    console.error("Error parsing Ekubo mint call:", error);
    return null;
  }
}

export function parseEkuboClearCall(call: DisplayCall) {
  try {
    const calldata = getCalldataFelts(call);
    if (!calldata || calldata.length < 1) return null;

    const tokenAddress = bigintToHex(calldata[0]);
    const tokenInfo = getTokenInfo(tokenAddress);

    return {
      token: { address: tokenAddress, ...tokenInfo },
    };
  } catch (error) {
    console.error("Error parsing Ekubo clear call:", error);
    return null;
  }
}


// ---------------------------------------------------------------------------
// Plain-language summaries and grouping, for the "What this does" view.
// ---------------------------------------------------------------------------

export type CallKind = "transfer" | "approve" | "ekubo-mint" | "ekubo-clear" | "generic";

export function callKind(call: DisplayCall): CallKind {
  if (isTransferCall(call) && parseTransferCall(call)) return "transfer";
  if (isApprovalCall(call) && parseApprovalCall(call)) return "approve";
  if (isEkuboMintCall(call) && parseEkuboMintCall(call)) return "ekubo-mint";
  if (isEkuboClearCall(call) && parseEkuboClearCall(call)) return "ekubo-clear";
  return "generic";
}

function shortAddr(addr: string) {
  const v = bigintToHex(addr);
  return v.length > 12 ? `${v.slice(0, 6)}…${v.slice(-4)}` : v;
}

/** Who an address is, if we know it; else its short hex. */
export function addressLabel(addr: string): string {
  return getContractName(bigintToHex(addr)) ?? shortAddr(addr);
}

/** Human-readable function name for a selector, or its short hex. */
export function selectorLabel(selector: string): string {
  const hex = bigintToHex(selector);
  const name = getEntrypointName(hex);
  return name.startsWith("0x") ? shortAddr(name) : name;
}

/** One sentence describing what a call does. `known` is false for raw calls. */
export function describeCall(call: DisplayCall): { text: string; known: boolean } {
  switch (callKind(call)) {
    case "transfer": {
      const t = parseTransferCall(call)!;
      const amount = formatTokenAmount(t.amount, t.tokenInfo.decimals, 2);
      return { text: `Transfer ${amount} ${t.tokenInfo.symbol} to ${addressLabel(t.recipient)}`, known: true };
    }
    case "approve": {
      const a = parseApprovalCall(call)!;
      const amount = a.isUnlimited
        ? "unlimited"
        : `${formatTokenAmount(a.amount, a.tokenInfo.decimals, 2)}`;
      return {
        text: `Allow ${addressLabel(a.spender)} to spend ${amount} ${a.tokenInfo.symbol}`,
        known: true,
      };
    }
    case "ekubo-mint": {
      const m = parseEkuboMintCall(call)!;
      return {
        text: `Add ${m.isFullRange ? "full-range" : "concentrated"} liquidity to the ${m.token0.symbol}/${m.token1.symbol} Ekubo pool (${m.fee}% fee)`,
        known: true,
      };
    }
    case "ekubo-clear": {
      const c = parseEkuboClearCall(call)!;
      return { text: `Withdraw leftover ${c.token.symbol} from Ekubo`, known: true };
    }
    default:
      return {
        text: `Call ${selectorLabel(getCallSelector(call))} on ${addressLabel(getCallTarget(call))}`,
        known: false,
      };
  }
}

export interface CallGroup {
  /** Index of the first call in the group (0-based, in execution order). */
  start: number;
  calls: DisplayCall[];
  kind: CallKind;
}

/**
 * Consecutive raw calls to the same contract and function collapse into one
 * group ("×15"); every decoded call stays on its own.
 */
export function groupCalls(calls: DisplayCall[]): CallGroup[] {
  const groups: CallGroup[] = [];
  calls.forEach((call, i) => {
    const kind = callKind(call);
    const prev = groups[groups.length - 1];
    if (
      prev &&
      kind === "generic" &&
      prev.kind === "generic" &&
      sameHex(getCallTarget(prev.calls[0]), getCallTarget(call)) &&
      sameHex(getCallSelector(prev.calls[0]), getCallSelector(call))
    ) {
      prev.calls.push(call);
    } else {
      groups.push({ start: i, calls: [call], kind });
    }
  });
  return groups;
}

function sameHex(a: string, b: string) {
  try {
    return BigInt(a) === BigInt(b);
  } catch {
    return a === b;
  }
}
