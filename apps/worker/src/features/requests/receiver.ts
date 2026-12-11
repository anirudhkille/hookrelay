import {
  REQUEST_BODY_MAX_BYTES,
  endpointSlugSchema,
  webhookAcceptedResponseSchema,
} from "@hookrelay/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../app-env";
import { ApiError } from "../../shared/lib/errors";
import type { RequestServiceFactory } from "./types";

export interface WebhookRoutesDeps {
  service: RequestServiceFactory;
}

function checkDeclaredSize(value: string | undefined): void {
  if (value === undefined) {
    return;
  }

  const size = Number(value);

  if (Number.isFinite(size) && size > REQUEST_BODY_MAX_BYTES) {
    throw new ApiError(413, "payload_too_large");
  }
}

async function readBody(request: Request): Promise<ArrayBuffer> {
  if (!request.body) {
    return new ArrayBuffer(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    // Reading a stream is inherently sequential.
    // oxlint-disable-next-line unicorn/no-await-in-loop
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    if (!value) {
      continue;
    }

    total += value.byteLength;

    if (total > REQUEST_BODY_MAX_BYTES) {
      // Cancelling the stream is a single follow-up to the sequential read.
      // oxlint-disable-next-line unicorn/no-await-in-loop
      await reader.cancel();
      throw new ApiError(413, "payload_too_large");
    }

    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body.buffer;
}

export function createWebhookRoutes(deps: WebhookRoutesDeps): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();

  routes.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });

  routes.all("/:slug", async (c) => {
    const slug = c.req.param("slug");

    if (!endpointSlugSchema.safeParse(slug).success) {
      throw new ApiError(404, "endpoint_not_found");
    }

    checkDeclaredSize(c.req.header("content-length"));

    const body = await readBody(c.req.raw);

    if (body.byteLength > REQUEST_BODY_MAX_BYTES) {
      throw new ApiError(413, "payload_too_large");
    }

    const url = new URL(c.req.url);
    const accepted = await deps.service(c.env).receive(slug, {
      method: c.req.method,
      headers: Array.from(c.req.raw.headers.entries()),
      query: Array.from(url.searchParams.entries()),
      body,
    });

    return c.json(webhookAcceptedResponseSchema.parse(accepted), 202);
  });

  return routes;
}
