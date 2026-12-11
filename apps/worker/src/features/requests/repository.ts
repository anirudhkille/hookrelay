import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import type { DeliveryStatus } from "@hookrelay/shared";
import type { Database } from "@hookrelay/db";
import { deliveries, endpoints, requests } from "@hookrelay/db";
import type {
  CreateRequestRecordInput,
  ListRequestsOptions,
  RequestDetailRecord,
  RequestListRecord,
  RequestRepository,
} from "./types";

function normalizeDeliveryStatus(status: string): DeliveryStatus {
  return status === "success" ? "success" : "failed";
}

export function createRequestRepository(db: Database): RequestRepository {
  return {
    async findEndpointBySlug(slug) {
      const row = await db
        .select({
          id: endpoints.id,
          slug: endpoints.slug,
          destinationUrl: endpoints.destinationUrl,
        })
        .from(endpoints)
        .where(eq(endpoints.slug, slug))
        .get();

      return row ?? null;
    },

    async createRequest(input: CreateRequestRecordInput) {
      await db.insert(requests).values(input).run();
    },

    async markQueued(requestId, queuedAt) {
      await db
        .update(requests)
        .set({ queuedAt })
        .where(and(eq(requests.id, requestId), isNull(requests.queuedAt)))
        .run();
    },

    async findOwnedEndpoint(userId, endpointId) {
      const row = await db
        .select({ id: endpoints.id, name: endpoints.name, slug: endpoints.slug })
        .from(endpoints)
        .where(and(eq(endpoints.id, endpointId), eq(endpoints.userId, userId)))
        .get();

      return row ?? null;
    },

    async findReplayTarget(userId, requestId) {
      const row = await db
        .select({ id: requests.id, destinationUrl: endpoints.destinationUrl })
        .from(requests)
        .innerJoin(endpoints, eq(requests.endpointId, endpoints.id))
        .where(and(eq(requests.id, requestId), eq(endpoints.userId, userId)))
        .get();

      return row ?? null;
    },

    async listByEndpoint(endpointId, options: ListRequestsOptions) {
      const cursor =
        options.before && options.beforeId
          ? or(
              lt(requests.receivedAt, options.before),
              and(eq(requests.receivedAt, options.before), lt(requests.id, options.beforeId)),
            )
          : undefined;

      const where = cursor
        ? and(eq(requests.endpointId, endpointId), cursor)
        : eq(requests.endpointId, endpointId);

      return db
        .select({
          id: requests.id,
          method: requests.method,
          query: requests.query,
          receivedAt: requests.receivedAt,
        })
        .from(requests)
        .where(where)
        .orderBy(desc(requests.receivedAt), desc(requests.id))
        .limit(options.limit)
        .all() satisfies Promise<RequestListRecord[]>;
    },

    async findDetail(userId, requestId) {
      const row = await db
        .select({
          request: requests,
          endpoint: {
            id: endpoints.id,
            name: endpoints.name,
            slug: endpoints.slug,
          },
        })
        .from(requests)
        .innerJoin(endpoints, eq(requests.endpointId, endpoints.id))
        .where(and(eq(requests.id, requestId), eq(endpoints.userId, userId)))
        .get();

      if (!row) {
        return null;
      }

      const deliveryRows = await db
        .select({
          id: deliveries.id,
          attempt: deliveries.attempt,
          status: deliveries.status,
          responseCode: deliveries.responseCode,
          durationMs: deliveries.durationMs,
          error: deliveries.error,
          createdAt: deliveries.createdAt,
        })
        .from(deliveries)
        .where(eq(deliveries.requestId, requestId))
        .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
        .all();

      return {
        request: row.request,
        endpoint: row.endpoint,
        deliveries: deliveryRows.map((delivery) => ({
          id: delivery.id,
          attempt: delivery.attempt,
          status: normalizeDeliveryStatus(delivery.status),
          responseCode: delivery.responseCode,
          durationMs: delivery.durationMs,
          error: delivery.error,
          createdAt: delivery.createdAt,
        })),
      } satisfies RequestDetailRecord;
    },
  };
}
