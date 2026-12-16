import type { Proposal as ApiProposal, Vote } from "@/lib/db";
import type { ChainState, ProposalChainData } from "@/lib/governor";
import { CUSTOM_PROPOSAL_TITLES, INVALID_CALLDATA_PROPOSAL_IDS } from "@/lib/constants";
import { bigintToHex } from "@/lib/utils";
import { formatDate, formatDuration, toBigInt } from "@/lib/format";

/** OpenZeppelin vote types. */
export const Support = { Against: 0, For: 1, Abstain: 2 } as const;
export type Support = (typeof Support)[keyof typeof Support];

export const SUPPORT_LABEL: Record<Support, string> = {
  [Support.For]: "For",
  [Support.Against]: "Against",
  [Support.Abstain]: "Abstain",
};

export interface VoteTotals {
  forVotes: bigint;
  againstVotes: bigint;
  abstainVotes: bigint;
  total: bigint;
  /** Votes that count toward quorum (For + Abstain, per GovernorCountingSimple). */
  quorumVotes: bigint;
  voters: number;
}

export function tallyVotes(votes: Pick<Vote, "support" | "weight">[]): VoteTotals {
  let forVotes = 0n;
  let againstVotes = 0n;
  let abstainVotes = 0n;
  for (const v of votes) {
    const w = toBigInt(v.weight);
    if (v.support === Support.For) forVotes += w;
    else if (v.support === Support.Against) againstVotes += w;
    else if (v.support === Support.Abstain) abstainVotes += w;
  }
  return {
    forVotes,
    againstVotes,
    abstainVotes,
    total: forVotes + againstVotes + abstainVotes,
    quorumVotes: forVotes + abstainVotes,
    voters: votes.length,
  };
}

/** Title from CUSTOM_PROPOSAL_TITLES, else the first markdown heading. */
export function splitDescription(id: string, description: string) {
  const lines = description.split("\n");
  const titleLine = lines.find((line) => line.trim().startsWith("#"));
  const title =
    CUSTOM_PROPOSAL_TITLES[id] ||
    (titleLine ? titleLine.replace(/^\s*#+\s*/, "").trim() : `Proposal ${shortId(id)}`);
  const body = lines
    .filter((line) => line !== titleLine)
    .join("\n")
    .trim();
  return { title, body };
}

/** Proposal ids are 252-bit hashes; show the start of the hex form. */
export function shortId(id: string): string {
  const hex = bigintToHex(id);
  return `${hex.slice(0, 8)}…`;
}

export type StatusKind =
  | "pending"
  | "active"
  | "canceled"
  | "defeated"
  | "succeeded"
  | "queued"
  | "expired"
  | "executed"
  | "unknown";

export interface ProposalStatus {
  kind: StatusKind;
  /** OpenZeppelin state name, as shown in the badge. */
  label: string;
  /** Why, when it adds information: "Quorum not reached", "Vote rejected". */
  reason?: string;
  /** True when the state came from the governor contract. */
  fromChain: boolean;
}

const KIND: Record<ChainState, StatusKind> = {
  Pending: "pending",
  Active: "active",
  Canceled: "canceled",
  Defeated: "defeated",
  Succeeded: "succeeded",
  Queued: "queued",
  Expired: "expired",
  Executed: "executed",
};

/**
 * Status shown in the UI. The governor's `state()` is the source of truth;
 * the reason for a defeat comes from comparing For + Abstain with
 * `quorum(snapshot)`. If the chain read failed we fall back to timestamps
 * and say so (fromChain: false).
 */
export function deriveStatus(params: {
  chain: ProposalChainData | undefined;
  totals: VoteTotals;
  voteStart: number;
  voteEnd: number;
  executed: boolean;
}): ProposalStatus {
  const { chain, totals, voteStart, voteEnd, executed } = params;
  const state = chain?.state ?? null;

  if (state) {
    const kind = KIND[state];
    let reason: string | undefined;
    if (kind === "defeated") {
      if (chain?.quorum != null && totals.quorumVotes < chain.quorum) {
        reason = "Quorum not reached";
      } else if (totals.againstVotes >= totals.forVotes) {
        reason = "Vote rejected";
      }
    }
    return { kind, label: state, reason, fromChain: true };
  }

  // Fallback when RPC is unavailable: timestamps only, no outcome claims.
  const now = Date.now() / 1000;
  if (executed) return { kind: "executed", label: "Executed", fromChain: false };
  if (now < voteStart) return { kind: "pending", label: "Pending", fromChain: false };
  if (now <= voteEnd) return { kind: "active", label: "Active", fromChain: false };
  return { kind: "unknown", label: "Ended", fromChain: false };
}

export const isLiveStatus = (k: StatusKind) => k === "active" || k === "pending";
export const isPassedStatus = (k: StatusKind) =>
  k === "succeeded" || k === "queued" || k === "executed";
export const isDefeatedStatus = (k: StatusKind) =>
  k === "defeated" || k === "canceled" || k === "expired";

export const hasInvalidCalldata = (id: string) => INVALID_CALLDATA_PROPOSAL_IDS.includes(id);

/** Everything the list and detail pages need to describe one proposal. */
export interface ProposalSummary {
  id: string;
  title: string;
  body: string;
  proposer: string;
  voteStart: number;
  voteEnd: number;
  totals: VoteTotals;
  chain: ProposalChainData | undefined;
  status: ProposalStatus;
  quorum: bigint | null;
  executedAt?: Date;
  executedTx?: string;
  invalidCalldata: boolean;
}

export function buildSummary(
  p: ApiProposal,
  votes: Vote[],
  chain: ProposalChainData | undefined,
  executed?: { block_time: string; transaction_hash_hex: string } | null,
): ProposalSummary {
  const { title, body } = splitDescription(p.proposal_id, p.description);
  const totals = tallyVotes(votes);
  const voteStart = chain?.snapshot ?? p.vote_start;
  const voteEnd = chain?.deadline ?? p.vote_end;
  return {
    id: p.proposal_id,
    title,
    body,
    proposer: p.proposer_hex || bigintToHex(p.proposer),
    voteStart,
    voteEnd,
    totals,
    chain,
    status: deriveStatus({ chain, totals, voteStart, voteEnd, executed: !!executed }),
    quorum: chain?.quorum ?? null,
    executedAt: executed?.block_time ? new Date(executed.block_time) : undefined,
    executedTx: executed?.transaction_hash_hex,
    invalidCalldata: hasInvalidCalldata(p.proposal_id),
  };
}

/** "Ends in 3d 1h", "Ended 3 Nov 2026", "Executed 3 Nov 2026". */
export function proposalTimeText(p: ProposalSummary, now: number): string {
  const k = p.status.kind;
  if (k === "executed" && p.executedAt) return `Executed ${formatDate(p.executedAt)}`;
  // Until the reload at the boundary lands, don't count down past zero.
  if (k === "pending")
    return now >= p.voteStart * 1000 ? "Voting opening" : `Voting opens in ${formatDuration(p.voteStart * 1000 - now)}`;
  if (k === "active")
    return now >= p.voteEnd * 1000 ? "Voting closed" : `Ends in ${formatDuration(p.voteEnd * 1000 - now)}`;
  return `Voting ended ${formatDate(new Date(p.voteEnd * 1000))}`;
}

