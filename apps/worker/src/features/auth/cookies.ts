import { SESSION_TTL_SECONDS } from "./types";

export const SESSION_COOKIE = "hookrelay_session";
export const STATE_COOKIE = "hookrelay_oauth_state";

const STATE_TTL_SECONDS = 10 * 60;

export function sessionCookieOptions(url: string) {
  return {
    httpOnly: true,
    secure: new URL(url).protocol === "https:",
    sameSite: "Lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function stateCookieOptions(url: string) {
  return {
    httpOnly: true,
    secure: new URL(url).protocol === "https:",
    sameSite: "Lax" as const,
    path: "/api/auth",
    maxAge: STATE_TTL_SECONDS,
  };
}
