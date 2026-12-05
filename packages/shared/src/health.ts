import { z } from "zod";

/** Response body of `GET /api/health`, shared by the Worker and the web app. */
export const healthResponseSchema = z.object({
  service: z.literal("hookrelay"),
  status: z.enum(["ok", "degraded"]),
  database: z.enum(["ok", "error"]),
  checkedAt: z.iso.datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
