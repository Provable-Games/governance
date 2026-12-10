import * as React from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Loading placeholder at the size of the content it stands in for. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("skeleton", className)} {...props} />;
}

/** Announces a loading region to assistive tech while skeletons show. */
export function LoadingRegion({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-4 py-10 text-center sm:py-14",
        className,
      )}
    >
      {Icon && <Icon className="mb-3 h-8 w-8 text-fg-3" aria-hidden="true" />}
      <p className="font-display text-h2 text-fg">{title}</p>
      {description && <p className="mt-2 max-w-md text-body-sm text-fg-2">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  error,
  onRetry,
  fallback,
  className,
  compact = false,
}: {
  title?: string;
  description?: React.ReactNode;
  error?: Error | null;
  onRetry?: () => void;
  /** e.g. a link to the explorer when our data source is down. */
  fallback?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border border-against/40 bg-against/[0.06]",
        compact ? "p-4" : "px-4 py-8 text-center sm:px-8",
        className,
      )}
    >
      <div className={cn("flex gap-3", !compact && "flex-col items-center")}>
        <AlertTriangle
          className={cn("shrink-0 text-against", compact ? "mt-0.5 h-5 w-5" : "h-7 w-7")}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-h3 text-fg">{title}</p>
          {description && <p className="mt-1 text-body-sm text-fg-2">{description}</p>}
          {(onRetry || fallback) && (
            <div
              className={cn(
                "mt-4 flex flex-wrap items-center gap-3",
                !compact && "justify-center",
              )}
            >
              {onRetry && (
                <Button variant="secondary" size="sm" onClick={onRetry}>
                  <RotateCw /> Try again
                </Button>
              )}
              {fallback}
            </div>
          )}
          {error?.message && (
            <details className={cn("mt-4 text-caption text-fg-3", !compact && "mx-auto max-w-md")}>
              <summary className="cursor-pointer select-none hover:text-fg-2">
                Technical details
              </summary>
              <code className="mt-2 block break-all rounded-sm bg-bg/60 p-2 text-left font-mono">
                {error.message}
              </code>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
