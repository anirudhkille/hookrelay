import { healthResponseSchema } from "@hookrelay/shared";
import { Hono } from "hono";
import type { AppEnv } from "./app-env";
import { createAuthRoutes, createAuthService, requireUser } from "./features/auth";
import { createEndpointRoutes, createEndpointService } from "./features/endpoints";
import { createLiveRoutes } from "./features/live";
import {
  createRequestRoutes,
  createRequestService,
  createWebhookRoutes,
} from "./features/requests";
import { errorHandler } from "./shared/middleware/error-handler";

export const app = new Hono<AppEnv>();

app.onError(errorHandler);

app.get("/api/health", async (c) => {
  const checkedAt = new Date().toISOString();

  try {
    await c.env.DB.prepare("SELECT 1").first();

    return c.json(
      healthResponseSchema.parse({
        service: "hookrelay",
        status: "ok",
        database: "ok",
        checkedAt,
      }),
    );
  } catch {
    return c.json(
      healthResponseSchema.parse({
        service: "hookrelay",
        status: "degraded",
        database: "error",
        checkedAt,
      }),
      503,
    );
  }
});

app.route("/api/auth", createAuthRoutes(createAuthService));

app.route(
  "/api/endpoints",
  createEndpointRoutes({
    service: createEndpointService,
    authenticate: requireUser(createAuthService),
  }),
);

app.route(
  "/api",
  createRequestRoutes({
    service: createRequestService,
    authenticate: requireUser(createAuthService),
  }),
);

app.route(
  "/api",
  createLiveRoutes({
    authenticate: requireUser(createAuthService),
    authorizer: createRequestService,
  }),
);

app.route("/h", createWebhookRoutes({ service: createRequestService }));

app.notFound((c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "not_found" }, 404);
  }

  return c.env.ASSETS.fetch(c.req.raw);
});
