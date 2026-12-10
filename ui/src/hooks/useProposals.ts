import { useCallback, useEffect, useState } from "react";
import * as db from "@/lib/db";
import { HIDDEN_PROPOSAL_IDS } from "@/lib/constants";
import {
  readGovernanceParams,
  readProposalChainData,
  readProposalsChainData,
  readVoterData,
  type GovernanceParams,
  type ProposalChainData,
  type VoterChainData,
} from "@/lib/governor";
import { buildSummary, type ProposalSummary } from "@/lib/proposals";

/**
 * All visible proposals, newest first, with on-chain state.
 *
 * Requests: 1 list + 1 votes call per proposal (API) + one RPC batch for
 * every proposal's state/timing/quorum + an executed lookup only for
 * proposals the chain reports as Executed.
 */
export function useProposalList() {
  const [proposals, setProposals] = useState<ProposalSummary[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [chainUnavailable, setChainUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    (async () => {
      try {
        const list = (await db.getProposals()).filter(
          (p) => !HIDDEN_PROPOSAL_IDS.includes(p.proposal_id),
        );
        const ids = list.map((p) => p.proposal_id);

        const [votesById, chain] = await Promise.all([
          Promise.all(ids.map((id) => db.getVotesForProposal(id))),
          readProposalsChainData(ids).catch(() => null),
        ]);

        const executed = await Promise.all(
          ids.map((id) => {
            const state = chain?.get(id)?.state;
            // Without chain data we cannot tell, so ask the API.
            return !chain || state === "Executed"
              ? db.getProposalExecuted(id)
              : Promise.resolve(null);
          }),
        );

        if (cancelled) return;
        const summaries = list
          .map((p, i) => buildSummary(p, votesById[i], chain?.get(p.proposal_id), executed[i]))
          .sort((a, b) => b.voteStart - a.voteStart);
        setChainUnavailable(ids.length > 0 && (!chain || [...chain.values()].every((c) => c.state === null)));
        setProposals(summaries);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err : new Error(String(err)));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  return {
    proposals,
    loading: proposals === null && !error,
    error,
    chainUnavailable,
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

/** One proposal with its calls, votes and on-chain state. */
export function useProposalDetail(id: string | undefined) {
  const [data, setData] = useState<ProposalDetailData | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setError(null);
    setNotFound(false);

    (async () => {
      try {
        if (HIDDEN_PROPOSAL_IDS.includes(id)) {
          setNotFound(true);
          return;
        }
        const [proposal, calls, votes, executed, chain] = await Promise.all([
          db.getProposalById(id),
          db.getProposalCalls(id),
          db.getVotesForProposal(id),
          db.getProposalExecuted(id),
          readProposalChainData(id).catch(
            (): ProposalChainData => ({
              state: null,
              snapshot: null,
              deadline: null,
              eta: null,
              quorum: null,
            }),
          ),
        ]);
        if (cancelled) return;
        const sortedVotes = [...votes].sort((a, b) =>
          BigInt(b.weight) > BigInt(a.weight) ? 1 : BigInt(b.weight) < BigInt(a.weight) ? -1 : 0,
        );
        setData({
          summary: buildSummary(proposal, votes, chain, executed),
          description: proposal.description,
          calls: [...calls].sort((a, b) => a.call_index - b.call_index),
          votes: sortedVotes,
          executed,
          chain,
        });
      } catch (err) {
        if (cancelled) return;
        if (db.isNotFound(err)) setNotFound(true);
        else setError(err instanceof Error ? err : new Error(String(err)));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  return {
    data,
    loading: !data && !error && !notFound,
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
