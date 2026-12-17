import { normalizeAddress } from "@/lib/format";

/**
 * Ekubo liquidity positions held by an address, read from Ekubo's indexer API.
 *
 * Principal is estimated from the indexed liquidity and pool price with
 * Ekubo's pool math (tick base 1.000001, Q128 square-root prices). It is an
 * indicative value, not a withdrawal quote, and leaves out unclaimed fees.
 * https://docs.ekubo.org/reference/pool-math/
 */

const EKUBO_API = "https://prod-api.ekubo.org";
export const SN_MAIN_CHAIN_ID = "0x534e5f4d41494e";
const PAGE_SIZE = 200;
const MAX_PAGES = 20;

interface ApiPosition {
  id: string;
  owner: string;
  chain_id: string;
  liquidity: string;
  bounds: { lower: number; upper: number };
  pool_key: {
    token0: string;
    token1: string;
    fee: string;
    stableswap_params: unknown | null;
  };
  pool_state: { sqrt_ratio: string; tick: number } | null;
}

interface ApiPage {
  data: ApiPosition[];
  pagination: { totalPages: number };
}

export interface LiquidityPosition {
  /** Position NFT id, in decimal. */
  id: string;
  token0: string;
  token1: string;
  /** Fee tier as a percentage, e.g. 3 for a 3% pool. */
  feePercent: number;
  fullRange: boolean;
  inRange: boolean;
  /** Raw (base unit) principal of each token; null when it can't be valued. */
  amounts: [bigint, bigint] | null;
}

/**
 * Token amounts held by a concentrated-liquidity position, in base units.
 * Returns null for an invalid range or price.
 */
export function positionAmounts(
  liquidity: bigint,
  lowerTick: number,
  upperTick: number,
  sqrtRatioX128: bigint
): [bigint, bigint] | null {
  if (liquidity <= 0n) return [0n, 0n];
  const lower = Math.pow(1.000001, lowerTick / 2);
  const upper = Math.pow(1.000001, upperTick / 2);
  const price = Number(sqrtRatioX128) / 2 ** 128;
  if (!(lower > 0 && lower < upper && price > 0 && Number.isFinite(upper))) return null;
  const current = Math.min(upper, Math.max(lower, price));
  const l = Number(liquidity);
  const amount0 = (l * (upper - current)) / (current * upper);
  const amount1 = l * (current - lower);
  return [BigInt(Math.floor(amount0)), BigInt(Math.floor(amount1))];
}

/** Ekubo's widest tick range: a position at these bounds is full range. */
const MAX_TICK = 88368108;

export function toLiquidityPosition(row: ApiPosition): LiquidityPosition {
  const liquidity = BigInt(row.liquidity);
  const { lower, upper } = row.bounds;
  const state = row.pool_state;
  // Stableswap pools use a different curve: keep the position, unvalued.
  const amounts =
    liquidity === 0n
      ? ([0n, 0n] as [bigint, bigint])
      : state && !row.pool_key.stableswap_params
        ? positionAmounts(liquidity, lower, upper, BigInt(state.sqrt_ratio))
        : null;
  return {
    id: BigInt(row.id).toString(),
    token0: normalizeAddress(row.pool_key.token0),
    token1: normalizeAddress(row.pool_key.token1),
    feePercent: (Number(BigInt(row.pool_key.fee)) / 2 ** 128) * 100,
    fullRange: lower <= -MAX_TICK && upper >= MAX_TICK,
    inRange: !!state && state.tick >= lower && state.tick < upper,
    amounts,
  };
}

/** Open (non-zero liquidity) positions owned by `owner` on Starknet mainnet. */
export async function fetchLiquidityPositions(
  owner: string,
  signal?: AbortSignal
): Promise<LiquidityPosition[]> {
  const rows: ApiPosition[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `${EKUBO_API}/positions/${owner}?chainId=${SN_MAIN_CHAIN_ID}&pageSize=${PAGE_SIZE}&page=${page}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Ekubo positions: HTTP ${res.status}`);
    const body = (await res.json()) as ApiPage;
    rows.push(...body.data);
    if (page >= body.pagination.totalPages) break;
  }
  for (const row of rows) {
    if (
      BigInt(row.chain_id) !== BigInt(SN_MAIN_CHAIN_ID) ||
      normalizeAddress(row.owner) !== normalizeAddress(owner)
    ) {
      throw new Error("Ekubo returned a position for another owner or chain");
    }
  }
  return rows.filter((r) => BigInt(r.liquidity) > 0n).map(toLiquidityPosition);
}
