import { useCallback, useEffect, useState } from "react";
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

  // Without chain data we cannot tell which proposals executed, so ask the API.
  const needExecuted = ids.filter((id) => !chain || chain.get(id)?.state === "Executed");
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
  const chainUnavailable =
    ids.length > 0 && (!chain || [...chain.values()].every((c) => c.state === null));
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
  const [proposal, calls, votes, executed, chain] = await Promise.all([
    fetchProposal(id),
    fetchProposalCalls(id),
    fetchProposalVotes(id),
    fetchProposalExecuted(id),
    fetchProposalChainData(id).catch((): ProposalChainData => NO_CHAIN),
  ]);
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

/** The connected account's vote status and voting power for a proposal. */
export function useVoterData(
  id: string | undefined,
  account: string | undefined,
  snapshot: number | null | undefined,
  refreshKey: number = 0,
) {
  const [voter, setVoter] = useState<VoterChainData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!id || !account || !snapshot) {
      setVoter(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(false);
    readVoterData(id, account, snapshot)
      .then((v) => !cancelled && setVoter(v))
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, account, snapshot, refreshKey]);

  return { voter, loading, error };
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
