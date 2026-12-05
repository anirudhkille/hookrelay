import { z } from "zod";
import type { AuthConfig, GitHubClient, GitHubProfile } from "./types";
import { GitHubEmailUnavailableError } from "./types";

const accessTokenResponseSchema = z.object({
  access_token: z.string().min(1).optional(),
  error: z.string().optional(),
});

const githubUserSchema = z.object({
  id: z.number().int().positive(),
});

const githubEmailSchema = z.object({
  email: z.email(),
  primary: z.boolean(),
  verified: z.boolean(),
});

const githubEmailsSchema = z.array(githubEmailSchema);

export type GitHubErrorCode = "exchange_failed" | "profile_failed" | "invalid_response";

export class GitHubError extends Error {
  constructor(readonly code: GitHubErrorCode) {
    super(code);
    this.name = "GitHubError";
  }
}

type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

function githubHeaders(accessToken: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${accessToken}`,
    "User-Agent": "HookRelay",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createGitHubClient(config: AuthConfig, fetchImpl: FetchImpl = fetch): GitHubClient {
  return {
    async exchangeCode(code, redirectUri) {
      const response = await fetchImpl("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: redirectUri,
        }).toString(),
      });

      const parsed = accessTokenResponseSchema.safeParse(await readJson(response));
      if (!response.ok || !parsed.success || !parsed.data.access_token) {
        throw new GitHubError("exchange_failed");
      }

      return parsed.data.access_token;
    },

    async fetchProfile(accessToken): Promise<GitHubProfile> {
      const userResponse = await fetchImpl("https://api.github.com/user", {
        headers: githubHeaders(accessToken),
      });
      const user = githubUserSchema.safeParse(await readJson(userResponse));
      if (!userResponse.ok || !user.success) {
        throw new GitHubError("profile_failed");
      }

      const emailsResponse = await fetchImpl("https://api.github.com/user/emails", {
        headers: githubHeaders(accessToken),
      });
      const emails = githubEmailsSchema.safeParse(await readJson(emailsResponse));

      if (!emailsResponse.ok) {
        throw new GitHubError("profile_failed");
      }

      if (!emails.success) {
        throw new GitHubError("invalid_response");
      }

      const preferred =
        emails.data.find((candidate) => candidate.primary && candidate.verified) ??
        emails.data.find((candidate) => candidate.verified);

      if (!preferred) {
        throw new GitHubEmailUnavailableError();
      }

      return { githubId: user.data.id, email: preferred.email };
    },
  };
}
