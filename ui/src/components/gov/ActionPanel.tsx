import { forwardRef, useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CircleSlash,
  Hourglass,
  Loader2,
  ThumbsDown,
  ThumbsUp,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateTime, formatDuration, formatVotes } from "@/lib/format";
import { SUPPORT_LABEL, Support, type ProposalSummary } from "@/lib/proposals";
import { UNEXECUTABLE_PROPOSALS } from "@/lib/constants";
import { explorerTx } from "@/lib/explorer";
import { ExplorerLink } from "./AddressChip";
import { Skeleton } from "./States";

export interface VoterState {
  hasVoted: boolean;
  votingPower: bigint;
  /** The choice recorded by the indexer, when known. */
  choice?: Support;
}

export interface ActionPanelProps {
  proposal: ProposalSummary;
  now: number;
  isConnected: boolean;
  /** Connected address; vote review and confirmation reset when it changes. */
  account?: string;
  onConnect: () => void;
  voter: VoterState | null;
  voterLoading: boolean;
  voterError?: boolean;
  /** Sends the vote; resolves with the transaction hash. */
  onVote: (support: Support) => Promise<string | undefined>;
  onQueue: () => Promise<string | undefined>;
  onExecute: () => Promise<string | undefined>;
}

const CHOICES = [
  { value: Support.For, label: "For", Icon: ThumbsUp, tone: "for" },
  { value: Support.Against, label: "Against", Icon: ThumbsDown, tone: "against" },
  { value: Support.Abstain, label: "Abstain", Icon: CircleSlash, tone: "abstain" },
] as const;

const TONE = {
  for: { ring: "border-for bg-for/[0.12]", text: "text-for", button: "for" },
  against: { ring: "border-against bg-against/[0.12]", text: "text-against", button: "against" },
  abstain: { ring: "border-abstain bg-abstain/[0.12]", text: "text-abstain", button: "abstain" },
} as const;

type VoteStep =
  | { step: "choose" }
  | { step: "review"; choice: Support }
  | { step: "signing"; choice: Support }
  | { step: "done"; choice: Support; tx?: string }
  | { step: "error"; choice: Support; message: string };

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-h2 text-fg">{children}</h2>;
}

function Note({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "warn" }) {
  return (
    <p
      className={cn(
        "flex gap-2 rounded-md p-3 text-body-sm",
        tone === "warn" ? "border border-warn/40 bg-warn/[0.08] text-fg" : "bg-bg/60 text-fg-2",
      )}
    >
      {tone === "warn" && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />}
      <span>{children}</span>
    </p>
  );
}

function errorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/reject|denied|cancel|abort/i.test(msg)) return "You cancelled the request in your wallet.";
  return msg.length > 180 ? `${msg.slice(0, 180)}…` : msg;
}

function VoteFlow(props: ActionPanelProps) {
  const { proposal, now, voter } = props;
  const [state, setState] = useState<VoteStep>({ step: "choose" });
  const [selected, setSelected] = useState<Support | null>(null);
  const groupId = useId();
  const power = voter?.votingPower ?? 0n;
  const snapshotDate = new Date(proposal.voteStart * 1000);
  const endsIn = formatDuration(proposal.voteEnd * 1000 - now);
  const closed = now >= proposal.voteEnd * 1000;

  if (state.step === "done" || voter?.hasVoted) {
    const choice = state.step === "done" ? state.choice : voter?.choice;
    const tx = state.step === "done" ? state.tx : undefined;
    return (
      <div className="space-y-3">
        <Heading>Your vote</Heading>
        <div className="flex items-start gap-3 rounded-md border border-for/40 bg-for/[0.08] p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-for" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold text-fg">
              {state.step === "done" ? "Vote submitted" : "You've voted"}
              {choice !== undefined && (
                <>
                  {": "}
                  <span className={TONE[CHOICES.find((c) => c.value === choice)!.tone].text}>
                    {SUPPORT_LABEL[choice]}
                  </span>
                </>
              )}
            </p>
            <p className="num text-body-sm text-fg-2">with {formatVotes(power)} votes. Votes are final.</p>
            {state.step === "done" && (
              <p className="mt-1 text-caption text-fg-3">
                The totals update once the indexer records the transaction.
              </p>
            )}
          </div>
          {tx && <ExplorerLink tx={tx} label="View vote transaction (opens in a new tab)" />}
        </div>
      </div>
    );
  }

  // The deadline passed while the page was open; the governor state reloads
  // shortly, and until then signing would only revert.
  if (closed && state.step !== "signing") {
    return (
      <div className="space-y-3" role="status">
        <Heading>Voting has closed</Heading>
        <p className="text-body-sm text-fg-2">
          The deadline passed (<span className="num">{formatDateTime(new Date(proposal.voteEnd * 1000))}</span>).
          Updating the result from Starknet…
        </p>
      </div>
    );
  }

  if (!props.isConnected) {
    return (
      <div className="space-y-4">
        <Heading>Cast your vote</Heading>
        <p className="text-body-sm text-fg-2">
          Voting closes in <span className="num font-semibold text-fg">{endsIn}</span>. Connect the
          wallet that held or was delegated SURVIVOR on{" "}
          <span className="num">{formatDateTime(snapshotDate)}</span>.
        </p>
        <Button className="w-full" size="lg" onClick={props.onConnect}>
          <Wallet /> Connect wallet to vote
        </Button>
      </div>
    );
  }

  if (props.voterLoading || (!voter && !props.voterError)) {
    return (
      <div className="space-y-4" role="status" aria-busy="true">
        <Heading>Cast your vote</Heading>
        <span className="sr-only">Checking your voting power</span>
        <Skeleton className="h-5 w-2/3" />
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      </div>
    );
  }

  if (props.voterError) {
    return (
      <div className="space-y-3">
        <Heading>Cast your vote</Heading>
        <Note tone="warn">
          Couldn't read your voting power from Starknet. Reload the page to try again.
        </Note>
      </div>
    );
  }

  if (power === 0n) {
    return (
      <div className="space-y-3">
        <Heading>Cast your vote</Heading>
        <Note>
          This wallet had no voting power when voting opened (
          <span className="num">{formatDateTime(snapshotDate)}</span>). Voting power counts tokens
          delegated before a proposal's snapshot, including to yourself.
        </Note>
        <Button variant="secondary" asChild className="w-full">
          <Link to="/delegates">Set up delegation for future votes</Link>
        </Button>
      </div>
    );
  }

  const choiceMeta = (c: Support) => CHOICES.find((x) => x.value === c)!;

  if (state.step === "review" || state.step === "signing" || state.step === "error") {
    const meta = choiceMeta(state.choice);
    const signing = state.step === "signing";
    return (
      <div className="space-y-4">
        <Heading>Review your vote</Heading>
        <div className={cn("rounded-md border-2 p-4", TONE[meta.tone].ring)}>
          <p className="text-body text-fg">
            You're voting{" "}
            <strong className={cn("font-semibold", TONE[meta.tone].text)}>{meta.label}</strong> with{" "}
            <strong className="num font-semibold">{formatVotes(power)}</strong> votes on
          </p>
          <p className="mt-1 text-body font-semibold text-fg">{proposal.title}</p>
        </div>
        <Note>Votes are final. You can't change or withdraw this vote after signing.</Note>
        {state.step === "error" && (
          <p role="alert" className="rounded-md border border-against/40 bg-against/[0.08] p-3 text-body-sm text-fg">
            {state.message}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button
            variant="ghost"
            className="sm:flex-1"
            disabled={signing}
            onClick={() => setState({ step: "choose" })}
          >
            <ArrowLeft /> Back
          </Button>
          <Button
            variant={TONE[meta.tone].button}
            size="lg"
            className="sm:flex-[2]"
            disabled={signing}
            onClick={async () => {
              setState({ step: "signing", choice: state.choice });
              try {
                const tx = await props.onVote(state.choice);
                setState({ step: "done", choice: state.choice, tx });
              } catch (err) {
                setState({ step: "error", choice: state.choice, message: errorMessage(err) });
              }
            }}
          >
            {signing ? (
              <>
                <Loader2 className="animate-spin" /> Confirm in your wallet…
              </>
            ) : (
              <>Sign vote: {meta.label}</>
            )}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Heading>Cast your vote</Heading>
      <p className="text-body-sm text-fg-2">
        Your voting power: <span className="num text-body font-semibold text-gold">{formatVotes(power)}</span>
        <span className="block text-caption text-fg-3">
          At the snapshot, <span className="num">{formatDateTime(snapshotDate)}</span> · closes in{" "}
          <span className="num">{endsIn}</span>
        </span>
      </p>
      <div role="radiogroup" aria-labelledby={`${groupId}-label`} className="grid grid-cols-3 gap-2">
        <span id={`${groupId}-label`} className="sr-only">
          Choose your vote
        </span>
        {CHOICES.map(({ value, label, Icon, tone }, i) => {
          const isSel = selected === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isSel}
              tabIndex={isSel || (selected === null && i === 0) ? 0 : -1}
              onClick={() => setSelected(value)}
              onKeyDown={(e) => {
                const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                if (!dir) return;
                e.preventDefault();
                const next = CHOICES[(i + dir + CHOICES.length) % CHOICES.length];
                setSelected(next.value);
                (e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=radio]")[
                  (i + dir + CHOICES.length) % CHOICES.length
                ])?.focus();
              }}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border-2 px-2 py-3 text-body-sm font-semibold transition-colors duration-fast",
                isSel ? TONE[tone].ring : "border-line-strong bg-surface hover:bg-raised",
                isSel ? TONE[tone].text : "text-fg",
              )}
            >
              <Icon className={cn("h-5 w-5", isSel ? TONE[tone].text : "text-fg-2")} aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
      <Button
        className="w-full"
        size="lg"
        disabled={selected === null}
        onClick={() => selected !== null && setState({ step: "review", choice: selected })}
      >
        {selected === null ? "Choose an option" : "Review vote"}
      </Button>
    </div>
  );
}

function TxAction({
  title,
  description,
  label,
  busyLabel,
  disabledReason,
  onRun,
}: {
  title: string;
  description: React.ReactNode;
  label: string;
  busyLabel: string;
  disabledReason?: string;
  onRun: () => Promise<string | undefined>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tx, setTx] = useState<string | undefined>();
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-3">
      <Heading>{title}</Heading>
      <p className="text-body-sm text-fg-2">{description}</p>
      {done ? (
        <div className="flex items-center gap-3 rounded-md border border-for/40 bg-for/[0.08] p-3 text-body-sm text-fg">
          <CheckCircle2 className="h-5 w-5 text-for" aria-hidden="true" />
          <span className="flex-1">Transaction submitted. The page refreshes when it's indexed.</span>
          {tx && <ExplorerLink tx={tx} />}
        </div>
      ) : (
        <>
          <Button
            className="w-full"
            size="lg"
            disabled={busy || !!disabledReason}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const hash = await onRun();
                setTx(hash);
                setDone(true);
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? (
              <>
                <Loader2 className="animate-spin" /> {busyLabel}
              </>
            ) : (
              label
            )}
          </Button>
          {disabledReason && <p className="text-caption text-fg-3">{disabledReason}</p>}
          {error && (
            <p role="alert" className="rounded-md border border-against/40 bg-against/[0.08] p-3 text-body-sm text-fg">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * What the visitor can do with this proposal right now: vote, queue,
 * execute, or nothing (with the reason). Rendered in the detail page rail.
 */
export const ActionPanel = forwardRef<HTMLDivElement, ActionPanelProps>(function ActionPanel(
  props,
  ref,
) {
  const { proposal: p, now } = props;
  const k = p.status.kind;

  let body: React.ReactNode;
  if (k === "active") {
    // Keyed so a wallet switch or another proposal starts a fresh review.
    body = <VoteFlow key={`${p.id}|${props.account ?? ""}`} {...props} />;
  } else if (k === "pending") {
    body =
      now >= p.voteStart * 1000 ? (
        <div className="space-y-2" role="status">
          <Heading>Voting is opening</Heading>
          <p className="text-body-sm text-fg-2">Voting opened just now. Updating from Starknet…</p>
        </div>
      ) : (
        <div className="space-y-2">
          <Heading>Voting hasn't opened</Heading>
          <p className="text-body-sm text-fg-2">
            Voting opens in <span className="num font-semibold text-fg">{formatDuration(p.voteStart * 1000 - now)}</span>{" "}
            (<span className="num">{formatDateTime(new Date(p.voteStart * 1000))}</span>). Voting power is counted at that moment, so delegate before then.
          </p>
        </div>
      );
  } else if ((k === "succeeded" || k === "queued") && p.invalidCalldata) {
    body = (
      <div className="space-y-3">
        <Heading>Can't be executed</Heading>
        <Note tone="warn">
          This proposal passed, but its actions can't run as written. {UNEXECUTABLE_PROPOSALS[p.id]}{" "}
          Queueing alone would succeed on-chain, but this site doesn't offer queue or execute for
          it. The vote stands as a record.
        </Note>
      </div>
    );
  } else if (k === "succeeded") {
    body = props.isConnected ? (
      <TxAction
        key={`${p.id}|queue`}
        title="Queue for execution"
        description="This proposal passed. Anyone can queue it; after the timelock delay it can be executed."
        label="Queue proposal"
        busyLabel="Confirm in your wallet…"
        onRun={props.onQueue}
      />
    ) : (
      <div className="space-y-3">
        <Heading>Ready to queue</Heading>
        <p className="text-body-sm text-fg-2">This proposal passed. Anyone can queue it for execution.</p>
        <Button variant="secondary" className="w-full" onClick={props.onConnect}>
          <Wallet /> Connect to queue
        </Button>
      </div>
    );
  } else if (k === "queued") {
    // A queued proposal always has an ETA; if it couldn't be read, don't
    // assume the timelock has passed.
    const eta = p.chain?.eta ? p.chain.eta * 1000 : null;
    const waiting = eta !== null && eta > now;
    body = props.isConnected ? (
      <TxAction
        key={`${p.id}|execute`}
        title="Execute"
        description={
          eta === null ? (
            "Queued. Couldn't read when the timelock ends from Starknet."
          ) : waiting ? (
            <>
              Queued. Executable in <span className="num font-semibold text-fg">{formatDuration(eta - now)}</span>{" "}
              (<span className="num">{formatDateTime(new Date(eta))}</span>).
            </>
          ) : (
            "The timelock has passed. Anyone can execute this proposal."
          )
        }
        label="Execute proposal"
        busyLabel="Confirm in your wallet…"
        disabledReason={
          eta === null
            ? "Reload the page to check the timelock again."
            : waiting
              ? "Waiting for the timelock to pass."
              : undefined
        }
        onRun={props.onExecute}
      />
    ) : (
      <div className="space-y-3">
        <Heading>
          <Hourglass className="mr-2 inline h-5 w-5 text-info" aria-hidden="true" />
          Queued
        </Heading>
        <p className="text-body-sm text-fg-2">
          {eta === null
            ? "Couldn't read when the timelock ends. Reload to check again."
            : waiting
              ? `Executable in ${formatDuration(eta - now)}.`
              : "Ready to execute. Anyone can execute it."}
        </p>
        <Button variant="secondary" className="w-full" onClick={props.onConnect}>
          <Wallet /> Connect to execute
        </Button>
      </div>
    );
  } else if (k === "executed") {
    body = (
      <div className="space-y-2">
        <Heading>Executed</Heading>
        <p className="text-body-sm text-fg-2">
          {p.executedAt
            ? `The proposal's actions ran on-chain on ${formatDateTime(p.executedAt)}.`
            : "The proposal's actions ran on-chain."}
        </p>
        {p.executedTx && (
          <a
            href={explorerTx(p.executedTx)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex text-body-sm font-semibold text-gold underline-offset-4 hover:underline"
          >
            View execution transaction
          </a>
        )}
      </div>
    );
  } else if (k === "defeated") {
    body = (
      <div className="space-y-2">
        <Heading>Defeated</Heading>
        <p className="text-body-sm text-fg-2">
          {p.status.reason === "Quorum not reached"
            ? "Not enough For and Abstain votes were cast to reach quorum, so nothing will be executed."
            : p.status.reason === "Vote rejected" && p.totals.againstVotes > p.totals.forVotes
              ? "More votes were cast against than for, so nothing will be executed."
              : p.status.reason === "Vote rejected" && p.totals.againstVotes === p.totals.forVotes
                ? "The vote was tied, so it didn't pass and nothing will be executed."
                : "The vote didn't pass, so nothing will be executed."}
        </p>
      </div>
    );
  } else {
    body = (
      <div className="space-y-2">
        <Heading>{p.status.label}</Heading>
        <p className="text-body-sm text-fg-2">No actions are available for this proposal.</p>
      </div>
    );
  }

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label="Actions"
      className={cn(
        "rounded-lg border bg-surface p-4 outline-none sm:p-6",
        k === "active" ? "border-gold/45" : "border-line",
      )}
    >
      {body}
    </section>
  );
});
