import { describe, expect, it } from "bun:test";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { readAuthConfig } from "./config";

function createEnv(overrides: Partial<Env> = {}): Env {
  return {
    GITHUB_CLIENT_ID: "client-id",
    GITHUB_CLIENT_SECRET: "client-secret",
    SESSION_SECRET: "s".repeat(32),
    ...overrides,
  } as unknown as Env;
}

describe("readAuthConfig", () => {
  it("reads a valid configuration", () => {
    const config = readAuthConfig(createEnv());

    expect(config).toEqual({
      clientId: "client-id",
      clientSecret: "client-secret",
      sessionSecret: "s".repeat(32),
    });
  });

  it("rejects missing GitHub credentials", () => {
    try {
      readAuthConfig(createEnv({ GITHUB_CLIENT_ID: " " }));
      throw new Error("expected readAuthConfig to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(503);
      expect((error as ApiError).code).toBe("auth_not_configured");
    }
  });

  it("requires a session secret of at least 32 characters", () => {
    expect(() => readAuthConfig(createEnv({ SESSION_SECRET: "short" }))).toThrow(ApiError);
  });
});
