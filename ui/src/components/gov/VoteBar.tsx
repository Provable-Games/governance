import { cn } from "@/lib/utils";
import type { VoteTotals } from "@/lib/proposals";
import { formatPercent, formatVotes, formatVotesCompact } from "@/lib/format";

/**
 * Vote distribution with a quorum marker.
 *
 * Segments are ordered For, Abstain, Against because For + Abstain is what
 * counts toward quorum (GovernorCountingSimple): the filled part left of the
 * gold tick is exactly the quorum progress. The bar is scaled to
 * max(votes cast, quorum), so before quorum the tick sits at the end.
 */
export function VoteBar({
  totals,
  quorum,
  pending = false,
  variant = "compact",
  className,
}: {
  totals: VoteTotals;
  quorum: bigint | null;
  /** Voting hasn't opened: quorum is fixed at the snapshot, so it isn't readable yet. */
  pending?: boolean;
  variant?: "compact" | "full";
  className?: string;
}) {
  const scale = bigMax(totals.total, quorum ?? 0n);
  const pct = (v: bigint) => (scale > 0n ? Number((v * 10000n) / scale) / 100 : 0);
  const forPct = pct(totals.forVotes);
  const abstainPct = pct(totals.abstainVotes);
  const againstPct = pct(totals.againstVotes);
  const quorumPct = quorum && scale > 0n ? pct(quorum) : null;
  const quorumProgress =
    quorum && quorum > 0n ? Number((totals.quorumVotes * 10000n) / quorum) / 10000 : null;
  const share = (v: bigint) =>
    totals.total > 0n ? Number((v * 10000n) / totals.total) / 10000 : 0;

  const summary =
    `For ${formatVotes(totals.forVotes)}, Against ${formatVotes(totals.againstVotes)}, ` +
    `Abstain ${formatVotes(totals.abstainVotes)}.` +
    (quorum
      ? ` Quorum ${formatVotes(quorum)}, ${formatPercent(quorumProgress ?? 0)} reached.`
      : "");

  const bar = (
    <div
      role="img"
      aria-label={summary}
      className={cn(
        "relative w-full rounded-full bg-raised",
        variant === "compact" ? "h-2" : "h-3",
      )}
    >
      <div className="absolute inset-0 flex overflow-hidden rounded-full">
        <div
          className="h-full origin-left animate-bar-grow bg-for"
          style={{ width: `${forPct}%` }}
        />
        <div
          className="h-full origin-left animate-bar-grow bg-abstain"
          style={{ width: `${abstainPct}%` }}
        />
        <div
          className="h-full origin-left animate-bar-grow bg-against"
          style={{ width: `${againstPct}%` }}
        />
      </div>
      {quorumPct !== null && (
        <div
          aria-hidden="true"
          className={cn(
            "absolute top-1/2 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold ring-2 ring-surface",
            variant === "compact" ? "h-4" : "h-5",
          )}
          style={{ left: `min(calc(100% - 1.5px), ${quorumPct}%)` }}
        />
      )}
    </div>
  );

  if (variant === "compact") return <div className={className}>{bar}</div>;

  const reached = quorumProgress !== null && quorumProgress >= 1;
  return (
    <div className={cn("space-y-4", className)}>
      <dl className="grid grid-cols-3 gap-2">
        {(
          [
            ["For", totals.forVotes, "bg-for", "text-for"],
            ["Against", totals.againstVotes, "bg-against", "text-against"],
            ["Abstain", totals.abstainVotes, "bg-abstain", "text-abstain"],
          ] as const
        ).map(([label, value, swatch, text]) => (
          <div key={label} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-caption font-semibold text-fg-2">
              <span className={cn("h-2 w-2 rounded-full", swatch)} aria-hidden="true" />
              {label}
            </dt>
            <dd className={cn("num mt-1 truncate text-num-lg", text)} title={formatVotes(value)}>
              {formatVotesCompact(value)}
            </dd>
            <dd className="num text-caption text-fg-3">{formatPercent(share(value))}</dd>
          </div>
        ))}
      </dl>
      {bar}
      {quorum !== null ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-body-sm">
          <span className="flex items-center gap-1.5 text-fg-2">
            <span className="h-3 w-[3px] rounded-full bg-gold" aria-hidden="true" />
            Quorum{" "}
            <span className="num text-fg">
              {formatVotesCompact(totals.quorumVotes)} / {formatVotesCompact(quorum)}
            </span>
          </span>
          <span className={cn("num font-semibold", reached ? "text-for" : "text-fg-2")}>
            {reached ? "Reached" : `${formatPercent(quorumProgress ?? 0)} of quorum`}
          </span>
          <span className="w-full text-caption text-fg-3">For and Abstain votes count toward quorum.</span>
        </div>
      ) : (
        <p className="text-caption text-fg-3">
          {pending
            ? "Quorum is set when voting opens."
            : "Quorum unavailable (couldn't read the governor)."}
        </p>
      )}
    </div>
  );
}

function bigMax(a: bigint, b: bigint) {
  return a > b ? a : b;
}

/** One-line result for list rows: "For 100% · 20% of quorum". */
export function VoteSummaryText({
  totals,
  quorum,
  className,
}: {
  totals: VoteTotals;
  quorum: bigint | null;
  className?: string;
}) {
  if (totals.total === 0n)
    return <span className={cn("text-caption text-fg-3", className)}>No votes yet</span>;
  const forShare = Number((totals.forVotes * 10000n) / totals.total) / 10000;
  const progress =
    quorum && quorum > 0n ? Number((totals.quorumVotes * 10000n) / quorum) / 10000 : null;
  return (
    <span className={cn("num text-caption text-fg-2", className)}>
      <span className="text-fg">{formatVotesCompact(totals.total)}</span> votes · For{" "}
      {formatPercent(forShare)}
      {progress !== null && (
        <>
          {" · "}
          {progress >= 1 ? (
            <span className="text-for">quorum reached</span>
          ) : (
            `${formatPercent(progress)} of quorum`
          )}
        </>
      )}
    </span>
  );
}
