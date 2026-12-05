import type { Env } from "../../env";
import { ApiError } from "../../shared/lib/errors";
import type { AuthConfig } from "./types";

/** Reads and validates the auth configuration lazily, so health checks still work. */
export function readAuthConfig(env: Env): AuthConfig {
  const clientId = env.GITHUB_CLIENT_ID?.trim() ?? "";
  const clientSecret = env.GITHUB_CLIENT_SECRET?.trim() ?? "";
  const sessionSecret = env.SESSION_SECRET?.trim() ?? "";

  if (!clientId || !clientSecret || sessionSecret.length < 32) {
    throw new ApiError(503, "auth_not_configured");
  }

  return { clientId, clientSecret, sessionSecret };
}
