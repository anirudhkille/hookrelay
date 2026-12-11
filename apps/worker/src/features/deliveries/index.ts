import { createDb } from "@hookrelay/db";
import type { Env } from "../../env";
import { createLiveNotifier } from "../live";
import {
  createDeliveryQueueHandler,
  createCloudflareDeliveryQueue,
  createDeliveryEnqueuer,
} from "./queue";
import { createDeliveryRepository } from "./repository";
import { createDeliverySender } from "./sender";
import { createDeliveryServiceWithDeps } from "./service";
import type { DeliveryEnqueuer, DeliveryService } from "./types";

/** The single composition point for the deliveries feature. */
export function createDeliveryService(env: Env): DeliveryService {
  return createDeliveryServiceWithDeps({
    repository: createDeliveryRepository(createDb(env.DB)),
    queue: createCloudflareDeliveryQueue(env.DELIVERY_QUEUE),
    sender: createDeliverySender(),
    live: createLiveNotifier(env),
  });
}

export function createDeliveryEnqueuerForEnv(env: Env): DeliveryEnqueuer {
  return createDeliveryEnqueuer(createCloudflareDeliveryQueue(env.DELIVERY_QUEUE));
}

export const handleDeliveryQueue = createDeliveryQueueHandler(createDeliveryService);

export { createCloudflareDeliveryQueue, createDeliveryEnqueuer } from "./queue";
export { createDeliveryRepository } from "./repository";
export { createDeliverySender } from "./sender";
export { createDeliveryServiceWithDeps } from "./service";
export {
  type DeliveryAttempt,
  type DeliveryEnqueuer,
  type DeliveryJob,
  type DeliveryLiveNotifier,
  type DeliveryQueue,
  type DeliveryRecordInput,
  type DeliveryRecordedEvent,
  type DeliveryRepository,
  type DeliverySender,
  type DeliveryService,
  type DeliveryServiceDeps,
  type DeliveryServiceFactory,
} from "./types";
