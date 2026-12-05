import type { AuthUser } from "@hookrelay/shared";
import type { Env } from "../../env";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_TTL_SECONDS = SESSION_TTL_MS / 1000;

export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
}

export interface GitHubProfile {
  githubId: number;
  email: string;
}

export interface GitHubClient {
  exchangeCode(code: string, redirectUri: string): Promise<string>;
  fetchProfile(accessToken: string): Promise<GitHubProfile>;
}

/** Raised when GitHub has no verified email address for the account. */
export class GitHubEmailUnavailableError extends Error {
  constructor() {
    super("email_unavailable");
    this.name = "GitHubEmailUnavailableError";
  }
}

export interface AuthRepository {
  upsertUser(input: { githubId: number; email: string }): Promise<AuthUser>;
  createSession(input: { id: string; userId: string; expiresAt: Date }): Promise<void>;
  findSession(id: string, now: Date): Promise<{ user: AuthUser; expiresAt: Date } | null>;
  deleteSession(id: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<number>;
}

export interface IssuedSession {
  user: AuthUser;
  token: string;
  expiresAt: Date;
}

export interface CompleteOAuthInput {
  code: string;
  state: string;
  expectedState: string;
  origin: string;
}

export interface AuthService {
  beginOAuth(origin: string): { url: string; state: string };
  completeOAuth(input: CompleteOAuthInput): Promise<IssuedSession>;
  resolveSession(token: string): Promise<AuthUser | null>;
  logout(token: string): Promise<void>;
}

export type AuthServiceFactory = (env: Env) => AuthService;

export type AuthFlowErrorCode =
  "access_denied" | "invalid_state" | "oauth_failed" | "email_unavailable";

/** Expected OAuth failures. The callback turns these into a safe redirect code. */
export class AuthFlowError extends Error {
  constructor(readonly code: AuthFlowErrorCode) {
    super(code);
    this.name = "AuthFlowError";
  }
}
