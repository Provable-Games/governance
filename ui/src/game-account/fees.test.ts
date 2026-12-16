import { describe, expect, it } from "vitest";
import { feeBound, formatStrk, toBounds, u256FromLimbs, withMargins } from "./fees";

describe("u256FromLimbs", () => {
  it("joins a well-formed (low, high) pair", () => {
    expect(u256FromLimbs(["0x5", "0x0"])).toBe(5n);
    expect(u256FromLimbs(["0x0", "0x1"])).toBe(1n << 128n);
  });

  it("refuses an empty, truncated, overlong or out-of-range reply", () => {
    expect(() => u256FromLimbs([])).toThrow();
    expect(() => u256FromLimbs(["0x5"])).toThrow();
    expect(() => u256FromLimbs(["0x5", "0x0", "0x0"])).toThrow();
    expect(() => u256FromLimbs([`0x${(1n << 128n).toString(16)}`, "0x0"])).toThrow();
    expect(() => u256FromLimbs(["not a number", "0x0"])).toThrow();
  });

  it("refuses limbs that BigInt alone would read as numbers", () => {
    for (const limb of ["", " ", "5", "0x", true, 1, 1n, null, undefined])
      expect(() => u256FromLimbs(["0x0", limb])).toThrow();
  });

  it("accepts the largest u128 in both limbs", () => {
    const max = `0x${"f".repeat(32)}`;
    expect(u256FromLimbs([max, max])).toBe((1n << 256n) - 1n);
  });
});

const estimate = toBounds({
  l1_gas: { max_amount: "0x0", max_price_per_unit: "0x2540be400" },
  l1_data_gas: { max_amount: 400, max_price_per_unit: 1_000n },
  l2_gas: { max_amount: "1000000", max_price_per_unit: "3000000000" },
});

describe("account-paid fee bounds", () => {
  it("adds death-mountain-client's margins: amounts +10%, L1 data +50%, prices +30%", () => {
    const signed = withMargins(estimate);
    expect(signed.l2_gas).toEqual({ max_amount: 1_100_000n, max_price_per_unit: 3_900_000_000n });
    expect(signed.l1_data_gas).toEqual({ max_amount: 600n, max_price_per_unit: 1_300n });
    expect(signed.l1_gas).toEqual({ max_amount: 0n, max_price_per_unit: 13_000_000_000n });
  });

  it("bounds the fee by every resource plus the tip on each L2 gas unit", () => {
    const signed = withMargins(estimate);
    expect(feeBound(signed, 1n)).toBe(1_100_000n * 3_900_000_000n + 600n * 1_300n + 1_100_000n);
  });

  it("formats STRK for people", () => {
    expect(formatStrk(0n, "up")).toBe("0");
    expect(formatStrk(4_290_000_000_000_000n, "up")).toBe("0.00429");
    expect(formatStrk(12_345_678_000_000_000_000n, "up")).toBe("12.35");
    expect(formatStrk(12_345_678_000_000_000_000n, "down")).toBe("12.34");
    expect(formatStrk(1_234_567_000_000_000_000_000n, "down")).toBe("1,234.56");
    expect(formatStrk(1n, "up")).toBe("0.000000000000000001");
  });

  it("never shows a fee below what is signed, or a balance above what is held", () => {
    // Round to nearest showed both of these as 0.00429.
    expect(formatStrk(4_294_000_000_000_000n, "up")).toBe("0.0043");
    expect(formatStrk(4_294_000_000_000_000n, "down")).toBe("0.00429");
    // One fri short of a bound still reads as less than the bound.
    const bound = 4_290_000_000_000_001n;
    expect(formatStrk(bound, "up")).toBe("0.0043");
    expect(formatStrk(bound - 1n, "down")).toBe("0.00429");
    // Rounding up can carry into the next digit.
    expect(formatStrk(999_500_000_000_000n, "up")).toBe("0.001");
  });
});
