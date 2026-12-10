import { describe, expect, it } from "vitest";
import { feeBound, formatStrk, toBounds, withMargins } from "./fees";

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
    expect(formatStrk(0n)).toBe("0");
    expect(formatStrk(4_290_000_000_000_000n)).toBe("0.00429");
    expect(formatStrk(12_345_678_000_000_000_000n)).toBe("12.35");
  });
});
