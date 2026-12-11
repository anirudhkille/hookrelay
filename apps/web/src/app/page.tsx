import { AuthPanel } from "@/features/auth";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <p className="font-mono text-xs tracking-widest text-muted uppercase">
        Webhook capture and relay
      </p>

      <h1 className="text-3xl font-semibold tracking-tight">HookRelay</h1>

      <p className="max-w-prose text-base text-muted">
        Capture, inspect and replay webhooks, with automatic retries and signed delivery.
      </p>

      <section className="rounded-card border border-border bg-surface p-4">
        <h2 className="text-sm font-medium">Project status</h2>
        <p className="mt-1 text-sm text-muted">
          GitHub sign-in is live. Create an endpoint to get a webhook URL; captured requests can be
          inspected now. Relay and replay land next. The API health check is available at{" "}
          <a
            className="font-mono text-primary underline-offset-4 hover:underline"
            href="/api/health"
          >
            /api/health
          </a>
          .
        </p>

        <div className="mt-4 border-t border-border pt-4">
          <AuthPanel />
        </div>
      </section>
    </main>
  );
}
