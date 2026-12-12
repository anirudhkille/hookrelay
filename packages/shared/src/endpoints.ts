import { z } from "zod";

export const ENDPOINT_NAME_MAX_LENGTH = 80;
export const ENDPOINT_SLUG_LENGTH = 10;

const endpointNameSchema = z
  .string()
  .trim()
  .min(1, "name is required")
  .max(ENDPOINT_NAME_MAX_LENGTH, `name must be at most ${ENDPOINT_NAME_MAX_LENGTH} characters`);

export const endpointSlugSchema = z
  .string()
  .regex(new RegExp(`^[a-z2-7]{${ENDPOINT_SLUG_LENGTH}}$`), "invalid endpoint slug");

const blockedHostnameSuffixes = [".localhost", ".local", ".internal", ".home.arpa"];
const blockedHostnames = new Set([
  "hookrelay.anirudhkille.workers.dev",
  "hookrelay.anirudhkille.com",
]);

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");

  if (host === "" || host === "localhost" || host.includes(":")) {
    return true;
  }

  if (blockedHostnames.has(host)) {
    return true;
  }

  if (blockedHostnameSuffixes.some((suffix) => host.endsWith(suffix))) {
    return true;
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || /^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  // Single-label hosts are internal names, not public DNS names.
  return !host.includes(".");
}

/**
 * Destinations must be public HTTPS URLs. This catches the obvious SSRF cases
 * at write time; delivery must still re-check and must not follow redirects.
 */
export const destinationUrlSchema = z
  .string()
  .trim()
  .min(1, "destination URL is required")
  .superRefine((value, ctx) => {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "destination URL is invalid" });
      return;
    }

    if (url.protocol !== "https:") {
      ctx.addIssue({ code: "custom", message: "destination URL must use HTTPS" });
    }

    if (url.username || url.password) {
      ctx.addIssue({ code: "custom", message: "destination URL must not contain credentials" });
    }

    if (isBlockedHostname(url.hostname)) {
      ctx.addIssue({ code: "custom", message: "destination URL must use a public hostname" });
    }
  });

export const endpointSchema = z.object({
  id: z.string().min(1),
  name: endpointNameSchema,
  slug: endpointSlugSchema,
  destinationUrl: z.url().nullable(),
  createdAt: z.iso.datetime(),
});

export type Endpoint = z.infer<typeof endpointSchema>;

export const endpointListResponseSchema = z.object({
  endpoints: z.array(endpointSchema),
});

export type EndpointListResponse = z.infer<typeof endpointListResponseSchema>;

export const createEndpointInputSchema = z.object({
  name: endpointNameSchema,
  destinationUrl: destinationUrlSchema.optional(),
});

export type CreateEndpointInput = z.infer<typeof createEndpointInputSchema>;

export const updateEndpointInputSchema = z
  .object({
    name: endpointNameSchema.optional(),
    destinationUrl: destinationUrlSchema.nullable().optional(),
  })
  .refine((value) => value.name !== undefined || value.destinationUrl !== undefined, {
    message: "at least one field is required",
  });

export type UpdateEndpointInput = z.infer<typeof updateEndpointInputSchema>;
