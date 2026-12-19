import { describe, expect, it } from "bun:test";
import type { DeliveryMessage } from "../../env";
import { createDeliveryServiceWithDeps } from "./service";
import type {
  DeliveryAttempt,
  DeliveryJob,
  DeliveryLiveNotifier,
  DeliveryRecordInput,
  DeliveryRepository,
  DeliveryRecordedEvent,
  DeliverySender,
} from "./types";

const NOW = new Date("2026-12-10T10:00:00.000Z");

function job(overrides: Partial<DeliveryJob> = {}): DeliveryJob {
  return {
    id: "request-1",
    endpointId: "endpoint-1",
    method: "POST",
    headers: [],
    query: [],
    body: new TextEncoder().encode("hello").buffer as ArrayBuffer,
    destinationUrl: "https://example.com/hooks",
    signingSecret: "secret",
    ...overrides,
  };
}

function message(overrides: Partial<DeliveryMessage> = {}): DeliveryMessage {
  return {
    requestId: "request-1",
    runId: "run-1",
    attempt: 1,
    deadline: NOW.getTime() + 3_600_000,
    ...overrides,
  };
}

function attempt(overrides: Partial<DeliveryAttempt> = {}): DeliveryAttempt {
  return {
    status: "success",
    responseCode: 200,
    durationMs: 40,
    error: null,
    retryable: false,
    ...overrides,
  };
}

function createRepository(overrides: Partial<DeliveryRepository> = {}): DeliveryRepository {
  return {
    async findJob() {
      return job();
    },
    async recordDelivery() {},
    async listUnqueuedRequestIds() {
      return [];
    },
    async markQueued() {},
    async deleteRequestsOlderThan() {
      return 0;
    },
    ...overrides,
  };
}

function createService(options: {
  repository?: DeliveryRepository;
  sender?: DeliverySender;
  send?: (message: DeliveryMessage, delaySeconds?: number) => Promise<void>;
  live?: DeliveryLiveNotifier | undefined;
}) {
  const sent: Array<{ message: DeliveryMessage; delaySeconds: number | undefined }> = [];
  const recorded: DeliveryRecordInput[] = [];

  const repository =
    options.repository ??
    createRepository({
      async recordDelivery(input) {
        recorded.push(input);
      },
    });
  const sender =
    options.sender ??
    ({
      async send() {
        return attempt();
      },
    } satisfies DeliverySender);

  const service = createDeliveryServiceWithDeps({
    repository,
    sender,
    queue: {
      async send(next, delaySeconds) {
        sent.push({ message: next, delaySeconds });
        await options.send?.(next, delaySeconds);
      },
    },
    now: () => NOW,
    ...(options.live ? { live: options.live } : {}),
  });

  return { service, sent, recorded };
}

describe("delivery processing", () => {
  it("records a successful attempt", async () => {
    const { service, recorded, sent } = createService({});

    await service.process(message());

    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({
      requestId: "request-1",
      runId: "run-1",
      attempt: 1,
      status: "success",
      responseCode: 200,
      error: null,
    });
    expect(sent).toHaveLength(0);
  });

  it("schedules a backoff retry after a retryable failure", async () => {
    const { service, sent, recorded } = createService({
      sender: {
        async send() {
          return attempt({
            status: "failed",
            responseCode: 503,
            error: "http_503",
            retryable: true,
          });
        },
      },
    });

    await service.process(message({ attempt: 1 }));

    expect(recorded[0]?.status).toBe("failed");
    expect(sent).toEqual([
      {
        message: {
          requestId: "request-1",
          runId: "run-1",
          attempt: 2,
          deadline: NOW.getTime() + 3_600_000,
        },
        delaySeconds: 30,
      },
    ]);
  });

  it("does not retry a non-retryable failure", async () => {
    const { service, sent } = createService({
      sender: {
        async send() {
          return attempt({
            status: "failed",
            responseCode: 400,
            error: "http_400",
            retryable: false,
          });
        },
      },
    });

    await service.process(message());

    expect(sent).toHaveLength(0);
  });

  it("stops after the fifth attempt", async () => {
    const { service, sent } = createService({
      sender: {
        async send() {
          return attempt({
            status: "failed",
            responseCode: 500,
            error: "http_500",
            retryable: true,
          });
        },
      },
    });

    await service.process(message({ attempt: 5 }));

    expect(sent).toHaveLength(0);
  });

  it("does not deliver after the retry window closes", async () => {
    let called = false;
    const { service, recorded } = createService({
      sender: {
        async send() {
          called = true;
          return attempt();
        },
      },
    });

    await service.process(message({ attempt: 2, deadline: NOW.getTime() - 1 }));

    expect(called).toBe(false);
    expect(recorded).toHaveLength(0);
  });

  it("skips a request whose endpoint or request is gone", async () => {
    const { service, recorded } = createService({
      repository: createRepository({
        async findJob() {
          return null;
        },
      }),
    });

    await service.process(message());

    expect(recorded).toHaveLength(0);
  });

  it("broadcasts a delivery event", async () => {
    const events: DeliveryRecordedEvent[] = [];
    const { service } = createService({
      live: {
        async deliveryRecorded(event) {
          events.push(event);
        },
      },
    });

    await service.process(message());

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      endpointId: "endpoint-1",
      requestId: "request-1",
      delivery: { attempt: 1, status: "success", responseCode: 200 },
    });
  });
});

describe("delivery recovery", () => {
  it("queues unqueued requests and marks them queued", async () => {
    const marked: string[] = [];
    const { service, sent } = createService({
      repository: createRepository({
        async listUnqueuedRequestIds() {
          return ["request-1", "request-2"];
        },
        async markQueued(requestId) {
          marked.push(requestId);
        },
      }),
    });

    const count = await service.requeuePending(10);

    expect(count).toBe(2);
    expect(sent).toHaveLength(2);
    expect(sent[0]?.message.attempt).toBe(1);
    expect(sent[0]?.delaySeconds).toBeUndefined();
    expect(marked).toEqual(["request-1", "request-2"]);
  });

  it("deletes requests older than the cutoff", async () => {
    const { service } = createService({
      repository: createRepository({
        async deleteRequestsOlderThan(cutoff) {
          expect(cutoff).toEqual(new Date("2026-12-03T10:00:00.000Z"));
          return 4;
        },
      }),
    });

    await expect(service.cleanup(new Date("2026-12-03T10:00:00.000Z"))).resolves.toBe(4);
  });
});
