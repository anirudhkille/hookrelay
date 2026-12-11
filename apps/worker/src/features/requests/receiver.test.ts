import { describe, expect, it } from "bun:test";
import { REQUEST_BODY_MAX_BYTES } from "@hookrelay/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { errorHandler } from "../../shared/middleware/error-handler";
import { createWebhookRoutes } from "./receiver";
import type { CaptureRequestInput, RequestService } from "./types";

const env = {} as unknown as Env;

function createService(overrides: Partial<RequestService> = {}): RequestService {
  return {
    async receive() {
      return { id: "request-1", receivedAt: "2026-12-10T10:00:00.000Z" };
    },
    async list() {
      return { requests: [], nextCursor: null };
    },
    async get() {
      throw new Error("not used");
    },
    async replay() {
      throw new Error("not used");
    },
    async verifyEndpoint() {
      throw new Error("not used");
    },
    ...overrides,
  };
}

function createTestApp(service: RequestService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.onError(errorHandler);
  app.route("/h", createWebhookRoutes({ service: () => service }));
  return app;
}

describe("ANY /h/:slug", () => {
  it("captures method, headers, query and the raw body", async () => {
    const captured: CaptureRequestInput[] = [];
    const app = createTestApp(
      createService({
        async receive(slug, input) {
          expect(slug).toBe("abcdefghij");
          captured.push(input);
          return { id: "request-1", receivedAt: "2026-12-10T10:00:00.000Z" };
        },
      }),
    );

    const response = await app.request(
      "/h/abcdefghij?source=github&source=gitlab",
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-github-event": "push" },
        body: '{"ok":true}',
      },
      env,
    );
    const input = captured[0];

    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      id: "request-1",
      receivedAt: "2026-12-10T10:00:00.000Z",
    });
    expect(input?.method).toBe("POST");
    expect(input?.headers).toContainEqual(["content-type", "application/json"]);
    expect(input?.headers).toContainEqual(["x-github-event", "push"]);
    expect(input?.query).toEqual([
      ["source", "github"],
      ["source", "gitlab"],
    ]);
    expect(new TextDecoder().decode(input?.body)).toBe('{"ok":true}');
  });

  it("accepts any HTTP method", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/h/abcdefghij", { method: "DELETE" }, env);

    expect(response.status).toBe(202);
  });

  it("rejects an unknown endpoint", async () => {
    const app = createTestApp(
      createService({
        async receive() {
          throw new ApiError(404, "endpoint_not_found");
        },
      }),
    );

    const response = await app.request("/h/abcdefghij", { method: "POST" }, env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "endpoint_not_found" });
  });

  it("rejects an invalid slug without calling the service", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/h/NOT-A-SLUG", { method: "POST" }, env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "endpoint_not_found" });
  });

  it("rejects a declared body over 256 KB", async () => {
    const app = createTestApp(createService());

    const response = await app.request(
      "/h/abcdefghij",
      {
        method: "POST",
        headers: { "content-length": String(REQUEST_BODY_MAX_BYTES + 1) },
      },
      env,
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "payload_too_large" });
  });

  it("rejects an actual body over 256 KB", async () => {
    const app = createTestApp(createService());
    const body = new Uint8Array(REQUEST_BODY_MAX_BYTES + 1);

    const response = await app.request("/h/abcdefghij", { method: "POST", body }, env);

    expect(response.status).toBe(413);
  });
});
