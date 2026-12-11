import {
  DELIVERY_BACKOFF_SECONDS,
  DELIVERY_MAX_ATTEMPTS,
  DELIVERY_RETRY_WINDOW_MS,
} from "@hookrelay/shared";
import type { DeliveryMessage } from "../../env";
import type { DeliveryService, DeliveryServiceDeps } from "./types";

const QUEUE_RECOVERY_DELAY_MS = 2 * 60 * 1000;

export function createDeliveryServiceWithDeps(deps: DeliveryServiceDeps): DeliveryService {
  const now = deps.now ?? (() => new Date());

  return {
    async process(message: DeliveryMessage): Promise<void> {
      if (
        !Number.isInteger(message.attempt) ||
        message.attempt < 1 ||
        message.attempt > DELIVERY_MAX_ATTEMPTS
      ) {
        return;
      }

      const job = await deps.repository.findJob(message.requestId);

      if (!job) {
        return;
      }

      const attemptedAt = now();

      if (message.attempt > 1 && attemptedAt.getTime() > message.deadline) {
        return;
      }

      const result = await deps.sender.send(job, message.attempt);
      const deliveryId = crypto.randomUUID();

      await deps.repository.recordDelivery({
        id: deliveryId,
        requestId: job.id,
        runId: message.runId,
        attempt: message.attempt,
        status: result.status,
        responseCode: result.responseCode,
        durationMs: result.durationMs,
        error: result.error,
        createdAt: attemptedAt,
      });

      if (deps.live) {
        try {
          await deps.live.deliveryRecorded({
            endpointId: job.endpointId,
            requestId: job.id,
            delivery: {
              id: deliveryId,
              attempt: message.attempt,
              status: result.status,
              responseCode: result.responseCode,
              durationMs: result.durationMs,
              error: result.error,
              createdAt: attemptedAt.toISOString(),
            },
          });
        } catch {
          console.error("live delivery broadcast failed");
        }
      }

      if (
        result.status !== "failed" ||
        !result.retryable ||
        message.attempt >= DELIVERY_MAX_ATTEMPTS
      ) {
        return;
      }

      const delaySeconds = DELIVERY_BACKOFF_SECONDS[message.attempt - 1];

      if (delaySeconds === undefined) {
        return;
      }

      if (attemptedAt.getTime() + delaySeconds * 1000 > message.deadline) {
        return;
      }

      await deps.queue.send(
        {
          requestId: message.requestId,
          runId: message.runId,
          attempt: message.attempt + 1,
          deadline: message.deadline,
        },
        delaySeconds,
      );
    },

    async requeuePending(limit: number): Promise<number> {
      const startedAt = now();
      const olderThan = new Date(startedAt.getTime() - QUEUE_RECOVERY_DELAY_MS);
      const requestIds = await deps.repository.listUnqueuedRequestIds(limit, olderThan);

      const results = await Promise.all(
        requestIds.map(async (requestId) => {
          try {
            await deps.queue.send({
              requestId,
              runId: crypto.randomUUID(),
              attempt: 1,
              deadline: startedAt.getTime() + DELIVERY_RETRY_WINDOW_MS,
            });
            await deps.repository.markQueued(requestId, startedAt);

            return true;
          } catch {
            console.error("delivery recovery enqueue failed");
            return false;
          }
        }),
      );

      return results.filter(Boolean).length;
    },

    async cleanup(cutoff: Date): Promise<number> {
      return deps.repository.deleteRequestsOlderThan(cutoff);
    },
  };
}
