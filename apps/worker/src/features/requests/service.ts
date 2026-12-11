import type {
  ReplayResponse,
  RequestDetail,
  RequestListQuery,
  RequestListResponse,
  RequestSummary,
  WebhookAcceptedResponse,
} from "@hookrelay/shared";
import { ApiError } from "../../shared/lib/errors";
import { encodeRequestBody } from "./body";
import type {
  CaptureRequestInput,
  DeliveryRecord,
  RequestDetailRecord,
  RequestListRecord,
  RequestService,
  RequestServiceDeps,
} from "./types";

function requestPath(slug: string, query: Array<[string, string]>): string {
  const parameters = new URLSearchParams(query).toString();
  return parameters ? `/h/${slug}?${parameters}` : `/h/${slug}`;
}

function toSummary(record: RequestListRecord, slug: string): RequestSummary {
  return {
    id: record.id,
    method: record.method,
    path: requestPath(slug, record.query),
    receivedAt: record.receivedAt.toISOString(),
  };
}

function toDelivery(record: DeliveryRecord) {
  return {
    id: record.id,
    attempt: record.attempt,
    status: record.status,
    responseCode: record.responseCode,
    durationMs: record.durationMs,
    error: record.error,
    createdAt: record.createdAt.toISOString(),
  };
}

function toDetail(record: RequestDetailRecord): RequestDetail {
  return {
    ...toSummary(record.request, record.endpoint.slug),
    endpoint: record.endpoint,
    headers: record.request.headers,
    query: record.request.query,
    body: encodeRequestBody(record.request.body),
    deliveries: record.deliveries.map(toDelivery),
  };
}

export function createRequestServiceWithDeps(deps: RequestServiceDeps): RequestService {
  const now = deps.now ?? (() => new Date());

  return {
    async receive(slug: string, input: CaptureRequestInput): Promise<WebhookAcceptedResponse> {
      const endpoint = await deps.repository.findEndpointBySlug(slug);

      if (!endpoint) {
        throw new ApiError(404, "endpoint_not_found");
      }

      if (deps.rateLimiter) {
        const decision = await deps.rateLimiter.consume(endpoint.id);

        if (!decision.allowed) {
          throw new ApiError(429, "rate_limited", {
            "Retry-After": String(Math.max(1, decision.retryAfterSeconds)),
          });
        }
      }

      const id = crypto.randomUUID();
      const receivedAt = now();

      await deps.repository.createRequest({
        id,
        endpointId: endpoint.id,
        method: input.method,
        headers: input.headers,
        query: input.query,
        body: input.body,
        receivedAt,
      });

      if (endpoint.destinationUrl && deps.enqueuer) {
        try {
          await deps.enqueuer.enqueue(id);
          await deps.repository.markQueued(id, now());
        } catch {
          console.error("delivery enqueue failed");
        }
      }

      if (deps.live) {
        try {
          await deps.live.requestCaptured({
            endpointId: endpoint.id,
            request: toSummary(
              { id, method: input.method, query: input.query, receivedAt },
              endpoint.slug,
            ),
          });
        } catch {
          console.error("live request broadcast failed");
        }
      }

      return { id, receivedAt: receivedAt.toISOString() };
    },

    async list(
      userId: string,
      endpointId: string,
      query: RequestListQuery,
    ): Promise<RequestListResponse> {
      const endpoint = await deps.repository.findOwnedEndpoint(userId, endpointId);

      if (!endpoint) {
        throw new ApiError(404, "endpoint_not_found");
      }

      const records = await deps.repository.listByEndpoint(endpointId, {
        limit: query.limit + 1,
        ...(query.before === undefined ? {} : { before: new Date(query.before) }),
        ...(query.beforeId === undefined ? {} : { beforeId: query.beforeId }),
      });

      const page = records.slice(0, query.limit);
      const last = page.at(-1);
      const hasMore = records.length > query.limit;

      return {
        requests: page.map((record) => toSummary(record, endpoint.slug)),
        nextCursor:
          hasMore && last ? { before: last.receivedAt.toISOString(), beforeId: last.id } : null,
      };
    },

    async get(userId: string, requestId: string): Promise<RequestDetail> {
      const record = await deps.repository.findDetail(userId, requestId);

      if (!record) {
        throw new ApiError(404, "request_not_found");
      }

      return toDetail(record);
    },

    async replay(userId: string, requestId: string): Promise<ReplayResponse> {
      const target = await deps.repository.findReplayTarget(userId, requestId);

      if (!target) {
        throw new ApiError(404, "request_not_found");
      }

      if (!target.destinationUrl) {
        throw new ApiError(400, "no_destination");
      }

      if (!deps.enqueuer) {
        throw new ApiError(503, "delivery_unavailable");
      }

      const { runId } = await deps.enqueuer.enqueue(target.id);

      return { requestId: target.id, runId };
    },

    async verifyEndpoint(userId: string, endpointId: string): Promise<void> {
      const endpoint = await deps.repository.findOwnedEndpoint(userId, endpointId);

      if (!endpoint) {
        throw new ApiError(404, "endpoint_not_found");
      }
    },
  };
}
