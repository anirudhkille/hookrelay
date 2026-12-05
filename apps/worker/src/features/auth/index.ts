import { createDb } from "@hookrelay/db";
import type { Env } from "../../env";
import { readAuthConfig } from "./config";
import { createGitHubClient } from "./github";
import { createAuthRepository } from "./repository";
import { createAuthServiceWithDeps } from "./service";
import type { AuthService } from "./types";

/** The single composition point for the auth feature. */
export function createAuthService(env: Env): AuthService {
  const config = readAuthConfig(env);

  return createAuthServiceWithDeps({
    repository: createAuthRepository(createDb(env.DB)),
    github: createGitHubClient(config),
    clientId: config.clientId,
    sessionSecret: config.sessionSecret,
  });
}

export { readAuthConfig } from "./config";
export { GitHubEmailUnavailableError } from "./types";
export { createAuthRepository } from "./repository";
export { createAuthServiceWithDeps } from "./service";
export { createAuthRoutes } from "./routes";
export { requireUser } from "./require-user";
export { SESSION_COOKIE, STATE_COOKIE } from "./cookies";
export {
  AuthFlowError,
  SESSION_TTL_MS,
  SESSION_TTL_SECONDS,
  type AuthConfig,
  type AuthFlowErrorCode,
  type AuthRepository,
  type AuthService,
  type AuthServiceFactory,
  type CompleteOAuthInput,
  type GitHubClient,
  type GitHubProfile,
  type IssuedSession,
} from "./types";
