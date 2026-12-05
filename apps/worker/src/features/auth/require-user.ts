import { getCookie } from "hono/cookie";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../../app-env";
import { ApiError } from "../../shared/lib/errors";
import { SESSION_COOKIE } from "./cookies";
import type { AuthServiceFactory } from "./types";

/** Resolves the session cookie and exposes the user to the route. */
export function requireUser(factory: AuthServiceFactory): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) {
      throw new ApiError(401, "unauthorized");
    }

    const user = await factory(c.env).resolveSession(token);
    if (!user) {
      throw new ApiError(401, "unauthorized");
    }

    c.set("user", user);
    await next();
  };
}
