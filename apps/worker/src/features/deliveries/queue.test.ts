import { describe, expect, it } from "bun:test";
import type { DeliveryMessage, Env } from "../../env";
import { createDeliveryQueueHandler } from "./queue";
import type { DeliveryService } from "./types";

const message: DeliveryMessage = {
  requestId: "request-1",
  runId: "run-1",
  attempt: 1,
  deadline: 1_800_000_000_000,
};

function createBatch() {
  const retries: number[] = [];
  const batch = {
    messages: [
      {
        body: message,
        retry(options: { delaySeconds: number }) {
          retries.push(options.delaySeconds);
        },
      },
    ],
  } as unknown as MessageBatch<DeliveryMessage>;

  return { batch, retries };
}

describe("delivery queue handler", () => {
  it("processes messages without retrying on success", async () => {
    const { batch, retries } = createBatch();
    const handler = createDeliveryQueueHandler(
      () =>
        ({
          async process() {},
          async requeuePending() {
            return 0;
          },
          async cleanup() {
            return 0;
          },
        }) satisfies DeliveryService,
    );

    await handler(batch, {} as Env);

    expect(retries).toEqual([]);
  });

  it("retries a message when processing throws", async () => {
    const { batch, retries } = createBatch();
    const handler = createDeliveryQueueHandler(
      () =>
        ({
          async process() {
            throw new Error("database unavailable");
          },
          async requeuePending() {
            return 0;
          },
          async cleanup() {
            return 0;
          },
        }) satisfies DeliveryService,
    );

    await handler(batch, {} as Env);

    expect(retries).toEqual([60]);
  });
});
