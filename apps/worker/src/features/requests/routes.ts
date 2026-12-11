import {
  replayResponseSchema,
  requestDetailSchema,
  requestListQuerySchema,
  requestListResponseSchema,
} from "@hookrelay/shared";
import type { Context, MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import { ApiError } from "../../shared/lib/errors";
import { requireSameOrigin } from "../../shared/middleware/require-same-origin";
import type { RequestServiceFactory } from "./types";

export interface RequestRoutesDeps {
  service: RequestServiceFactory;
  authenticate: MiddlewareHandler<AppEnv>;
}

const noStore: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
};

function readId(c: Context<AppEnv>, name: string): string {
  const id = c.req.param(name);

  if (!id) {
    throw new ApiError(400, "invalid_input");
  }

  return id;
}

export function createRequestRoutes(deps: RequestRoutesDeps): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();
  const listPath = "/endpoints/:id/requests";
  const detailPath = "/requests/:id";
  const replayPath = "/requests/:id/replay";

  routes.use(listPath, noStore, deps.authenticate);
  routes.use(detailPath, noStore, deps.authenticate);
  routes.use(replayPath, noStore);
  routes.use(replayPath, deps.authenticate);
  routes.use(replayPath, requireSameOrigin());

  routes.get(listPath, async (c) => {
    const parsed = requestListQuerySchema.safeParse(c.req.query());

    if (!parsed.success) {
      throw new ApiError(400, "invalid_input");
    }

    const response = await deps.service(c.env).list(c.get("user").id, readId(c, "id"), parsed.data);

    return c.json(requestListResponseSchema.parse(response));
  });

  routes.get(detailPath, async (c) => {
    const request = await deps.service(c.env).get(c.get("user").id, readId(c, "id"));

    return c.json(requestDetailSchema.parse(request));
  });

  routes.post(replayPath, async (c) => {
    const replay = await deps.service(c.env).replay(c.get("user").id, readId(c, "id"));

    return c.json(replayResponseSchema.parse(replay), 202);
  });

  return routes;
}
