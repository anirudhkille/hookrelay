"use client";

import type { AuthUser } from "@hookrelay/shared";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/shared/ui/button";
import { fetchCurrentUser, logout } from "../api/auth-api";
type AuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: AuthUser }
  | { status: "error" };

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "GitHub sign-in was cancelled.",
  invalid_state: "The sign-in request expired. Please try again.",
  oauth_failed: "GitHub sign-in failed. Please try again.",
  email_unavailable: "GitHub did not provide a verified email address.",
};

const FALLBACK_ERROR = "GitHub sign-in failed. Please try again.";

/** Shows the OAuth error once, then removes it from the URL. */
function readAuthError(): string | null {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("auth_error");

  if (!code) {
    return null;
  }

  params.delete("auth_error");
  const query = params.toString();
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
  );

  return AUTH_ERROR_MESSAGES[code] ?? FALLBACK_ERROR;
}

export function AuthPanel() {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [flowError, setFlowError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const message = readAuthError();
    if (message) {
      setFlowError(message);
    }

    const controller = new AbortController();
    let active = true;

    void fetchCurrentUser(controller.signal)
      .then((user) => {
        if (active) {
          setState(user ? { status: "signed-in", user } : { status: "signed-out" });
        }
      })
      .catch(() => {
        if (active) {
          setState({ status: "error" });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    setFlowError(null);

    try {
      await logout();
      setState({ status: "signed-out" });
    } catch {
      setFlowError("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <section aria-labelledby="account-heading" className="flex flex-col gap-3">
      <h3 id="account-heading" className="text-sm font-medium">
        Account
      </h3>

      {flowError ? (
        <p
          role="alert"
          className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {flowError}
        </p>
      ) : null}

      {state.status === "loading" ? (
        <p aria-live="polite" className="text-sm text-muted">
          Checking session…
        </p>
      ) : null}

      {state.status === "error" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-danger">
            Could not check your session.
          </p>
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
            Retry
          </Button>
        </div>
      ) : null}

      {state.status === "signed-out" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">Sign in to create endpoints and inspect requests.</p>
          <ButtonLink href="/api/auth/github" variant="primary">
            Sign in with GitHub
          </ButtonLink>
        </div>
      ) : null}

      {state.status === "signed-in" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            Signed in as{" "}
            <span className="font-mono text-xs text-foreground">{state.user.email}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/endpoints/" variant="primary" size="sm">
              Endpoints
            </ButtonLink>
            <ButtonLink href="/requests/" variant="secondary" size="sm">
              Requests
            </ButtonLink>
            <Button
              variant="secondary"
              size="sm"
              disabled={signingOut}
              onClick={() => {
                void handleSignOut();
              }}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
