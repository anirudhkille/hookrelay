import type { ReactNode } from "react";

interface KickerProps {
  children: ReactNode;
}

/** A small section marker that echoes the relay line used on the landing page. */
export function Kicker({ children }: KickerProps) {
  return (
    <p className="flex items-center gap-2 font-mono text-xs text-muted">
      <span aria-hidden="true" className="h-px w-6 bg-border" />
      {children}
    </p>
  );
}
