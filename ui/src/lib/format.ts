/**
 * Display formatting shared across the app. Everything that turns a raw
 * on-chain value into text goes through here so numbers, addresses and
 * dates read the same on every page.
 */

const TOKEN_DECIMALS = 18;

/** Parse a decimal string, hex string, number or bigint into a bigint. */
export function toBigInt(value: string | number | bigint | null | undefined): bigint {
  if (value === null || value === undefined || value === "") return 0n;
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

/** Whole tokens as a JS number (fine for display; not for arithmetic on chain). */
export function toTokenNumber(raw: bigint, decimals: number = TOKEN_DECIMALS): number {
  const divisor = 10n ** BigInt(decimals);
  const whole = raw / divisor;
  const frac = raw % divisor;
  return Number(whole) + Number(frac) / Number(divisor);
}

const fullFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Voting power / token count, whole units: "4,310,537". */
export function formatVotes(raw: bigint): string {
  const value = toTokenNumber(raw);
  // Don't round real but fractional power down to "0".
  if (raw > 0n && value < 1) return "<1";
  return fullFmt.format(Math.round(value));
}

/** Compact token count: "4.31M", "595.8K", "1,108". */
export function formatVotesCompact(raw: bigint): string {
  return formatCompact(toTokenNumber(raw));
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${trim(value / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `${trim(value / 1_000_000)}M`;
  if (abs >= 10_000) return `${trim(value / 1_000)}K`;
  return fullFmt.format(Math.round(value));
}

function trim(n: number): string {
  return n.toFixed(n >= 100 ? 1 : 2).replace(/\.?0+$/, "");
}

/** Percentage with sensible precision: "52.2%", "<0.1%", "100%". */
export function formatPercent(fraction: number): string {
  if (!Number.isFinite(fraction) || fraction <= 0) return "0%";
  const pct = fraction * 100;
  if (pct < 0.1) return "<0.1%";
  if (pct >= 99.95 && pct < 100) return ">99.9%";
  if (pct >= 10) return `${pct.toFixed(pct >= 100 ? 0 : 1).replace(/\.0$/, "")}%`;
  return `${pct.toFixed(1)}%`;
}

const usd2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** USD value. Under a cent shows "<$0.01". */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value > 0 && value < 0.01) return "<$0.01";
  return usd2.format(value);
}

/** Unit price: more decimals for small prices. */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  const digits = value >= 1 ? 2 : value >= 0.01 ? 4 : 6;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Token balance with decimals chosen by magnitude (always consistent per range). */
export function formatTokenBalance(raw: bigint, decimals: number): string {
  const value = toTokenNumber(raw, decimals);
  const abs = Math.abs(value);
  const max = abs >= 1000 ? 2 : abs >= 1 ? 4 : 6;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: abs >= 1000 ? 2 : 0,
    maximumFractionDigits: max,
  });
}

/** Normalise a Starknet address to 0x + 64 hex chars, lowercase. */
export function padAddress(address: string): string {
  const hex = address.toLowerCase().replace(/^0x/, "").replace(/^0+/, "");
  return `0x${hex.padStart(64, "0")}`;
}

/** Same address in its shortest form (no leading zeros) for comparisons. */
export function normalizeAddress(address: string): string {
  const hex = address.toLowerCase().replace(/^0x/, "").replace(/^0+/, "");
  return `0x${hex || "0"}`;
}

export function sameAddress(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return normalizeAddress(a) === normalizeAddress(b);
}

export function isZeroAddress(address?: string | null): boolean {
  return !address || normalizeAddress(address) === "0x0";
}

/** Middle-truncated address/hash: "0x6f54…2c18". */
export function shortHex(value: string, head = 4, tail = 4): string {
  const v = value.startsWith("0x") ? value : `0x${value}`;
  if (v.length <= 2 + head + tail + 1) return v;
  return `${v.slice(0, 2 + head)}…${v.slice(-tail)}`;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
});
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export function formatDate(date: Date): string {
  return dateFmt.format(date);
}
export function formatDateTime(date: Date): string {
  return dateTimeFmt.format(date);
}
export function formatTime(date: Date): string {
  return timeFmt.format(date);
}

/** "3d 1h", "4h 12m", "8m", "<1m". A negative duration (a passed deadline) clamps to "<1m". */
export function formatDuration(ms: number): string {
  const abs = Math.max(0, ms);
  const minutes = Math.floor(abs / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m`;
  return "<1m";
}

/** "in 3d 1h" / "3d 1h ago". Uses calendar dates beyond a week. */
export function formatRelative(date: Date, now: number = Date.now()): string {
  const diff = date.getTime() - now;
  const week = 7 * 24 * 3600 * 1000;
  if (Math.abs(diff) > week) return formatDate(date);
  return diff >= 0 ? `in ${formatDuration(diff)}` : `${formatDuration(-diff)} ago`;
}

/** Seconds to a human duration for governance params: "1 hour", "5 days". */
export function formatSeconds(seconds: number): string {
  if (seconds % 86400 === 0) {
    const d = seconds / 86400;
    return `${d} day${d === 1 ? "" : "s"}`;
  }
  if (seconds % 3600 === 0) {
    const h = seconds / 3600;
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const m = Math.round(seconds / 60);
  return `${m} minute${m === 1 ? "" : "s"}`;
}
