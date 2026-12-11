import { StatusBadge } from "./status-badge";

/** A compact, product-specific illustration of the request journey. */
export function RelayTrace() {
  return (
    <aside
      aria-labelledby="relay-trace-heading"
      className="rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted">Example journey</p>
          <h2 id="relay-trace-heading" className="mt-1 text-base font-medium">
            One request, end to end
          </h2>
        </div>
        <StatusBadge tone="success">Delivered</StatusBadge>
      </div>

      <ol className="mt-6 flex flex-col border-l border-border pl-5">
        <li className="relative pb-6">
          <span
            aria-hidden="true"
            className="absolute top-1 -left-6 size-2 rounded-full bg-muted ring-4 ring-surface"
          />
          <p className="font-mono text-xs text-muted">Sender</p>
          <p className="mt-1 font-mono text-sm break-all">POST /h/7k2m9q4x</p>
          <p className="mt-1 text-xs text-muted">Accepted 202</p>
        </li>

        <li className="relative pb-6">
          <span
            aria-hidden="true"
            className="absolute top-1 -left-6 size-2 rounded-full bg-primary ring-4 ring-surface"
          />
          <p className="font-mono text-xs text-muted">HookRelay</p>
          <p className="mt-1 text-sm">Captured, queued and signed</p>
          <p className="mt-1 font-mono text-xs text-muted">Attempt 1 of 5</p>
        </li>

        <li className="relative">
          <span
            aria-hidden="true"
            className="absolute top-1 -left-6 size-2 rounded-full bg-success ring-4 ring-surface"
          />
          <p className="font-mono text-xs text-muted">Your server</p>
          <p className="mt-1 font-mono text-sm break-all">https://api.example.com/hooks</p>
          <p className="mt-1 text-xs text-success">200 OK · 184 ms</p>
        </li>
      </ol>

      <p className="mt-6 border-t border-border pt-4 text-xs text-muted">
        Five attempts, HMAC-SHA256 signatures, replayable at any time.
      </p>
    </aside>
  );
}
