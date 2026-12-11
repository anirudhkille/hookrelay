import { describe, expect, it } from "bun:test";
import type { RequestDetail, RequestListResponse } from "@hookrelay/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { errorHandler } from "../../shared/middleware/error-handler";
import { createRequestRoutes } from "./routes";
import type { RequestService } from "./types";

const env = {} as unknown as Env;
const user = { id: "user-1", email: "dev@example.com" };

const listResponse: RequestListResponse = {
  requests: [
    {
      id: "request-1",
      method: "POST",
      path: "/h/abcdefghij?source=github",
      receivedAt: "2026-12-10T10:00:00.000Z",
    },
  ],
  nextCursor: null,
};

const detail: RequestDetail = {
  ...listResponse.requests[0]!,
  endpoint: { id: "endpoint-1", name: "Deploys", slug: "abcdefghij" },
  headers: [["content-type", "application/json"]],
  query: [["source", "github"]],
  body: { encoding: "utf8", content: '{"ok":true}', byteLength: 11 },
  deliveries: [],
};

function createService(overrides: Partial<RequestService> = {}): RequestService {
  return {
    async receive() {
      return { id: "request-1", receivedAt: "2026-12-10T10:00:00.000Z" };
    },
    async list() {
      return listResponse;
    },
    async get() {
      return detail;
    },
    async replay() {
      return { requestId: "request-1", runId: "run-1" };
    },
    async verifyEndpoint() {},
    ...overrides,
  };
}

function createTestApp(service: RequestService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.onError(errorHandler);
  app.route(
    "/api",
    createRequestRoutes({
      service: () => service,
      authenticate: async (c, next) => {
        c.set("user", user);
        await next();
      },
    }),
  );
  return app;
}

describe("authentication", () => {
  it("rejects requests without a user", async () => {
    const app = new Hono<AppEnv>();
    app.onError(errorHandler);
    app.route(
      "/api",
      createRequestRoutes({
        service: () => createService(),
        authenticate: async () => {
          throw new ApiError(401, "unauthorized");
        },
      }),
    );

    const response = await app.request("/api/endpoints/endpoint-1/requests", {}, env);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });
});

describe("GET /api/endpoints/:id/requests", () => {
  it("lists requests and disables caching", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/api/endpoints/endpoint-1/requests", {}, env);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(listResponse);
  });

  it("passes the limit and cursor to the service", async () => {
    const app = createTestApp(
      createService({
        async list(_userId, endpointId, query) {
          expect(endpointId).toBe("endpoint-1");
          expect(query).toEqual({
            limit: 50,
            before: "2026-12-09T10:00:00.000Z",
            beforeId: "request-9",
          });
          return listResponse;
        },
      }),
    );

    const response = await app.request(
      "/api/endpoints/endpoint-1/requests?limit=50&before=2026-12-09T10%3A00%3A00.000Z&beforeId=request-9",
      {},
      env,
    );

    expect(response.status).toBe(200);
  });

  it("rejects invalid pagination", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/api/endpoints/endpoint-1/requests?limit=0", {}, env);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_input" });
  });

  it("rejects an endpoint the user does not own", async () => {
    const app = createTestApp(
      createService({
        async list() {
          throw new ApiError(404, "endpoint_not_found");
        },
      }),
    );

    const response = await app.request("/api/endpoints/other/requests", {}, env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "endpoint_not_found" });
  });
});

describe("POST /api/requests/:id/replay", () => {
  it("queues a replay for the current origin", async () => {
    const app = createTestApp(createService());
    const response = await app.request(
      "http://localhost/api/requests/request-1/replay",
      { method: "POST", headers: { origin: "http://localhost" } },
      env,
    );

    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ requestId: "request-1", runId: "run-1" });
  });

  it("rejects a request without an origin", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/api/requests/request-1/replay", { method: "POST" }, env);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden_origin" });
  });

  it("returns 404 when the request cannot be replayed", async () => {
    const app = createTestApp(
      createService({
        async replay() {
          throw new ApiError(404, "request_not_found");
        },
      }),
    );

    const response = await app.request(
      "http://localhost/api/requests/missing/replay",
      { method: "POST", headers: { origin: "http://localhost" } },
      env,
    );

    expect(response.status).toBe(404);
  });
});

describe("GET /api/requests/:id", () => {
  it("returns a request detail without caching", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/api/requests/request-1", {}, env);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(detail);
  });

  it("returns 404 for an inaccessible request", async () => {
    const app = createTestApp(
      createService({
        async get() {
          throw new ApiError(404, "request_not_found");
        },
      }),
    );

    const response = await app.request("/api/requests/missing", {}, env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "request_not_found" });
  });
});
