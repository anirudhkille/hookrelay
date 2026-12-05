import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { errorHandler } from "../../shared/middleware/error-handler";
import { createAuthRoutes } from "./routes";
import { AuthFlowError, type AuthService, type AuthServiceFactory } from "./types";

const env = {} as unknown as Env;

function createService(overrides: Partial<AuthService> = {}): AuthService {
  return {
    beginOAuth: () => ({
      url: "https://github.com/login/oauth/authorize?state=state-1",
      state: "state-1",
    }),
    completeOAuth: async () => ({
      user: { id: "user-1", email: "dev@example.com" },
      token: "token-1",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    }),
    resolveSession: async (token) =>
      token === "valid-token" ? { id: "user-1", email: "dev@example.com" } : null,
    logout: async () => {},
    ...overrides,
  };
}

function createTestApp(factory: AuthServiceFactory = () => createService()) {
  const app = new Hono<AppEnv>();
  app.onError(errorHandler);
  app.route("/api/auth", createAuthRoutes(factory));
  return app;
}

describe("GET /api/auth/github", () => {
  it("redirects to GitHub and stores the state cookie", async () => {
    const app = createTestApp();

    const response = await app.request("/api/auth/github", {}, env);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain("github.com/login/oauth/authorize");

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("hookrelay_oauth_state=state-1");
    expect(cookie).toContain("Max-Age=600");
    expect(cookie).toContain("Path=/api/auth");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("Secure");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("marks cookies Secure over HTTPS", async () => {
    const app = createTestApp();

    const response = await app.request("https://hooks.example.com/api/auth/github", {}, env);

    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("returns 503 when auth is not configured", async () => {
    const app = createTestApp(() => {
      throw new ApiError(503, "auth_not_configured");
    });

    const response = await app.request("/api/auth/github", {}, env);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "auth_not_configured" });
  });
});

describe("GET /api/auth/callback", () => {
  it("sets a session cookie and redirects home", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/callback?code=code-1&state=state-1",
      { headers: { Cookie: "hookrelay_oauth_state=state-1" } },
      env,
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("hookrelay_session=token-1");
    expect(cookie).toContain("Max-Age=2592000");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("hookrelay_oauth_state=;");
    expect(cookie).toContain("Max-Age=0");
  });

  it("rejects a mismatched state", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/callback?code=code-1&state=state-2",
      { headers: { Cookie: "hookrelay_oauth_state=state-1" } },
      env,
    );

    expect(response.headers.get("location")).toBe("/?auth_error=invalid_state");
  });

  it("reports a denied authorization", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/callback?error=access_denied&state=state-1",
      { headers: { Cookie: "hookrelay_oauth_state=state-1" } },
      env,
    );

    expect(response.headers.get("location")).toBe("/?auth_error=access_denied");
  });

  it("reports a callback without a code", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/callback?state=state-1",
      { headers: { Cookie: "hookrelay_oauth_state=state-1" } },
      env,
    );

    expect(response.headers.get("location")).toBe("/?auth_error=oauth_failed");
  });

  it("reports an expected service failure", async () => {
    const app = createTestApp(() =>
      createService({
        async completeOAuth() {
          throw new AuthFlowError("email_unavailable");
        },
      }),
    );

    const response = await app.request(
      "/api/auth/callback?code=code-1&state=state-1",
      { headers: { Cookie: "hookrelay_oauth_state=state-1" } },
      env,
    );

    expect(response.headers.get("location")).toBe("/?auth_error=email_unavailable");
  });
});

describe("GET /api/auth/me", () => {
  it("returns 401 without a session", async () => {
    const app = createTestApp();

    const response = await app.request("/api/auth/me", {}, env);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("returns the signed-in user", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/me",
      { headers: { Cookie: "hookrelay_session=valid-token" } },
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      user: { id: "user-1", email: "dev@example.com" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 401 for an invalid session", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/me",
      { headers: { Cookie: "hookrelay_session=unknown" } },
      env,
    );

    expect(response.status).toBe(401);
  });
});

describe("POST /api/auth/logout", () => {
  it("deletes the session and clears the cookie", async () => {
    const loggedOut: string[] = [];
    const app = createTestApp(() =>
      createService({
        async logout(token) {
          loggedOut.push(token);
        },
      }),
    );

    const response = await app.request(
      "/api/auth/logout",
      {
        method: "POST",
        headers: {
          Cookie: "hookrelay_session=valid-token",
          Origin: "http://localhost",
        },
      },
      env,
    );

    expect(response.status).toBe(204);
    expect(loggedOut).toEqual(["valid-token"]);
    expect(response.headers.get("set-cookie")).toContain("hookrelay_session=;");
  });

  it("rejects a request without an origin", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/logout",
      { method: "POST", headers: { Cookie: "hookrelay_session=valid-token" } },
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden_origin" });
  });

  it("rejects a cross-origin request", async () => {
    const app = createTestApp();

    const response = await app.request(
      "/api/auth/logout",
      {
        method: "POST",
        headers: {
          Cookie: "hookrelay_session=valid-token",
          Origin: "https://attacker.example",
        },
      },
      env,
    );

    expect(response.status).toBe(403);
  });
});
