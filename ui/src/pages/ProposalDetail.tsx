import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAccount } from "@starknet-react/core";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader } from "@/components/gov/Panel";
import { AddressChip, CopyButton } from "@/components/gov/AddressChip";
import { InvalidCalldataChip, StatusBadge } from "@/components/gov/StatusBadge";
import { VoteBar } from "@/components/gov/VoteBar";
import { Timeline } from "@/components/gov/Timeline";
import { CallCard } from "@/components/gov/CallCard";
import { VotesTable } from "@/components/gov/VotesTable";
import { ActionPanel } from "@/components/gov/ActionPanel";
import { ErrorState, LoadingRegion, Skeleton } from "@/components/gov/States";
import { NotFound } from "@/pages/NotFound";
import { useProposalDetail, useVoterData } from "@/hooks/useProposals";
import { useUsernames } from "@/hooks/useUsernames";
import { useNow } from "@/hooks/useNow";
import { useGovernor } from "@/hooks/useGovernor";
import { useConfetti } from "@/hooks/useConfetti";
import { useToast } from "@/hooks/use-toast";
import { useWalletModal } from "@/hooks/useWalletModal";
import { describeCall, groupCalls } from "@/lib/calls";
import { descriptionHash, toGovernorCalls } from "@/lib/execution";
import { formatDateTime, formatDuration, formatVotes, sameAddress, shortHex } from "@/lib/format";
import { SUPPORT_LABEL, type Support } from "@/lib/proposals";
import { readProposalState, type ChainState } from "@/lib/governor";
import { AppError } from "@/lib/tx";
import { UNEXECUTABLE_PROPOSALS } from "@/lib/constants";
import type { ProposalDetailData } from "@/hooks/useProposals";
import { bigintToHex, cn } from "@/lib/utils";

/**
 * Delays between reloads after a confirmed transaction, until the indexer
 * shows its effect. The API caches votes for up to 60 s, so a single reload
 * a few seconds later can come back unchanged.
 */
const REFRESH_DELAYS_MS = [4_000, 8_000, 15_000, 30_000, 45_000, 60_000, 90_000];

type Awaiting = { id: string; what: "vote" | "queue" | "execute"; voter?: string; tries: number };

function isSettled(a: Awaiting, data: ProposalDetailData): boolean {
  if (a.what === "vote") {
    return data.votes.some((v) => sameAddress(v.voter_hex || bigintToHex(v.voter), a.voter));
  }
  if (a.what === "queue") return data.chain.state === "Queued" || data.chain.state === "Executed";
  return !!data.executed;
}

function DetailSkeleton() {
  return (
    <LoadingRegion label="Loading proposal" className="space-y-6">
      <Skeleton className="h-4 w-40" />
      <div className="space-y-3">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-5 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6 lg:col-start-1 lg:row-start-1">
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
        </div>
        <div className="space-y-6 lg:col-start-2 lg:row-start-1">
          <Skeleton className="h-56" />
          <Skeleton className="h-48" />
        </div>
      </div>
    </LoadingRegion>
  );
}

function Description({ body }: { body: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = body.length > 900;
  if (!body) return <p className="text-body-sm text-fg-3">No description beyond the title.</p>;
  return (
    <div>
      <div
        id="proposal-description"
        className={cn(
          "prose-gov relative max-w-reading",
          long && !expanded && "max-h-[480px] overflow-hidden",
        )}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
        {long && !expanded && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface to-transparent"
          />
        )}
      </div>
      {long && (
        <Button
          variant="secondary"
          className="mt-4"
          aria-expanded={expanded}
          aria-controls="proposal-description"
          onClick={() => setExpanded((e) => !e)}
        >
          <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
          {expanded ? "Show less" : "Read full proposal"}
        </Button>
      )}
    </div>
  );
}

export function ProposalDetail() {
  const { id } = useParams();
  const { address, isConnected } = useAccount();
  const { openWalletModal } = useWalletModal();
  const { castVote, queueProposal, executeProposal } = useGovernor();
  const { fireConfetti } = useConfetti();
  const { toast } = useToast();
  const now = useNow(30_000);
  const { data, loading, error, notFound, reload } = useProposalDetail(id);
  const [voterKey, setVoterKey] = useState(0);
  const actionRef = useRef<HTMLDivElement>(null);
  const [actionVisible, setActionVisible] = useState(true);
  const [awaiting, setAwaiting] = useState<Awaiting | null>(null);

  // After a confirmed transaction, keep reloading with backoff until the
  // indexed data shows it (or we run out of attempts). Leaving the proposal
  // drops the pending refresh.
  const settled = !!awaiting && !!data && awaiting.id === id && isSettled(awaiting, data);
  useEffect(() => {
    if (!awaiting) return;
    if (awaiting.id !== id || settled || awaiting.tries >= REFRESH_DELAYS_MS.length) {
      setAwaiting(null);
      return;
    }
    const t = setTimeout(() => {
      reload();
      setAwaiting((a) => a && { ...a, tries: a.tries + 1 });
    }, REFRESH_DELAYS_MS[awaiting.tries]);
    return () => clearTimeout(t);
  }, [awaiting, settled, id, reload]);

  // Re-check the governor right before asking for a signature: the page may
  // have been open across a state change made elsewhere.
  const ensureState = useCallback(
    async (proposalId: string, expected: ChainState) => {
      const state = await readProposalState(proposalId).catch(() => null);
      if (state && state !== expected) {
        reload();
        throw new AppError(`This proposal is now ${state}, so that action isn't available. The page has been updated.`);
      }
    },
    [reload],
  );

  const summary = data?.summary;
  const { voter, loading: voterLoading, error: voterError } = useVoterData(
    summary?.status.kind === "active" ? id : undefined,
    address,
    summary?.voteStart,
    voterKey,
  );

  const addresses = useMemo(
    () =>
      data
        ? [data.summary.proposer, ...data.votes.map((v) => v.voter_hex || bigintToHex(v.voter))]
        : [],
    [data],
  );
  const usernames = useUsernames(addresses);

  // Show the phone vote bar only while the action panel is off-screen.
  useEffect(() => {
    const el = actionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setActionVisible(entry.isIntersecting), {
      rootMargin: "0px 0px -80px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [summary?.id]);

  if (notFound) {
    return (
      <NotFound
        title="Proposal not found"
        description="There's no proposal with this ID, or it's a hidden test proposal. Check the link, or browse all proposals."
      />
    );
  }
  if (error) {
    return (
      <ErrorState
        title="Couldn't load this proposal"
        description="The governance indexer didn't respond. Nothing on-chain is affected."
        error={error}
        onRetry={reload}
      />
    );
  }
  if (loading || !data || !summary) return <DetailSkeleton />;

  const p = summary;
  const groups = groupCalls(data.calls);
  const myVote = data.votes.find((v) => sameAddress(v.voter_hex || bigintToHex(v.voter), address));
  const voterState = voter
    ? {
        hasVoted: voter.hasVoted || !!myVote,
        votingPower: voter.votingPower,
        choice: myVote?.support as Support | undefined,
      }
    : null;

  const handleVote = async (support: Support) => {
    await ensureState(p.id, "Active");
    const tx = await castVote(p.id, support);
    fireConfetti();
    toast({
      title: `Vote submitted: ${SUPPORT_LABEL[support]}`,
      description: tx ? `Transaction ${shortHex(tx, 6, 6)}` : undefined,
    });
    setVoterKey((k) => k + 1);
    // The indexer needs a few seconds (and the API cache up to a minute).
    setAwaiting({ id: p.id, what: "vote", voter: address, tries: 0 });
    return tx;
  };

  const handleQueue = async () => {
    await ensureState(p.id, "Succeeded");
    const tx = await queueProposal(toGovernorCalls(data.calls), descriptionHash(data.description));
    toast({ title: "Proposal queued", description: tx ? `Transaction ${shortHex(tx, 6, 6)}` : undefined });
    setAwaiting({ id: p.id, what: "queue", tries: 0 });
    return tx;
  };

  const handleExecute = async () => {
    await ensureState(p.id, "Queued");
    const tx = await executeProposal(toGovernorCalls(data.calls), descriptionHash(data.description));
    fireConfetti();
    toast({ title: "Proposal executed", description: tx ? `Transaction ${shortHex(tx, 6, 6)}` : undefined });
    setAwaiting({ id: p.id, what: "execute", tries: 0 });
    return tx;
  };

  const results = (
    <Panel aria-labelledby="results-heading">
      <PanelHeader
        id="results-heading"
        title="Results"
        description={
          p.status.kind === "active"
            ? now >= p.voteEnd * 1000
              ? "Voting closed. Updating…"
              : `Closes in ${formatDuration(p.voteEnd * 1000 - now)}`
            : p.status.kind === "pending"
              ? "Voting hasn't opened yet"
              : `Voting closed ${formatDateTime(new Date(p.voteEnd * 1000))}`
        }
      />
      <VoteBar totals={p.totals} quorum={p.quorum} pending={p.status.kind === "pending"} variant="full" />
      <p className="num mt-3 text-caption text-fg-3">
        {p.totals.voters} {p.totals.voters === 1 ? "voter" : "voters"} · {formatVotes(p.totals.total)} votes cast
      </p>
    </Panel>
  );

  const action = (
    <ActionPanel
      ref={actionRef}
      proposal={p}
      now={now}
      isConnected={!!isConnected && !!address}
      account={address}
      onConnect={openWalletModal}
      voter={voterState}
      voterLoading={voterLoading}
      voterError={voterError}
      onVote={handleVote}
      onQueue={handleQueue}
      onExecute={handleExecute}
    />
  );

  const timeline = (
    <Panel aria-labelledby="timeline-heading">
      <PanelHeader id="timeline-heading" title="Timeline" />
      <Timeline proposal={p} now={now} />
    </Panel>
  );

  const showVoteBar =
    p.status.kind === "active" &&
    now < p.voteEnd * 1000 &&
    !actionVisible &&
    !(voterState?.hasVoted ?? false);

  return (
    <div className={cn("space-y-6", showVoteBar && "pb-20 lg:pb-0")}>
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1 text-body-sm text-fg-3">
          <li>
            <Link to="/" className="rounded-sm text-fg-2 hover:text-gold">
              Proposals
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-4 w-4" />
          </li>
          <li aria-current="page" className="truncate font-mono">
            {shortHex(bigintToHex(p.id), 4, 4)}
          </li>
        </ol>
      </nav>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={p.status} size="md" />
          {p.invalidCalldata && <InvalidCalldataChip />}
        </div>
        <h1 className="display-title max-w-[28ch] text-title sm:text-title-lg">{p.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-body-sm text-fg-3">
          <span className="inline-flex min-w-0 items-center gap-2">
            Proposed by <AddressChip address={p.proposer} usernames={usernames} size="sm" />
          </span>
          <span className="inline-flex items-center gap-1">
            ID <span className="font-mono text-fg-2">{shortHex(bigintToHex(p.id), 6, 4)}</span>
            <CopyButton value={p.id} label="Copy proposal ID" />
          </span>
        </div>
        {!p.status.fromChain && (
          <p role="status" className="flex gap-2 rounded-md border border-warn/40 bg-warn/[0.08] p-3 text-body-sm text-fg">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
            Couldn't read this proposal's state from Starknet. The status shown is estimated from
            its voting dates.
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* Rail: results, action, timeline. First on phones. */}
        <div className="space-y-6 lg:col-start-2 lg:row-start-1">
          {results}
          {action}
          <div className="hidden lg:block">{timeline}</div>
        </div>

        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <Panel aria-labelledby="summary-heading">
            <PanelHeader
              id="summary-heading"
              title="What this proposal does"
              description={
                data.calls.length === 0
                  ? undefined
                  : `${data.calls.length} ${data.calls.length === 1 ? "action" : "actions"} run in order if it passes and is executed.`
              }
            />
            {p.invalidCalldata && (
              <p className="mb-4 flex gap-2 rounded-md border border-warn/40 bg-warn/[0.08] p-3 text-body-sm text-fg">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                <span>
                  {UNEXECUTABLE_PROPOSALS[p.id]} Queueing alone would succeed on-chain, but this site
                  doesn't offer queue or execute for it. The vote result stands as a record.
                </span>
              </p>
            )}
            {data.calls.length === 0 ? (
              <p className="text-body-sm text-fg-2">This is a signalling proposal: it has no on-chain actions.</p>
            ) : (
              <ol className="space-y-2">
                {groups.map((g) => {
                  const { text, known } = describeCall(g.calls[0]);
                  return (
                    <li key={g.start} className="flex gap-3 text-body-sm">
                      <span className="num mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-raised px-1.5 text-caption font-semibold text-fg-2">
                        {g.calls.length > 1 ? `${g.start + 1}–${g.start + g.calls.length}` : g.start + 1}
                      </span>
                      <span className={known ? "text-fg" : "text-fg-2"}>
                        {text}
                        {g.calls.length > 1 && <span className="num text-fg-3"> ×{g.calls.length}</span>}
                        {!known && <span className="ml-2 text-caption font-semibold text-warn">Not decoded</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          <Panel aria-labelledby="description-heading">
            <PanelHeader id="description-heading" title="Proposal" />
            <Description body={p.body} />
          </Panel>

          {data.calls.length > 0 && (
            <Panel aria-labelledby="actions-heading">
              <PanelHeader
                id="actions-heading"
                title="Actions"
                description={
                  data.executed
                    ? "These calls ran on-chain."
                    : "Decoded where possible. Expand technical details to check the raw calldata."
                }
              />
              {data.executed && (
                <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-for/40 bg-for/[0.08] p-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-for" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-body-sm">
                    <p className="font-semibold text-fg">
                      Executed {formatDateTime(new Date(data.executed.block_time))}
                    </p>
                    <p className="num text-caption text-fg-3">Block {data.executed.block_number.toLocaleString("en-US")}</p>
                  </div>
                  <AddressChip address={data.executed.transaction_hash_hex} tx size="sm" />
                </div>
              )}
              <div className="space-y-3">
                {groups.map((g) => (
                  <CallCard key={g.start} group={g} />
                ))}
              </div>
            </Panel>
          )}

          <Panel aria-labelledby="votes-heading">
            <PanelHeader id="votes-heading" title="Votes" description="Largest first. Weight is voting power at the snapshot." />
            <VotesTable votes={data.votes} usernames={usernames} account={address} />
          </Panel>

          <div className="lg:hidden">{timeline}</div>
        </div>
      </div>

      {showVoteBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-content items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-body-sm font-semibold text-fg">Voting is open</p>
              <p className="num text-caption text-fg-3">
                Closes in {formatDuration(p.voteEnd * 1000 - now)}
                {voterState && voterState.votingPower > 0n && ` · ${formatVotes(voterState.votingPower)} votes`}
              </p>
            </div>
            <Button
              onClick={() => {
                actionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                actionRef.current?.focus({ preventScroll: true });
              }}
            >
              <Vote /> Vote
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

