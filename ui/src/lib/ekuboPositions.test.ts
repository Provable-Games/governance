import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchLiquidityPositions,
  isFullRange,
  positionAmounts,
  toLiquidityPosition,
} from "@/lib/ekuboPositions";

// The DAO treasury's USDC/SURVIVOR full-range position as Ekubo indexed it on
// 2026-12-17. Expected amounts come from the same formula in 80-digit
// decimal arithmetic.
const row = {
  id: "0x22d7dd",
  owner: "0x41bb7729efa185f2cab327de0a668886302f1d4969e3edf504c4741648f858b",
  chain_id: "0x534e5f4d41494e",
  liquidity: "82208433329110654",
  bounds: { lower: -88368108, upper: 88368108 },
  pool_key: {
    token0: "0x33068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb",
    token1: "0x42dd777885ad2c116be96d4d634abc90a26a790ffb5871e037dd5ae7d2ec86b",
    fee: "0x7ae147ae147ae147ae147ae147ae148",
    tick_spacing: "0x56a4c",
    stableswap_params: null as unknown,
  },
  pool_state: { sqrt_ratio: "1762335889028279563730802716026586370576319438", tick: 30920275 },
};

const close = (actual: bigint, expected: bigint) =>
  expect(Math.abs(Number(actual - expected) / Number(expected))).toBeLessThan(1e-9);

describe("positionAmounts", () => {
  it("matches high-precision principal for a full-range position", () => {
    const [a0, a1] = positionAmounts(
      BigInt(row.liquidity),
      row.bounds.lower,
      row.bounds.upper,
      BigInt(row.pool_state.sqrt_ratio)
    )!;
    close(a0, 15873296599n); // ~15,873 USDC (6 decimals)
    close(a1, 425760740257051200504006n); // ~425,761 SURVIVOR (18 decimals)
  });

  it("holds only token0 below the range and only token1 above it", () => {
    const sqrt = (tick: number) => BigInt(Math.round(Math.pow(1.000001, tick / 2) * 2 ** 128));
    const [b0, b1] = positionAmounts(10n ** 18n, 1000, 2000, sqrt(0))!;
    expect(b0 > 0n && b1 === 0n).toBe(true);
    const [c0, c1] = positionAmounts(10n ** 18n, 1000, 2000, sqrt(5000))!;
    expect(c0 === 0n && c1 > 0n).toBe(true);
  });

  it("rejects an inverted range", () => {
    expect(positionAmounts(1n, 10, -10, 2n ** 128n)).toBeNull();
  });
});

describe("toLiquidityPosition", () => {
  it("reads the pool, fee and range", () => {
    const p = toLiquidityPosition(row);
    expect(p.id).toBe("2283485");
    expect(p.fullRange).toBe(true);
    expect(p.inRange).toBe(true);
    expect(p.feePercent).toBeCloseTo(3, 6);
    expect(p.token0).toBe("0x33068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb");
  });

  it("leaves stableswap positions unvalued", () => {
    const p = toLiquidityPosition({ ...row, pool_key: { ...row.pool_key, stableswap_params: {} } });
    expect(p.amounts).toBeNull();
  });

  it("leaves a position unvalued, with unknown range, when pool state is missing", () => {
    const p = toLiquidityPosition({ ...row, pool_state: null });
    expect(p.amounts).toBeNull();
    expect(p.inRange).toBeNull();
  });
});

describe("isFullRange", () => {
  it("rounds the widest tick down to the pool's tick spacing", () => {
    // 88368108 is not a multiple of 200: full range is +/-88368000 there.
    expect(isFullRange(-88368000, 88368000, 200)).toBe(true);
    expect(isFullRange(-88367800, 88368000, 200)).toBe(false);
    expect(isFullRange(-88368108, 88368108, 354892)).toBe(true);
  });
});

const DAO = "0x041bb7729efa185f2cab327de0a668886302f1d4969e3edf504c4741648f858b";

function page(data: unknown[], pageNo: number, totalPages: number) {
  return new Response(JSON.stringify({ data, pagination: { page: pageNo, pageSize: 200, totalPages } }));
}

describe("fetchLiquidityPositions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts the API's unpadded owner for a padded address", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(page([row], 1, 1)));
    const positions = await fetchLiquidityPositions(DAO);
    expect(positions.map((p) => p.id)).toEqual(["2283485"]);
  });

  it("rejects a position owned by someone else", async () => {
    const other = { ...row, owner: "0x1234" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(page([other], 1, 1)));
    await expect(fetchLiquidityPositions(DAO)).rejects.toThrow(/another owner/);
  });

  it("combines every page", async () => {
    const second = { ...row, id: "0x1" };
    const fetchMock = vi.fn().mockResolvedValueOnce(page([row], 1, 2)).mockResolvedValueOnce(page([second], 2, 2));
    vi.stubGlobal("fetch", fetchMock);
    const positions = await fetchLiquidityPositions(DAO);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(positions.map((p) => p.id)).toEqual(["2283485", "1"]);
  });

  it("returns nothing for an owner with no positions", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(page([], 1, 0)));
    await expect(fetchLiquidityPositions(DAO)).resolves.toEqual([]);
  });

  it("rejects a page served twice", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(page([row], 1, 2))));
    await expect(fetchLiquidityPositions(DAO)).rejects.toThrow(/asked for page 2, got 1/);
  });

  it("rejects the same position listed twice", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(page([row], 1, 2)).mockResolvedValueOnce(page([row], 2, 2));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchLiquidityPositions(DAO)).rejects.toThrow(/listed twice/);
  });

  it("rejects a response without pagination", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [row] }))));
    await expect(fetchLiquidityPositions(DAO)).rejects.toThrow(/unexpected response/);
  });

  it("rejects rather than truncate past the page limit", async () => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        n += 1;
        return Promise.resolve(page([{ ...row, id: `0x${n.toString(16)}` }], n, 21));
      })
    );
    await expect(fetchLiquidityPositions(DAO)).rejects.toThrow(/more than 20 pages/);
  });

  it("rejects a non-OK status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(fetchLiquidityPositions(DAO)).rejects.toThrow(/HTTP 503/);
  });

  it("gives up on a request that never answers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))
          )
      )
    );
    await expect(fetchLiquidityPositions(DAO, undefined, 20)).rejects.toThrow(/no answer within/);
  });
});
