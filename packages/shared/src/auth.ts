import { z } from "zod";

/** The signed-in user shape exposed by the API. */
export const authUserSchema = z.object({
  id: z.string().min(1),
  email: z.email(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

/** Response body of `GET /api/auth/me`. */
export const meResponseSchema = z.object({
  user: authUserSchema,
});

export type MeResponse = z.infer<typeof meResponseSchema>;
