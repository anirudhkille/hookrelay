"use client";

import type { Delivery, RequestDetail } from "@hookrelay/shared";
import { formatDateTime } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/ui/status-badge";

type RequestDetailState = "idle" | "loading" | "ready" | "error";

interface RequestDetailProps {
  request: RequestDetail | null;
  state: RequestDetailState;
  canReplay: boolean;
  replaying: boolean;
  replayError: string | null;
  replayNotice: string | null;
  onBack: () => void;
  onRetry: () => void;
  onReplay: () => void;
}

function deliveryTone(status: string): "success" | "warning" | "danger" | "muted" {
  if (["succeeded", "delivered", "success"].includes(status)) {
    return "success";
  }

  if (["pending", "retrying", "queued"].includes(status)) {
    return "warning";
  }

  if (["failed", "dead"].includes(status)) {
    return "danger";
  }

  return "muted";
}

function deliveryLabel(status: Delivery["status"]): string {
  return status === "success" ? "Delivered" : "Failed";
}

function deliveryErrorLabel(error: string): string {
  const httpStatus = /^http_(\d{3})$/.exec(error);

  if (httpStatus) {
    return `Destination returned HTTP ${httpStatus[1]}.`;
  }

  switch (error) {
    case "timeout":
      return "The destination timed out.";
    case "network_error":
      return "Could not reach the destination.";
    case "invalid_destination":
      return "The destination URL is not allowed.";
    default:
      return error;
  }
}

function DeliveryRow({ delivery }: { delivery: Delivery }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 border-b border-border py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={deliveryTone(delivery.status)}>
            {deliveryLabel(delivery.status)}
          </StatusBadge>
          <span className="text-xs text-muted">Attempt {delivery.attempt}</span>
          {delivery.responseCode === null ? null : (
            <span className="font-mono text-xs text-muted">HTTP {delivery.responseCode}</span>
          )}
          {delivery.durationMs === null ? null : (
            <span className="font-mono text-xs text-muted">{delivery.durationMs} ms</span>
          )}
        </div>
        {delivery.error ? (
          <p className="mt-1 text-xs text-danger">{deliveryErrorLabel(delivery.error)}</p>
        ) : null}
      </div>
      <time className="text-xs text-muted" dateTime={delivery.createdAt}>
        {formatDateTime(delivery.createdAt)}
      </time>
    </li>
  );
}

export function RequestDetailView({
  request,
  state,
  canReplay,
  replaying,
  replayError,
  replayNotice,
  onBack,
  onRetry,
  onReplay,
}: RequestDetailProps) {
  if (state === "loading") {
    return (
      <p aria-live="polite" className="p-4 text-sm text-muted">
        Loading request…
      </p>
    );
  }

  if (state === "error") {
    return (
      <div className="p-4">
        <p role="alert" className="text-sm text-danger">
          Could not load this request.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
          <Button size="sm" variant="ghost" onClick={onBack}>
            Back to requests
          </Button>
        </div>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="hidden p-6 text-center lg:block">
        <p className="text-sm font-medium">Select a request</p>
        <p className="mt-1 text-sm text-muted">
          Choose a captured request to inspect its headers, query and body.
        </p>
      </div>
    );
  }

  const emptyBody = request.body.byteLength === 0;

  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <div className="lg:hidden">
          <Button size="sm" variant="ghost" onClick={onBack}>
            Back to requests
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-badge border border-border px-2 py-0.5 font-mono text-xs font-medium">
              {request.method}
            </span>
            <StatusBadge tone="success">Captured</StatusBadge>
            <time className="text-xs text-muted" dateTime={request.receivedAt}>
              {formatDateTime(request.receivedAt)}
            </time>
          </div>
          <Button
            size="sm"
            variant={canReplay ? "primary" : "secondary"}
            aria-describedby={canReplay ? undefined : "replay-hint"}
            disabled={replaying || !canReplay}
            onClick={onReplay}
          >
            {replaying ? "Queuing…" : "Replay"}
          </Button>
        </div>

        {canReplay ? null : (
          <p id="replay-hint" className="text-xs text-muted">
            Add a destination URL to this endpoint to replay.
          </p>
        )}
        {replayNotice ? (
          <p role="status" className="text-xs text-success">
            {replayNotice}
          </p>
        ) : null}
        {replayError ? (
          <p role="alert" className="text-xs text-danger">
            {replayError}
          </p>
        ) : null}

        <h2 className="font-mono text-sm break-all">{request.path}</h2>
        <p className="text-xs text-muted">
          {request.endpoint.name} · /h/{request.endpoint.slug}
        </p>
      </header>

      <section aria-labelledby="request-headers-heading" className="flex flex-col gap-2">
        <h3 id="request-headers-heading" className="text-sm font-medium">
          Headers
        </h3>
        {request.headers.length === 0 ? (
          <p className="text-sm text-muted">No headers.</p>
        ) : (
          <div
            role="region"
            aria-label="Request headers"
            tabIndex={0}
            className="overflow-x-auto rounded-control border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <table className="w-full min-w-80 text-left text-xs">
              <thead className="bg-surface-hover text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Value
                  </th>
                </tr>
              </thead>
              <tbody>
                {request.headers.map(([name, value], index) => (
                  <tr key={`${name}-${index}`} className="border-t border-border">
                    <th scope="row" className="px-3 py-2 font-mono font-normal break-all">
                      {name}
                    </th>
                    <td className="px-3 py-2 font-mono break-all">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="request-query-heading" className="flex flex-col gap-2">
        <h3 id="request-query-heading" className="text-sm font-medium">
          Query
        </h3>
        {request.query.length === 0 ? (
          <p className="text-sm text-muted">No query parameters.</p>
        ) : (
          <div
            role="region"
            aria-label="Request query parameters"
            tabIndex={0}
            className="overflow-x-auto rounded-control border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <table className="w-full min-w-80 text-left text-xs">
              <thead className="bg-surface-hover text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Value
                  </th>
                </tr>
              </thead>
              <tbody>
                {request.query.map(([name, value], index) => (
                  <tr key={`${name}-${index}`} className="border-t border-border">
                    <th scope="row" className="px-3 py-2 font-mono font-normal break-all">
                      {name}
                    </th>
                    <td className="px-3 py-2 font-mono break-all">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="request-body-heading" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="request-body-heading" className="text-sm font-medium">
            Body
          </h3>
          <span className="font-mono text-xs text-muted">{request.body.byteLength} bytes</span>
        </div>

        {request.body.encoding === "base64" ? (
          <p className="text-xs text-warning">
            This body is not valid UTF-8, so it is shown as base64.
          </p>
        ) : null}

        {emptyBody ? (
          <p className="text-sm text-muted">Empty body.</p>
        ) : (
          <pre
            role="region"
            aria-label="Request body"
            tabIndex={0}
            className={`max-h-[28rem] overflow-auto rounded-control border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              request.body.encoding === "base64" ? "break-all" : "break-words"
            }`}
          >
            {request.body.content}
          </pre>
        )}
      </section>

      <section aria-labelledby="request-deliveries-heading" className="flex flex-col gap-2">
        <h3 id="request-deliveries-heading" className="text-sm font-medium">
          Deliveries
        </h3>
        {request.deliveries.length === 0 ? (
          <p className="text-sm text-muted">
            No delivery attempts yet. Add a destination URL or replay this request.
          </p>
        ) : (
          <ul className="rounded-control border border-border px-3">
            {request.deliveries.map((delivery) => (
              <DeliveryRow key={delivery.id} delivery={delivery} />
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
