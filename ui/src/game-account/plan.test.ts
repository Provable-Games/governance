import { describe, expect, it, vi } from "vitest";
import { GameAccountError } from "./errors";
import { feeBound, toBounds, withMargins } from "./fees";
import { type PlanReads, planWrite } from "./plan";

const ADDRESS = "0x068edebd53a30bb80e31555c4dfa6e01413b1d35ed7e741a0646d06b815fd0e2";
const ESTIMATE = {
  unit: "FRI",
  resourceBounds: {
    l1_gas: { max_amount: "0x0", max_price_per_unit: "0x0" },
    l1_data_gas: { max_amount: "0x180", max_price_per_unit: "0x3e8" },
    l2_gas: { max_amount: "0x1312d00", max_price_per_unit: "0xb2d05e00" },
  },
};
const BOUND = feeBound(withMargins(toBounds(ESTIMATE.resourceBounds)), 1n);

function reads(overrides: Partial<PlanReads> = {}): PlanReads {
  return {
    isDeployed: async () => true,
    nonce: async () => 7n,
    estimate: async () => ESTIMATE,
    strkBalance: async () => BOUND,
    ...overrides,
  };
}

async function refusal(promise: Promise<unknown>): Promise<GameAccountError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(GameAccountError);
  return error as GameAccountError;
}

describe("planWrite: before the wallet opens", () => {
  it("refuses an account that isn't deployed, and never prices it", async () => {
    const notify = vi.fn();
    const estimate = vi.fn();
    const error = await refusal(
      planWrite(ADDRESS, reads({ isDeployed: async () => false, estimate }), notify),
    );
    expect(error.code).toBe("not-deployed");
    expect(error.message).toMatch(/play Loot Survivor/);
    expect(notify).toHaveBeenLastCalledWith({ kind: "not-deployed", address: ADDRESS });
    expect(estimate).not.toHaveBeenCalled();
  });

  it("reports a write that would revert, with the contract's reason", async () => {
    const error = await refusal(
      planWrite(
        ADDRESS,
        reads({ estimate: async () => Promise.reject(new Error("... ('GOV: already voted') ...")) }),
        vi.fn(),
      ),
    );
    expect(error.code).toBe("cannot-price");
    expect(error.message).toBe(
      "This transaction would fail, so your wallet wasn't asked to sign it: GOV: already voted",
    );
  });

  it("says the write would fail when the node reports an execution error without a reason", async () => {
    const executionError = Object.assign(new Error("RPC: starknet_estimateFee ... 41: Transaction execution error"), {
      code: 41,
    });
    const error = await refusal(
      planWrite(ADDRESS, reads({ estimate: async () => Promise.reject(executionError) }), vi.fn()),
    );
    expect(error.message).toBe("This transaction would fail, so your wallet wasn't asked to sign it.");
  });

  it("asks to try again, not 'would fail', when the node is unreachable or erroring", async () => {
    for (const outage of [
      new Error("fetch failed"),
      Object.assign(new Error("RPC: starknet_estimateFee ... 429 Too Many Requests"), { code: 429 }),
      Object.assign(new Error("RPC: starknet_estimateFee ... -32603: Internal error"), { code: -32603 }),
    ]) {
      const error = await refusal(
        planWrite(ADDRESS, reads({ estimate: async () => Promise.reject(outage) }), vi.fn()),
      );
      expect(error.code).toBe("cannot-price");
      expect(error.message).toBe("Couldn't price this transaction. Try again.");
      expect(error.cause).toBe(outage);
    }
  });

  it("turns a failed nonce or balance read into 'try again' instead of a raw RPC error", async () => {
    const down = () => Promise.reject(new Error("fetch failed: ECONNRESET at a very long RPC url ..."));
    for (const overrides of [{ nonce: down }, { strkBalance: down }]) {
      const notify = vi.fn();
      const error = await refusal(planWrite(ADDRESS, reads(overrides), notify));
      expect(error.message).toBe("Couldn't price this transaction. Try again.");
      // No needs-gas notice for a balance we couldn't read.
      expect(notify).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "needs-gas" }));
    }
  });

  it("refuses when the account's STRK can't cover the fee bound, naming the address", async () => {
    const notify = vi.fn();
    const error = await refusal(
      planWrite(ADDRESS, reads({ strkBalance: async () => BOUND - 1n }), notify),
    );
    expect(error.code).toBe("needs-gas");
    // Short inline (it has to wrap in a phone dialog); the notice carries the full address.
    expect(error.message).toContain("0x068ede…5fd0e2");
    expect(notify).toHaveBeenLastCalledWith({
      kind: "needs-gas",
      address: ADDRESS,
      neededFri: BOUND,
      balanceFri: BOUND - 1n,
    });
  });

  it("signs at the read nonce, the margined bounds and a 1 fri tip when STRK covers the bound", async () => {
    const estimate = vi.fn(async () => ESTIMATE);
    const plan = await planWrite(ADDRESS, reads({ estimate }), vi.fn());
    expect(estimate).toHaveBeenCalledWith(7n, 1n);
    expect(plan).toEqual({
      nonce: 7n,
      tip: 1n,
      resourceBounds: withMargins(toBounds(ESTIMATE.resourceBounds)),
      bound: BOUND,
    });
  });

  it("refuses a fee quoted in anything but STRK", async () => {
    const error = await refusal(
      planWrite(ADDRESS, reads({ estimate: async () => ({ ...ESTIMATE, unit: "WEI" }) }), vi.fn()),
    );
    expect(error.code).toBe("cannot-price");
  });
});
