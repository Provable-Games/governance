import { afterEach, describe, expect, it, vi } from "vitest";
import type { Proposal } from "@/lib/db";
import type { ChainState, ProposalChainData } from "@/lib/governor";
import { buildSummary, deriveStatus, Support, tallyVotes, type VoteTotals } from "@/lib/proposals";

const E18 = 10n ** 18n;

function chain(state: ChainState | null, quorum: bigint | null = null): ProposalChainData {
  return { state, snapshot: 100, deadline: 200, eta: 0, quorum };
}

function totals(forVotes: bigint, againstVotes: bigint, abstainVotes = 0n): VoteTotals {
  return {
    forVotes,
    againstVotes,
    abstainVotes,
    total: forVotes + againstVotes + abstainVotes,
    quorumVotes: forVotes + abstainVotes,
    voters: 0,
  };
}

const vote = (support: number, weight: string) => ({ support, weight });

describe("tallyVotes", () => {
  it("sums each side and counts For + Abstain toward quorum", () => {
    const t = tallyVotes([
      vote(Support.For, "10"),
      vote(Support.For, "0x5"),
      vote(Support.Against, "7"),
      vote(Support.Abstain, "3"),
    ]);
    expect(t).toEqual({
      forVotes: 15n,
      againstVotes: 7n,
      abstainVotes: 3n,
      total: 25n,
      quorumVotes: 18n,
      voters: 4,
    });
  });

  it("keeps full precision for 18-decimal weights", () => {
    const big = (123_456_789n * E18 + 1n).toString();
    expect(tallyVotes([vote(Support.For, big)]).forVotes).toBe(123_456_789n * E18 + 1n);
  });

  it("ignores unknown support values in the sides but still counts the voter", () => {
    const t = tallyVotes([vote(9, "100")]);
    expect(t.total).toBe(0n);
    expect(t.voters).toBe(1);
  });
});

describe("deriveStatus from the governor", () => {
  const base = { voteStart: 100, voteEnd: 200, executed: false };

  it("uses the chain state as the label", () => {
    for (const [state, kind] of [
      ["Pending", "pending"],
      ["Active", "active"],
      ["Canceled", "canceled"],
      ["Succeeded", "succeeded"],
      ["Queued", "queued"],
      ["Executed", "executed"],
    ] as const) {
      expect(deriveStatus({ ...base, chain: chain(state), totals: totals(1n, 0n) })).toEqual({
        kind,
        label: state,
        reason: undefined,
        fromChain: true,
      });
    }
  });

  it("trusts the chain over the indexer's executed flag", () => {
    const s = deriveStatus({ ...base, executed: true, chain: chain("Queued"), totals: totals(1n, 0n) });
    expect(s.kind).toBe("queued");
  });

  it("says quorum was not reached when For + Abstain is below quorum", () => {
    const s = deriveStatus({ ...base, chain: chain("Defeated", 100n), totals: totals(60n, 0n, 39n) });
    expect(s).toMatchObject({ kind: "defeated", reason: "Quorum not reached" });
  });

  it("treats exactly quorum as reached, so a defeat there is a rejection", () => {
    const s = deriveStatus({ ...base, chain: chain("Defeated", 100n), totals: totals(50n, 60n, 50n) });
    expect(s.reason).toBe("Vote rejected");
  });

  it("calls a tie a rejection (OpenZeppelin needs For > Against)", () => {
    const s = deriveStatus({ ...base, chain: chain("Defeated", 10n), totals: totals(50n, 50n) });
    expect(s.reason).toBe("Vote rejected");
  });

  it("reports quorum first when both quorum and the vote failed", () => {
    const s = deriveStatus({ ...base, chain: chain("Defeated", 100n), totals: totals(10n, 50n) });
    expect(s.reason).toBe("Quorum not reached");
  });

  it("falls back to the vote comparison when quorum could not be read", () => {
    expect(
      deriveStatus({ ...base, chain: chain("Defeated", null), totals: totals(1n, 2n) }).reason,
    ).toBe("Vote rejected");
    expect(
      deriveStatus({ ...base, chain: chain("Defeated", null), totals: totals(2n, 1n) }).reason,
    ).toBeUndefined();
  });
});

describe("deriveStatus without the governor", () => {
  afterEach(() => vi.useRealTimers());

  function at(seconds: number) {
    vi.useFakeTimers();
    vi.setSystemTime(seconds * 1000);
  }
  const args = (chainData: ProposalChainData | undefined, executed = false) => ({
    chain: chainData,
    totals: totals(100n, 0n),
    voteStart: 100,
    voteEnd: 200,
    executed,
  });

  it("uses timestamps only and marks the status as not from chain", () => {
    at(50);
    expect(deriveStatus(args(undefined))).toEqual({ kind: "pending", label: "Pending", fromChain: false });
    at(150);
    expect(deriveStatus(args(undefined))).toEqual({ kind: "active", label: "Active", fromChain: false });
    at(200);
    expect(deriveStatus(args(undefined)).kind).toBe("active");
    at(201);
    // Never claims an outcome it could not read.
    expect(deriveStatus(args(undefined))).toEqual({ kind: "unknown", label: "Ended", fromChain: false });
  });

  it("falls back when the state read failed but other fields came back", () => {
    at(300);
    expect(deriveStatus(args(chain(null, 1n)))).toMatchObject({ kind: "unknown", fromChain: false });
  });

  it("shows Executed from the indexer when the chain is unavailable", () => {
    at(300);
    expect(deriveStatus(args(undefined, true))).toEqual({ kind: "executed", label: "Executed", fromChain: false });
  });
});

describe("buildSummary", () => {
  const api: Proposal = {
    event_id: "e1",
    proposal_id: "0x1234567890",
    proposer: "0xabc",
    vote_start: 1,
    vote_end: 2,
    description: "# Fund the thing\n\nBody text.",
    proposal_id_hex: "0x1234567890",
    proposer_hex: "",
  };

  it("prefers on-chain timing over the indexed vote window", () => {
    const s = buildSummary(api, [], chain("Active", null));
    expect(s.voteStart).toBe(100);
    expect(s.voteEnd).toBe(200);
  });

  it("uses the indexed window when the chain read is missing", () => {
    const s = buildSummary(api, [], undefined);
    expect([s.voteStart, s.voteEnd]).toEqual([1, 2]);
    expect(s.status.fromChain).toBe(false);
  });

  it("takes the title from the first heading and leaves the rest as the body", () => {
    const s = buildSummary(api, [], chain("Executed"));
    expect(s.title).toBe("Fund the thing");
    expect(s.body).toBe("Body text.");
  });
});
