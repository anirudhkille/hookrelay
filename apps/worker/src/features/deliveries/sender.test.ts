import { describe, expect, it } from "bun:test";
import { hmacSha256HexBytes } from "../../shared/lib/crypto";
import { createDeliverySender } from "./sender";
import type { DeliveryJob } from "./types";

const SECRET = "signing-secret";

function job(overrides: Partial<DeliveryJob> = {}): DeliveryJob {
  return {
    id: "request-1",
    endpointId: "endpoint-1",
    method: "POST",
    headers: [
      ["content-type", "application/json"],
      ["x-github-event", "push"],
      ["host", "hooks.example.com"],
      ["x-hookrelay-id", "spoofed"],
    ],
    query: [["source", "github"]],
    body: new TextEncoder().encode('{"ok":true}').buffer as ArrayBuffer,
    destinationUrl: "https://example.com/hooks?existing=1",
    signingSecret: SECRET,
    ...overrides,
  };
}

describe("delivery sender", () => {
  it("forwards with query, signature, identifiers and manual redirects", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const sender = createDeliverySender(fakeFetch);

    const result = await sender.send(job(), 2);
    const headers = capturedInit?.headers as Headers;
    const signature = await hmacSha256HexBytes(SECRET, job().body);

    expect(result).toEqual({
      status: "success",
      responseCode: 200,
      durationMs: expect.any(Number),
      error: null,
      retryable: false,
    });
    expect(capturedUrl).toBe("https://example.com/hooks?existing=1&source=github");
    expect(capturedInit?.method).toBe("POST");
    expect(capturedInit?.redirect).toBe("manual");
    expect(capturedInit?.signal).toBeDefined();
    expect(headers.get("x-hookrelay-id")).toBe("request-1");
    expect(headers.get("x-hookrelay-attempt")).toBe("2");
    expect(headers.get("x-hookrelay-signature")).toBe(`sha256=${signature}`);
    expect(headers.get("x-github-event")).toBe("push");
    expect(headers.get("host")).toBeNull();
    expect(new TextDecoder().decode(capturedInit?.body as ArrayBuffer)).toBe('{"ok":true}');
  });

  it("does not send a body for GET", async () => {
    let capturedInit: RequestInit | undefined;
    const fakeFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedInit = init;
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const sender = createDeliverySender(fakeFetch);

    const result = await sender.send(job({ method: "GET" }), 1);

    expect(result.status).toBe("success");
    expect(capturedInit?.body).toBeUndefined();
  });

  it("marks 5xx and 429 responses retryable", async () => {
    const sender = createDeliverySender(
      (async () => new Response("nope", { status: 503 })) as unknown as typeof fetch,
    );

    const result = await sender.send(job(), 1);

    expect(result).toMatchObject({
      status: "failed",
      responseCode: 503,
      error: "http_503",
      retryable: true,
    });
  });

  it("does not retry other 4xx responses", async () => {
    const sender = createDeliverySender(
      (async () => new Response("bad", { status: 400 })) as unknown as typeof fetch,
    );

    const result = await sender.send(job(), 1);

    expect(result).toMatchObject({
      status: "failed",
      responseCode: 400,
      error: "http_400",
      retryable: false,
    });
  });

  it("treats network errors as retryable", async () => {
    const sender = createDeliverySender((async () => {
      throw new Error("connection refused");
    }) as unknown as typeof fetch);

    const result = await sender.send(job(), 1);

    expect(result).toMatchObject({
      status: "failed",
      responseCode: null,
      error: "network_error",
      retryable: true,
    });
  });

  it("marks timeouts as retryable", async () => {
    const sender = createDeliverySender((async () => {
      const error = new Error("timed out");
      error.name = "AbortError";
      throw error;
    }) as unknown as typeof fetch);

    const result = await sender.send(job(), 1);

    expect(result).toMatchObject({ status: "failed", error: "timeout", retryable: true });
  });

  it("rejects a blocked destination before fetching", async () => {
    let called = false;
    const sender = createDeliverySender((async () => {
      called = true;
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch);

    const result = await sender.send(
      job({ destinationUrl: "https://hookrelay.anirudhkille.com/h" }),
      1,
    );

    expect(called).toBe(false);
    expect(result).toMatchObject({
      status: "failed",
      error: "invalid_destination",
      retryable: false,
    });
  });
});
