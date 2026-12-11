import { describe, expect, it } from "bun:test";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { errorHandler } from "../../shared/middleware/error-handler";
import { createLiveRoutes } from "./routes";

const user = { id: "user-1", email: "dev@example.com" };
const origin = "http://localhost";

function createEnv(): { env: Env; calls: string[] } {
  const calls: string[] = [];
  const namespace = {
    idFromName(name: string) {
      calls.push(`id:${name}`);
      return name;
    },
    get() {
      return {
        async fetch() {
          calls.push("fetch");
          return new Response("upgraded", { status: 200 });
        },
      };
    },
  };

  return { env: { ENDPOINT_ROOM: namespace } as unknown as Env, calls };
}

function createApp(
  authenticate: MiddlewareHandler<AppEnv>,
  verifyEndpoint: (userId: string, endpointId: string) => Promise<void> = async () => {},
) {
  const app = new Hono<AppEnv>();
  app.onError(errorHandler);
  app.route(
    "/api",
    createLiveRoutes({
      authenticate,
      authorizer: () => ({ verifyEndpoint }),
    }),
  );
  return app;
}

describe("GET /api/endpoints/:id/live", () => {
  it("requires authentication", async () => {
    const app = createApp(async () => {
      throw new ApiError(401, "unauthorized");
    });
    const { env } = createEnv();

    const response = await app.request("/api/endpoints/endpoint-1/live", {}, env);

    expect(response.status).toBe(401);
  });

  it("requires a WebSocket upgrade", async () => {
    const app = createApp(async (c, next) => {
      c.set("user", user);
      await next();
    });
    const { env } = createEnv();

    const response = await app.request(
      "/api/endpoints/endpoint-1/live",
      { headers: { origin } },
      env,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "upgrade_required" });
  });

  it("checks endpoint ownership", async () => {
    const app = createApp(
      async (c, next) => {
        c.set("user", user);
        await next();
      },
      async () => {
        throw new ApiError(404, "endpoint_not_found");
      },
    );
    const { env } = createEnv();

    const response = await app.request(
      "/api/endpoints/other/live",
      { headers: { origin, upgrade: "websocket" } },
      env,
    );

    expect(response.status).toBe(404);
  });

  it("forwards an authorized upgrade to the endpoint room", async () => {
    const app = createApp(async (c, next) => {
      c.set("user", user);
      await next();
    });
    const { env, calls } = createEnv();

    const response = await app.request(
      "/api/endpoints/endpoint-1/live",
      { headers: { origin, upgrade: "websocket" } },
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("upgraded");
    expect(calls).toEqual(["id:endpoint-1", "fetch"]);
  });

  it("rejects a cross-origin upgrade", async () => {
    const app = createApp(async (c, next) => {
      c.set("user", user);
      await next();
    });
    const { env } = createEnv();

    const response = await app.request(
      "/api/endpoints/endpoint-1/live",
      { headers: { origin: "https://attacker.example", upgrade: "websocket" } },
      env,
    );

    expect(response.status).toBe(403);
  });
});
