import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import * as db from "@/lib/db";
import { HIDDEN_PROPOSAL_IDS } from "@/lib/constants";
import { bigintToHex } from "@/lib/utils";
import { normalizeAddress } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import { STALE, fetchProposals, fetchVotesByVoters, keys } from "@/lib/queries";

export interface DelegateRow {
  address: string;
  votes: bigint;
  rank: number;
}

export interface DelegateRecord {
  forVotes: number;
  againstVotes: number;
  abstainVotes: number;
  /** Distinct visible proposals voted on. */
  voted: number;
}

interface DelegateBoardData {
  delegates: DelegateRow[];
  totalDelegated: bigint;
  proposalCount: number;
}

async function loadDelegateBoard(): Promise<DelegateBoardData> {
  const [all, total, proposals] = await Promise.all([
    db.getAllDelegates(),
    db.getTotalDelegatedVotes(),
    fetchProposals(),
  ]);
  return {
    delegates: all.map((d, i) => ({
      address: d.delegate_hex || bigintToHex(d.delegate),
      votes: BigInt(d.votes),
      rank: i + 1,
    })),
    totalDelegated: BigInt(total),
    proposalCount: proposals.filter((p) => !HIDDEN_PROPOSAL_IDS.includes(p.proposal_id)).length,
  };
}

/**
 * Every delegate with at least one vote, plus the total delegated supply.
 * Refreshes quietly every 60 s while the tab is visible (and when it regains
 * focus) so the board follows new delegations.
 */
export function useDelegateBoard() {
  const query = useQuery(
    {
      queryKey: keys.delegates,
      queryFn: loadDelegateBoard,
      staleTime: STALE.delegates,
      refetchInterval: 60_000,
    },
    queryClient,
  );

  const { refetch } = query;
  const reload = useCallback(() => void refetch(), [refetch]);
  const error = query.data ? null : query.error ? (query.error as Error) : null;
  return {
    delegates: query.data?.delegates ?? null,
    totalDelegated: query.data?.totalDelegated ?? null,
    proposalCount: query.data?.proposalCount ?? null,
    loading: !query.data && !error,
    error,
    reload,
  };
}

function toRecord(votes: db.Vote[]): DelegateRecord {
  const visible = votes.filter((v) => !HIDDEN_PROPOSAL_IDS.includes(v.proposal_id));
  return {
    forVotes: visible.filter((v) => v.support === 1).length,
    againstVotes: visible.filter((v) => v.support === 0).length,
    abstainVotes: visible.filter((v) => v.support === 2).length,
    voted: new Set(visible.map((v) => v.proposal_id)).size,
  };
}

/**
 * Voting record (For/Against/Abstain counts) for each address in
 * `addresses`, keyed by normalizeAddress(). With the API's /votes endpoint
 * every record comes from one cached request shared with the proposal list.
 */
export function useDelegateRecords(addresses: string[]) {
  const key = useMemo(() => [...new Set(addresses.map(normalizeAddress))].sort(), [addresses]);
  const query = useQuery(
    {
      queryKey: ["delegate-records", key],
      queryFn: async () => {
        const byVoter = await fetchVotesByVoters(key);
        const out = new Map<string, DelegateRecord>();
        byVoter.forEach((votes, addr) => votes && out.set(addr, toRecord(votes)));
        return out;
      },
      enabled: key.length > 0,
      staleTime: STALE.votes,
      placeholderData: (prev) => prev,
    },
    queryClient,
  );
  return query.data ?? EMPTY;
}

const EMPTY = new Map<string, DelegateRecord>();
