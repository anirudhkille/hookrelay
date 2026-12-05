import { createDb } from "@hookrelay/db";
import { app } from "./app";
import type { DeliveryMessage, Env } from "./env";
import { createAuthRepository } from "./features/auth";
import { EndpointRoom } from "./features/live";

export { EndpointRoom };

export default {
  fetch: app.fetch,

  async queue(batch, _env, _ctx) {
    console.info(`delivery queue: ${batch.messages.length} message(s) received`);
  },

  async scheduled(controller, env, _ctx) {
    const repository = createAuthRepository(createDb(env.DB));
    const removed = await repository.deleteExpiredSessions(new Date());

    console.info(`cron: ${controller.cron} removed ${removed} expired session(s)`);
  },
} satisfies ExportedHandler<Env, DeliveryMessage>;
