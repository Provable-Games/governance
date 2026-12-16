import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

/**
 * All visible proposals, newest first, with on-chain state.
 *
 * Requests: 1 list + 1 votes call per proposal (API) + two sequential RPC
 * batches (every proposal's state/snapshot/deadline/eta, then quorum at the
 * snapshot for proposals past it) + an executed lookup for proposals
 * the chain reports as Executed or whose state couldn't be read.
 */
export function useProposalList() {
  const [proposals, setProposals] = useState<ProposalSummary[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [chainUnavailable, setChainUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [finished, setFinished] = useState(0);
  // Once a list has loaded, a failed background reload keeps it on screen.
  const loaded = useRef(false);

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
            const state = chain?.get(id)?.state ?? null;
            // Without a chain state we cannot tell, so ask the indexer.
            return state === null || state === "Executed"
              ? db.getProposalExecuted(id).catch(() => null)
              : Promise.resolve(null);
          }),
        );

        if (cancelled) return;
        const summaries = list
          .map((p, i) => buildSummary(p, votesById[i], chain?.get(p.proposal_id), executed[i]))
          .sort((a, b) => b.voteStart - a.voteStart);
        // Warn whenever any displayed status is estimated rather than read from the governor.
        setChainUnavailable(summaries.some((s) => !s.status.fromChain));
        setProposals(summaries);
        loaded.current = true;
      } catch (err) {
        if (cancelled) return;
        if (loaded.current) console.warn("Background proposal reload failed; keeping the loaded list", err);
        else setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) setFinished((n) => n + 1);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);
  useRevalidate(proposals, finished, reload);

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
  const [finished, setFinished] = useState(0);
  // The id whose data is on screen; a failed background reload of it keeps it.
  const loadedId = useRef<string | null>(null);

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
        const [proposal, calls, votes, executed, chainRead] = await Promise.all([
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
        let chain = chainRead;
        // A queued proposal always has an ETA on-chain; if that one read
        // failed, use the indexed ProposalQueued ETA rather than none.
        if (chain.state === "Queued" && !chain.eta) {
          const queued = await db.getProposalQueued(id).catch(() => null);
          const eta = Number(queued?.eta_seconds);
          if (eta > 0) chain = { ...chain, eta };
        }
        if (cancelled) return;
        const sortedVotes = [...votes].sort((a, b) =>
          BigInt(b.weight) > BigInt(a.weight) ? 1 : BigInt(b.weight) < BigInt(a.weight) ? -1 : 0,
        );
        loadedId.current = id;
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
        if (loadedId.current === id) {
          console.warn("Background proposal reload failed; keeping the loaded page", err);
        } else if (db.isNotFound(err)) setNotFound(true);
        else setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) setFinished((n) => n + 1);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);
  const summaries = useMemo(() => (data ? [data.summary] : null), [data]);
  useRevalidate(summaries, finished, reload);

  return {
    data,
    loading: !data && !error && !notFound,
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
