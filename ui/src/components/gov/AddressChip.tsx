import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveName } from "@/lib/names";
import { normalizeAddress, shortHex } from "@/lib/format";
import { EXPLORER_NAME, explorerContract, explorerTx } from "@/lib/explorer";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const COARSE = "[@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";

/** Icon button that copies `value` and confirms with a check + live region. */
export function CopyButton({
  value,
  label = "Copy address",
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard can be blocked; nothing useful to show */
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        copy();
      }}
      aria-label={label}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors duration-fast hover:bg-raised hover:text-fg",
        COARSE,
        className,
      )}
    >
      {copied ? <Check className="h-4 w-4 text-for" /> : <Copy className="h-4 w-4" />}
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}

/** External link icon to the block explorer. */
export function ExplorerLink({
  address,
  tx,
  label,
  className,
}: {
  address?: string;
  tx?: string;
  label?: string;
  className?: string;
}) {
  const href = tx ? explorerTx(tx) : explorerContract(address ?? "");
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      aria-label={label ?? `View on ${EXPLORER_NAME} (opens in a new tab)`}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors duration-fast hover:bg-raised hover:text-fg",
        COARSE,
        className,
      )}
    >
      <ExternalLink className="h-4 w-4" />
    </a>
  );
}

/** Deterministic two-tone avatar for addresses without a profile picture. */
function AddressAvatar({ address, size }: { address: string; size: number }) {
  const hex = normalizeAddress(address).slice(2).padStart(12, "0");
  const h1 = parseInt(hex.slice(-6, -3), 16) % 360;
  const h2 = (h1 + 40 + (parseInt(hex.slice(-3), 16) % 120)) % 360;
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full ring-1 ring-line-strong"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, hsl(${h1} 38% 42%), hsl(${h2} 32% 22%))`,
      }}
    />
  );
}

export function Avatar({
  address,
  src,
  size = 28,
}: {
  address: string;
  src?: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full object-cover ring-1 ring-line-strong"
        style={{ width: size, height: size }}
      />
    );
  }
  return <AddressAvatar address={address} size={size} />;
}

/**
 * Who an address is: avatar, resolved name, middle-truncated hex, copy and
 * explorer actions. The full address is always available in a tooltip.
 */
export function AddressChip({
  address,
  usernames,
  size = "md",
  showHex = true,
  showName = true,
  actions = true,
  tx,
  className,
}: {
  address: string;
  usernames?: Map<string, string>;
  size?: "sm" | "md";
  /** Show the short hex under/next to the name. */
  showHex?: boolean;
  /** Show the resolved name; off where a label already names the address. */
  showName?: boolean;
  /** Copy + explorer buttons. */
  actions?: boolean;
  /** Treat `address` as a transaction hash. */
  tx?: boolean;
  className?: string;
}) {
  const resolved = resolveName(address, usernames);
  const profile = resolved.profile;
  const name = showName ? resolved.name : undefined;
  const avatarSize = size === "sm" ? 22 : 32;
  const hex = shortHex(address);

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      {!tx && <Avatar address={address} src={profile?.avatar} size={avatarSize} />}
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="min-w-0 rounded-sm leading-tight">
            {name ? (
              <>
                <span
                  className={cn(
                    "block truncate font-semibold text-fg",
                    size === "sm" ? "text-body-sm" : "text-body-sm sm:text-body",
                  )}
                >
                  {name}
                </span>
                {showHex && (
                  <span className="block truncate font-mono text-caption text-fg-3">{hex}</span>
                )}
              </>
            ) : (
              <span className={cn("block truncate font-mono text-fg-2", "text-body-sm")}>
                {hex}
              </span>
            )}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <span className="break-all font-mono text-caption">{address}</span>
        </TooltipContent>
      </Tooltip>
      {actions && (
        <span className="-ml-1 inline-flex shrink-0">
          <CopyButton value={address} label={tx ? "Copy transaction hash" : "Copy address"} />
          <ExplorerLink address={tx ? undefined : address} tx={tx ? address : undefined} />
        </span>
      )}
    </span>
  );
}
