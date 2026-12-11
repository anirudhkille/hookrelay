import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";
import type { Database } from "@hookrelay/db";
import { deliveries, endpoints, requests } from "@hookrelay/db";
import type { DeliveryJob, DeliveryRepository } from "./types";

export function createDeliveryRepository(db: Database): DeliveryRepository {
  return {
    async findJob(requestId) {
      const row = await db
        .select({
          request: requests,
          endpoint: {
            id: endpoints.id,
            destinationUrl: endpoints.destinationUrl,
            signingSecret: endpoints.signingSecret,
          },
        })
        .from(requests)
        .innerJoin(endpoints, eq(requests.endpointId, endpoints.id))
        .where(eq(requests.id, requestId))
        .get();

      if (!row?.endpoint.destinationUrl) {
        return null;
      }

      return {
        id: row.request.id,
        endpointId: row.endpoint.id,
        method: row.request.method,
        headers: row.request.headers,
        query: row.request.query,
        body: row.request.body,
        destinationUrl: row.endpoint.destinationUrl,
        signingSecret: row.endpoint.signingSecret,
      } satisfies DeliveryJob;
    },

    async recordDelivery(input) {
      await db.insert(deliveries).values(input).onConflictDoNothing().run();
    },

    async listUnqueuedRequestIds(limit, olderThan) {
      const rows = await db
        .select({ id: requests.id })
        .from(requests)
        .innerJoin(endpoints, eq(requests.endpointId, endpoints.id))
        .where(
          and(
            isNull(requests.queuedAt),
            lt(requests.receivedAt, olderThan),
            isNotNull(endpoints.destinationUrl),
          ),
        )
        .orderBy(requests.receivedAt)
        .limit(limit)
        .all();

      return rows.map((row) => row.id);
    },

    async markQueued(requestId, queuedAt) {
      await db
        .update(requests)
        .set({ queuedAt })
        .where(and(eq(requests.id, requestId), isNull(requests.queuedAt)))
        .run();
    },

    async deleteRequestsOlderThan(cutoff) {
      const result = await db.delete(requests).where(lt(requests.receivedAt, cutoff)).run();

      return result.meta.changes;
    },
  };
}
