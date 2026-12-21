"use client";

import type { Endpoint, RequestCursor, RequestSummary } from "@hookrelay/shared";
import { useEffect, useState } from "react";
import { formatDateTime } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";

type RequestsListState = "loading" | "ready" | "error";

interface RequestListProps {
  endpoint: Endpoint;
  requests: RequestSummary[];
  selectedId: string | null;
  state: RequestsListState;
  nextCursor: RequestCursor | null;
  loadingMore: boolean;
  moreError: string | null;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

export function RequestList({
  endpoint,
  requests,
  selectedId,
  state,
  nextCursor,
  loadingMore,
  moreError,
  onSelect,
  onLoadMore,
  onRetry,
}: RequestListProps) {
  const [copied, setCopied] = useState(false);
  const [copyAnnouncement, setCopyAnnouncement] = useState("");

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyWebhookUrl() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/h/${endpoint.slug}`);
      setCopied(true);
      setCopyAnnouncement("Webhook URL copied to clipboard.");
    } catch {
      setCopied(false);
      setCopyAnnouncement("Could not copy the webhook URL.");
    }
  }

  if (state === "loading") {
    return (
      <div className="p-3">
        <p role="status" className="sr-only">
          Loading requests…
        </p>
        <ul aria-hidden="true" className="flex animate-pulse flex-col gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <li
              key={index}
              className="flex flex-col gap-2 rounded-control border border-border p-3"
            >
              <div className="flex items-center gap-2">
                <span className="h-5 w-12 rounded-badge bg-surface-hover" />
                <span className="h-4 min-w-0 flex-1 rounded-badge bg-surface-hover" />
              </div>
              <span className="h-3 w-28 rounded-badge bg-surface-hover" />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="p-4">
        <p role="alert" className="text-sm text-danger">
          Could not load requests.
        </p>
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="p-4 text-center">
        <p className="text-sm font-medium">No requests yet</p>
        <p className="mt-1 text-sm text-muted">Send a test webhook to start capturing requests.</p>
        <p className="mt-3 font-mono text-xs break-all text-muted">/h/{endpoint.slug}</p>
        <div className="mt-4">
          <Button
            size="sm"
            variant="secondary"
            aria-label={copied ? "Webhook URL copied" : `Copy webhook URL for ${endpoint.name}`}
            onClick={() => void copyWebhookUrl()}
          >
            {copied ? "Copied" : "Copy webhook URL"}
          </Button>
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {copyAnnouncement}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <ul className="flex flex-col">
        {requests.map((request) => {
          const selected = request.id === selectedId;

          return (
            <li key={request.id} className="border-b border-border last:border-b-0">
              <button
                type="button"
                aria-current={selected ? "true" : undefined}
                className={`flex w-full flex-col gap-1 px-3 py-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset motion-reduce:transition-none ${
                  selected ? "bg-surface-hover" : "hover:bg-surface-hover"
                }`}
                onClick={() => onSelect(request.id)}
              >
                <span className="flex items-center gap-2">
                  <span className="rounded-badge border border-border px-1.5 py-0.5 font-mono text-xs font-medium">
                    {request.method}
                  </span>
                  <span className="truncate font-mono text-xs text-muted">{request.path}</span>
                </span>
                <time className="text-xs text-muted" dateTime={request.receivedAt}>
                  {formatDateTime(request.receivedAt)}
                </time>
              </button>
            </li>
          );
        })}
      </ul>

      {moreError ? (
        <p role="alert" className="border-t border-border p-3 text-xs text-danger">
          {moreError}
        </p>
      ) : null}

      {nextCursor ? (
        <div className="border-t border-border p-3" aria-busy={loadingMore}>
          <Button size="sm" variant="secondary" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? "Loading…" : "Load older"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
