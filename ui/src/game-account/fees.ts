// What an owner-signed, account-paid write signs for gas, and the most it may cost.
//
// Copied from death-mountain-client `src/lootbag-account/selfPaid.ts` (the account-paid owner
// route of `executePlayerAction`), keeping only what a governance write needs. The fee BOUND is
// `sum(max_amount * max_price_per_unit) + tip * l2_gas.max_amount`, in fri: the most the
// transaction can charge. The account's STRK must cover it before the wallet opens.

/**
 * The tip on every write, in fri per L2 gas unit: a constant, so starknet.js never picks its own
 * median of recent blocks. One fri costs effectively nothing, yet orders the write ahead of
 * zero-tip transactions.
 */
export const GAME_ACCOUNT_TIP_FRI = 1n;

interface Resource {
  readonly max_amount: bigint;
  readonly max_price_per_unit: bigint;
}
export interface ResourceBounds {
  readonly l1_gas: Resource;
  readonly l1_data_gas: Resource;
  readonly l2_gas: Resource;
}

type Loose = bigint | string | number;
interface LooseResource {
  max_amount: Loose;
  max_price_per_unit: Loose;
}

/** A starknet.js estimate's bounds as bigints. */
export function toBounds(bounds: {
  l1_gas: LooseResource;
  l1_data_gas: LooseResource;
  l2_gas: LooseResource;
}): ResourceBounds {
  const resource = (r: LooseResource): Resource => ({
    max_amount: BigInt(r.max_amount),
    max_price_per_unit: BigInt(r.max_price_per_unit),
  });
  return {
    l1_gas: resource(bounds.l1_gas),
    l1_data_gas: resource(bounds.l1_data_gas),
    l2_gas: resource(bounds.l2_gas),
  };
}

/** The bound before any tip. */
export function baseFee(bounds: ResourceBounds): bigint {
  return (
    bounds.l1_gas.max_amount * bounds.l1_gas.max_price_per_unit +
    bounds.l1_data_gas.max_amount * bounds.l1_data_gas.max_price_per_unit +
    bounds.l2_gas.max_amount * bounds.l2_gas.max_price_per_unit
  );
}

/** The most the transaction may charge: the base plus the tip on every L2 gas unit. */
export function feeBound(bounds: ResourceBounds, tip: bigint): bigint {
  return baseFee(bounds) + tip * bounds.l2_gas.max_amount;
}

/**
 * Margins above the node's unpadded estimate, in percent (death-mountain-client's measured
 * values): amounts +10% (the estimate runs the exact calls, and the owner placeholder signature
 * runs the same full Ethereum recovery as a real one), L1 data gas +50% (priced from the state
 * diff, which moves with what lands first), prices +30% (the move over a few blocks). The bound
 * is 1.43 times the estimate, where starknet.js's default is 2.25.
 */
export const AMOUNT_MARGIN_PERCENT = 10n;
export const L1_DATA_AMOUNT_MARGIN_PERCENT = 50n;
export const PRICE_MARGIN_PERCENT = 30n;

const raise = (value: bigint, percent: bigint) => value + (value * percent + 99n) / 100n;

/** The bounds a write signs, from the node's unpadded estimate. */
export function withMargins(estimate: ResourceBounds): ResourceBounds {
  const resource = (r: Resource, amountMargin = AMOUNT_MARGIN_PERCENT): Resource => ({
    max_amount: raise(r.max_amount, amountMargin),
    max_price_per_unit: raise(r.max_price_per_unit, PRICE_MARGIN_PERCENT),
  });
  return {
    l1_gas: resource(estimate.l1_gas),
    l1_data_gas: resource(estimate.l1_data_gas, L1_DATA_AMOUNT_MARGIN_PERCENT),
    l2_gas: resource(estimate.l2_gas),
  };
}

const U128_MAX = (1n << 128n) - 1n;

const FELT_HEX = /^0x[0-9a-fA-F]{1,64}$/;

/**
 * A Cairo u256 from its two felts (low, high), as the RPC returns them: 0x-prefixed hex strings.
 * Throws unless both are valid u128s. `BigInt` alone would read "", " " or `true` as numbers.
 */
export function u256FromLimbs(limbs: readonly unknown[]): bigint {
  if (limbs.length !== 2) throw new Error(`Expected a u256 as 2 felts, got ${limbs.length}`);
  const [low, high] = limbs.map((limb) => {
    if (typeof limb !== "string" || !FELT_HEX.test(limb))
      throw new Error(`u256 limb is not a hex felt: ${String(limb)}`);
    const value = BigInt(limb);
    if (value < 0n || value > U128_MAX) throw new Error(`u256 limb out of range: ${limb}`);
    return value;
  });
  return low + (high << 128n);
}

/**
 * Fri (1e-18 STRK) as STRK for display: two decimals from 1 STRK, else 3 significant digits.
 * Exact bigint arithmetic, rounded in the safe direction: "up" for a fee or an amount to send (so
 * sending what's shown is enough), "down" for a balance (so it never looks like more than it is).
 */
export function formatStrk(fri: bigint, round: "up" | "down"): string {
  if (fri <= 0n) return "0";
  const digits = fri.toString().length;
  const decimals = fri >= 10n ** 18n ? 2 : Math.min(18, 18 - digits + 3);
  const unit = 10n ** BigInt(18 - decimals);
  let scaled = fri / unit;
  if (round === "up" && fri % unit !== 0n) scaled += 1n;
  const text = scaled.toString().padStart(decimals + 1, "0");
  const whole = text.slice(0, text.length - decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = text.slice(text.length - decimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}
