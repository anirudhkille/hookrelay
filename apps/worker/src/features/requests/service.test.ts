import { describe, expect, it } from "bun:test";
import { ApiError } from "../../shared/lib/errors";
import { createRequestServiceWithDeps } from "./service";
import type {
  CreateRequestRecordInput,
  RequestDetailRecord,
  RequestListRecord,
  RequestRepository,
} from "./types";

const RECEIVED_AT = new Date("2026-12-10T10:00:00.000Z");
const SLUG = "abcdefghij";
const ENDPOINT_ID = "endpoint-1";

function listRecord(overrides: Partial<RequestListRecord> = {}): RequestListRecord {
  return {
    id: "request-1",
    method: "POST",
    query: [["source", "github"]],
    receivedAt: RECEIVED_AT,
    ...overrides,
  };
}

function detailRecord(overrides: Partial<RequestDetailRecord> = {}): RequestDetailRecord {
  return {
    request: {
      ...listRecord(),
      endpointId: ENDPOINT_ID,
      headers: [
        ["content-type", "application/json"],
        ["x-github-event", "push"],
      ],
      body: new TextEncoder().encode('{"ok":true}').buffer as ArrayBuffer,
    },
    endpoint: { id: ENDPOINT_ID, name: "Deploys", slug: SLUG },
    deliveries: [],
    ...overrides,
  };
}

function createRepository(overrides: Partial<RequestRepository> = {}): RequestRepository {
  return {
    async findEndpointBySlug() {
      return { id: ENDPOINT_ID, slug: SLUG, destinationUrl: null };
    },
    async createRequest() {},
    async markQueued() {},
    async findOwnedEndpoint() {
      return { id: ENDPOINT_ID, name: "Deploys", slug: SLUG };
    },
    async findReplayTarget() {
      return null;
    },
    async listByEndpoint() {
      return [];
    },
    async findDetail() {
      return null;
    },
    ...overrides,
  };
}

function createService(repository: RequestRepository) {
  return createRequestServiceWithDeps({ repository });
}

describe("receive", () => {
  it("stores a captured request and returns its id", async () => {
    const created: CreateRequestRecordInput[] = [];
    const service = createService(
      createRepository({
        async createRequest(input) {
          created.push(input);
        },
      }),
    );

    const body = new TextEncoder().encode('{"hello":"world"}').buffer as ArrayBuffer;
    const accepted = await service.receive(SLUG, {
      method: "POST",
      headers: [["content-type", "application/json"]],
      query: [["source", "github"]],
      body,
    });
    const input = created[0];

    expect(input).toBeDefined();

    if (!input) {
      throw new Error("request was not stored");
    }

    expect(input.endpointId).toBe(ENDPOINT_ID);
    expect(input.method).toBe("POST");
    expect(input.headers).toEqual([["content-type", "application/json"]]);
    expect(input.query).toEqual([["source", "github"]]);
    expect(new TextDecoder().decode(input.body)).toBe('{"hello":"world"}');
    expect(input.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(accepted.id).toBe(input.id);
    expect(accepted.receivedAt).toBe(input.receivedAt.toISOString());
  });

  it("rejects an unknown slug", async () => {
    const service = createService(
      createRepository({
        async findEndpointBySlug() {
          return null;
        },
      }),
    );

    await expect(
      service.receive("abcdefg234", {
        method: "POST",
        headers: [],
        query: [],
        body: new ArrayBuffer(0),
      }),
    ).rejects.toMatchObject({ status: 404, code: "endpoint_not_found" });
  });

  it("queues a request for an endpoint with a destination", async () => {
    const enqueued: string[] = [];
    const marked: Date[] = [];
    const service = createRequestServiceWithDeps({
      repository: createRepository({
        async findEndpointBySlug() {
          return { id: ENDPOINT_ID, slug: SLUG, destinationUrl: "https://example.com/hooks" };
        },
        async markQueued(_requestId, queuedAt) {
          marked.push(queuedAt);
        },
      }),
      enqueuer: {
        async enqueue(requestId) {
          enqueued.push(requestId);
          return { runId: "run-1" };
        },
      },
      now: () => RECEIVED_AT,
    });

    await service.receive(SLUG, {
      method: "POST",
      headers: [],
      query: [],
      body: new ArrayBuffer(0),
    });

    expect(enqueued).toHaveLength(1);
    expect(marked).toEqual([RECEIVED_AT]);
  });

  it("does not queue an endpoint without a destination", async () => {
    let called = false;
    const service = createRequestServiceWithDeps({
      repository: createRepository(),
      enqueuer: {
        async enqueue() {
          called = true;
          return { runId: "run-1" };
        },
      },
    });

    await service.receive(SLUG, {
      method: "POST",
      headers: [],
      query: [],
      body: new ArrayBuffer(0),
    });

    expect(called).toBe(false);
  });

  it("rejects a rate-limited endpoint", async () => {
    const service = createRequestServiceWithDeps({
      repository: createRepository(),
      rateLimiter: {
        async consume() {
          return { allowed: false, retryAfterSeconds: 12 };
        },
      },
    });

    await expect(
      service.receive(SLUG, {
        method: "POST",
        headers: [],
        query: [],
        body: new ArrayBuffer(0),
      }),
    ).rejects.toMatchObject({
      status: 429,
      code: "rate_limited",
      headers: { "Retry-After": "12" },
    });
  });

  it("broadcasts a captured request", async () => {
    const events: Array<{ endpointId: string; request: { id: string; path: string } }> = [];
    const service = createRequestServiceWithDeps({
      repository: createRepository(),
      live: {
        async requestCaptured(event) {
          events.push(event);
        },
      },
    });

    await service.receive(SLUG, {
      method: "POST",
      headers: [],
      query: [["source", "github"]],
      body: new ArrayBuffer(0),
    });

    expect(events[0]?.endpointId).toBe(ENDPOINT_ID);
    expect(events[0]?.request.path).toBe("/h/abcdefghij?source=github");
  });
});

describe("list", () => {
  it("maps records and returns a cursor when there is another page", async () => {
    const service = createService(
      createRepository({
        async listByEndpoint(_endpointId, options) {
          expect(options.limit).toBe(3);

          return [
            listRecord({ id: "request-3", query: [] }),
            listRecord({ id: "request-2" }),
            listRecord({ id: "request-1" }),
          ];
        },
      }),
    );

    const response = await service.list("user-1", ENDPOINT_ID, { limit: 2 });

    expect(response.requests).toHaveLength(2);
    expect(response.requests[0]).toEqual({
      id: "request-3",
      method: "POST",
      path: "/h/abcdefghij",
      receivedAt: RECEIVED_AT.toISOString(),
    });
    expect(response.requests[1]?.path).toBe("/h/abcdefghij?source=github");
    expect(response.nextCursor).toEqual({
      before: RECEIVED_AT.toISOString(),
      beforeId: "request-2",
    });
  });

  it("returns no cursor when the page is the last one", async () => {
    const service = createService(
      createRepository({
        async listByEndpoint() {
          return [listRecord()];
        },
      }),
    );

    const response = await service.list("user-1", ENDPOINT_ID, { limit: 25 });

    expect(response.nextCursor).toBeNull();
  });

  it("passes a cursor through to the repository", async () => {
    const service = createService(
      createRepository({
        async listByEndpoint(_endpointId, options) {
          expect(options.before).toEqual(new Date("2026-12-09T10:00:00.000Z"));
          expect(options.beforeId).toBe("request-9");
          return [];
        },
      }),
    );

    await service.list("user-1", ENDPOINT_ID, {
      limit: 25,
      before: "2026-12-09T10:00:00.000Z",
      beforeId: "request-9",
    });
  });

  it("rejects an endpoint the user does not own", async () => {
    const service = createService(
      createRepository({
        async findOwnedEndpoint() {
          return null;
        },
      }),
    );

    await expect(service.list("user-1", "other-endpoint", { limit: 25 })).rejects.toMatchObject({
      status: 404,
      code: "endpoint_not_found",
    });
  });
});

describe("get", () => {
  it("returns headers, query and a UTF-8 body", async () => {
    const service = createService(
      createRepository({
        async findDetail() {
          return detailRecord();
        },
      }),
    );

    const request = await service.get("user-1", "request-1");

    expect(request.path).toBe("/h/abcdefghij?source=github");
    expect(request.endpoint).toEqual({ id: ENDPOINT_ID, name: "Deploys", slug: SLUG });
    expect(request.headers).toHaveLength(2);
    expect(request.body).toEqual({
      encoding: "utf8",
      content: '{"ok":true}',
      byteLength: 11,
    });
    expect(request.deliveries).toEqual([]);
  });

  it("returns binary bodies as base64", async () => {
    const service = createService(
      createRepository({
        async findDetail() {
          const record = detailRecord();
          record.request.body = new Uint8Array([0xff, 0x00]).buffer;
          return record;
        },
      }),
    );

    const request = await service.get("user-1", "request-1");

    expect(request.body).toEqual({
      encoding: "base64",
      content: "/wA=",
      byteLength: 2,
    });
  });

  it("maps deliveries", async () => {
    const service = createService(
      createRepository({
        async findDetail() {
          return detailRecord({
            deliveries: [
              {
                id: "delivery-1",
                attempt: 1,
                status: "success",
                responseCode: 200,
                durationMs: 42,
                error: null,
                createdAt: RECEIVED_AT,
              },
            ],
          });
        },
      }),
    );

    const request = await service.get("user-1", "request-1");

    expect(request.deliveries[0]).toEqual({
      id: "delivery-1",
      attempt: 1,
      status: "success",
      responseCode: 200,
      durationMs: 42,
      error: null,
      createdAt: RECEIVED_AT.toISOString(),
    });
  });

  it("rejects a request the user cannot see", async () => {
    const service = createService(createRepository());

    await expect(service.get("user-1", "missing")).rejects.toMatchObject({
      status: 404,
      code: "request_not_found",
    });
  });
});

describe("replay", () => {
  it("queues a new run for an owned request", async () => {
    const enqueued: string[] = [];
    const service = createRequestServiceWithDeps({
      repository: createRepository({
        async findReplayTarget() {
          return { id: "request-1", destinationUrl: "https://example.com/hooks" };
        },
      }),
      enqueuer: {
        async enqueue(requestId) {
          enqueued.push(requestId);
          return { runId: "run-2" };
        },
      },
    });

    await expect(service.replay("user-1", "request-1")).resolves.toEqual({
      requestId: "request-1",
      runId: "run-2",
    });
    expect(enqueued).toEqual(["request-1"]);
  });

  it("rejects a request without a destination", async () => {
    const service = createRequestServiceWithDeps({
      repository: createRepository({
        async findReplayTarget() {
          return { id: "request-1", destinationUrl: null };
        },
      }),
    });

    await expect(service.replay("user-1", "request-1")).rejects.toMatchObject({
      status: 400,
      code: "no_destination",
    });
  });

  it("rejects an inaccessible request", async () => {
    const service = createService(createRepository());

    await expect(service.replay("user-1", "missing")).rejects.toMatchObject({
      status: 404,
      code: "request_not_found",
    });
  });
});

describe("verifyEndpoint", () => {
  it("accepts an owned endpoint", async () => {
    const service = createService(createRepository());

    await expect(service.verifyEndpoint("user-1", ENDPOINT_ID)).resolves.toBeUndefined();
  });

  it("rejects an endpoint the user does not own", async () => {
    const service = createService(
      createRepository({
        async findOwnedEndpoint() {
          return null;
        },
      }),
    );

    await expect(service.verifyEndpoint("user-1", "other")).rejects.toMatchObject({
      status: 404,
      code: "endpoint_not_found",
    });
  });
});

describe("ApiError", () => {
  it("carries the HTTP status", () => {
    const error = new ApiError(404, "request_not_found");

    expect(error.status).toBe(404);
    expect(error.code).toBe("request_not_found");
  });
});
