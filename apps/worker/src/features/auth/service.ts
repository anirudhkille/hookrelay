import { hmacSha256Hex, randomToken, timingSafeEqual } from "../../shared/lib/crypto";
import {
  AuthFlowError,
  GitHubEmailUnavailableError,
  SESSION_TTL_MS,
  type AuthRepository,
  type AuthService,
  type CompleteOAuthInput,
  type GitHubClient,
  type GitHubProfile,
  type IssuedSession,
} from "./types";

export interface AuthServiceDeps {
  repository: AuthRepository;
  github: GitHubClient;
  clientId: string;
  sessionSecret: string;
  now?: () => number;
}

export function createAuthServiceWithDeps(deps: AuthServiceDeps): AuthService {
  const now = deps.now ?? Date.now;

  return {
    beginOAuth(origin) {
      const state = randomToken();
      const url = new URL("https://github.com/login/oauth/authorize");
      url.searchParams.set("client_id", deps.clientId);
      url.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
      url.searchParams.set("scope", "read:user user:email");
      url.searchParams.set("state", state);
      url.searchParams.set("allow_signup", "true");

      return { url: url.toString(), state };
    },

    async completeOAuth(input: CompleteOAuthInput): Promise<IssuedSession> {
      if (!input.expectedState || !timingSafeEqual(input.state, input.expectedState)) {
        throw new AuthFlowError("invalid_state");
      }

      let accessToken: string;
      try {
        accessToken = await deps.github.exchangeCode(
          input.code,
          `${input.origin}/api/auth/callback`,
        );
      } catch {
        throw new AuthFlowError("oauth_failed");
      }

      let profile: GitHubProfile;
      try {
        profile = await deps.github.fetchProfile(accessToken);
      } catch (error) {
        if (error instanceof GitHubEmailUnavailableError) {
          throw new AuthFlowError("email_unavailable");
        }

        throw new AuthFlowError("oauth_failed");
      }

      const user = await deps.repository.upsertUser(profile);
      const token = randomToken();
      const sessionId = await hmacSha256Hex(deps.sessionSecret, token);
      const expiresAt = new Date(now() + SESSION_TTL_MS);

      await deps.repository.createSession({ id: sessionId, userId: user.id, expiresAt });

      return { user, token, expiresAt };
    },

    async resolveSession(token) {
      if (!token) {
        return null;
      }

      const sessionId = await hmacSha256Hex(deps.sessionSecret, token);
      const session = await deps.repository.findSession(sessionId, new Date(now()));

      if (!session || session.expiresAt.getTime() <= now()) {
        return null;
      }

      return session.user;
    },

    async logout(token) {
      if (!token) {
        return;
      }

      const sessionId = await hmacSha256Hex(deps.sessionSecret, token);
      await deps.repository.deleteSession(sessionId);
    },
  };
}
