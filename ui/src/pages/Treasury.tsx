import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink, RefreshCw, Vault } from "lucide-react";
import { addAddressPadding } from "starknet";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, PanelHeader } from "@/components/gov/Panel";
import { AddressChip, ExplorerLink } from "@/components/gov/AddressChip";
import { TokenIcon } from "@/components/gov/Bits";
import { EmptyState, ErrorState, LoadingRegion, Skeleton } from "@/components/gov/States";
import { useTreasuryTokenBalances } from "@/hooks/useTreasuryTokenBalances";
import { useEkuboPrices } from "@/hooks/useEkuboPrice";
import {
  DAO_TREASURY_ADDRESS,
  GOVERNANCE_TOKEN_INITIAL_ALLOCATION,
  TOKEN_ADDRESS,
} from "@/lib/constants";
import { getTokenInfo } from "@/lib/calls";
import { explorerContract } from "@/lib/explorer";
import {
  formatPercent,
  formatPrice,
  formatTime,
  formatTokenBalance,
  formatUsd,
  toTokenNumber,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const VIZ = ["bg-viz-1", "bg-viz-2", "bg-viz-3", "bg-viz-4", "bg-viz-5", "bg-viz-6", "bg-viz-7", "bg-viz-8"];
const HATCH =
  "bg-[repeating-linear-gradient(135deg,rgb(var(--c-viz-1))_0_4px,rgb(var(--c-viz-1)/0.45)_4px_8px)]";

interface Segment {
  key: string;
  label: string;
  value: number;
  className: string;
}

interface AssetRow {
  key: string;
  address: string;
  symbol: string;
  name: string;
  logo?: string;
  raw: bigint;
  decimals: number;
  amount: number;
  price: number | undefined;
  priceLoading: boolean;
  value: number | undefined;
  /** SURVIVOR only: initial allocation vs buybacks. */
  split?: { initial: number; buybacks: number };
}

const isGovToken = (addr: string) =>
  addAddressPadding(addr).toLowerCase() === addAddressPadding(TOKEN_ADDRESS).toLowerCase();

function AllocationBar({ segments, total }: { segments: Segment[]; total: number }) {
  const label = segments
    .map((s) => `${s.label} ${formatPercent(s.value / total)}`)
    .join(", ");
  return (
    <div>
      <div role="img" aria-label={`Allocation: ${label}`} className="flex h-4 w-full overflow-hidden rounded-full bg-raised">
        {segments.map((s) => (
          <div
            key={s.key}
            className={cn("h-full origin-left animate-bar-grow border-r-2 border-surface last:border-r-0", s.className)}
            style={{ width: `${(s.value / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-2 text-body-sm">
            <span className={cn("h-3 w-3 shrink-0 rounded-sm", s.className)} aria-hidden="true" />
            <span className="min-w-0 flex-1 text-fg-2">{s.label}</span>
            <span className="num text-fg">{formatPercent(s.value / total)}</span>
            <span className="num w-24 shrink-0 text-right text-fg-3 sm:w-28">{formatUsd(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Treasury() {
  const {
    balances,
    loading,
    error,
    failedSymbols,
    refetch: refetchBalances,
  } = useTreasuryTokenBalances(DAO_TREASURY_ADDRESS);
  // Refresh re-reads balances and re-quotes every price, even when the set of
  // tokens is unchanged.
  const [priceRefreshKey, setPriceRefreshKey] = useState(0);
  const refetch = useCallback(() => {
    refetchBalances();
    setPriceRefreshKey((k) => k + 1);
  }, [refetchBalances]);
  const [asOf, setAsOf] = useState<Date | null>(null);
  const [showSmall, setShowSmall] = useState(false);

  useEffect(() => {
    if (!loading && !error) setAsOf(new Date());
  }, [loading, error]);

  const tokenAddresses = useMemo(() => balances.map((b) => b.tokenAddress), [balances]);
  // The quoter prices one whole token, i.e. 10^decimals base units.
  const tokenDecimals = useMemo(
    () => Object.fromEntries(balances.map((b) => [b.tokenAddress, b.decimals])),
    [balances]
  );
  const { prices, isTokenLoading, isLoading: pricesLoading } = useEkuboPrices({
    tokens: tokenAddresses,
    timeoutMs: 10000,
    decimals: tokenDecimals,
    refreshKey: priceRefreshKey,
  });

  const rows: AssetRow[] = useMemo(() => {
    return balances.map((b) => {
      const raw = BigInt(b.balance);
      const amount = toTokenNumber(raw, b.decimals);
      const price = prices[b.tokenAddress];
      const info = getTokenInfo(b.tokenAddress);
      const row: AssetRow = {
        key: b.tokenAddress,
        address: b.tokenAddress,
        symbol: b.symbol || info.symbol,
        name: b.name || info.name,
        logo: b.logo || info.logo,
        raw,
        decimals: b.decimals,
        amount,
        price,
        priceLoading: price === undefined && isTokenLoading(b.tokenAddress),
        value: price !== undefined ? amount * price : undefined,
      };
      if (isGovToken(b.tokenAddress)) {
        const initial = Math.min(GOVERNANCE_TOKEN_INITIAL_ALLOCATION, amount);
        row.split = { initial, buybacks: Math.max(0, amount - initial) };
      }
      return row;
    });
  }, [balances, prices, isTokenLoading]);

  const pricesSettled = !pricesLoading;
  const isSmall = (r: AssetRow) => r.value !== undefined && r.value < 1;
  const visible = rows
    .filter((r) => showSmall || !pricesSettled || !isSmall(r))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const hiddenCount = pricesSettled ? rows.filter(isSmall).length : 0;
  const total = rows.reduce((acc, r) => acc + (r.value && r.value >= 1 ? r.value : 0), 0);
  const unpriced = pricesSettled ? rows.filter((r) => r.value === undefined).length : 0;

  const segments: Segment[] = useMemo(() => {
    const out: Segment[] = [];
    let i = 1;
    [...rows]
      .filter((r) => r.value !== undefined && r.value >= 1)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
      .forEach((r) => {
        if (r.split && r.price !== undefined) {
          out.push({ key: `${r.key}-initial`, label: `${r.symbol} · initial allocation`, value: r.split.initial * r.price, className: "bg-viz-1" });
          if (r.split.buybacks > 0)
            out.push({ key: `${r.key}-buybacks`, label: `${r.symbol} · buybacks`, value: r.split.buybacks * r.price, className: HATCH });
        } else {
          out.push({ key: r.key, label: r.symbol, value: r.value!, className: VIZ[i++ % VIZ.length] });
        }
      });
    return out.sort((a, b) => b.value - a.value);
  }, [rows]);

  const header = (
    <PageHeader
      title="Treasury"
      description="Tracked token holdings of the Survivor DAO treasury contract, read directly from Starknet."
      meta={
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-fg-3">
          <span>Treasury</span>
          <AddressChip address={DAO_TREASURY_ADDRESS} size="sm" />
        </div>
      }
      actions={
        <Button variant="secondary" onClick={refetch} disabled={loading}>
          <RefreshCw className={cn(loading && "animate-spin")} /> Refresh
        </Button>
      }
    />
  );

  if (error) {
    return (
      <div className="space-y-8">
        {header}
        <ErrorState
          title="Couldn't read the treasury balances"
          description="Starknet RPC didn't respond. You can check the treasury directly on the block explorer."
          error={error}
          onRetry={refetch}
          fallback={
            <Button asChild variant="ghost" size="sm">
              <a href={explorerContract(DAO_TREASURY_ADDRESS)} target="_blank" rel="noopener noreferrer">
                View on Voyager <ExternalLink />
              </a>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {header}

      {failedSymbols.length > 0 && (
        <div
          role="alert"
          className="flex gap-2 rounded-md border border-warn/40 bg-warn/[0.08] p-3 text-body-sm text-fg"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
          <span>
            Couldn't read the {failedSymbols.join(", ")} balance
            {failedSymbols.length > 1 ? "s" : ""}, so the total below is incomplete. Try Refresh.
          </span>
        </div>
      )}

      <Panel aria-labelledby="total-heading">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-10">
          <div>
            <h2 id="total-heading" className="label">
              {failedSymbols.length > 0 ? "Total value (incomplete)" : "Total value"}
            </h2>
            {loading || pricesLoading ? (
              <LoadingRegion label="Loading treasury value">
                <Skeleton className="mt-2 h-10 w-48" />
                <Skeleton className="mt-3 h-4 w-56" />
              </LoadingRegion>
            ) : (
              <>
                <p className="num mt-2 text-num-xl text-fg">{formatUsd(total)}</p>
                <p className="mt-2 text-caption text-fg-3">
                  {asOf && <>Balances as of {formatTime(asOf)}. </>}
                  Prices from Ekubo.
                  {hiddenCount > 0 && ` Excludes ${hiddenCount} ${hiddenCount === 1 ? "balance" : "balances"} under $1.`}
                  {unpriced > 0 && ` ${unpriced} ${unpriced === 1 ? "asset has" : "assets have"} no price and isn't counted.`}
                </p>
              </>
            )}
          </div>
          <div>
            <h2 className="label mb-3">Allocation</h2>
            {loading || pricesLoading ? (
              <div aria-hidden="true">
                <Skeleton className="h-4 w-full rounded-full" />
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-5" />
                  ))}
                </div>
              </div>
            ) : total > 0 ? (
              <AllocationBar segments={segments} total={total} />
            ) : (
              <p className="text-body-sm text-fg-3">No priced assets to chart.</p>
            )}
          </div>
        </div>
      </Panel>

      <Panel padded={false} aria-labelledby="assets-heading">
        <div className="p-4 pb-0 sm:p-6 sm:pb-0">
          <PanelHeader id="assets-heading" title="Assets" description="Only tokens on the treasury's watch list are shown." />
        </div>
        {loading ? (
          <LoadingRegion label="Loading assets">
            <ul>
              {Array.from({ length: 5 }, (_, i) => (
                <li key={i} className="flex items-center gap-3 border-t border-line px-4 py-4 sm:px-6">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <Skeleton className="h-5 flex-1" />
                  <Skeleton className="h-5 w-24" />
                </li>
              ))}
            </ul>
          </LoadingRegion>
        ) : rows.length === 0 ? (
          <EmptyState icon={Vault} title="The treasury holds none of the tracked tokens" />
        ) : (
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">Treasury assets by value</caption>
            <thead className="hidden md:table-header-group">
              <tr className="border-t border-line">
                <th scope="col" className="label px-6 py-3 font-semibold">Asset</th>
                <th scope="col" className="label px-3 py-3 text-right font-semibold">Balance</th>
                <th scope="col" className="label px-3 py-3 text-right font-semibold">Price</th>
                <th scope="col" className="label px-3 py-3 text-right font-semibold">Value</th>
                <th scope="col" className="label px-3 py-3 text-right font-semibold">Share</th>
                <th scope="col" className="w-14 px-3 py-3"><span className="sr-only">Explorer</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-t border-line px-4 py-4 md:table-row md:px-0 md:py-0">
                  <td className="min-w-0 md:px-6 md:py-4">
                    <div className="flex items-center gap-3">
                      <TokenIcon symbol={r.symbol} logo={r.logo} size={36} />
                      <div className="min-w-0">
                        <p className="text-body font-semibold text-fg">{r.symbol}</p>
                        <p className="truncate text-caption text-fg-3">{r.name}</p>
                      </div>
                      <ExplorerLink address={r.address} label={`View ${r.symbol} contract on Voyager (opens in a new tab)`} className="md:hidden" />
                    </div>
                    {r.split && (
                      <dl className="num mt-2 space-y-0.5 pl-12 text-caption text-fg-3">
                        <div className="flex gap-2">
                          <dt>Initial allocation</dt>
                          <dd className="text-fg-2">{r.split.initial.toLocaleString("en-US", { maximumFractionDigits: 0 })}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt>Buybacks</dt>
                          <dd className="text-fg-2">{r.split.buybacks.toLocaleString("en-US", { maximumFractionDigits: 2 })}</dd>
                        </div>
                      </dl>
                    )}
                  </td>
                  <td className="num text-right md:px-3 md:py-4 md:align-top">
                    <div className="text-body text-fg md:text-body-sm">{formatTokenBalance(r.raw, r.decimals)}</div>
                    <div className="text-caption text-fg-2 md:hidden">
                      {r.priceLoading ? <Skeleton className="ml-auto mt-1 h-4 w-16" /> : r.value !== undefined ? formatUsd(r.value) : "No price"}
                    </div>
                  </td>
                  <td className="num hidden text-right text-body-sm text-fg-2 md:table-cell md:px-3 md:py-4 md:align-top">
                    {r.priceLoading ? <Skeleton className="ml-auto h-4 w-16" /> : r.price !== undefined ? formatPrice(r.price) : <span title="Ekubo returned no price">—</span>}
                  </td>
                  <td className="num hidden text-right text-body-sm text-fg md:table-cell md:px-3 md:py-4 md:align-top">
                    {r.priceLoading ? <Skeleton className="ml-auto h-4 w-20" /> : r.value !== undefined ? formatUsd(r.value) : "—"}
                  </td>
                  <td className="num hidden text-right text-body-sm text-fg-2 md:table-cell md:px-3 md:py-4 md:align-top">
                    {r.value !== undefined && total > 0 && r.value >= 1 ? formatPercent(r.value / total) : "—"}
                  </td>
                  <td className="hidden md:table-cell md:px-3 md:py-3 md:align-top">
                    <ExplorerLink address={r.address} label={`View ${r.symbol} contract on Voyager (opens in a new tab)`} className="ml-auto" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hiddenCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-body-sm text-fg-2 sm:px-6">
            <span>
              {showSmall
                ? `Showing ${hiddenCount} ${hiddenCount === 1 ? "balance" : "balances"} under $1.`
                : `${hiddenCount} ${hiddenCount === 1 ? "balance" : "balances"} under $1 hidden.`}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setShowSmall((s) => !s)}>
              {showSmall ? "Hide small balances" : "Show them"}
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}
