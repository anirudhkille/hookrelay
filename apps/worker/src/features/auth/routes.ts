import { meResponseSchema } from "@hookrelay/shared";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { AppEnv } from "../../app-env";
import { timingSafeEqual } from "../../shared/lib/crypto";
import { requireSameOrigin } from "../../shared/middleware/require-same-origin";
import { SESSION_COOKIE, STATE_COOKIE, sessionCookieOptions, stateCookieOptions } from "./cookies";
import { requireUser } from "./require-user";
import { AuthFlowError, type AuthServiceFactory } from "./types";

const callbackQuerySchema = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

function authErrorRedirect(code: string): string {
  return `/?auth_error=${encodeURIComponent(code)}`;
}

export function createAuthRoutes(factory: AuthServiceFactory): Hono<AppEnv> {
  const auth = new Hono<AppEnv>();

  auth.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  auth.get("/github", (c) => {
    const service = factory(c.env);
    const origin = new URL(c.req.url).origin;
    const { url, state } = service.beginOAuth(origin);

    setCookie(c, STATE_COOKIE, state, stateCookieOptions(c.req.url));
    return c.redirect(url);
  });

  auth.get("/callback", async (c) => {
    const query = callbackQuerySchema.safeParse(c.req.query());
    const expectedState = getCookie(c, STATE_COOKIE);

    deleteCookie(c, STATE_COOKIE, { path: "/api/auth" });

    if (!query.success) {
      return c.redirect(authErrorRedirect("oauth_failed"));
    }

    const { code, state, error: oauthError } = query.data;

    if (!expectedState || !state || !timingSafeEqual(state, expectedState)) {
      return c.redirect(authErrorRedirect("invalid_state"));
    }

    if (oauthError === "access_denied") {
      return c.redirect(authErrorRedirect("access_denied"));
    }

    if (oauthError || !code) {
      return c.redirect(authErrorRedirect("oauth_failed"));
    }

    try {
      const session = await factory(c.env).completeOAuth({
        code,
        state,
        expectedState,
        origin: new URL(c.req.url).origin,
      });

      setCookie(c, SESSION_COOKIE, session.token, sessionCookieOptions(c.req.url));
      return c.redirect("/");
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return c.redirect(authErrorRedirect(error.code));
      }

      throw error;
    }
  });

  auth.get("/me", requireUser(factory), (c) => {
    return c.json(meResponseSchema.parse({ user: c.get("user") }));
  });

  auth.post("/logout", requireSameOrigin(), async (c) => {
    const token = getCookie(c, SESSION_COOKIE);

    if (token) {
      await factory(c.env).logout(token);
    }

    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.body(null, 204);
  });

  return auth;
}
