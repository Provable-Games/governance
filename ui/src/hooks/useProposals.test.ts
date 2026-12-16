import { describe, expect, it } from "vitest";
import { nextBoundary } from "@/hooks/useProposals";
import type { ProposalSummary, StatusKind } from "@/lib/proposals";

const p = (kind: StatusKind, voteStart: number, voteEnd: number) =>
  ({ status: { kind }, voteStart, voteEnd }) as ProposalSummary;

describe("nextBoundary", () => {
  it("is the earliest opening or closing among live proposals, in ms", () => {
    expect(nextBoundary([p("active", 10, 500), p("pending", 300, 900), p("active", 20, 400)])).toBe(300_000);
  });

  it("ignores proposals whose state no longer changes by itself", () => {
    expect(nextBoundary([p("succeeded", 1, 2), p("executed", 1, 2), p("unknown", 1, 2)])).toBeNull();
    expect(nextBoundary([])).toBeNull();
  });
});
