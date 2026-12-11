import {
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  Hourglass,
  HelpCircle,
  Trophy,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProposalStatus, StatusKind } from "@/lib/proposals";

const STYLE: Record<
  StatusKind,
  { className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  active: { className: "bg-for/[0.14] text-for border-for/40", Icon: CircleDot },
  pending: { className: "bg-abstain/[0.14] text-abstain border-abstain/35", Icon: Clock },
  succeeded: { className: "bg-gold/[0.14] text-gold border-gold/40", Icon: Trophy },
  queued: { className: "bg-info/[0.14] text-info border-info/40", Icon: Hourglass },
  executed: { className: "bg-for/[0.14] text-for border-for/40", Icon: CheckCircle2 },
  defeated: { className: "bg-against/[0.14] text-against border-against/40", Icon: XCircle },
  canceled: { className: "bg-abstain/[0.14] text-abstain border-abstain/35", Icon: Ban },
  expired: { className: "bg-abstain/[0.14] text-abstain border-abstain/35", Icon: Clock },
  unknown: { className: "bg-abstain/[0.14] text-abstain border-abstain/35", Icon: HelpCircle },
};

/**
 * Proposal status: one colour, icon and word per state, everywhere.
 * `reason` (e.g. "Quorum not reached") follows the badge as plain text.
 */
export function StatusBadge({
  status,
  size = "sm",
  showReason = true,
  className,
}: {
  status: ProposalStatus;
  size?: "sm" | "md";
  showReason?: boolean;
  className?: string;
}) {
  const { className: tone, Icon } = STYLE[status.kind];
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-2 gap-y-1", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-sm border font-semibold",
          size === "sm" ? "h-6 px-2 text-caption" : "h-7 px-2.5 text-body-sm",
          tone,
        )}
      >
        {status.kind === "active" ? (
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inset-0 animate-live-pulse rounded-full bg-for" />
          </span>
        ) : (
          <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />
        )}
        {status.label}
      </span>
      {showReason && status.reason && (
        <span className={cn("text-fg-2", size === "sm" ? "text-caption" : "text-body-sm")}>
          <span aria-hidden="true">— </span>
          {status.reason}
        </span>
      )}
    </span>
  );
}

/** Warning chip for proposals whose calldata fails on-chain. */
export function InvalidCalldataChip({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-sm border border-warn/40 bg-warn/[0.14] px-2 text-caption font-semibold text-warn",
        className,
      )}
    >
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      Can't be executed
    </span>
  );
}

/** Small chip for the connected user's own vote. */
export function YouVotedChip({ choice }: { choice: string }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-sm border border-line-strong px-2 text-caption font-semibold text-fg-2">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      You voted {choice}
    </span>
  );
}
