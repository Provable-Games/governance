import { describe, expect, it, vi } from "vitest";
import { SessionAccountError } from "@provable-games/oz-session-account";
import { GameAccountError } from "./errors";
import { feeBound, toBounds, withMargins } from "./fees";
import type { PlanReads } from "./plan";
import { friendlySigningError, guardSignature, type OwnerWriteDeps, ownerWrite } from "./write";
import { txErrorMessage } from "@/lib/tx";

const ADDRESS = "0x068edebd53a30bb80e31555c4dfa6e01413b1d35ed7e741a0646d06b815fd0e2";
const OWNER = "0x1111111111111111111111111111111111111111";
const ESTIMATE = {
  unit: "FRI",
  resourceBounds: {
    l1_gas: { max_amount: "0x0", max_price_per_unit: "0x0" },
    l1_data_gas: { max_amount: "0x180", max_price_per_unit: "0x3e8" },
    l2_gas: { max_amount: "0x1312d00", max_price_per_unit: "0xb2d05e00" },
  },
};
const BOUNDS = withMargins(toBounds(ESTIMATE.resourceBounds));
const BOUND = feeBound(BOUNDS, 1n);

function deps(overrides: Partial<OwnerWriteDeps<string>> = {}, reads: Partial<PlanReads> = {}) {
  return {
    address: ADDRESS,
    reads: {
      isDeployed: async () => true,
      nonce: async () => 7n,
      estimate: async () => ESTIMATE,
      strkBalance: async () => BOUND,
      ...reads,
    },
    isCurrent: () => true,
    notify: vi.fn(),
    markDeployed: vi.fn(),
    execute: vi.fn(async () => "0xtx"),
    mapError: (error: unknown) => friendlySigningError(error, OWNER),
    ...overrides,
  } satisfies OwnerWriteDeps<string>;
}

const rejection = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error("expected a rejection");
    },
    (e: unknown) => e,
  );

describe("ownerWrite", () => {
  it("signs at the plan's nonce, bounds and tip, whatever the caller passed", async () => {
    const d = deps();
    await expect(
      ownerWrite(d, { nonce: 99n, tip: 500n, resourceBounds: toBounds(ESTIMATE.resourceBounds), version: 3 }),
    ).resolves.toBe("0xtx");
    expect(d.execute).toHaveBeenCalledWith({ version: 3, nonce: 7n, tip: 1n, resourceBounds: BOUNDS });
  });

  it("shows the approval notice while the wallet is open and clears it after", async () => {
    const d = deps();
    await ownerWrite(d);
    expect(d.notify).toHaveBeenCalledWith({ kind: "approve", maxFeeFri: BOUND });
    expect(d.notify).toHaveBeenLastCalledWith(undefined);
  });

  it("clears the approval notice and reports a cancel when the wallet rejects", async () => {
    const d = deps({
      execute: vi.fn(async () => {
        throw new SessionAccountError("wallet-rejected", "User rejected the request.");
      }),
    });
    const error = await rejection(ownerWrite(d));
    expect(error).toBeInstanceOf(GameAccountError);
    expect((error as GameAccountError).message).toBe("You cancelled the request in your wallet.");
    expect(d.notify).toHaveBeenLastCalledWith(undefined);
  });

  it("never opens the wallet for an account that was switched away during pricing", async () => {
    let current = true;
    const d = deps(
      { isCurrent: () => current },
      {
        // Another owner connects while the balance read is in flight.
        strkBalance: async () => {
          current = false;
          return BOUND - 1n;
        },
      },
    );
    const error = await rejection(ownerWrite(d));
    expect(d.execute).not.toHaveBeenCalled();
    // The stale account's funding address is not shown to the new one, as a notice or as text.
    expect(d.notify).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "needs-gas" }));
    expect((error as GameAccountError).code).toBe("wallet-disconnected");
    expect((error as GameAccountError).message).not.toContain(ADDRESS.slice(0, 8));
  });

  it("refuses to sign once the account is no longer connected, even with enough STRK", async () => {
    let current = true;
    const d = deps(
      { isCurrent: () => current },
      {
        strkBalance: async () => {
          current = false;
          return BOUND;
        },
      },
    );
    const error = await rejection(ownerWrite(d));
    expect((error as GameAccountError).code).toBe("wallet-disconnected");
    expect(d.execute).not.toHaveBeenCalled();
    expect(d.notify).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "approve" }));
  });

  it("leaves a newer account's notice alone when a stale signing attempt ends", async () => {
    let current = true;
    const d = deps({
      isCurrent: () => current,
      execute: vi.fn(async () => {
        current = false; // switched accounts while the wallet prompt was open
        return "0xtx";
      }),
    });
    await ownerWrite(d);
    expect(d.notify).not.toHaveBeenLastCalledWith(undefined);
  });
});

describe("ownerWrite concurrency", () => {
  it("refuses a second write while the first is open, and leaves the first's notice alone", async () => {
    let finishFirst!: (tx: string) => void;
    const first = deps({ execute: vi.fn(() => new Promise<string>((resolve) => (finishFirst = resolve))) });
    const firstWrite = ownerWrite(first);
    await vi.waitFor(() => expect(first.execute).toHaveBeenCalled());

    const second = deps();
    const error = await rejection(ownerWrite(second));
    expect((error as GameAccountError).message).toMatch(/still open/);
    expect(second.execute).not.toHaveBeenCalled();
    expect(second.notify).not.toHaveBeenCalled();
    expect(first.notify).toHaveBeenLastCalledWith({ kind: "approve", maxFeeFri: BOUND });

    finishFirst("0xfirst");
    await expect(firstWrite).resolves.toBe("0xfirst");
    // Once it ends, the account can write again.
    await expect(ownerWrite(deps())).resolves.toBe("0xtx");
  });

  it("frees the account after a refused or failed write", async () => {
    await rejection(ownerWrite(deps({}, { isDeployed: async () => false })));
    await expect(ownerWrite(deps())).resolves.toBe("0xtx");
  });
});

describe("guardSignature", () => {
  function signer(signature: string[]) {
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const s = {
      signTransaction: vi.fn(async (...args: unknown[]) => {
        void args;
        await answered; // the wallet prompt is open until the test answers it
        return signature;
      }),
    };
    return { s, answer };
  }

  it("passes the signature through while the account is still connected", async () => {
    const { s, answer } = signer(["0x1", "0x2"]);
    guardSignature(s, () => true);
    const signing = s.signTransaction([], {});
    answer();
    await expect(signing).resolves.toEqual(["0x1", "0x2"]);
  });

  it("withholds a signature the wallet returns after the account was disconnected", async () => {
    let current = true;
    const { s, answer } = signer(["0x1", "0x2"]);
    guardSignature(s, () => current);
    const signing = s.signTransaction([], {});
    current = false; // disconnected or switched while the prompt was open
    answer();
    const error = await rejection(signing);
    expect(error).toBeInstanceOf(GameAccountError);
    expect((error as GameAccountError).message).toMatch(/nothing was sent/);
  });
});

describe("Game Account errors in the shared error text", () => {
  it("are shown as written, not read as a wallet cancellation", () => {
    const busy = new GameAccountError(
      "unavailable",
      "Another request from your Game Account is still open. Finish or cancel it in your wallet first.",
    );
    expect(txErrorMessage(busy)).toBe(busy.message);
    // Control: a wallet's own rejection still reads as a cancellation.
    expect(txErrorMessage(new Error("User rejected the request"))).not.toBe("User rejected the request");
  });
});

describe("friendlySigningError", () => {
  it("maps the SDK's signing errors to plain words", () => {
    const mismatch = friendlySigningError(new SessionAccountError("owner-mismatch", "x"), OWNER);
    expect(mismatch).toMatchObject({ code: "wrong-wallet" });
    expect((mismatch as Error).message).toContain(OWNER);
    expect(friendlySigningError(new SessionAccountError("invalid-wallet-response", "x"), OWNER)).toMatchObject({
      code: "wrong-wallet",
      message: expect.stringMatching(/Smart-contract wallets/),
    });
  });

  it("passes other errors through unchanged", () => {
    const other = new Error("boom");
    expect(friendlySigningError(other, OWNER)).toBe(other);
  });
});
