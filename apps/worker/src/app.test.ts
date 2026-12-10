import { healthResponseSchema } from "@hookrelay/shared";
import { describe, expect, it } from "bun:test";
import { app } from "./app";
import type { Env } from "./env";

const checkedAt = "2026-12-05T10:00:00.000Z";

function createEnv(database: "ok" | "error"): Env {
  const db = {
    prepare: () => ({
      first: async () => {
        if (database === "error") {
          throw new Error("D1 unavailable");
        }

        return { ok: 1 };
      },
    }),
  } as unknown as D1Database;

  return { DB: db } as unknown as Env;
}

describe("GET /api/health", () => {
  it("reports ok when D1 answers", async () => {
    const response = await app.request("/api/health", {}, createEnv("ok"));

    expect(response.status).toBe(200);
    const body = healthResponseSchema.parse(await response.json());
    expect(body.status).toBe("ok");
    expect(body.database).toBe("ok");
    expect(body.checkedAt).not.toBe(checkedAt);
  });

  it("reports degraded when D1 fails", async () => {
    const response = await app.request("/api/health", {}, createEnv("error"));

    expect(response.status).toBe(503);
    const body = healthResponseSchema.parse(await response.json());
    expect(body.status).toBe("degraded");
    expect(body.database).toBe("error");
  });
});

describe("unknown API route", () => {
  it("returns JSON 404", async () => {
    const response = await app.request("/api/missing", {}, createEnv("ok"));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });
});

describe("auth routes", () => {
  it("reports missing auth configuration", async () => {
    const response = await app.request("/api/auth/github", {}, createEnv("ok"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "auth_not_configured" });
  });

  it("rejects /api/auth/me without a session", async () => {
    const response = await app.request("/api/auth/me", {}, createEnv("ok"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });
});

describe("endpoint routes", () => {
  it("rejects /api/endpoints without a session", async () => {
    const response = await app.request("/api/endpoints", {}, createEnv("ok"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });
});
