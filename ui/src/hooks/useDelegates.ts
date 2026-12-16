import { useCallback, useEffect, useRef, useState } from "react";
import * as db from "@/lib/db";
import { HIDDEN_PROPOSAL_IDS } from "@/lib/constants";
import { bigintToHex } from "@/lib/utils";
import { normalizeAddress } from "@/lib/format";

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

/**
 * Every delegate with at least one vote, plus the total delegated supply.
 * Refreshes quietly every 30 s so the board follows new delegations.
 */
export function useDelegateBoard() {
  const [delegates, setDelegates] = useState<DelegateRow[] | null>(null);
  const [totalDelegated, setTotalDelegated] = useState<bigint | null>(null);
  const [proposalCount, setProposalCount] = useState<number | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async (quiet: boolean) => {
      if (!quiet) setError(null);
      try {
        const [all, total, proposals] = await Promise.all([
          db.getAllDelegates(),
          db.getTotalDelegatedVotes(),
          db.getProposals(),
        ]);
        if (cancelled) return;
        setDelegates(
          all.map((d, i) => ({
            address: d.delegate_hex || bigintToHex(d.delegate),
            votes: BigInt(d.votes),
            rank: i + 1,
          })),
        );
        setTotalDelegated(BigInt(total));
        setProposalCount(proposals.filter((p) => !HIDDEN_PROPOSAL_IDS.includes(p.proposal_id)).length);
      } catch (err) {
        if (!cancelled && !quiet) setError(err instanceof Error ? err : new Error(String(err)));
      }
    };
    load(false);
    const t = setInterval(() => load(true), 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);
  return {
    delegates,
    totalDelegated,
    proposalCount,
    loading: delegates === null && !error,
    error,
    reload,
  };
}

const RECORDS_DEBOUNCE_MS = 250;

/**
 * Voting record (For/Against/Abstain counts) for each address in `addresses`.
 * Waits for the address list to settle (search typing) and fetches each
 * address once per visit, so typing a query doesn't send a request per
 * delegate per keystroke.
 */
export function useDelegateRecords(addresses: string[]) {
  const [records, setRecords] = useState<Map<string, DelegateRecord>>(new Map());
  // Addresses fetched or in flight; a failed fetch is removed to allow a retry.
  const requested = useRef(new Set<string>());
  const key = addresses.join(",");

  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => {
      const list = key.split(",").filter((addr) => !requested.current.has(normalizeAddress(addr)));
      if (list.length === 0) return;
      list.forEach((addr) => requested.current.add(normalizeAddress(addr)));
      Promise.all(
        list.map(async (addr) => {
          try {
            const votes = (await db.getVotesByVoter(addr)).filter(
              (v) => !HIDDEN_PROPOSAL_IDS.includes(v.proposal_id),
            );
            const rec: DelegateRecord = {
              forVotes: votes.filter((v) => v.support === 1).length,
              againstVotes: votes.filter((v) => v.support === 0).length,
              abstainVotes: votes.filter((v) => v.support === 2).length,
              voted: new Set(votes.map((v) => v.proposal_id)).size,
            };
            return [normalizeAddress(addr), rec] as const;
          } catch {
            requested.current.delete(normalizeAddress(addr));
            return null;
          }
        }),
      ).then((entries) => {
        // Stored even if the page moved on: the map is a cache by address.
        setRecords((prev) => {
          const next = new Map(prev);
          entries.forEach((e) => e && next.set(e[0], e[1]));
          return next;
        });
      });
    }, RECORDS_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [key]);

  return records;
}
