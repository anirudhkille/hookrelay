import type { ReactNode } from "react";

type StatusTone = "success" | "warning" | "danger" | "muted";

const toneClasses: Record<StatusTone, { dot: string; text: string; border: string }> = {
  success: { dot: "bg-success", text: "text-success", border: "border-success/30" },
  warning: { dot: "bg-warning", text: "text-warning", border: "border-warning/30" },
  danger: { dot: "bg-danger", text: "text-danger", border: "border-danger/30" },
  muted: { dot: "bg-muted", text: "text-muted", border: "border-border" },
};

interface StatusBadgeProps {
  tone: StatusTone;
  children: ReactNode;
}

/** Status is always icon plus label, never colour alone. */
export function StatusBadge({ tone, children }: StatusBadgeProps) {
  const classes = toneClasses[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-badge border px-2 py-0.5 text-xs font-medium ${classes.border} ${classes.text}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${classes.dot}`} />
      {children}
    </span>
  );
}
