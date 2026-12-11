import { HTTPException } from "hono/http-exception";
import type { ErrorHandler } from "hono";
import type { AppEnv } from "../../app-env";
import { ApiError } from "../lib/errors";

/** The Worker's single error handler. Never logs secrets or captured payloads. */
export const errorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof ApiError) {
    for (const [name, value] of Object.entries(error.headers ?? {})) {
      c.header(name, value);
    }

    return c.json({ error: error.code }, error.status);
  }

  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status);
  }

  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`unhandled error: ${message}`);
  return c.json({ error: "internal_error" }, 500);
};
