import { z } from "zod";

export const REQUEST_BODY_MAX_BYTES = 256 * 1024;
export const REQUEST_LIST_DEFAULT_LIMIT = 25;
export const REQUEST_LIST_MAX_LIMIT = 100;
export const DELIVERY_MAX_ATTEMPTS = 5;
export const DELIVERY_RETRY_WINDOW_MS = 60 * 60 * 1000;
export const DELIVERY_BACKOFF_SECONDS = [30, 120, 480, 1800] as const;
export const ENDPOINT_RATE_LIMIT_MAX = 60;
export const ENDPOINT_RATE_LIMIT_WINDOW_MS = 60_000;

export const requestHeaderSchema = z.tuple([z.string(), z.string()]);
export const requestQueryPairSchema = z.tuple([z.string(), z.string()]);

export const requestBodySchema = z.object({
  encoding: z.enum(["utf8", "base64"]),
  content: z.string(),
  byteLength: z.number().int().nonnegative(),
});

export type RequestBody = z.infer<typeof requestBodySchema>;

export const requestSummarySchema = z.object({
  id: z.string().min(1),
  method: z.string().min(1),
  path: z.string().min(1),
  receivedAt: z.iso.datetime(),
});

export type RequestSummary = z.infer<typeof requestSummarySchema>;

export const requestCursorSchema = z.object({
  before: z.iso.datetime(),
  beforeId: z.string().min(1),
});

export type RequestCursor = z.infer<typeof requestCursorSchema>;

export const requestListResponseSchema = z.object({
  requests: z.array(requestSummarySchema),
  nextCursor: requestCursorSchema.nullable(),
});

export type RequestListResponse = z.infer<typeof requestListResponseSchema>;

export const requestEndpointSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
});

export type RequestEndpoint = z.infer<typeof requestEndpointSchema>;

export const deliveryStatusSchema = z.enum(["success", "failed"]);

export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;

export const deliverySchema = z.object({
  id: z.string().min(1),
  attempt: z.number().int().positive(),
  status: deliveryStatusSchema,
  responseCode: z.number().int().nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  error: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export type Delivery = z.infer<typeof deliverySchema>;

export const requestDetailSchema = requestSummarySchema.extend({
  endpoint: requestEndpointSchema,
  headers: z.array(requestHeaderSchema),
  query: z.array(requestQueryPairSchema),
  body: requestBodySchema,
  deliveries: z.array(deliverySchema),
});

export type RequestDetail = z.infer<typeof requestDetailSchema>;

export const requestListQuerySchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(REQUEST_LIST_MAX_LIMIT)
      .default(REQUEST_LIST_DEFAULT_LIMIT),
    before: z.iso.datetime().optional(),
    beforeId: z.string().min(1).optional(),
  })
  .refine((value) => (value.before === undefined) === (value.beforeId === undefined), {
    message: "before and beforeId must be provided together",
  });

export type RequestListQuery = z.infer<typeof requestListQuerySchema>;

export const webhookAcceptedResponseSchema = z.object({
  id: z.string().min(1),
  receivedAt: z.iso.datetime(),
});

export type WebhookAcceptedResponse = z.infer<typeof webhookAcceptedResponseSchema>;

export const replayResponseSchema = z.object({
  requestId: z.string().min(1),
  runId: z.string().min(1),
});

export type ReplayResponse = z.infer<typeof replayResponseSchema>;
