import { describe, expect, it } from "bun:test";
import {
  DELIVERY_BACKOFF_SECONDS,
  DELIVERY_MAX_ATTEMPTS,
  REQUEST_BODY_MAX_BYTES,
  requestDetailSchema,
  requestListQuerySchema,
  requestListResponseSchema,
  requestSummarySchema,
  webhookAcceptedResponseSchema,
  type RequestDetail,
} from "./requests";

const summary = {
  id: "request-1",
  method: "POST",
  path: "/h/abcdefghij?source=github",
  receivedAt: "2026-12-10T10:00:00.000Z",
};

const detail: RequestDetail = {
  ...summary,
  endpoint: { id: "endpoint-1", name: "Deploys", slug: "abcdefghij" },
  headers: [
    ["content-type", "application/json"],
    ["x-github-event", "push"],
  ],
  query: [["source", "github"]],
  body: {
    encoding: "utf8",
    content: '{"ok":true}',
    byteLength: 11,
  },
  deliveries: [],
};

describe("requestSummarySchema", () => {
  it("accepts a captured request", () => {
    expect(requestSummarySchema.parse(summary)).toEqual(summary);
  });

  it("rejects an invalid timestamp", () => {
    expect(requestSummarySchema.safeParse({ ...summary, receivedAt: "yesterday" }).success).toBe(
      false,
    );
  });
});

describe("requestDetailSchema", () => {
  it("accepts headers, query, body and an empty delivery list", () => {
    expect(requestDetailSchema.parse(detail)).toEqual(detail);
  });

  it("accepts a base64 body", () => {
    const parsed = requestDetailSchema.parse({
      ...detail,
      body: { encoding: "base64", content: "AAEC", byteLength: 3 },
    });

    expect(parsed.body.encoding).toBe("base64");
  });

  it("rejects an unknown body encoding", () => {
    expect(
      requestDetailSchema.safeParse({
        ...detail,
        body: { encoding: "hex", content: "00", byteLength: 1 },
      }).success,
    ).toBe(false);
  });
});

describe("requestListResponseSchema", () => {
  it("accepts a cursor", () => {
    const parsed = requestListResponseSchema.parse({
      requests: [summary],
      nextCursor: { before: summary.receivedAt, beforeId: summary.id },
    });

    expect(parsed.nextCursor?.beforeId).toBe("request-1");
  });

  it("accepts the end of a list", () => {
    expect(
      requestListResponseSchema.parse({ requests: [], nextCursor: null }).nextCursor,
    ).toBeNull();
  });
});

describe("requestListQuerySchema", () => {
  it("applies the default limit", () => {
    expect(requestListQuerySchema.parse({}).limit).toBe(25);
  });

  it("coerces a limit from the query string", () => {
    expect(requestListQuerySchema.parse({ limit: "50" }).limit).toBe(50);
  });

  it("rejects a limit over the maximum", () => {
    expect(requestListQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
  });

  it("requires before and beforeId together", () => {
    expect(requestListQuerySchema.safeParse({ before: summary.receivedAt }).success).toBe(false);
    expect(requestListQuerySchema.safeParse({ beforeId: "request-1" }).success).toBe(false);
    expect(
      requestListQuerySchema.safeParse({
        before: summary.receivedAt,
        beforeId: "request-1",
      }).success,
    ).toBe(true);
  });
});

describe("webhookAcceptedResponseSchema", () => {
  it("accepts a captured request id", () => {
    expect(
      webhookAcceptedResponseSchema.parse({
        id: "request-1",
        receivedAt: summary.receivedAt,
      }).id,
    ).toBe("request-1");
  });
});

describe("body limit", () => {
  it("is 256 KB", () => {
    expect(REQUEST_BODY_MAX_BYTES).toBe(262_144);
  });
});

describe("delivery retry schedule", () => {
  it("has one backoff delay between each pair of attempts", () => {
    expect(DELIVERY_BACKOFF_SECONDS).toHaveLength(DELIVERY_MAX_ATTEMPTS - 1);
  });

  it("completes all retries within one hour", () => {
    const totalSeconds = DELIVERY_BACKOFF_SECONDS.reduce((sum, seconds) => sum + seconds, 0);

    expect(totalSeconds).toBeLessThanOrEqual(60 * 60);
  });
});
