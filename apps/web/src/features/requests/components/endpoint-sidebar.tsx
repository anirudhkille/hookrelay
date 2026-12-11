"use client";

import type { Endpoint } from "@hookrelay/shared";
import { ButtonLink } from "@/shared/ui/button";

interface EndpointSidebarProps {
  endpoints: Endpoint[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function EndpointSidebar({ endpoints, selectedId, onSelect }: EndpointSidebarProps) {
  return (
    <aside className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium text-muted">Endpoints</h2>
        <ButtonLink href="/endpoints/" size="sm" variant="ghost">
          Manage
        </ButtonLink>
      </div>

      <nav aria-label="Endpoints" className="flex flex-col gap-1">
        {endpoints.map((endpoint) => {
          const selected = endpoint.id === selectedId;

          return (
            <button
              key={endpoint.id}
              type="button"
              aria-pressed={selected}
              className={`rounded-control border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none ${
                selected
                  ? "border-primary/50 bg-surface-hover text-foreground"
                  : "border-transparent text-muted hover:border-border hover:bg-surface hover:text-foreground"
              }`}
              onClick={() => onSelect(endpoint.id)}
            >
              <span className="block truncate text-sm font-medium">{endpoint.name}</span>
              <span className="mt-0.5 block truncate font-mono text-xs">/h/{endpoint.slug}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
