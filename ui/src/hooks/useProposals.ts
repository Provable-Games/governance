import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as db from "@/lib/db";
import { HIDDEN_PROPOSAL_IDS } from "@/lib/constants";
import {
  readGovernanceParams,
  readProposalsChainData,
  readVoterData,
  type GovernanceParams,
  type ProposalChainData,
  type VoterChainData,
} from "@/lib/governor";
import { buildSummary, type ProposalSummary } from "@/lib/proposals";
import { queryClient } from "@/lib/queryClient";
import {
  STALE,
  fetchExecutedFor,
  fetchProposal,
  fetchProposalCalls,
  fetchProposalChainData,
  fetchProposalExecuted,
  fetchProposalVotes,
  fetchProposals,
  fetchVotesFor,
  invalidateProposalData,
  keys,
  seedChainData,
} from "@/lib/queries";

/** Next time (ms) a governor state changes by itself: voting opens or closes. */
export function nextBoundary(list: ProposalSummary[]): number | null {
  let next: number | null = null;
  for (const p of list) {
    const k = p.status.kind;
    const t = k === "pending" ? p.voteStart * 1000 : k === "active" ? p.voteEnd * 1000 : null;
    if (t !== null && (next === null || t < next)) next = t;
  }
  return next;
}

const BOUNDARY_SLACK_MS = 5_000;
const MAX_OVERDUE_MS = 60 * 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
const FOCUS_STALE_MS = 30_000;

/**
 * Keeps on-chain state current while a page stays open: reloads just after
 * the next voting boundary and when the tab becomes visible again.
 *
 * The governor compares against the block timestamp, so the state can lag the
 * wall clock by a block. While the boundary is overdue the delay doubles
 * (5 s, 10 s, 20 s ...) and gives up after an hour.
 */
/**
 * `attempts` counts finished loads, failed ones included: a failed reload must
 * re-arm the timer (with a longer delay, since the boundary is now further
 * overdue) even though `summaries` didn't change.
 */
function useRevalidate(summaries: ProposalSummary[] | null, attempts: number, reload: () => void) {
  const loadedAt = useRef(0);
  useEffect(() => {
    if (summaries) loadedAt.current = Date.now();
  }, [summaries]);

  useEffect(() => {
    if (!summaries) return;
    const boundary = nextBoundary(summaries);
    if (boundary === null) return;
    const now = Date.now();
    const overdue = now - boundary;
    if (overdue > MAX_OVERDUE_MS) return;
    const delay = Math.min(Math.max(boundary - now, 0) + Math.max(BOUNDARY_SLACK_MS, overdue), MAX_TIMEOUT_MS);
    const t = setTimeout(reload, delay);
    return () => clearTimeout(t);
  }, [summaries, attempts, reload]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - loadedAt.current > FOCUS_STALE_MS) {
        reload();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);
}

const toError = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

interface ProposalListData {
  proposals: ProposalSummary[];
  chainUnavailable: boolean;
}

async function loadProposalList(): Promise<ProposalListData> {
  const list = (await fetchProposals()).filter(
    (p) => !HIDDEN_PROPOSAL_IDS.includes(p.proposal_id),
  );
  const ids = list.map((p) => p.proposal_id);

  const [votesById, chain] = await Promise.all([
    fetchVotesFor(ids),
    readProposalsChainData(ids).catch(() => null),
  ]);
  if (chain) seedChainData(chain);

  // Without a chain state we cannot tell which proposals executed, so ask the indexer.
  const needExecuted = ids.filter((id) => {
    const state = chain?.get(id)?.state ?? null;
    return state === null || state === "Executed";
  });
  const executed = await fetchExecutedFor(needExecuted);

  const proposals = list
    .map((p) =>
      buildSummary(
        p,
        votesById.get(p.proposal_id) ?? [],
        chain?.get(p.proposal_id),
        executed.get(p.proposal_id) ?? null,
      ),
    )
    .sort((a, b) => b.voteStart - a.voteStart);
  // Warn whenever any displayed status is estimated rather than read from the governor.
  const chainUnavailable = proposals.some((s) => !s.status.fromChain);
  return { proposals, chainUnavailable };
}

/**
 * All visible proposals, newest first, with on-chain state.
 *
 * Requests on a cold load: the list, all votes and (if any proposal is
 * executed) all executions from the API, plus one RPC batch for every
 * proposal's state/timing/quorum. Older APIs without the aggregate
 * endpoints get one votes/executed request per proposal instead. Results are
 * cached, so returning to the page shows them at once and refreshes in the
 * background when stale.
 */
export function useProposalList() {
  const query = useQuery(
    {
      queryKey: keys.proposalList,
      queryFn: loadProposalList,
      staleTime: STALE.votes,
    },
    queryClient,
  );

  const reload = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: keys.proposals });
    invalidateProposalData();
  }, []);

  // Every finished load, failed ones included, re-arms the boundary timer.
  useRevalidate(query.data?.proposals ?? null, query.dataUpdatedAt + query.errorUpdatedAt, reload);

  // A failed background reload keeps the loaded list: the error shows only with no data.
  const error = query.data ? null : query.error ? toError(query.error) : null;
  return {
    proposals: query.data?.proposals ?? null,
    loading: !query.data && !error,
    error,
    chainUnavailable: query.data?.chainUnavailable ?? false,
    reload,
  };
}

export interface ProposalDetailData {
  summary: ProposalSummary;
  /** Full on-chain description (title line included); hashed for queue/execute. */
  description: string;
  calls: db.ProposalCall[];
  votes: db.Vote[];
  executed: db.ProposalExecuted | null;
  chain: ProposalChainData;
}

const NO_CHAIN: ProposalChainData = {
  state: null,
  snapshot: null,
  deadline: null,
  eta: null,
  quorum: null,
};

async function loadProposalDetail(id: string): Promise<ProposalDetailData> {
  const [proposal, calls, votes, executed, chainRead] = await Promise.all([
    fetchProposal(id),
    fetchProposalCalls(id),
    fetchProposalVotes(id),
    fetchProposalExecuted(id),
    fetchProposalChainData(id).catch((): ProposalChainData => NO_CHAIN),
  ]);
  let chain = chainRead;
  // A queued proposal always has an ETA on-chain; if that one read failed, use the indexed
  // ProposalQueued ETA rather than none.
  if (chain.state === "Queued" && !chain.eta) {
    const queued = await db.getProposalQueued(id).catch(() => null);
    const eta = Number(queued?.eta_seconds);
    if (eta > 0) chain = { ...chain, eta };
  }
  const sortedVotes = [...votes].sort((a, b) =>
    BigInt(b.weight) > BigInt(a.weight) ? 1 : BigInt(b.weight) < BigInt(a.weight) ? -1 : 0,
  );
  return {
    summary: buildSummary(proposal, votes, chain, executed),
    description: proposal.description,
    calls: [...calls].sort((a, b) => a.call_index - b.call_index),
    votes: sortedVotes,
    executed,
    chain,
  };
}

/** One proposal with its calls, votes and on-chain state. */
export function useProposalDetail(id: string | undefined) {
  const hidden = !!id && HIDDEN_PROPOSAL_IDS.includes(id);
  const query = useQuery(
    {
      queryKey: keys.proposalDetail(id ?? ""),
      queryFn: () => loadProposalDetail(id!),
      enabled: !!id && !hidden,
      staleTime: STALE.chain,
      // A missing proposal is final; anything else gets one retry.
      retry: (count, err) => !db.isNotFound(err) && count < 1,
    },
    queryClient,
  );

  const reload = useCallback(() => invalidateProposalData(id), [id]);
  const summaries = useMemo(() => (query.data ? [query.data.summary] : null), [query.data]);
  useRevalidate(summaries, query.dataUpdatedAt + query.errorUpdatedAt, reload);

  const notFound = hidden || (!query.data && db.isNotFound(query.error));
  const error = query.data || notFound ? null : query.error ? toError(query.error) : null;
  return {
    data: query.data ?? null,
    loading: !query.data && !error && !notFound,
    error,
    notFound,
    reload,
  };
}

/**
 * The connected account's vote status and voting power for a proposal.
 * Results are tied to the (proposal, account, snapshot) they were read for:
 * after a wallet switch nothing from the previous account is returned.
 */
export function useVoterData(
  id: string | undefined,
  account: string | undefined,
  snapshot: number | null | undefined,
  refreshKey: number = 0,
) {
  const identity = id && account && snapshot ? `${id}|${account}|${snapshot}` : null;
  const [result, setResult] = useState<{
    identity: string;
    voter: VoterChainData | null;
    error: boolean;
  } | null>(null);

  useEffect(() => {
    if (!identity || !id || !account || !snapshot) return;
    let cancelled = false;
    readVoterData(id, account, snapshot)
      .then((voter) => !cancelled && setResult({ identity, voter, error: false }))
      .catch(() => !cancelled && setResult({ identity, voter: null, error: true }));
    return () => {
      cancelled = true;
    };
  }, [identity, id, account, snapshot, refreshKey]);

  const current = identity !== null && result?.identity === identity ? result : null;
  return {
    voter: current?.voter ?? null,
    loading: identity !== null && current === null,
    error: current?.error ?? false,
  };
}

/** Governance settings from the governor contract (null until loaded). */
export function useGovernanceParams() {
  const [params, setParams] = useState<GovernanceParams | null>(null);
  useEffect(() => {
    let cancelled = false;
    readGovernanceParams()
      .then((p) => !cancelled && setParams(p))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return params;
}
