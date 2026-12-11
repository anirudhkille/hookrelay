import { createDb } from "@hookrelay/db";
import { app } from "./app";
import type { DeliveryMessage, Env } from "./env";
import { createAuthRepository } from "./features/auth";
import { createDeliveryService, handleDeliveryQueue } from "./features/deliveries";
import { EndpointRoom } from "./features/live/endpoint-room";

export { EndpointRoom };

const REQUEST_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export default {
  fetch: app.fetch,
  queue: handleDeliveryQueue,

  async scheduled(controller, env, _ctx) {
    const now = new Date();
    const authRepository = createAuthRepository(createDb(env.DB));
    const deliveries = createDeliveryService(env);
    const removedSessions = await authRepository.deleteExpiredSessions(now);
    const requeued = await deliveries.requeuePending(50);
    const removedRequests = await deliveries.cleanup(
      new Date(now.getTime() - REQUEST_RETENTION_MS),
    );

    console.info(
      `cron: ${controller.cron} removed ${removedSessions} expired session(s), ` +
        `requeued ${requeued} request(s), removed ${removedRequests} old request(s)`,
    );
  },
} satisfies ExportedHandler<Env, DeliveryMessage>;
