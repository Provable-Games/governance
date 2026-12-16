import * as db from "@/lib/db";
import { queryClient } from "@/lib/queryClient";
import { readProposalChainData, type ProposalChainData } from "@/lib/governor";
import { normalizeAddress } from "@/lib/format";
import { bigintToHex } from "@/lib/utils";

/**
 * Shared, cached reads behind the page hooks. Each fetcher goes through
 * queryClient.fetchQuery, so a value fetched by one page is reused by the
 * next while fresh, and concurrent callers share one request.
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** How long each kind of data is reused before it is fetched again. */
export const STALE = {
  proposals: MINUTE,
  votes: 30 * SECOND,
  executed: MINUTE,
  chain: 15 * SECOND,
  delegates: 30 * SECOND,
  /** A proposal's calls never change once it is created. */
  calls: Infinity,
} as const;

export const keys = {
  proposals: ["proposals"] as const,
  proposal: (id: string) => ["proposal", id] as const,
  calls: (id: string) => ["calls", id] as const,
  allVotes: ["votes", "all"] as const,
  proposalVotes: (id: string) => ["votes", "proposal", id] as const,
  voterVotes: (address: string) => ["votes", "voter", normalizeAddress(address)] as const,
  allExecuted: ["executed", "all"] as const,
  executed: (id: string) => ["executed", id] as const,
  chain: (id: string) => ["chain", id] as const,
  delegates: ["delegates"] as const,
  totalDelegated: ["delegates", "total"] as const,
  proposalList: ["proposal-list"] as const,
  proposalDetail: (id: string) => ["proposal-detail", id] as const,
};

const isFresh = (key: readonly unknown[], staleTime: number) => {
  const state = queryClient.getQueryState(key);
  return (
    !!state &&
    state.data !== undefined &&
    !state.isInvalidated &&
    Date.now() - state.dataUpdatedAt < staleTime
  );
};

export const fetchProposals = () =>
  queryClient.fetchQuery({
    queryKey: keys.proposals,
    queryFn: db.getProposals,
    staleTime: STALE.proposals,
  });

/** One proposal: taken from the cached list when there is one. */
export async function fetchProposal(id: string): Promise<db.Proposal> {
  if (isFresh(keys.proposals, STALE.proposals)) {
    const hit = queryClient.getQueryData<db.Proposal[]>(keys.proposals)?.find((p) => p.proposal_id === id);
    if (hit) return hit;
  }
  return queryClient.fetchQuery({
    queryKey: keys.proposal(id),
    queryFn: () => db.getProposalById(id),
    staleTime: STALE.proposals,
  });
}

export const fetchProposalCalls = (id: string) =>
  queryClient.fetchQuery({
    queryKey: keys.calls(id),
    queryFn: () => db.getProposalCalls(id),
    staleTime: STALE.calls,
  });

// The aggregate endpoints are newer than the API the old UI talks to. If the
// deployed API does not have them (404), remember that for this page load
// and use the per-item endpoints instead.
let allVotesMissing = false;
let allExecutedMissing = false;

/** Every vote, or null when the API has no /votes endpoint. */
export async function fetchAllVotes(): Promise<db.Vote[] | null> {
  if (allVotesMissing) return null;
  const all = await queryClient.fetchQuery({
    queryKey: keys.allVotes,
    queryFn: db.getAllVotes,
    staleTime: STALE.votes,
  });
  if (all === null) allVotesMissing = true;
  return all;
}

function groupByProposal(votes: db.Vote[], ids: string[]) {
  const out = new Map<string, db.Vote[]>(ids.map((id) => [id, []]));
  for (const v of votes) out.get(v.proposal_id)?.push(v);
  return out;
}

/** Votes for each of `ids`: one request when the API supports it. */
export async function fetchVotesFor(ids: string[]): Promise<Map<string, db.Vote[]>> {
  const all = await fetchAllVotes();
  if (all) return groupByProposal(all, ids);
  const lists = await Promise.all(ids.map((id) => fetchProposalVotes(id)));
  return new Map(ids.map((id, i) => [id, lists[i]]));
}

/** Votes on one proposal, from the all-votes cache when it is fresh. */
export async function fetchProposalVotes(id: string): Promise<db.Vote[]> {
  if (isFresh(keys.allVotes, STALE.votes)) {
    const all = queryClient.getQueryData<db.Vote[] | null>(keys.allVotes);
    if (all) return all.filter((v) => v.proposal_id === id);
  }
  return queryClient.fetchQuery({
    queryKey: keys.proposalVotes(id),
    queryFn: () => db.getVotesForProposal(id),
    staleTime: STALE.votes,
  });
}

/** Votes cast by each of `addresses`, keyed by normalizeAddress(). */
export async function fetchVotesByVoters(addresses: string[]): Promise<Map<string, db.Vote[] | null>> {
  const normalized = addresses.map(normalizeAddress);
  const all = await fetchAllVotes();
  if (all) {
    const out = new Map<string, db.Vote[] | null>(normalized.map((a) => [a, []]));
    for (const v of all) out.get(normalizeAddress(v.voter_hex || bigintToHex(v.voter)))?.push(v);
    return out;
  }
  const lists = await Promise.all(
    addresses.map((addr) =>
      queryClient
        .fetchQuery({
          queryKey: keys.voterVotes(addr),
          queryFn: () => db.getVotesByVoter(addr),
          staleTime: STALE.votes,
        })
        .catch(() => null),
    ),
  );
  return new Map(normalized.map((a, i) => [a, lists[i]]));
}

async function fetchAllExecuted(): Promise<db.ProposalExecuted[] | null> {
  if (allExecutedMissing) return null;
  const all = await queryClient.fetchQuery({
    queryKey: keys.allExecuted,
    queryFn: db.getAllExecuted,
    staleTime: STALE.executed,
  });
  if (all === null) allExecutedMissing = true;
  return all;
}

/** Execution info for one proposal (null if not executed). */
export async function fetchProposalExecuted(id: string): Promise<db.ProposalExecuted | null> {
  if (isFresh(keys.allExecuted, STALE.executed)) {
    const all = queryClient.getQueryData<db.ProposalExecuted[] | null>(keys.allExecuted);
    if (all) return all.find((e) => e.proposal_id === id) ?? null;
  }
  return queryClient.fetchQuery({
    queryKey: keys.executed(id),
    queryFn: () => db.getProposalExecuted(id),
    staleTime: STALE.executed,
  });
}

/** Execution info for each of `ids`: one request when the API supports it. */
export async function fetchExecutedFor(ids: string[]): Promise<Map<string, db.ProposalExecuted | null>> {
  if (ids.length === 0) return new Map();
  const all = await fetchAllExecuted();
  if (all) {
    const byId = new Map(all.map((e) => [e.proposal_id, e]));
    return new Map(ids.map((id) => [id, byId.get(id) ?? null]));
  }
  // One failed lookup shouldn't fail the list: that proposal just shows its estimated status.
  const rows = await Promise.all(ids.map((id) => fetchProposalExecuted(id).catch(() => null)));
  return new Map(ids.map((id, i) => [id, rows[i]]));
}

/** Cache chain data read for many proposals so detail pages can reuse it. */
export function seedChainData(data: Map<string, ProposalChainData>) {
  data.forEach((value, id) => queryClient.setQueryData(keys.chain(id), value));
}

export const fetchProposalChainData = (id: string) =>
  queryClient.fetchQuery({
    queryKey: keys.chain(id),
    queryFn: () => readProposalChainData(id),
    staleTime: STALE.chain,
  });

/**
 * Mark everything a vote, queue or execute can change as stale, so the next
 * read goes to the API and chain again.
 */
export function invalidateProposalData(id?: string) {
  void queryClient.invalidateQueries({ queryKey: ["votes"] });
  void queryClient.invalidateQueries({ queryKey: ["executed"] });
  void queryClient.invalidateQueries({ queryKey: id ? keys.chain(id) : ["chain"] });
  void queryClient.invalidateQueries({ queryKey: keys.proposalList });
  if (id) void queryClient.invalidateQueries({ queryKey: keys.proposalDetail(id) });
}
