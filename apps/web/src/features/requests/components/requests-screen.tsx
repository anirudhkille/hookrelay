"use client";

import type { Endpoint, RequestCursor, RequestDetail, RequestSummary } from "@hookrelay/shared";
import { useEffect, useRef, useState } from "react";
import { fetchCurrentUser } from "@/features/auth";
import { listEndpoints } from "@/features/endpoints";
import { AppNav } from "@/shared/ui/app-nav";
import { Button, ButtonLink } from "@/shared/ui/button";
import { Kicker } from "@/shared/ui/kicker";
import { getRequest, listRequests, replayRequest } from "../api/requests-api";
import { parseLiveEvent } from "../live-events";
import { EndpointSidebar } from "./endpoint-sidebar";
import { RequestDetailView } from "./request-detail";
import { RequestList } from "./request-list";

type ScreenState = "loading" | "signed-out" | "error" | "ready";
type ListState = "loading" | "ready" | "error";
type DetailState = "idle" | "loading" | "ready" | "error";
type LiveState = "connecting" | "connected" | "disconnected";

/** Live events prepend to the list; cap it so a long session cannot grow without bound. */
const MAX_LIVE_LIST_ITEMS = 200;

function isCompactViewport(): boolean {
  return window.matchMedia("(max-width: 1023px)").matches;
}

function replaceUrl(endpointId: string, requestId?: string | null) {
  const url = new URL(window.location.href);
  url.searchParams.set("endpoint", endpointId);

  if (requestId) {
    url.searchParams.set("request", requestId);
  } else {
    url.searchParams.delete("request");
  }

  window.history.replaceState(null, "", url);
}

export function RequestsScreen() {
  const [screenState, setScreenState] = useState<ScreenState>("loading");
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null);
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<RequestCursor | null>(null);
  const [listState, setListState] = useState<ListState>("loading");
  const [listVersion, setListVersion] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [detailState, setDetailState] = useState<DetailState>("idle");
  const [detailVersion, setDetailVersion] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [replayNotice, setReplayNotice] = useState<string | null>(null);
  const [liveState, setLiveState] = useState<LiveState>("disconnected");
  const selectedRequestIdRef = useRef<string | null>(null);
  const listSectionRef = useRef<HTMLElement | null>(null);
  const detailSectionRef = useRef<HTMLElement | null>(null);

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
          setScreenState("signed-out");
          return;
        }

        const loadedEndpoints = await listEndpoints(controller.signal);

        if (!active) {
          return;
        }

        const parameters = new URLSearchParams(window.location.search);
        const requestedEndpointId = parameters.get("endpoint");
        const selected =
          loadedEndpoints.find((endpoint) => endpoint.id === requestedEndpointId) ??
          loadedEndpoints[0];

        setEndpoints(loadedEndpoints);
        setSelectedEndpointId(selected?.id ?? null);
        setSelectedRequestId(parameters.get("request"));
        setScreenState("ready");
      } catch {
        if (active && !controller.signal.aborted) {
          setScreenState("error");
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!selectedEndpointId) {
      setRequests([]);
      setNextCursor(null);
      setListState("ready");
      return;
    }

    const controller = new AbortController();
    let active = true;

    setListState("loading");
    setMoreError(null);

    void (async () => {
      try {
        const response = await listRequests(selectedEndpointId, null, controller.signal);

        if (active) {
          setRequests(response.requests);
          setNextCursor(response.nextCursor);
          setListState("ready");
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setListState("error");
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedEndpointId, listVersion]);

  useEffect(() => {
    if (!selectedRequestId) {
      setRequest(null);
      setDetailState("idle");
      return;
    }

    const controller = new AbortController();
    let active = true;

    setDetailState("loading");

    void (async () => {
      try {
        const loaded = await getRequest(selectedRequestId, controller.signal);

        if (active) {
          setRequest(loaded);
          setDetailState("ready");
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setDetailState("error");
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedRequestId, detailVersion]);

  useEffect(() => {
    selectedRequestIdRef.current = selectedRequestId;
  }, [selectedRequestId]);

  useEffect(() => {
    if (!selectedEndpointId) {
      setLiveState("disconnected");
      return;
    }

    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let openedOnce = false;

    const connect = () => {
      if (!active) {
        return;
      }

      setLiveState("connecting");
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const nextSocket = new WebSocket(
        `${protocol}//${window.location.host}/api/endpoints/${encodeURIComponent(selectedEndpointId)}/live`,
      );
      socket = nextSocket;

      nextSocket.addEventListener("open", () => {
        if (!active) {
          return;
        }

        setLiveState("connected");

        // The first open follows the initial fetch, which is already current.
        // A reconnect may have missed events, so refresh then.
        if (openedOnce) {
          setListVersion((version) => version + 1);

          if (selectedRequestIdRef.current) {
            setDetailVersion((version) => version + 1);
          }
        }

        openedOnce = true;
      });

      nextSocket.addEventListener("message", (event) => {
        if (!active || typeof event.data !== "string") {
          return;
        }

        const parsed = parseLiveEvent(event.data);

        if (!parsed || parsed.endpointId !== selectedEndpointId) {
          return;
        }

        if (parsed.type === "request") {
          setRequests((current) => {
            const next = [
              parsed.request,
              ...current.filter((candidate) => candidate.id !== parsed.request.id),
            ];

            return next.length > MAX_LIVE_LIST_ITEMS ? next.slice(0, MAX_LIVE_LIST_ITEMS) : next;
          });
        } else if (parsed.requestId === selectedRequestIdRef.current) {
          setDetailVersion((version) => version + 1);
        }
      });

      nextSocket.addEventListener("close", () => {
        if (!active) {
          return;
        }

        setLiveState("disconnected");
        reconnectTimer = window.setTimeout(connect, 3000);
      });
    };

    connect();

    return () => {
      active = false;

      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer);
      }

      socket?.close();
    };
  }, [selectedEndpointId]);

  const selectedEndpoint = endpoints.find((endpoint) => endpoint.id === selectedEndpointId);

  function handleSelectEndpoint(id: string) {
    setSelectedEndpointId(id);
    setSelectedRequestId(null);
    setRequest(null);
    setDetailState("idle");
    setReplayError(null);
    setReplayNotice(null);
    replaceUrl(id);
  }

  function handleSelectRequest(id: string) {
    if (!selectedEndpointId) {
      return;
    }

    setSelectedRequestId(id);
    setReplayError(null);
    setReplayNotice(null);
    replaceUrl(selectedEndpointId, id);

    // On one-column layouts the list is hidden once a request opens, so move
    // focus with the user instead of leaving it on a hidden element.
    if (isCompactViewport()) {
      window.requestAnimationFrame(() => detailSectionRef.current?.focus());
    }
  }

  function handleBack() {
    setSelectedRequestId(null);
    setRequest(null);
    setDetailState("idle");
    setReplayError(null);
    setReplayNotice(null);

    if (selectedEndpointId) {
      replaceUrl(selectedEndpointId);
    }

    if (isCompactViewport()) {
      window.requestAnimationFrame(() => listSectionRef.current?.focus());
    }
  }

  async function handleReplay() {
    if (!selectedRequestId || replaying) {
      return;
    }

    if (selectedEndpoint && !selectedEndpoint.destinationUrl) {
      setReplayError("Add a destination URL to this endpoint before replaying.");
      return;
    }

    setReplaying(true);
    setReplayError(null);
    setReplayNotice(null);

    try {
      await replayRequest(selectedRequestId);
      setReplayNotice("Replay queued.");
      setDetailVersion((version) => version + 1);
    } catch {
      setReplayError("Could not queue this replay. Try again.");
    } finally {
      setReplaying(false);
    }
  }

  async function handleLoadMore() {
    if (!selectedEndpointId || !nextCursor || loadingMore) {
      return;
    }

    setLoadingMore(true);
    setMoreError(null);

    try {
      const response = await listRequests(selectedEndpointId, nextCursor);
      setRequests((current) => [...current, ...response.requests]);
      setNextCursor(response.nextCursor);
    } catch {
      setMoreError("Could not load older requests.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <AppNav current="requests" />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Kicker>Inspect</Kicker>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Requests</h1>
          <p className="mt-2 max-w-prose text-sm text-muted">
            Every request sent to an endpoint is stored with its headers, query and raw body.
          </p>
        </div>
        {selectedEndpoint ? (
          <span
            role="status"
            className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface px-3 py-1 text-xs text-muted"
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                liveState === "connected"
                  ? "bg-success"
                  : liveState === "connecting"
                    ? "bg-warning"
                    : "bg-muted"
              }`}
            />
            {liveState === "connected"
              ? "Live"
              : liveState === "connecting"
                ? "Connecting"
                : "Offline"}
          </span>
        ) : null}
      </header>

      {screenState === "loading" ? (
        <p aria-live="polite" className="text-sm text-muted">
          Loading requests…
        </p>
      ) : null}

      {screenState === "signed-out" ? (
        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="text-sm font-medium">Sign in required</h2>
          <p className="mt-1 text-sm text-muted">
            Sign in with GitHub to inspect captured requests.
          </p>
          <div className="mt-4">
            <ButtonLink href="/api/auth/github" variant="primary">
              Sign in with GitHub
            </ButtonLink>
          </div>
        </section>
      ) : null}

      {screenState === "error" ? (
        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="text-sm font-medium">Could not load requests</h2>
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

      {screenState === "ready" && endpoints.length === 0 ? (
        <section className="rounded-card border border-dashed border-border p-6 text-center">
          <h2 className="text-sm font-medium">No endpoints yet</h2>
          <p className="mt-1 text-sm text-muted">
            Create an endpoint first, then send it a webhook.
          </p>
          <div className="mt-4">
            <ButtonLink href="/endpoints/" variant="primary">
              Create an endpoint
            </ButtonLink>
          </div>
        </section>
      ) : null}

      {screenState === "ready" && selectedEndpoint ? (
        <>
          <label className="flex flex-col gap-1 text-xs text-muted lg:hidden">
            Endpoint
            <select
              className="h-10 rounded-control border border-border bg-surface px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              value={selectedEndpoint.id}
              onChange={(event) => handleSelectEndpoint(event.target.value)}
            >
              {endpoints.map((endpoint) => (
                <option key={endpoint.id} value={endpoint.id}>
                  {endpoint.name} (/h/{endpoint.slug})
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-4 lg:grid-cols-[240px_360px_minmax(0,1fr)] lg:items-start">
            <div className="hidden lg:sticky lg:top-6 lg:block">
              <EndpointSidebar
                endpoints={endpoints}
                selectedId={selectedEndpoint.id}
                onSelect={handleSelectEndpoint}
              />
            </div>

            <section
              ref={listSectionRef}
              tabIndex={-1}
              aria-labelledby="request-list-heading"
              className={`flex-col overflow-hidden rounded-card border border-border bg-surface focus:outline-none lg:sticky lg:top-6 ${
                selectedRequestId ? "hidden lg:flex" : "flex"
              }`}
            >
              <header className="border-b border-border px-4 py-3">
                <h2 id="request-list-heading" className="truncate text-sm font-medium">
                  {selectedEndpoint.name}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-muted">/h/{selectedEndpoint.slug}</p>
              </header>

              <RequestList
                endpoint={selectedEndpoint}
                requests={requests}
                selectedId={selectedRequestId}
                state={listState}
                nextCursor={nextCursor}
                loadingMore={loadingMore}
                moreError={moreError}
                onSelect={handleSelectRequest}
                onLoadMore={() => void handleLoadMore()}
                onRetry={() => setListVersion((version) => version + 1)}
              />
            </section>

            <section
              ref={detailSectionRef}
              tabIndex={-1}
              aria-labelledby="request-detail-heading"
              className={`min-h-80 flex-col rounded-card border border-border bg-surface p-4 focus:outline-none lg:p-5 ${
                selectedRequestId ? "flex" : "hidden lg:flex"
              }`}
            >
              <h2 id="request-detail-heading" className="sr-only">
                Request detail
              </h2>
              <RequestDetailView
                request={request}
                state={detailState}
                canReplay={Boolean(selectedEndpoint.destinationUrl)}
                replaying={replaying}
                replayError={replayError}
                replayNotice={replayNotice}
                onBack={handleBack}
                onRetry={() => setDetailVersion((version) => version + 1)}
                onReplay={() => void handleReplay()}
              />
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
