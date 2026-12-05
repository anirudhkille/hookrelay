import { describe, expect, it } from "bun:test";
import { hmacSha256Hex } from "../../shared/lib/crypto";
import { createAuthServiceWithDeps } from "./service";
import {
  AuthFlowError,
  GitHubEmailUnavailableError,
  SESSION_TTL_MS,
  type AuthRepository,
  type GitHubClient,
} from "./types";

const SECRET = "s".repeat(32);
const NOW = Date.parse("2026-12-05T12:00:00.000Z");

interface Captures {
  users: Array<{ githubId: number; email: string }>;
  sessions: Array<{ id: string; userId: string; expiresAt: Date }>;
  deletedSessions: string[];
  lookedUpSessions: string[];
}

function createCaptures(): Captures {
  return { users: [], sessions: [], deletedSessions: [], lookedUpSessions: [] };
}

function createRepository(
  captures: Captures,
  overrides: Partial<AuthRepository> = {},
): AuthRepository {
  return {
    async upsertUser(input) {
      captures.users.push(input);
      return { id: `user-${input.githubId}`, email: input.email };
    },
    async createSession(input) {
      captures.sessions.push(input);
    },
    async findSession() {
      return null;
    },
    async deleteSession(id) {
      captures.deletedSessions.push(id);
    },
    async deleteExpiredSessions() {
      return 0;
    },
    ...overrides,
  };
}

function createGitHub(overrides: Partial<GitHubClient> = {}): GitHubClient {
  return {
    async exchangeCode() {
      return "access-token";
    },
    async fetchProfile() {
      return { githubId: 42, email: "dev@example.com" };
    },
    ...overrides,
  };
}

function createService(repository: AuthRepository, github: GitHubClient) {
  return createAuthServiceWithDeps({
    repository,
    github,
    clientId: "client-id",
    sessionSecret: SECRET,
    now: () => NOW,
  });
}

describe("beginOAuth", () => {
  it("builds the GitHub authorize URL", () => {
    const service = createService(createRepository(createCaptures()), createGitHub());

    const { url, state } = service.beginOAuth("https://hooks.example.com");
    const parsed = new URL(url);

    expect(parsed.origin).toBe("https://github.com");
    expect(parsed.pathname).toBe("/login/oauth/authorize");
    expect(parsed.searchParams.get("client_id")).toBe("client-id");
    expect(parsed.searchParams.get("redirect_uri")).toBe(
      "https://hooks.example.com/api/auth/callback",
    );
    expect(parsed.searchParams.get("scope")).toBe("read:user user:email");
    expect(parsed.searchParams.get("state")).toBe(state);
    expect(parsed.searchParams.get("allow_signup")).toBe("true");
    expect(state.length).toBeGreaterThan(40);
  });

  it("generates a new state for every attempt", () => {
    const service = createService(createRepository(createCaptures()), createGitHub());

    expect(service.beginOAuth("https://hooks.example.com").state).not.toBe(
      service.beginOAuth("https://hooks.example.com").state,
    );
  });
});

describe("completeOAuth", () => {
  it("creates a user and a hashed session", async () => {
    const captures = createCaptures();
    const service = createService(createRepository(captures), createGitHub());

    const session = await service.completeOAuth({
      code: "code-1",
      state: "state-1",
      expectedState: "state-1",
      origin: "https://hooks.example.com",
    });

    expect(session.user).toEqual({ id: "user-42", email: "dev@example.com" });
    expect(session.expiresAt.getTime()).toBe(NOW + SESSION_TTL_MS);
    expect(session.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(captures.users).toEqual([{ githubId: 42, email: "dev@example.com" }]);

    const created = captures.sessions[0];
    if (!created) {
      throw new Error("expected a session to be created");
    }

    expect(created.id).toBe(await hmacSha256Hex(SECRET, session.token));
    expect(created.userId).toBe("user-42");
    expect(created.expiresAt.getTime()).toBe(NOW + SESSION_TTL_MS);
  });

  it("rejects a mismatched state before calling GitHub", async () => {
    let called = false;
    const service = createService(
      createRepository(createCaptures()),
      createGitHub({
        async exchangeCode() {
          called = true;
          return "access-token";
        },
      }),
    );

    const error = await service
      .completeOAuth({
        code: "code-1",
        state: "wrong-state",
        expectedState: "state-1",
        origin: "https://hooks.example.com",
      })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(AuthFlowError);
    if (error instanceof AuthFlowError) {
      expect(error.code).toBe("invalid_state");
    }
    expect(called).toBe(false);
  });

  it("maps a failed code exchange to oauth_failed", async () => {
    const service = createService(
      createRepository(createCaptures()),
      createGitHub({
        async exchangeCode() {
          throw new Error("network");
        },
      }),
    );

    const error = await service
      .completeOAuth({
        code: "code-1",
        state: "state-1",
        expectedState: "state-1",
        origin: "https://hooks.example.com",
      })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(AuthFlowError);
    if (error instanceof AuthFlowError) {
      expect(error.code).toBe("oauth_failed");
    }
  });

  it("maps a missing GitHub email to email_unavailable", async () => {
    const service = createService(
      createRepository(createCaptures()),
      createGitHub({
        async fetchProfile() {
          throw new GitHubEmailUnavailableError();
        },
      }),
    );

    const error = await service
      .completeOAuth({
        code: "code-1",
        state: "state-1",
        expectedState: "state-1",
        origin: "https://hooks.example.com",
      })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(AuthFlowError);
    if (error instanceof AuthFlowError) {
      expect(error.code).toBe("email_unavailable");
    }
  });
});

describe("resolveSession", () => {
  it("returns the user for a live session", async () => {
    const captures = createCaptures();
    const repository = createRepository(captures, {
      async findSession(id) {
        captures.lookedUpSessions.push(id);
        return {
          user: { id: "user-1", email: "dev@example.com" },
          expiresAt: new Date(NOW + 1_000),
        };
      },
    });
    const service = createService(repository, createGitHub());

    const user = await service.resolveSession("token-1");

    expect(user).toEqual({ id: "user-1", email: "dev@example.com" });
    expect(captures.lookedUpSessions[0]).toBe(await hmacSha256Hex(SECRET, "token-1"));
  });

  it("rejects an expired session even if the repository returns it", async () => {
    const repository = createRepository(createCaptures(), {
      async findSession() {
        return {
          user: { id: "user-1", email: "dev@example.com" },
          expiresAt: new Date(NOW - 1),
        };
      },
    });
    const service = createService(repository, createGitHub());

    expect(await service.resolveSession("token-1")).toBeNull();
  });

  it("returns null for an unknown or missing token", async () => {
    const service = createService(createRepository(createCaptures()), createGitHub());

    expect(await service.resolveSession("unknown")).toBeNull();
    expect(await service.resolveSession("")).toBeNull();
  });
});

describe("logout", () => {
  it("deletes the hashed session", async () => {
    const captures = createCaptures();
    const service = createService(createRepository(captures), createGitHub());

    await service.logout("token-1");

    expect(captures.deletedSessions).toEqual([await hmacSha256Hex(SECRET, "token-1")]);
  });
});
