import { meResponseSchema, type AuthUser } from "@hookrelay/shared";

/** Returns the signed-in user, or null when there is no session. */
export async function fetchCurrentUser(signal?: AbortSignal): Promise<AuthUser | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal: signal ?? null,
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`auth_me_failed_${response.status}`);
  }

  const parsed = meResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("auth_me_invalid_response");
  }

  return parsed.data.user;
}

export async function logout(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`auth_logout_failed_${response.status}`);
  }
}
