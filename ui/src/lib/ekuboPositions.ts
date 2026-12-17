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
/** How long one page request may take before the read is treated as failed. */
export const REQUEST_TIMEOUT_MS = 10_000;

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
    tick_spacing: string;
    stableswap_params: unknown | null;
  };
  pool_state: { sqrt_ratio: string; tick: number } | null;
}

interface ApiPage {
  data: ApiPosition[];
  pagination: { page: number; totalPages: number };
}

export interface LiquidityPosition {
  /** Position NFT id, in decimal. */
  id: string;
  token0: string;
  token1: string;
  /** Fee tier as a percentage, e.g. 3 for a 3% pool. */
  feePercent: number;
  fullRange: boolean;
  /** Null when the pool's current tick is unknown. */
  inRange: boolean | null;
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

/** Ekubo's widest tick. Full range is this, rounded down to the pool's tick spacing. */
const MAX_TICK = 88368108;

/** Whether the bounds span the widest range the pool's tick spacing allows. */
export function isFullRange(lower: number, upper: number, tickSpacing: number): boolean {
  const spacing = tickSpacing > 0 ? tickSpacing : 1;
  const max = Math.floor(MAX_TICK / spacing) * spacing;
  return lower <= -max && upper >= max;
}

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
    fullRange: isFullRange(lower, upper, Number(BigInt(row.pool_key.tick_spacing))),
    inRange: state ? state.tick >= lower && state.tick < upper : null,
    amounts,
  };
}

/** Fetch one URL, failing after `timeoutMs` as well as when `signal` aborts. */
async function fetchWithTimeout(url: string, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Ekubo positions: HTTP ${res.status}`);
    return res;
  } catch (error) {
    if (timedOut) throw new Error(`Ekubo positions: no answer within ${timeoutMs / 1000}s`);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

function isApiPage(body: unknown): body is ApiPage {
  const b = body as Partial<ApiPage> | null;
  return (
    !!b &&
    Array.isArray(b.data) &&
    !!b.pagination &&
    Number.isInteger(b.pagination.page) &&
    Number.isInteger(b.pagination.totalPages) &&
    b.pagination.totalPages >= 0
  );
}

/**
 * Open (non-zero liquidity) positions owned by `owner` on Starknet mainnet.
 * Rejects rather than return a partial or double-counted list.
 */
export async function fetchLiquidityPositions(
  owner: string,
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<LiquidityPosition[]> {
  const rows: ApiPosition[] = [];
  const seen = new Set<bigint>();
  for (let page = 1; ; page++) {
    if (page > MAX_PAGES) throw new Error(`Ekubo positions: more than ${MAX_PAGES} pages`);
    const url = `${EKUBO_API}/positions/${owner}?chainId=${SN_MAIN_CHAIN_ID}&pageSize=${PAGE_SIZE}&page=${page}`;
    const res = await fetchWithTimeout(url, timeoutMs, signal);
    const body: unknown = await res.json();
    if (!isApiPage(body)) throw new Error("Ekubo positions: unexpected response");
    if (body.pagination.page !== page) {
      throw new Error(`Ekubo positions: asked for page ${page}, got ${body.pagination.page}`);
    }
    for (const row of body.data) {
      const id = BigInt(row.id);
      if (seen.has(id)) throw new Error(`Ekubo positions: position ${id} listed twice`);
      seen.add(id);
      rows.push(row);
    }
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
