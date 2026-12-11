"use client";

import type { Endpoint } from "@hookrelay/shared";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/shared/ui/button";
import { deleteEndpoint } from "../api/endpoints-api";

interface EndpointListProps {
  endpoints: Endpoint[];
  onDeleted: (id: string) => void;
}

export function EndpointList({ endpoints, onDeleted }: EndpointListProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyAnnouncement, setCopyAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!copiedId) {
      return;
    }

    const timer = window.setTimeout(() => setCopiedId(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  async function handleCopy(endpoint: Endpoint) {
    setError(null);

    try {
      await navigator.clipboard.writeText(`${window.location.origin}/h/${endpoint.slug}`);
      setCopiedId(endpoint.id);
      setCopyAnnouncement(`Webhook URL for ${endpoint.name} copied.`);
    } catch {
      setError("Could not copy the webhook URL.");
    }
  }

  async function handleDelete(endpoint: Endpoint) {
    if (!window.confirm(`Delete "${endpoint.name}"? Its captured requests will also be deleted.`)) {
      return;
    }

    setDeletingId(endpoint.id);
    setError(null);

    try {
      await deleteEndpoint(endpoint.id);
      onDeleted(endpoint.id);
    } catch {
      setError("Could not delete the endpoint. Please try again.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className="sr-only">
        {copyAnnouncement}
      </p>

      <ul className="flex flex-col gap-3">
        {endpoints.map((endpoint) => (
          <li key={endpoint.id} className="rounded-card border border-border bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-medium">{endpoint.name}</h3>
                <p className="mt-1 font-mono text-xs break-all text-muted">/h/{endpoint.slug}</p>
                <p className="mt-1 text-xs break-all text-muted">
                  {endpoint.destinationUrl
                    ? `Forwards to ${endpoint.destinationUrl}`
                    : "No destination yet."}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Created{" "}
                  <time dateTime={endpoint.createdAt}>
                    {new Date(endpoint.createdAt).toLocaleDateString()}
                  </time>
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <ButtonLink
                  href={`/requests/?endpoint=${encodeURIComponent(endpoint.id)}`}
                  size="sm"
                  variant="primary"
                >
                  Requests
                </ButtonLink>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={
                    copiedId === endpoint.id
                      ? `Copied webhook URL for ${endpoint.name}`
                      : `Copy webhook URL for ${endpoint.name}`
                  }
                  onClick={() => {
                    void handleCopy(endpoint);
                  }}
                >
                  {copiedId === endpoint.id ? "Copied" : "Copy URL"}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={deletingId === endpoint.id}
                  aria-label={`Delete ${endpoint.name}`}
                  onClick={() => {
                    void handleDelete(endpoint);
                  }}
                >
                  {deletingId === endpoint.id ? "Deleting…" : "Delete"}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
