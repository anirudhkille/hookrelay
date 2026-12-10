import {
  createEndpointInputSchema,
  endpointListResponseSchema,
  endpointSchema,
  updateEndpointInputSchema,
} from "@hookrelay/shared";
import type { Context, MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { ZodType } from "zod";
import type { AppEnv } from "../../app-env";
import { ApiError } from "../../shared/lib/errors";
import { requireSameOrigin } from "../../shared/middleware/require-same-origin";
import type { EndpointServiceFactory } from "./types";

export interface EndpointRoutesDeps {
  service: EndpointServiceFactory;
  authenticate: MiddlewareHandler<AppEnv>;
}

async function readJson(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ApiError(400, "invalid_json");
  }
}

function parseInput<T>(schema: ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    throw new ApiError(400, "invalid_input");
  }

  return parsed.data;
}

function readId(c: Context<AppEnv>): string {
  const id = c.req.param("id");

  if (!id) {
    throw new ApiError(400, "invalid_input");
  }

  return id;
}

export function createEndpointRoutes(deps: EndpointRoutesDeps): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();

  routes.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });
  routes.use("*", deps.authenticate);

  routes.get("/", async (c) => {
    const endpoints = await deps.service(c.env).list(c.get("user").id);
    return c.json(endpointListResponseSchema.parse({ endpoints }));
  });

  routes.post("/", requireSameOrigin(), async (c) => {
    const input = parseInput(createEndpointInputSchema, await readJson(c));
    const endpoint = await deps.service(c.env).create(c.get("user").id, input);

    return c.json(endpointSchema.parse(endpoint), 201);
  });

  routes.patch("/:id", requireSameOrigin(), async (c) => {
    const input = parseInput(updateEndpointInputSchema, await readJson(c));
    const endpoint = await deps.service(c.env).update(c.get("user").id, readId(c), input);

    return c.json(endpointSchema.parse(endpoint));
  });

  routes.delete("/:id", requireSameOrigin(), async (c) => {
    await deps.service(c.env).remove(c.get("user").id, readId(c));
    return c.body(null, 204);
  });

  return routes;
}
