import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const callContract = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rpc", () => ({ rpc: { callContract } }));

import { CHAIN_STATES, decodeState, readProposalsChainData, u256 } from "@/lib/governor";

describe("decodeState", () => {
  it("maps each variant index to the OpenZeppelin ProposalState name", () => {
    expect(CHAIN_STATES.map((_, i) => decodeState([`0x${i.toString(16)}`]))).toEqual([
      "Pending",
      "Active",
      "Canceled",
      "Defeated",
      "Succeeded",
      "Queued",
      "Executed",
    ]);
  });

  it("decodes 6 as Executed (the deployed enum has no Expired)", () => {
    expect(decodeState(["0x6"])).toBe("Executed");
    expect(decodeState(["6"])).toBe("Executed");
  });

  it("returns null for an index outside the enum", () => {
    expect(decodeState(["0x7"])).toBeNull();
    expect(decodeState(["0x63"])).toBeNull();
  });
});

describe("u256", () => {
  it("joins the low and high 128-bit words", () => {
    expect(u256(["0x5", "0x0"])).toBe(5n);
    expect(u256(["0x0", "0x1"])).toBe(1n << 128n);
    expect(u256(["0x2", "0x3"])).toBe((3n << 128n) + 2n);
  });

  it("treats missing words as zero", () => {
    expect(u256(["0xa"])).toBe(10n);
    expect(u256([])).toBe(0n);
  });
});

describe("readProposalsChainData", () => {
  const NOW = 1_800_000_000;
  const PAST = String(NOW - 100);
  const FUTURE = String(NOW + 100);

  /** Fake governor: per-proposal answers, keyed by entrypoint. */
  function governor(byId: Record<string, Record<string, string[] | Error>>, quorum: string[]) {
    callContract.mockImplementation(async ({ entrypoint, calldata }) => {
      if (entrypoint === "quorum") return quorum;
      const answer = byId[calldata[0]]?.[entrypoint];
      if (answer instanceof Error) throw answer;
      if (!answer) throw new Error(`unexpected ${entrypoint}`);
      return answer;
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW * 1000);
    callContract.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("reads quorum at the proposal's snapshot once the snapshot has passed", async () => {
    governor(
      {
        "1": {
          state: ["0x3"],
          proposal_snapshot: [PAST],
          proposal_deadline: [FUTURE],
          proposal_eta: ["0x0"],
        },
      },
      ["0x64", "0x0"],
    );

    const data = (await readProposalsChainData(["1"])).get("1");

    expect(data).toEqual({
      state: "Defeated",
      snapshot: NOW - 100,
      deadline: NOW + 100,
      eta: 0,
      quorum: 100n,
    });
    const quorumCalls = callContract.mock.calls.filter(([c]) => c.entrypoint === "quorum");
    expect(quorumCalls.map(([c]) => c.calldata)).toEqual([[PAST]]);
  });

  it("leaves quorum null without calling it while the snapshot is in the future", async () => {
    governor(
      {
        "1": {
          state: ["0x0"],
          proposal_snapshot: [FUTURE],
          proposal_deadline: [FUTURE],
          proposal_eta: ["0x0"],
        },
      },
      ["0x64", "0x0"],
    );

    const data = (await readProposalsChainData(["1"])).get("1");

    expect(data?.state).toBe("Pending");
    expect(data?.quorum).toBeNull();
    expect(callContract.mock.calls.some(([c]) => c.entrypoint === "quorum")).toBe(false);
  });

  it("nulls only the field whose read failed", async () => {
    governor(
      {
        "1": {
          state: new Error("rpc down"),
          proposal_snapshot: [PAST],
          proposal_deadline: [PAST],
          proposal_eta: ["0x0"],
        },
        "2": {
          state: ["0x6"],
          proposal_snapshot: new Error("rpc down"),
          proposal_deadline: [PAST],
          proposal_eta: ["0x5"],
        },
      },
      ["0x64", "0x0"],
    );

    const map = await readProposalsChainData(["1", "2"]);

    expect(map.get("1")).toMatchObject({ state: null, snapshot: NOW - 100, quorum: 100n });
    // No snapshot means no timepoint to read quorum at.
    expect(map.get("2")).toMatchObject({ state: "Executed", snapshot: null, eta: 5, quorum: null });
  });
});
