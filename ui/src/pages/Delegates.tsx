import { useEffect, useMemo, useState } from "react";
import { useAccount } from "@starknet-react/core";
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Search, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader, Panel, PanelHeader } from "@/components/gov/Panel";
import { AddressChip } from "@/components/gov/AddressChip";
import { StatTile } from "@/components/gov/Bits";
import { EmptyState, ErrorState, LoadingRegion, Skeleton } from "@/components/gov/States";
import { useAccountToken } from "@/hooks/useAccountToken";
import { useDelegateBoard, useDelegateRecords, type DelegateRecord, type DelegateRow } from "@/hooks/useDelegates";
import { useUsernames } from "@/hooks/useUsernames";
import { useToken } from "@/hooks/useToken";
import { useConfetti } from "@/hooks/useConfetti";
import { useToast } from "@/hooks/use-toast";
import { useWalletModal } from "@/hooks/useWalletModal";
import { useTxBusyLabel } from "@/hooks/useTxBusyLabel";
import { refreshAccountData } from "@/lib/token";
import { resolveName } from "@/lib/names";
import { getDelegateProfile } from "@/lib/delegateProfiles";
import {
  formatPercent,
  formatVotes,
  formatVotesCompact,
  isZeroAddress,
  normalizeAddress,
  sameAddress,
  shortHex,
} from "@/lib/format";

const PAGE_SIZE = 12;

function RecordBar({ record, proposalCount }: { record?: DelegateRecord; proposalCount: number | null }) {
  if (!record) return <Skeleton className="h-4 w-28" />;
  const total = record.forVotes + record.againstVotes + record.abstainVotes;
  const label = `For ${record.forVotes}, Against ${record.againstVotes}, Abstain ${record.abstainVotes}`;
  return (
    <div className="min-w-0">
      <p className="num text-body-sm text-fg">
        {proposalCount ? (
          <>
            {record.voted} <span className="text-fg-3">of {proposalCount}</span>
          </>
        ) : (
          record.voted
        )}
      </p>
      {total > 0 ? (
        <div className="mt-1 flex h-1.5 w-28 overflow-hidden rounded-full bg-raised" role="img" aria-label={label} title={label}>
          <div className="bg-for" style={{ width: `${(record.forVotes / total) * 100}%` }} />
          <div className="bg-abstain" style={{ width: `${(record.abstainVotes / total) * 100}%` }} />
          <div className="bg-against" style={{ width: `${(record.againstVotes / total) * 100}%` }} />
        </div>
      ) : (
        <p className="text-caption text-fg-3">Hasn't voted</p>
      )}
    </div>
  );
}

function YourDelegation({
  onChooseSelf,
  busy,
}: {
  onChooseSelf: () => void;
  busy: boolean;
}) {
  const { address, isConnected } = useAccount();
  const { openWalletModal } = useWalletModal();
  const { data, error, loading } = useAccountToken(isConnected ? address : undefined);
  const delegateNames = useUsernames(data && !isZeroAddress(data.delegate) ? [data.delegate] : []);

  if (!isConnected || !address) {
    return (
      <Panel className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-h2">Your delegation</h2>
          <p className="mt-1 text-body-sm text-fg-2">
            Connect to see your voting power and choose who votes with it.
          </p>
        </div>
        <Button onClick={openWalletModal} className="w-full sm:w-auto">
          <Wallet /> Connect wallet
        </Button>
      </Panel>
    );
  }

  const self = data && sameAddress(data.delegate, address);
  const none = data && isZeroAddress(data.delegate);
  const delegateName = data && !none && !self ? resolveName(data.delegate, delegateNames).name : undefined;

  return (
    <Panel aria-labelledby="your-delegation">
      <PanelHeader id="your-delegation" title="Your delegation" />
      {error ? (
        <ErrorState compact title="Couldn't read your balance from Starknet" />
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile label="SURVIVOR balance" value={data ? formatVotes(data.balance) : ""} loading={loading} />
            <StatTile
              label="Your voting power"
              value={data ? formatVotes(data.votes) : ""}
              tone="gold"
              sub="Votes delegated to you"
              loading={loading}
            />
            <StatTile
              label="Delegating to"
              loading={loading}
              value={
                none ? (
                  <span className="text-fg-3">No one</span>
                ) : self ? (
                  "Yourself"
                ) : data ? (
                  <span className="truncate text-h3">{delegateName ?? shortHex(data.delegate)}</span>
                ) : (
                  ""
                )
              }
            />
          </dl>
          {data && (
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {data.balance > 0n && none ? (
                <p className="flex gap-2 text-body-sm text-fg">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                  Your {formatVotes(data.balance)} SURVIVOR aren't counted in any vote yet. Delegate to
                  yourself or to someone below.
                </p>
              ) : data.balance === 0n ? (
                <p className="text-body-sm text-fg-2">This wallet holds no SURVIVOR, so there's nothing to delegate.</p>
              ) : (
                <p className="text-body-sm text-fg-2">
                  You can change your delegate at any time. Your tokens never leave your wallet.
                </p>
              )}
              {data.balance > 0n && !self && (
                <Button variant="secondary" onClick={onChooseSelf} disabled={busy} className="w-full sm:w-auto">
                  Delegate to myself
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function DelegateConfirm({
  target,
  onClose,
  usernames,
}: {
  target: string | null;
  onClose: () => void;
  usernames?: Map<string, string>;
}) {
  const { address } = useAccount();
  const { data } = useAccountToken(address);
  const { delegate } = useToken();
  const { fireSuccessConfetti } = useConfetti();
  const { toast } = useToast();
  const busyLabel = useTxBusyLabel();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) setError(null);
  }, [target]);

  if (!target) return null;
  const self = sameAddress(target, address);
  const name = self ? "yourself" : (resolveName(target, usernames).name ?? shortHex(target));

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await delegate(target);
      fireSuccessConfetti();
      toast({ title: self ? "Delegated to yourself" : `Delegated to ${name}` });
      refreshAccountData();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(/reject|denied|cancel|abort/i.test(msg) ? "You cancelled the request in your wallet." : msg.slice(0, 200));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        className="max-w-md"
        // Focus the dialog itself, not the first control: the address chip's
        // tooltip would otherwise open over the summary on every open.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <DialogHeader className="text-left">
          <DialogTitle className="text-h2 text-fg">Delegate to {name}?</DialogTitle>
          <DialogDescription className="text-body-sm text-fg-2">
            {self
              ? "You'll vote with your own tokens."
              : `${name} will vote with your voting power on future proposals.`}{" "}
            Your SURVIVOR stays in your wallet, and you can change this at any time.
          </DialogDescription>
        </DialogHeader>
        <dl className="rounded-md bg-bg/60 p-3 text-body-sm">
          <div className="flex justify-between gap-4 py-1">
            <dt className="text-fg-3">Votes moved</dt>
            <dd className="num text-fg">{data ? formatVotes(data.balance) : "…"}</dd>
          </div>
          {!self && (
            <div className="flex items-center justify-between gap-4 py-1">
              <dt className="text-fg-3">Delegate</dt>
              <dd className="min-w-0">
                <AddressChip address={target} usernames={usernames} size="sm" actions={false} />
              </dd>
            </div>
          )}
        </dl>
        <p className="text-caption text-fg-3">
          Proposals already open keep using the voting power from their snapshot.
        </p>
        {error && (
          <p role="alert" className="rounded-md border border-against/40 bg-against/[0.08] p-3 text-body-sm text-fg">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={run} disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="animate-spin" /> {busyLabel}
              </>
            ) : (
              "Sign delegation"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DelegateItem({
  d,
  share,
  record,
  proposalCount,
  usernames,
  isCurrent,
  onDelegate,
}: {
  d: DelegateRow;
  share: number;
  record?: DelegateRecord;
  proposalCount: number | null;
  usernames?: Map<string, string>;
  isCurrent: boolean;
  onDelegate: () => void;
}) {
  const profile = getDelegateProfile(d.address);
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-3 border-b border-line px-3 py-4 last:border-0 sm:px-4 md:grid-cols-[2.5rem_minmax(0,1fr)_200px_150px_130px] md:items-center md:gap-x-4">
      <span className="num pt-1.5 text-body-sm font-semibold text-fg-3 md:pt-0">{d.rank}</span>
      <div className="min-w-0">
        <AddressChip address={d.address} usernames={usernames} />
        {profile?.description && <p className="mt-1 truncate pl-10 text-caption text-fg-3">{profile.description}</p>}
      </div>
      {/* Phone: power and record share one row. Desktop: separate columns. */}
      <div className="col-start-2 grid grid-cols-2 gap-3 md:contents">
        <div className="min-w-0">
          <p className="text-caption text-fg-3 md:hidden">Voting power</p>
          <p className="flex items-baseline gap-2">
            <span className="num text-body font-semibold text-fg" title={formatVotes(d.votes)}>
              {formatVotesCompact(d.votes)}
            </span>
            <span className="num text-caption text-fg-3">{formatPercent(share)}</span>
          </p>
          <div className="mt-1 h-1.5 w-full max-w-[180px] rounded-full bg-raised" aria-hidden="true">
            <div className="h-full rounded-full bg-gold" style={{ width: `${Math.max(share * 100, 0.8)}%` }} />
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-caption text-fg-3 md:hidden">Proposals voted</p>
          <RecordBar record={record} proposalCount={proposalCount} />
        </div>
      </div>
      <div className="col-start-2 md:col-start-auto md:text-right">
        {isCurrent ? (
          <span className="inline-flex h-11 items-center rounded-md border border-for/40 bg-for/[0.08] px-3 text-body-sm font-semibold text-for">
            Your delegate
          </span>
        ) : (
          <Button variant="secondary" className="w-full md:w-auto" onClick={onDelegate}>
            Delegate
          </Button>
        )}
      </div>
    </li>
  );
}

export function Delegates() {
  const { address, isConnected } = useAccount();
  const { connectFor } = useWalletModal();
  const { data: account } = useAccountToken(isConnected ? address : undefined);
  const { delegates, totalDelegated, proposalCount, loading, error, reload } = useDelegateBoard();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<string | null>(null);
  const [pendingTarget, setPendingTarget] = useState<string | null>(null);

  const allAddresses = useMemo(() => (delegates ?? []).map((d) => d.address), [delegates]);
  const usernames = useUsernames(allAddresses);

  const filtered = useMemo(() => {
    const list = delegates ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((d) => {
      const { name } = resolveName(d.address, usernames);
      return (
        name?.toLowerCase().includes(q) ||
        normalizeAddress(d.address).includes(q.replace(/^0x0*/, "0x")) ||
        d.address.toLowerCase().includes(q)
      );
    });
  }, [delegates, query, usernames]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageItems = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const pageAddresses = useMemo(() => pageItems.map((d) => d.address), [pageItems]);
  const records = useDelegateRecords(pageAddresses);

  // Disconnected visitors who pick a delegate: connect first, then confirm.
  useEffect(() => {
    if (isConnected && pendingTarget) {
      setTarget(pendingTarget);
      setPendingTarget(null);
    }
  }, [isConnected, pendingTarget]);

  const chooseDelegate = (addr: string) => {
    if (!isConnected) {
      setPendingTarget(addr);
      // Closing the dialog without connecting abandons this choice.
      connectFor(() => setPendingTarget(null));
      return;
    }
    setTarget(addr);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Delegates"
        description={
          <>
            SURVIVOR only counts in votes once it's delegated, to yourself or to someone you trust.
            Delegates vote on the treasury and game settings.{" "}
            <a
              href="https://docs.provable.games/lootsurvivor/token/tokenomics#value-accrual-mechanisms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold underline-offset-4 hover:underline"
            >
              How delegation works
            </a>
          </>
        }
      />

      <YourDelegation onChooseSelf={() => address && chooseDelegate(address)} busy={!!target} />

      <section aria-labelledby="board-heading">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="board-heading" className="text-h2">
              All delegates
            </h2>
            <p className="num mt-1 text-body-sm text-fg-2">
              {delegates && totalDelegated !== null ? (
                <>
                  {delegates.length} delegates · {formatVotesCompact(totalDelegated)} votes delegated
                </>
              ) : (
                " "
              )}
            </p>
          </div>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search delegates by name or address</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or 0x address"
              className="pl-9"
            />
          </label>
        </div>

        <Panel padded={false}>
          <div className="hidden grid-cols-[2.5rem_minmax(0,1fr)_200px_150px_130px] gap-x-4 border-b border-line px-4 py-3 md:grid" aria-hidden="true">
            <span className="label">#</span>
            <span className="label">Delegate</span>
            <span className="label">Voting power</span>
            <span className="label">Proposals voted</span>
            <span />
          </div>
          {error ? (
            <div className="p-4">
              <ErrorState
                title="Couldn't load delegates"
                description="The governance indexer didn't respond. Delegations on Starknet are unaffected."
                error={error}
                onRetry={reload}
              />
            </div>
          ) : loading ? (
            <LoadingRegion label="Loading delegates">
              <ul>
                {Array.from({ length: 6 }, (_, i) => (
                  <li key={i} className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-0">
                    <Skeleton className="h-8 w-8 rounded-full" />
                    <Skeleton className="h-5 flex-1" />
                    <Skeleton className="hidden h-5 w-32 md:block" />
                    <Skeleton className="h-11 w-28" />
                  </li>
                ))}
              </ul>
            </LoadingRegion>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title={query ? "No matching delegates" : "No delegates yet"}
              description={query ? `Nobody matches "${query}". Search by name or a full or partial address.` : "Delegates appear here once SURVIVOR is delegated."}
              action={
                query ? (
                  <Button variant="secondary" onClick={() => setQuery("")}>
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul>
              {pageItems.map((d) => (
                <DelegateItem
                  key={d.address}
                  d={d}
                  share={
                    totalDelegated && totalDelegated > 0n ? Number((d.votes * 10000n) / totalDelegated) / 10000 : 0
                  }
                  record={records.get(normalizeAddress(d.address))}
                  proposalCount={proposalCount}
                  usernames={usernames}
                  isCurrent={!!account && sameAddress(account.delegate, d.address)}
                  onDelegate={() => chooseDelegate(d.address)}
                />
              ))}
            </ul>
          )}
        </Panel>

        {!loading && !error && filtered.length > PAGE_SIZE && (
          <nav aria-label="Delegate pages" className="mt-4 flex items-center justify-between gap-3">
            <Button variant="secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>
              <ChevronLeft /> Previous
            </Button>
            <p className="num text-body-sm text-fg-2" aria-live="polite">
              {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} of {filtered.length}
            </p>
            <Button variant="secondary" disabled={current === pages} onClick={() => setPage(current + 1)}>
              Next <ChevronRight />
            </Button>
          </nav>
        )}
      </section>

      <DelegateConfirm target={target} onClose={() => setTarget(null)} usernames={usernames} />
    </div>
  );
}

