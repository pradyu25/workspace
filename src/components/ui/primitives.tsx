"use client";

import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Inbox, RefreshCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ScheduleHealth } from "@/lib/domain/deadlines";

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        background: "var(--brand-mark-bg)",
        color: "var(--brand-mark-fg)",
      }}
      className="relative inline-grid shrink-0 place-items-center rounded-xl border border-[var(--border-chrome)] shadow-[var(--shadow-sm)]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="2.1">
        <path d="M5 12.5 9.5 8 14 12.5 19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 17h14" strokeOpacity="0.45" strokeLinecap="round" />
      </svg>
      <span
        className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[var(--bg-sidebar)]"
        style={{ background: "var(--accent-bar)" }}
      />
    </span>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "subtle";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium tracking-[-0.01em] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99]",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-9 px-3.5 text-sm",
        size === "lg" && "h-11 px-5 text-sm font-semibold",
        variant === "primary" &&
          "bg-[var(--primary)] text-[var(--primary-text)] hover:bg-[var(--primary-hover)] shadow-[var(--shadow-sm)]",
        variant === "secondary" &&
          "border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[var(--border-chrome)] hover:bg-[var(--bg-subtle)]",
        variant === "subtle" &&
          "bg-[var(--bg-subtle)] text-[var(--text-main)] hover:bg-[var(--border-default)]",
        variant === "ghost" &&
          "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]",
        variant === "danger" &&
          "bg-[var(--danger)] text-white hover:opacity-90",
        className
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-main)] placeholder:text-[var(--text-subtle)] transition-colors focus:border-[var(--border-chrome)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-bar)]/25",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-subtle)] transition-colors focus:border-[var(--border-chrome)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-bar)]/25",
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-main)] transition-colors focus:border-[var(--border-chrome)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-bar)]/25",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("chrome-card rounded-xl", className)}>
      {children}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "primary" | "success" | "warning" | "danger" | "review";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-transparent px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums",
        tone === "neutral" && "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]",
        tone === "primary" && "border-[var(--primary)]/25 bg-[var(--primary-soft)] text-[var(--primary-ink)]",
        tone === "success" && "border-[var(--success)]/20 bg-[var(--success-soft)] text-[var(--success)]",
        tone === "warning" && "border-[var(--warning)]/25 bg-[var(--warning-soft)] text-[var(--warning)]",
        tone === "danger" && "border-[var(--danger)]/25 bg-[var(--danger-soft)] text-[var(--danger)]",
        tone === "review" && "border-[var(--review)]/25 bg-[var(--review-soft)] text-[var(--review)]",
        className
      )}
    >
      {children}
    </span>
  );
}

const HEALTH_META: Record<
  ScheduleHealth,
  { label: string; tone: "success" | "primary" | "warning" | "danger" | "review" | "neutral" }
> = {
  on_track: { label: "On track", tone: "success" },
  upcoming: { label: "Upcoming", tone: "primary" },
  due_today: { label: "Due today", tone: "warning" },
  at_risk: { label: "At risk", tone: "warning" },
  overdue: { label: "Overdue", tone: "danger" },
  blocked: { label: "Blocked", tone: "danger" },
  completed_on_time: { label: "Completed on time", tone: "success" },
  completed_late: { label: "Completed late", tone: "warning" },
};

export function ScheduleHealthBadge({ health }: { health: ScheduleHealth }) {
  const meta = HEALTH_META[health] ?? HEALTH_META.on_track;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-default)] pb-5">
      <div className="min-w-0">
        {eyebrow && (
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-ink)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-bar)]" />
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.025em] text-[var(--text-main)] sm:text-[26px]">
          {title}
        </h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const isConfig =
    message.toLowerCase().includes("not configured") ||
    message.toLowerCase().includes("database_url") ||
    message.toLowerCase().includes("authentication required");

  return (
    <div
      role="alert"
      className={cn(
        "mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        isConfig
          ? "border-[var(--warning)]/30 bg-[var(--warning-soft)] text-[var(--warning)]"
          : "border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[var(--danger)]"
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">
            {isConfig ? "Workspace connection pending" : message}
          </p>
          {isConfig && (
            <p className="mt-0.5 text-xs opacity-90">
              Sign in or ask your workspace administrator to finish connecting authentication and storage to load live records.
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-[240px] place-items-center px-6 py-10 text-center">
      <div className="max-w-sm">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--primary-ink)]">
          {icon ?? <Inbox className="h-5 w-5" />}
        </span>
        <h3 className="mt-4 text-sm font-semibold text-[var(--text-main)]">{title}</h3>
        <p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">{description}</p>
        {action && <div className="mt-5 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]"
        />
      ))}
    </div>
  );
}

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
  children: ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            key="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)] p-6 shadow-[var(--shadow-lg)]",
              maxWidth
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id={titleId} className="text-lg font-semibold tracking-[-0.015em] text-[var(--text-main)]">
                  {title}
                </h2>
                {description && (
                  <p id={descId} className="mt-1 text-sm text-[var(--text-muted)]">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-chrome)] bg-[var(--bg-elevated)] shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-default)] px-6 py-4">
              <div className="min-w-0">
                <h2 id={titleId} className="truncate text-base font-semibold text-[var(--text-main)]">
                  {title}
                </h2>
                {subtitle && <p className="mt-0.5 text-xs text-[var(--text-subtle)]">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close inspector"
                className="rounded-lg p-1.5 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
  danger = false,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} description={description} maxWidth="max-w-md">
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
