"use client";

import type { Endpoint } from "@hookrelay/shared";
import { useEffect, useState } from "react";
import { fetchCurrentUser } from "@/features/auth";
import { Button, ButtonLink } from "@/shared/ui/button";
import { listEndpoints } from "../api/endpoints-api";
import { CreateEndpointForm } from "./create-endpoint-form";
import { EndpointList } from "./endpoint-list";

type ScreenState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error" }
  | { status: "ready"; endpoints: Endpoint[] };

export function EndpointsScreen() {
  const [state, setState] = useState<ScreenState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        const user = await fetchCurrentUser(controller.signal);

        if (!active) {
          return;
        }

        if (!user) {
          setState({ status: "signed-out" });
          return;
        }

        const endpoints = await listEndpoints(controller.signal);

        if (active) {
          setState({ status: "ready", endpoints });
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setState({ status: "error" });
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  function handleCreated(endpoint: Endpoint) {
    setState((current) =>
      current.status === "ready"
        ? { status: "ready", endpoints: [endpoint, ...current.endpoints] }
        : current,
    );
  }

  function handleDeleted(id: string) {
    setState((current) =>
      current.status === "ready"
        ? {
            status: "ready",
            endpoints: current.endpoints.filter((endpoint) => endpoint.id !== id),
          }
        : current,
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-muted uppercase">Webhook capture</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Endpoints</h1>
          <p className="mt-2 max-w-prose text-sm text-muted">
            Each endpoint gets a unique URL for senders. Open Requests to inspect what arrives.
          </p>
        </div>
        <ButtonLink href="/" variant="ghost" size="sm">
          Back home
        </ButtonLink>
      </header>

      {state.status === "loading" ? (
        <p aria-live="polite" className="text-sm text-muted">
          Loading endpoints…
        </p>
      ) : null}

      {state.status === "signed-out" ? (
        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="text-sm font-medium">Sign in required</h2>
          <p className="mt-1 text-sm text-muted">
            Sign in with GitHub to create and manage endpoints.
          </p>
          <div className="mt-4">
            <ButtonLink href="/api/auth/github" variant="primary">
              Sign in with GitHub
            </ButtonLink>
          </div>
        </section>
      ) : null}

      {state.status === "error" ? (
        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="text-sm font-medium">Could not load endpoints</h2>
          <p role="alert" className="mt-1 text-sm text-danger">
            Your session may have expired, or the API is unavailable.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Retry
            </Button>
            <ButtonLink href="/api/auth/github" variant="ghost">
              Sign in again
            </ButtonLink>
          </div>
        </section>
      ) : null}

      {state.status === "ready" ? (
        <>
          <CreateEndpointForm onCreated={handleCreated} />

          <section aria-labelledby="endpoints-heading" className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2 id="endpoints-heading" className="text-sm font-medium">
                Your endpoints
              </h2>
              <span className="text-xs text-muted">
                {state.endpoints.length} {state.endpoints.length === 1 ? "endpoint" : "endpoints"}
              </span>
            </div>

            {state.endpoints.length === 0 ? (
              <div className="rounded-card border border-dashed border-border p-6 text-center">
                <p className="text-sm font-medium">No endpoints yet</p>
                <p className="mt-1 text-sm text-muted">
                  Create your first endpoint above to get a webhook URL.
                </p>
              </div>
            ) : (
              <EndpointList endpoints={state.endpoints} onDeleted={handleDeleted} />
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
