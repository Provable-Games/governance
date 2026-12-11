import { cn } from "@/lib/utils";
import { formatDateTime, formatRelative } from "@/lib/format";
import type { ProposalSummary } from "@/lib/proposals";
import { ExplorerLink } from "./AddressChip";

type StepState = "done" | "current" | "upcoming" | "failed" | "blocked";

interface Step {
  label: string;
  at?: Date;
  state: StepState;
  note?: string;
  tx?: string;
}

function buildSteps(p: ProposalSummary, now: number): Step[] {
  const opens = new Date(p.voteStart * 1000);
  const closes = new Date(p.voteEnd * 1000);
  const k = p.status.kind;
  const nowS = now / 1000;
  const steps: Step[] = [
    {
      label: "Voting opens",
      at: opens,
      state: nowS >= p.voteStart ? "done" : "current",
    },
    {
      label: k === "active" ? "Voting closes" : "Voting closed",
      at: closes,
      state: k === "active" ? "current" : nowS > p.voteEnd ? "done" : "upcoming",
    },
  ];

  if (k === "defeated" || k === "canceled" || k === "expired") {
    steps.push({
      label: p.status.label,
      state: "failed",
      note: p.status.reason,
    });
    return steps;
  }

  // Passed, but the calls can't run (e.g. invalid calldata): end here.
  if ((k === "succeeded" || k === "queued") && p.invalidCalldata) {
    steps.push({ label: "Can't be executed", state: "blocked", note: "Execution would revert. The vote stands as a record." });
    return steps;
  }

  const eta = p.chain?.eta ? new Date(p.chain.eta * 1000) : undefined;
  // No `at`: the API doesn't return when it was queued, and the ETA is the
  // timelock's end, not the queue time. The ETA stays in the note.
  steps.push({
    label: "Queued",
    note: eta ? `Executable ${formatRelative(eta, now)}` : undefined,
    state:
      k === "queued" ? (!eta || eta.getTime() > now ? "current" : "done") : k === "executed" ? "done" : k === "succeeded" ? "current" : "upcoming",
  });
  steps.push({
    label: "Executed",
    at: p.executedAt,
    tx: p.executedTx,
    state: k === "executed" ? "done" : k === "queued" && eta && eta.getTime() <= now ? "current" : "upcoming",
  });
  return steps;
}

const DOT: Record<StepState, string> = {
  done: "bg-for border-for",
  current: "bg-surface border-gold ring-4 ring-gold/15",
  upcoming: "bg-surface border-line-strong",
  failed: "bg-against border-against",
  blocked: "bg-warn border-warn",
};

/** Lifecycle of a proposal: voting, outcome, queue, execution. */
export function Timeline({ proposal, now }: { proposal: ProposalSummary; now: number }) {
  const steps = buildSteps(proposal, now);
  return (
    <ol className="relative">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute left-[7px] top-5 h-[calc(100%-12px)] w-px",
                s.state === "done" ? "bg-for/50" : "bg-line-strong",
              )}
            />
          )}
          <span
            aria-hidden="true"
            className={cn("relative z-[1] mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2", DOT[s.state])}
          />
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-body-sm font-semibold",
                s.state === "upcoming"
                  ? "text-fg-3"
                  : s.state === "failed"
                    ? "text-against"
                    : s.state === "blocked"
                      ? "text-warn"
                      : "text-fg",
              )}
            >
              {s.label}
              <span className="sr-only">
                {s.state === "done" ? " (done)" : s.state === "current" ? " (current)" : s.state === "failed" || s.state === "blocked" ? "" : " (not yet)"}
              </span>
            </p>
            {s.at && (
              <p className="num text-caption text-fg-2">
                <time dateTime={s.at.toISOString()}>{formatDateTime(s.at)}</time>
              </p>
            )}
            {s.note && <p className="text-caption text-fg-3">{s.note}</p>}
          </div>
          {s.tx && <ExplorerLink tx={s.tx} label="View execution transaction (opens in a new tab)" />}
        </li>
      ))}
    </ol>
  );
}
