import { DELIVERY_RETRY_WINDOW_MS } from "@hookrelay/shared";
import type { DeliveryMessage, Env } from "../../env";
import type { DeliveryEnqueuer, DeliveryQueue, DeliveryServiceFactory } from "./types";

export function createCloudflareDeliveryQueue(queue: Queue<DeliveryMessage>): DeliveryQueue {
  return {
    async send(message, delaySeconds) {
      await queue.send(message, delaySeconds === undefined ? undefined : { delaySeconds });
    },
  };
}

export function createDeliveryEnqueuer(
  queue: DeliveryQueue,
  now: () => number = Date.now,
): DeliveryEnqueuer {
  return {
    async enqueue(requestId) {
      const runId = crypto.randomUUID();

      await queue.send({
        requestId,
        runId,
        attempt: 1,
        deadline: now() + DELIVERY_RETRY_WINDOW_MS,
      });

      return { runId };
    },
  };
}

export function createDeliveryQueueHandler(
  serviceFactory: DeliveryServiceFactory,
): (batch: MessageBatch<DeliveryMessage>, env: Env) => Promise<void> {
  return async (batch, env) => {
    const service = serviceFactory(env);

    await Promise.all(
      batch.messages.map(async (message) => {
        try {
          await service.process(message.body);
        } catch (error) {
          const detail = error instanceof Error ? error.message : "unknown error";
          console.error(`delivery message failed: ${detail}`);
          message.retry({ delaySeconds: 60 });
        }
      }),
    );
  };
}
