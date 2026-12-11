import type { Env } from "../../env";
import type { LiveEvent, LiveNotifier } from "./types";

function roomStub(env: Env, endpointId: string) {
  return env.ENDPOINT_ROOM.get(env.ENDPOINT_ROOM.idFromName(endpointId));
}

export function createLiveNotifier(env: Env): LiveNotifier {
  async function publish(endpointId: string, event: LiveEvent): Promise<void> {
    const stub = roomStub(env, endpointId);

    await stub.fetch("https://endpoint-room.internal/broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
  }

  return {
    async requestCaptured(event) {
      await publish(event.endpointId, { type: "request", ...event });
    },

    async deliveryRecorded(event) {
      await publish(event.endpointId, { type: "delivery", ...event });
    },
  };
}
