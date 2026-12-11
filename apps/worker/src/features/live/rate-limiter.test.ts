import { describe, expect, it } from "bun:test";
import { createRateLimiter } from "./rate-limiter";

function namespace(fetchImpl: () => Promise<Response>): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return name;
    },
    get() {
      return { fetch: fetchImpl };
    },
  } as unknown as DurableObjectNamespace;
}

describe("rate limiter", () => {
  it("returns the decision from the endpoint room", async () => {
    const limiter = createRateLimiter(
      namespace(async () => Response.json({ allowed: true, retryAfterSeconds: 0 })),
    );

    await expect(limiter.consume("endpoint-1")).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
  });

  it("returns a blocked decision", async () => {
    const limiter = createRateLimiter(
      namespace(async () => Response.json({ allowed: false, retryAfterSeconds: 12 })),
    );

    await expect(limiter.consume("endpoint-1")).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 12,
    });
  });

  it("fails open when the room is unavailable", async () => {
    const limiter = createRateLimiter(
      namespace(async () => {
        throw new Error("room unavailable");
      }),
    );

    await expect(limiter.consume("endpoint-1")).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
  });

  it("fails open on an invalid response", async () => {
    const limiter = createRateLimiter(namespace(async () => Response.json({ nope: true })));

    await expect(limiter.consume("endpoint-1")).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
  });
});
