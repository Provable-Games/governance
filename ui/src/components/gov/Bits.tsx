import * as React from "react";
import { cn } from "@/lib/utils";
import { formatDateTime, formatRelative } from "@/lib/format";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "./States";

/** A labelled number. `value` is rendered with tabular figures. */
export function StatTile({
  label,
  value,
  sub,
  tone = "default",
  loading = false,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "default" | "for" | "gold";
  loading?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg border border-line bg-surface p-4", className)}>
      <dt className="label">{label}</dt>
      <dd
        className={cn(
          "num mt-2 text-num-lg",
          tone === "for" && "text-for",
          tone === "gold" && "text-gold",
          tone === "default" && "text-fg",
        )}
      >
        {loading ? <Skeleton className="h-7 w-20" /> : value}
      </dd>
      {sub && <dd className="mt-1 text-caption text-fg-3">{loading ? " " : sub}</dd>}
    </div>
  );
}

/** Relative time with the absolute date/time in a tooltip and <time>. */
export function RelativeTime({
  date,
  prefix,
  now,
  className,
}: {
  date: Date;
  prefix?: string;
  now?: number;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time
          dateTime={date.toISOString()}
          tabIndex={0}
          className={cn("rounded-sm underline decoration-line-strong decoration-dotted underline-offset-4", className)}
        >
          {prefix ? `${prefix} ` : ""}
          {formatRelative(date, now)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{formatDateTime(date)}</TooltipContent>
    </Tooltip>
  );
}

/** Filter control with counts. Radio semantics: one option is selected. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex max-w-full gap-1 overflow-x-auto rounded-md border border-line bg-bg/60 p-1",
        className,
      )}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-body-sm sm:gap-2 sm:px-3 font-semibold transition-colors duration-fast",
              selected ? "bg-raised text-fg shadow-[inset_0_0_0_1px_rgb(var(--c-line-strong))]" : "text-fg-2 hover:text-fg",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span
                className={cn(
                  "num rounded-sm px-1.5 text-caption",
                  selected ? "bg-gold/[0.16] text-gold" : "bg-raised text-fg-3",
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Token logo with a monogram fallback. */
export function TokenIcon({
  symbol,
  logo,
  size = 32,
  className,
}: {
  symbol: string;
  logo?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt=""
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className={cn("shrink-0 rounded-full bg-raised object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-raised font-semibold text-fg-2 ring-1 ring-line-strong",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
    >
      {symbol.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "?"}
    </span>
  );
}

/** Label/value row used in definition lists. */
export function MetaRow({
  label,
  children,
  className,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-2", className)}>
      <dt className="text-body-sm text-fg-3">{label}</dt>
      <dd className="num min-w-0 text-right text-body-sm text-fg">{children}</dd>
    </div>
  );
}
