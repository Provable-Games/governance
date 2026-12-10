import { ArrowRight, ChevronDown, Code2, Droplets, ShieldCheck, Send, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { bigintToHex } from "@/lib/utils";
import {
  addressLabel,
  callKind,
  describeCall,
  formatTokenAmount,
  getCallSelector,
  getCallTarget,
  getCalldataFelts,
  parseApprovalCall,
  parseEkuboClearCall,
  parseEkuboMintCall,
  parseTransferCall,
  selectorLabel,
  type CallGroup,
  type DisplayCall,
} from "@/lib/calls";
import { AddressChip, CopyButton } from "./AddressChip";
import { TokenIcon } from "./Bits";

function Technical({ call }: { call: DisplayCall }) {
  const felts = getCalldataFelts(call);
  const selector = bigintToHex(getCallSelector(call));
  return (
    <dl className="space-y-3 text-caption">
      <div>
        <dt className="label mb-1">Contract</dt>
        <dd>
          <AddressChip address={bigintToHex(getCallTarget(call))} size="sm" />
        </dd>
      </div>
      <div>
        <dt className="label mb-1">Function</dt>
        <dd className="flex items-center gap-1 font-mono text-fg-2">
          <span className="min-w-0 truncate">
            {selectorLabel(selector)}{" "}
            <span className="text-fg-3">({selector.slice(0, 10)}…)</span>
          </span>
          <CopyButton value={selector} label="Copy selector" />
        </dd>
      </div>
      <div>
        <dt className="label mb-1">
          Calldata{felts ? ` · ${felts.length} values` : ""}
        </dt>
        <dd>
          {felts ? (
            <ol className="max-h-56 overflow-auto rounded-md border border-line bg-bg/60 p-2 font-mono text-fg-2">
              {felts.map((f, i) => (
                <li key={i} className="flex gap-3 break-all py-0.5">
                  <span className="num w-6 shrink-0 text-right text-fg-3">{i}</span>
                  <span>{bigintToHex(f)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <span className="text-fg-3">Not a flat felt list</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group mt-3 border-t border-line pt-3">
      <summary className="flex min-h-9 cursor-pointer select-none list-none items-center gap-2 rounded-sm text-body-sm font-semibold text-fg-2 hover:text-fg [&::-webkit-details-marker]:hidden">
        <Code2 className="h-4 w-4" aria-hidden="true" />
        {summary}
        <ChevronDown
          className="h-4 w-4 transition-transform duration-base group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

function Amount({ value, symbol }: { value: string; symbol: string }) {
  return (
    <p className="num flex flex-wrap items-baseline gap-x-2 break-all text-num-xl text-fg">
      {value}
      <span className="text-h3 text-gold">{symbol}</span>
    </p>
  );
}

function Kicker({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <p className="label flex items-center gap-1.5 text-fg-2">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </p>
  );
}

function DecodedBody({ call }: { call: DisplayCall }) {
  // Dispatch on the selector-checked kind: the parse* helpers only look at
  // calldata shape, so an approve() would otherwise parse as a transfer.
  const kind = callKind(call);
  const transfer = kind === "transfer" ? parseTransferCall(call) : null;
  if (transfer) {
    const { amount, tokenInfo, recipient } = transfer;
    return (
      <div className="flex gap-3 sm:gap-4">
        <TokenIcon symbol={tokenInfo.symbol} logo={tokenInfo.logo} size={40} />
        <div className="min-w-0 flex-1 space-y-2">
          <Kicker icon={Send}>Transfer · {tokenInfo.name}</Kicker>
          <Amount
            value={formatTokenAmount(amount, tokenInfo.decimals, tokenInfo.decimals === 6 ? 6 : 2)}
            symbol={tokenInfo.symbol}
          />
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-body-sm text-fg-2">
            <ArrowRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
            <span>to</span>
            <AddressChip address={recipient} size="sm" />
          </div>
        </div>
      </div>
    );
  }

  const approval = kind === "approve" ? parseApprovalCall(call) : null;
  if (approval) {
    const { amount, tokenInfo, spender, isUnlimited } = approval;
    return (
      <div className="flex gap-3 sm:gap-4">
        <TokenIcon symbol={tokenInfo.symbol} logo={tokenInfo.logo} size={40} />
        <div className="min-w-0 flex-1 space-y-2">
          <Kicker icon={ShieldCheck}>Approval · {tokenInfo.name}</Kicker>
          {isUnlimited ? (
            <p className="text-h2 text-warn">Unlimited allowance</p>
          ) : (
            <Amount value={formatTokenAmount(amount, tokenInfo.decimals, 2)} symbol={tokenInfo.symbol} />
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-body-sm text-fg-2">
            <span>Spender</span>
            <AddressChip address={spender} size="sm" />
          </div>
        </div>
      </div>
    );
  }

  const mint = kind === "ekubo-mint" ? parseEkuboMintCall(call) : null;
  if (mint) {
    return (
      <div className="space-y-3">
        <Kicker icon={Droplets}>Ekubo · Add liquidity</Kicker>
        <div className="flex items-center gap-2">
          <span className="flex -space-x-2">
            <TokenIcon symbol={mint.token0.symbol} logo={mint.token0.logo} size={32} className="ring-2 ring-surface" />
            <TokenIcon symbol={mint.token1.symbol} logo={mint.token1.logo} size={32} className="ring-2 ring-surface" />
          </span>
          <p className="text-h3 text-fg">
            {mint.token0.symbol} / {mint.token1.symbol}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Pool fee", `${mint.fee}%`],
              ["Range", mint.isFullRange ? "Full range" : "Concentrated"],
              ["Min. liquidity", mint.minLiquidity === "0" ? "None" : mint.minLiquidity],
              ["DCA", mint.isDcaEnabled ? "Enabled" : "Off"],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-md bg-bg/60 p-2">
              <dt className="text-caption text-fg-3">{k}</dt>
              <dd className="num truncate text-body-sm text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  const clear = kind === "ekubo-clear" ? parseEkuboClearCall(call) : null;
  if (clear) {
    return (
      <div className="flex gap-3 sm:gap-4">
        <TokenIcon symbol={clear.token.symbol} logo={clear.token.logo} size={40} />
        <div className="min-w-0 flex-1 space-y-1">
          <Kicker icon={Undo2}>Ekubo · Withdraw leftovers</Kicker>
          <p className="text-h3 text-fg">
            Clear {clear.token.symbol} balance back to the treasury
          </p>
        </div>
      </div>
    );
  }
  return null;
}

/** One call (decoded) or a run of identical raw calls, in execution order. */
export function CallCard({ group, className }: { group: CallGroup; className?: string }) {
  const first = group.calls[0];
  const n = group.calls.length;
  const label =
    n === 1 ? `Call ${group.start + 1}` : `Calls ${group.start + 1}–${group.start + n}`;

  if (group.kind !== "generic") {
    return (
      <article
        aria-label={`${label}: ${describeCall(first).text}`}
        className={cn("rounded-lg border border-line bg-raised/50 p-4", className)}
      >
        <p className="mb-3 text-caption font-semibold text-fg-3">{label}</p>
        <DecodedBody call={first} />
        <Disclosure summary="Technical details">
          <Technical call={first} />
        </Disclosure>
      </article>
    );
  }

  return (
    <article
      aria-label={`${label}: raw call`}
      className={cn("rounded-lg border border-line bg-raised/50 p-4", className)}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption font-semibold text-fg-3">{label}</p>
        <span className="inline-flex h-6 items-center rounded-sm border border-warn/40 bg-warn/[0.12] px-2 text-caption font-semibold text-warn">
          Not decoded
        </span>
      </div>
      <p className="text-h3 text-fg">
        <span className="font-mono">{selectorLabel(getCallSelector(first))}</span>
        <span className="text-fg-2"> on </span>
        {addressLabel(getCallTarget(first))}
        {n > 1 && <span className="num text-fg-2"> ×{n}</span>}
      </p>
      <p className="mt-1 text-body-sm text-fg-2">
        This interface can't decode {n > 1 ? "these calls" : "this call"}. Check the raw calldata
        before voting.
      </p>
      <Disclosure summary={n > 1 ? `Show all ${n} calls` : "Technical details"}>
        <div className="space-y-4">
          {group.calls.map((c, i) => (
            <div key={i} className={cn(n > 1 && "rounded-md border border-line p-3")}>
              {n > 1 && (
                <p className="mb-2 text-caption font-semibold text-fg-3">
                  Call {group.start + i + 1}
                </p>
              )}
              <Technical call={c} />
            </div>
          ))}
        </div>
      </Disclosure>
    </article>
  );
}
