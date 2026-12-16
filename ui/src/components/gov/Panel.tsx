import * as React from "react";
import { cn } from "@/lib/utils";

type PanelVariant = "default" | "inset" | "highlight";

const variantClass: Record<PanelVariant, string> = {
  default: "bg-surface border border-line",
  inset: "bg-bg/60 border border-line",
  highlight: "bg-surface border border-gold/45 shadow-[0_0_0_1px_rgb(var(--c-gold)/0.08)]",
};

export interface PanelProps extends React.HTMLAttributes<HTMLElement> {
  as?: "section" | "div" | "aside" | "article";
  variant?: PanelVariant;
  padded?: boolean;
}

/** The one container style. Replaces .main-container and shadcn Card. */
export function Panel({
  as: Tag = "section",
  variant = "default",
  padded = true,
  className,
  ...props
}: PanelProps) {
  return (
    <Tag
      className={cn("rounded-lg", variantClass[variant], padded && "p-4 sm:p-6", className)}
      {...props}
    />
  );
}

export interface PanelHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Heading level for the title (default h2). */
  level?: 2 | 3;
  id?: string;
  className?: string;
}

export function PanelHeader({
  title,
  description,
  actions,
  level = 2,
  id,
  className,
}: PanelHeaderProps) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div
      className={cn("mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2", className)}
    >
      <div className="min-w-0">
        <H id={id} className={cn(level === 2 ? "text-h2" : "text-h3", "text-fg")}>
          {title}
        </H>
        {description && <p className="mt-1 text-body-sm text-fg-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Page title block: Cinzel H1, short description, optional actions. */
export function PageHeader({
  title,
  description,
  actions,
  meta,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="display-title text-display sm:text-display-lg">{title}</h1>
        {description && (
          <p className="mt-2 max-w-reading text-body text-fg-2">{description}</p>
        )}
        {meta && <div className="mt-3">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
