import { describe, expect, it } from "bun:test";
import type { Endpoint } from "@hookrelay/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { errorHandler } from "../../shared/middleware/error-handler";
import { createEndpointRoutes } from "./routes";
import type { EndpointService } from "./types";

const env = {} as unknown as Env;
const user = { id: "user-1", email: "dev@example.com" };
const origin = "http://localhost";

const endpoint: Endpoint = {
  id: "endpoint-1",
  name: "Deploys",
  slug: "abcdefghij",
  destinationUrl: null,
  createdAt: "2026-12-10T10:00:00.000Z",
};

function createService(overrides: Partial<EndpointService> = {}): EndpointService {
  return {
    async list() {
      return [endpoint];
    },
    async create() {
      return endpoint;
    },
    async update() {
      return endpoint;
    },
    async remove() {},
    ...overrides,
  };
}

function createTestApp(service: EndpointService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.onError(errorHandler);
  app.route(
    "/api/endpoints",
    createEndpointRoutes({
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
      "/api/endpoints",
      createEndpointRoutes({
        service: () => createService(),
        authenticate: async () => {
          throw new ApiError(401, "unauthorized");
        },
      }),
    );

    const response = await app.request("/api/endpoints", {}, env);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });
});

describe("GET /api/endpoints", () => {
  it("lists endpoints and disables caching", async () => {
    const app = createTestApp(createService());

    const response = await app.request("/api/endpoints", {}, env);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ endpoints: [endpoint] });
  });
});

describe("POST /api/endpoints", () => {
  it("creates an endpoint", async () => {
    let receivedName = "";
    const app = createTestApp(
      createService({
        async create(_userId, input) {
          receivedName = input.name;
          return endpoint;
        },
      }),
    );

    const response = await app.request(
      "/api/endpoints",
      {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ name: "Deploys" }),
      },
      env,
    );

    expect(response.status).toBe(201);
    expect(receivedName).toBe("Deploys");
    expect(await response.json()).toEqual(endpoint);
  });

  it("requires a same-origin request", async () => {
    const app = createTestApp(createService());

    const response = await app.request(
      "/api/endpoints",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Deploys" }),
      },
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden_origin" });
  });

  it("rejects invalid JSON", async () => {
    const app = createTestApp(createService());

    const response = await app.request(
      "/api/endpoints",
      {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: "{",
      },
      env,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_json" });
  });

  it("rejects invalid input", async () => {
    const app = createTestApp(createService());

    const response = await app.request(
      "/api/endpoints",
      {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ name: "" }),
      },
      env,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_input" });
  });
});

describe("PATCH /api/endpoints/:id", () => {
  it("updates an endpoint", async () => {
    let receivedId = "";
    const app = createTestApp(
      createService({
        async update(_userId, id) {
          receivedId = id;
          return { ...endpoint, name: "Renamed" };
        },
      }),
    );

    const response = await app.request(
      "/api/endpoints/endpoint-1",
      {
        method: "PATCH",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ name: "Renamed" }),
      },
      env,
    );

    expect(response.status).toBe(200);
    expect(receivedId).toBe("endpoint-1");
    expect(await response.json()).toEqual({ ...endpoint, name: "Renamed" });
  });

  it("returns 404 for an endpoint owned by someone else", async () => {
    const app = createTestApp(
      createService({
        async update() {
          throw new ApiError(404, "endpoint_not_found");
        },
      }),
    );

    const response = await app.request(
      "/api/endpoints/endpoint-1",
      {
        method: "PATCH",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ name: "Renamed" }),
      },
      env,
    );

    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/endpoints/:id", () => {
  it("deletes an endpoint", async () => {
    let receivedId = "";
    const app = createTestApp(
      createService({
        async remove(_userId, id) {
          receivedId = id;
        },
      }),
    );

    const response = await app.request(
      "/api/endpoints/endpoint-1",
      { method: "DELETE", headers: { origin } },
      env,
    );

    expect(response.status).toBe(204);
    expect(receivedId).toBe("endpoint-1");
    expect(await response.text()).toBe("");
  });

  it("returns 404 when the endpoint is missing", async () => {
    const app = createTestApp(
      createService({
        async remove() {
          throw new ApiError(404, "endpoint_not_found");
        },
      }),
    );

    const response = await app.request(
      "/api/endpoints/missing",
      { method: "DELETE", headers: { origin } },
      env,
    );

    expect(response.status).toBe(404);
  });
});
