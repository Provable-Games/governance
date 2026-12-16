import { Link } from "react-router-dom";
import { ChevronRight, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveName } from "@/lib/names";
import { shortHex } from "@/lib/format";
import { proposalTimeText, type ProposalSummary } from "@/lib/proposals";
import { Avatar } from "./AddressChip";
import { InvalidCalldataChip, StatusBadge } from "./StatusBadge";
import { VoteBar, VoteSummaryText } from "./VoteBar";
import { Skeleton } from "./States";

function Proposer({
  address,
  usernames,
}: {
  address: string;
  usernames?: Map<string, string>;
}) {
  const { name, profile } = resolveName(address, usernames);
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Avatar address={address} src={profile?.avatar} size={18} />
      <span className={cn("truncate", name ? "text-fg-2" : "font-mono text-fg-3")}>
        {name ?? shortHex(address)}
      </span>
    </span>
  );
}

/**
 * Dense list row. The whole row is one link; nested controls are avoided so
 * it stays a single tab stop.
 */
export function ProposalRow({
  proposal: p,
  usernames,
  now,
}: {
  proposal: ProposalSummary;
  usernames?: Map<string, string>;
  now: number;
}) {
  return (
    <li>
      <Link
        to={`/proposal/${p.id}`}
        className="group grid gap-3 rounded-md px-3 py-4 transition-colors duration-fast hover:bg-raised sm:px-4 md:grid-cols-[minmax(0,1fr)_240px_20px] md:items-center md:gap-6"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={p.status} />
            {p.invalidCalldata && <InvalidCalldataChip />}
          </div>
          <h3 className="mt-2 line-clamp-2 text-h3 text-fg group-hover:text-gold">{p.title}</h3>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-caption text-fg-3">
            <span>by</span>
            <Proposer address={p.proposer} usernames={usernames} />
            <span aria-hidden="true">·</span>
            <span>{proposalTimeText(p, now)}</span>
          </p>
        </div>
        <div className="min-w-0 space-y-2">
          <VoteBar totals={p.totals} quorum={p.quorum} pending={p.status.kind === "pending"} />
          <VoteSummaryText totals={p.totals} quorum={p.quorum} className="block" />
        </div>
        <ChevronRight
          className="hidden h-5 w-5 text-fg-3 transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-fg md:block"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

/** Larger card for proposals that are open for voting right now. */
export function LiveProposalCard({
  proposal: p,
  usernames,
  now,
}: {
  proposal: ProposalSummary;
  usernames?: Map<string, string>;
  now: number;
}) {
  return (
    <Link
      to={`/proposal/${p.id}`}
      className="group block rounded-lg border border-gold/45 bg-surface p-4 transition-colors duration-fast hover:border-gold sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={p.status} size="md" />
        <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-gold">
          <Clock className="h-4 w-4" aria-hidden="true" />
          {proposalTimeText(p, now)}
        </span>
      </div>
      <h3 className="mt-3 text-h2 text-fg">{p.title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-caption text-fg-3">
        by <Proposer address={p.proposer} usernames={usernames} />
      </p>
      <VoteBar totals={p.totals} quorum={p.quorum} pending={p.status.kind === "pending"} variant="full" className="mt-5" />
      <span className="mt-5 inline-flex h-11 items-center gap-2 rounded-md bg-gold px-4 text-body-sm font-semibold text-on-accent transition-colors group-hover:bg-gold-muted">
        {p.status.kind === "active" ? "Review and vote" : "View proposal"}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </Link>
  );
}

export function ProposalRowSkeleton() {
  return (
    <li className="grid grid-cols-1 gap-3 px-3 py-4 sm:px-4 md:grid-cols-[minmax(0,1fr)_240px_20px] md:items-center md:gap-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-2 w-full rounded-full" />
        <Skeleton className="h-4 w-40" />
      </div>
    </li>
  );
}
