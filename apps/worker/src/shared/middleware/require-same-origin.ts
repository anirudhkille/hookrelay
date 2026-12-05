import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../../app-env";
import { ApiError } from "../lib/errors";

/**
 * Rejects state-changing requests that do not come from this origin.
 * `Origin` is preferred; `Referer` is the fallback.
 */
export function requireSameOrigin(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const expectedOrigin = new URL(c.req.url).origin;
    const origin = c.req.header("origin");

    if (origin) {
      if (origin !== expectedOrigin) {
        throw new ApiError(403, "forbidden_origin");
      }
    } else {
      const referer = c.req.header("referer");
      if (!referer) {
        throw new ApiError(403, "forbidden_origin");
      }

      let refererOrigin: string;
      try {
        refererOrigin = new URL(referer).origin;
      } catch {
        throw new ApiError(403, "forbidden_origin");
      }

      if (refererOrigin !== expectedOrigin) {
        throw new ApiError(403, "forbidden_origin");
      }
    }

    await next();
  };
}
