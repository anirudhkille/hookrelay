import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import { requireSameOrigin } from "../../shared/middleware/require-same-origin";
import type { LiveAuthorizer } from "./types";

export interface LiveRoutesDeps {
  authenticate: MiddlewareHandler<AppEnv>;
  authorizer: (env: Env) => LiveAuthorizer;
}

const noStore: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
};

export function createLiveRoutes(deps: LiveRoutesDeps): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();
  const livePath = "/endpoints/:id/live";

  routes.use(livePath, noStore);
  routes.use(livePath, deps.authenticate);
  routes.use(livePath, requireSameOrigin());

  routes.get(livePath, async (c) => {
    const endpointId = c.req.param("id");

    if (!endpointId) {
      throw new ApiError(400, "invalid_input");
    }

    if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
      throw new ApiError(400, "upgrade_required");
    }

    await deps.authorizer(c.env).verifyEndpoint(c.get("user").id, endpointId);

    const stub = c.env.ENDPOINT_ROOM.get(c.env.ENDPOINT_ROOM.idFromName(endpointId));

    return stub.fetch(c.req.raw);
  });

  return routes;
}
