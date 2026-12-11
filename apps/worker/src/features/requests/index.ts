import { createDb } from "@hookrelay/db";
import type { Env } from "../../env";
import { createDeliveryEnqueuerForEnv } from "../deliveries";
import { createLiveNotifier, createRateLimiter } from "../live";
import { createRequestRepository } from "./repository";
import { createRequestServiceWithDeps } from "./service";
import type { RequestService } from "./types";

/** The single composition point for the requests feature. */
export function createRequestService(env: Env): RequestService {
  return createRequestServiceWithDeps({
    repository: createRequestRepository(createDb(env.DB)),
    enqueuer: createDeliveryEnqueuerForEnv(env),
    rateLimiter: createRateLimiter(env.ENDPOINT_ROOM),
    live: createLiveNotifier(env),
  });
}

export { encodeRequestBody } from "./body";
export { createWebhookRoutes } from "./receiver";
export { createRequestRepository } from "./repository";
export { createRequestRoutes } from "./routes";
export { createRequestServiceWithDeps } from "./service";
export {
  type CaptureRequestInput,
  type CreateRequestRecordInput,
  type DeliveryEnqueuer,
  type DeliveryRecord,
  type EndpointRateLimiter,
  type ListRequestsOptions,
  type RateLimitDecision,
  type ReplayTarget,
  type RequestCapturedEvent,
  type RequestDetailRecord,
  type RequestEndpointRecord,
  type RequestListRecord,
  type RequestLiveNotifier,
  type RequestRecord,
  type RequestRepository,
  type RequestService,
  type RequestServiceDeps,
  type RequestServiceFactory,
} from "./types";
