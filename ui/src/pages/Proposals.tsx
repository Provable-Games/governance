import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/gov/Panel";
import { SegmentedControl, StatTile } from "@/components/gov/Bits";
import { EmptyState, ErrorState, LoadingRegion } from "@/components/gov/States";
import {
  LiveProposalCard,
  ProposalRow,
  ProposalRowSkeleton,
} from "@/components/gov/ProposalRow";
import { useGovernanceParams, useProposalList } from "@/hooks/useProposals";
import { useUsernames } from "@/hooks/useUsernames";
import { useNow } from "@/hooks/useNow";
import {
  isDefeatedStatus,
  isLiveStatus,
  isPassedStatus,
  type ProposalSummary,
} from "@/lib/proposals";
import { formatDate, formatPercent, formatVotesCompact } from "@/lib/format";

type Filter = "all" | "live" | "passed" | "defeated";

const FILTERS: Record<Filter, (p: ProposalSummary) => boolean> = {
  all: () => true,
  live: (p) => isLiveStatus(p.status.kind),
  passed: (p) => isPassedStatus(p.status.kind),
  defeated: (p) => isDefeatedStatus(p.status.kind),
};

export function Proposals() {
  const { proposals, loading, error, chainUnavailable, reload } = useProposalList();
  const params = useGovernanceParams();
  const now = useNow(30_000);
  const [filter, setFilter] = useState<Filter>("all");

  const proposerAddresses = useMemo(() => (proposals ?? []).map((p) => p.proposer), [proposals]);
  const usernames = useUsernames(proposerAddresses);

  const list = proposals ?? [];
  const live = list.filter((p) => isLiveStatus(p.status.kind));
  const counts = {
    all: list.length,
    live: live.length,
    // Pending proposals are live but not yet votable (cast_vote would revert).
    open: list.filter((p) => p.status.kind === "active").length,
    passed: list.filter(FILTERS.passed).length,
    defeated: list.filter(FILTERS.defeated).length,
  };
  const executedCount = list.filter((p) => p.status.kind === "executed").length;
  const quorum = list.find((p) => p.quorum !== null)?.quorum ?? null;
  const shown = list.filter(FILTERS[filter]);
  const lastEnded = list.find((p) => !isLiveStatus(p.status.kind));

  const header = (
    <PageHeader
      title="Proposals"
      description="Vote on how the Survivor DAO spends its treasury and runs the game."
      actions={
        <Button asChild variant="secondary">
          <Link to="/create">
            <Plus /> New proposal
          </Link>
        </Button>
      }
    />
  );

  if (error) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title="Couldn't load proposals"
          description="The governance indexer didn't respond. Your votes and delegations on Starknet are unaffected."
          error={error}
          onRetry={reload}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {header}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Open for voting"
          value={counts.open}
          tone={counts.open > 0 ? "for" : "default"}
          sub={counts.open > 0 ? "Vote below" : "No live votes"}
          loading={loading}
        />
        <StatTile label="Passed" value={counts.passed} sub={`of ${counts.all} proposals`} loading={loading} />
        <StatTile
          label="Executed"
          value={executedCount}
          sub="Actions carried out on-chain"
          loading={loading}
        />
        <StatTile
          label="Quorum"
          value={quorum !== null ? formatVotesCompact(quorum) : "—"}
          tone="gold"
          sub={
            params?.quorumFraction
              ? `${formatPercent(params.quorumFraction)} of supply · For + Abstain`
              : "For + Abstain votes"
          }
          loading={loading}
        />
      </dl>

      {chainUnavailable && !loading && (
        <p role="status" className="rounded-md border border-warn/40 bg-warn/[0.08] p-3 text-body-sm text-fg">
          Couldn't confirm some proposal states on Starknet. Those statuses are estimated from
          voting dates and may be out of date.
        </p>
      )}

      {live.length > 0 && (
        <section aria-labelledby="live-heading">
          <h2 id="live-heading" className="mb-3 text-h2">
            Live votes
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {live.map((p) => (
              <LiveProposalCard key={p.id} proposal={p} usernames={usernames} now={now} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="all-heading">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="all-heading" className="text-h2">
            All proposals
          </h2>
          <SegmentedControl
            label="Filter proposals"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: loading ? undefined : counts.all },
              { value: "live", label: "Live", count: loading ? undefined : counts.live },
              { value: "passed", label: "Passed", count: loading ? undefined : counts.passed },
              { value: "defeated", label: "Defeated", count: loading ? undefined : counts.defeated },
            ]}
          />
        </div>

        <Panel padded={false} className="p-1 sm:p-2">
          {loading ? (
            <LoadingRegion label="Loading proposals">
              <ul className="divide-y divide-line">
                {Array.from({ length: 5 }, (_, i) => (
                  <ProposalRowSkeleton key={i} />
                ))}
              </ul>
            </LoadingRegion>
          ) : shown.length === 0 ? (
            filter === "live" ? (
              <EmptyState
                icon={ScrollText}
                title="No live votes"
                description={
                  lastEnded
                    ? `The last vote ended ${formatDate(new Date(lastEnded.voteEnd * 1000))}.`
                    : undefined
                }
                action={
                  <Button variant="secondary" asChild>
                    <Link to="/create">
                      <Plus /> New proposal
                    </Link>
                  </Button>
                }
              />
            ) : filter === "all" ? (
              <EmptyState
                icon={ScrollText}
                title="No proposals yet"
                description="Anyone holding at least the proposal threshold in voting power can start one."
                action={
                  <Button asChild>
                    <Link to="/create">
                      <Plus /> Create the first proposal
                    </Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ScrollText}
                title={filter === "passed" ? "No passed proposals" : "No defeated proposals"}
              />
            )
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((p) => (
                <ProposalRow key={p.id} proposal={p} usernames={usernames} now={now} />
              ))}
            </ul>
          )}
        </Panel>
      </section>
    </div>
  );
}
