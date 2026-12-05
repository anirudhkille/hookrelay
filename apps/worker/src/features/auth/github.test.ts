import { describe, expect, it } from "bun:test";
import { GitHubError, createGitHubClient } from "./github";
import { GitHubEmailUnavailableError, type AuthConfig } from "./types";

const config: AuthConfig = {
  clientId: "client-id",
  clientSecret: "client-secret",
  sessionSecret: "s".repeat(32),
};

interface FetchCall {
  input: string;
  init: RequestInit | undefined;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createFetch(
  handler: (input: string, init: RequestInit | undefined) => Response | Promise<Response>,
  calls: FetchCall[] = [],
) {
  return async (input: string, init?: RequestInit): Promise<Response> => {
    calls.push({ input, init });
    return handler(input, init);
  };
}

function headerObject(init: RequestInit | undefined): Record<string, string> {
  return (init?.headers ?? {}) as unknown as Record<string, string>;
}

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((reason: unknown) => reason);
}

describe("exchangeCode", () => {
  it("posts the code and returns the access token", async () => {
    const calls: FetchCall[] = [];
    const client = createGitHubClient(
      config,
      createFetch(() => jsonResponse({ access_token: "gh-token" }), calls),
    );

    const token = await client.exchangeCode(
      "code-1",
      "https://hooks.example.com/api/auth/callback",
    );

    expect(token).toBe("gh-token");
    const call = calls[0];
    if (!call) {
      throw new Error("expected a GitHub request");
    }

    expect(call.input).toBe("https://github.com/login/oauth/access_token");
    expect(call.init?.method).toBe("POST");
    const headers = headerObject(call.init);
    expect(headers.Accept).toBe("application/json");

    const body = new URLSearchParams(String(call.init?.body));
    expect(body.get("client_id")).toBe("client-id");
    expect(body.get("client_secret")).toBe("client-secret");
    expect(body.get("code")).toBe("code-1");
    expect(body.get("redirect_uri")).toBe("https://hooks.example.com/api/auth/callback");
  });

  it("rejects an OAuth error response", async () => {
    const client = createGitHubClient(
      config,
      createFetch(() => jsonResponse({ error: "bad_verification_code" })),
    );

    const error = await catchError(client.exchangeCode("code-1", "https://example.com/callback"));

    expect(error).toBeInstanceOf(GitHubError);
    if (error instanceof GitHubError) {
      expect(error.code).toBe("exchange_failed");
    }
  });

  it("rejects a non-JSON response", async () => {
    const client = createGitHubClient(
      config,
      createFetch(() => new Response("nope")),
    );

    const error = await catchError(client.exchangeCode("code-1", "https://example.com/callback"));

    expect(error).toBeInstanceOf(GitHubError);
    if (error instanceof GitHubError) {
      expect(error.code).toBe("exchange_failed");
    }
  });
});

describe("fetchProfile", () => {
  it("prefers the primary verified email and sends auth headers", async () => {
    const calls: FetchCall[] = [];
    const client = createGitHubClient(
      config,
      createFetch((input) => {
        if (input.endsWith("/user")) {
          return jsonResponse({ id: 42, email: null });
        }

        return jsonResponse([
          { email: "other@example.com", primary: false, verified: true },
          { email: "dev@example.com", primary: true, verified: true },
        ]);
      }, calls),
    );

    const profile = await client.fetchProfile("gh-token");

    expect(profile).toEqual({ githubId: 42, email: "dev@example.com" });
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      const headers = headerObject(call.init);
      expect(headers.Authorization).toBe("Bearer gh-token");
      expect(headers["User-Agent"]).toBe("HookRelay");
      expect(headers["X-GitHub-Api-Version"]).toBe("2022-11-28");
    }
  });

  it("falls back to any verified email", async () => {
    const client = createGitHubClient(
      config,
      createFetch((input) => {
        if (input.endsWith("/user")) {
          return jsonResponse({ id: 42, email: null });
        }

        return jsonResponse([
          { email: "primary@example.com", primary: true, verified: false },
          { email: "verified@example.com", primary: false, verified: true },
        ]);
      }),
    );

    expect(await client.fetchProfile("gh-token")).toEqual({
      githubId: 42,
      email: "verified@example.com",
    });
  });

  it("rejects when the emails call fails", async () => {
    const client = createGitHubClient(
      config,
      createFetch((input) => {
        if (input.endsWith("/user")) {
          return jsonResponse({ id: 42, email: "public@example.com" });
        }

        return jsonResponse({ message: "forbidden" }, 403);
      }),
    );

    const error = await catchError(client.fetchProfile("gh-token"));

    expect(error).toBeInstanceOf(GitHubError);
    if (error instanceof GitHubError) {
      expect(error.code).toBe("profile_failed");
    }
  });

  it("rejects an account without a verified email", async () => {
    const client = createGitHubClient(
      config,
      createFetch((input) => {
        if (input.endsWith("/user")) {
          return jsonResponse({ id: 42, email: null });
        }

        return jsonResponse([{ email: "unverified@example.com", primary: true, verified: false }]);
      }),
    );

    const error = await catchError(client.fetchProfile("gh-token"));

    expect(error).toBeInstanceOf(GitHubEmailUnavailableError);
  });

  it("rejects a malformed user response", async () => {
    const client = createGitHubClient(
      config,
      createFetch(() => jsonResponse({ id: "not-a-number" })),
    );

    const error = await catchError(client.fetchProfile("gh-token"));

    expect(error).toBeInstanceOf(GitHubError);
    if (error instanceof GitHubError) {
      expect(error.code).toBe("profile_failed");
    }
  });
});
