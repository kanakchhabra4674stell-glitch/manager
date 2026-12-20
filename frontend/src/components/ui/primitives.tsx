import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2, Info, Loader2, X } from "lucide-react";

/* ---------------- Button ---------------- */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/30 disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
  {
    variants: {
      variant: {
        primary: "bg-navy text-white hover:bg-navy-hover shadow-subtle",
        forest: "bg-forest text-white hover:bg-forest-hover shadow-subtle",
        danger: "bg-crimson text-white hover:bg-[#822323] shadow-subtle",
        outline: "border border-border bg-surface text-ink hover:bg-surface-muted hover:border-border-strong",
        ghost: "text-ink-secondary hover:bg-surface-muted hover:text-ink",
        subtle: "bg-surface-muted text-ink hover:bg-[#E7E4DC]",
      },
      size: {
        sm: "h-7 px-2.5 text-[12px]",
        md: "h-8 px-3",
        lg: "h-9 px-4 text-[13.5px]",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "outline",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  )
);
Button.displayName = "Button";

/* ---------------- Panel / Card ---------------- */
export function Panel({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-surface shadow-subtle",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3",
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="text-[13.5px] font-semibold text-ink tracking-[-0.01em]">{title}</h3>
        {description && (
          <p className="mt-0.5 text-[12px] text-ink-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------------- Badge ---------------- */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium leading-4 border whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-surface-muted text-ink-secondary border-border",
        navy: "bg-navy-soft text-navy border-[#C9D6E5]",
        forest: "bg-forest-soft text-forest border-[#C3DBCF]",
        amber: "bg-amber-soft text-amber border-amber-border",
        crimson: "bg-crimson-soft text-crimson border-crimson-border",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  }
);

export function Badge({
  tone,
  className,
  children,
}: {
  tone?: VariantProps<typeof badgeVariants>["tone"];
  className?: string;
  children: React.ReactNode;
}) {
  return <span className={cn(badgeVariants({ tone }), className)}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "completed":
      return (
        <Badge tone="forest">
          <span className="h-1.5 w-1.5 rounded-full bg-forest" />
          Completed
        </Badge>
      );
    case "scheduled":
      return (
        <Badge tone="navy">
          <span className="h-1.5 w-1.5 rounded-full bg-navy" />
          Scheduled
        </Badge>
      );
    case "moved":
      return (
        <Badge tone="amber">
          <span className="h-1.5 w-1.5 rounded-full bg-amber" />
          Moved
        </Badge>
      );
    case "at_risk":
      return (
        <Badge tone="amber">
          <span className="h-1.5 w-1.5 rounded-full bg-amber" />
          At Risk
        </Badge>
      );
    case "cancelled":
      return (
        <Badge tone="crimson">
          <span className="h-1.5 w-1.5 rounded-full bg-crimson" />
          Cancelled
        </Badge>
      );
    default:
      return <Badge tone="neutral">{status}</Badge>;
  }
}

export function PriorityBadge({ priority }: { priority: string }) {
  switch (priority) {
    case "critical":
      return <Badge tone="crimson">Critical</Badge>;
    case "high":
      return <Badge tone="navy">High</Badge>;
    case "medium":
      return <Badge tone="neutral">Medium</Badge>;
    default:
      return <Badge tone="neutral" className="text-ink-muted">Low</Badge>;
  }
}

/* ---------------- Inputs ---------------- */
export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-8 w-full rounded-md border border-border bg-surface px-2.5 text-[13px] text-ink placeholder:text-ink-muted/75 focus:border-navy focus:outline-none focus:ring-1 focus:ring-navy/25",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "h-8 rounded-md border border-border bg-surface px-2.5 pr-7 text-[13px] text-ink focus:border-navy focus:outline-none focus:ring-1 focus:ring-navy/25",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

/* ---------------- Alert ---------------- */
export function AlertBanner({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: "info" | "success" | "warning" | "error";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: "bg-navy-soft/70 border-[#C9D6E5] text-navy",
    success: "bg-forest-soft border-[#C3DBCF] text-forest",
    warning: "bg-amber-soft border-amber-border text-[#7C4F0E]",
    error: "bg-crimson-soft border-crimson-border text-crimson",
  };
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertCircle;
  return (
    <div className={cn("flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-[12.5px]", styles[tone], className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold leading-snug">{title}</p>}
        <div className={cn("leading-relaxed", title && "mt-0.5 opacity-95")}>{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Loading & Empty ---------------- */
export function LoadingState({ label = "Loading festival data…" }: { label?: string }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-ink-muted">
      <Loader2 className="h-5 w-5 animate-spin text-navy" />
      <p className="text-[13px]">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-border bg-surface-muted text-ink-muted">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <p className="text-[13.5px] font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-[12.5px] text-ink-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------------- Page Header ---------------- */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-[13px] text-ink-secondary">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------------- Modal / Dialog ---------------- */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="fixed inset-0 bg-ink/30" aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        aria-describedby={description ? "modal-description" : undefined}
        className={cn(
          "relative z-10 flex max-h-[calc(100vh-1rem)] max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-panel",
          maxWidth
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-[15px] font-semibold text-ink">{title}</h2>
            {description && <p id="modal-description" className="mt-0.5 text-[12px] text-ink-muted">{description}</p>}
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Progress Bar ---------------- */
export function MeterBar({
  value,
  tone = "navy",
  className,
}: {
  value: number;
  tone?: "navy" | "forest" | "amber" | "crimson";
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const color = {
    navy: "bg-navy",
    forest: "bg-forest",
    amber: "bg-amber",
    crimson: "bg-crimson",
  }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-sm bg-surface-muted", className)}>
      <div className={cn("h-full transition-all duration-300", color)} style={{ width: `${clamped}%` }} />
    </div>
  );
}
