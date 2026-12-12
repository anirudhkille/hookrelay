import { describe, expect, it } from "bun:test";
import {
  createEndpointInputSchema,
  destinationUrlSchema,
  endpointSchema,
  updateEndpointInputSchema,
} from "./endpoints";

const endpoint = {
  id: "endpoint-1",
  name: "GitHub deploys",
  slug: "abcdefghij",
  destinationUrl: "https://example.com/webhooks",
  createdAt: "2026-12-10T10:00:00.000Z",
};

describe("endpointSchema", () => {
  it("accepts a complete endpoint", () => {
    expect(endpointSchema.parse(endpoint)).toEqual(endpoint);
  });

  it("accepts a null destination", () => {
    expect(endpointSchema.parse({ ...endpoint, destinationUrl: null }).destinationUrl).toBeNull();
  });

  it("rejects an invalid slug", () => {
    expect(endpointSchema.safeParse({ ...endpoint, slug: "ABC123" }).success).toBe(false);
  });
});

describe("createEndpointInputSchema", () => {
  it("trims the name and accepts an HTTPS destination", () => {
    expect(
      createEndpointInputSchema.parse({
        name: "  Deploys  ",
        destinationUrl: "https://example.com/hooks",
      }),
    ).toEqual({
      name: "Deploys",
      destinationUrl: "https://example.com/hooks",
    });
  });

  it("rejects an empty name", () => {
    expect(createEndpointInputSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects an HTTP destination", () => {
    expect(
      createEndpointInputSchema.safeParse({
        name: "Deploys",
        destinationUrl: "http://example.com/hooks",
      }).success,
    ).toBe(false);
  });

  it("rejects credentials in the destination", () => {
    expect(
      createEndpointInputSchema.safeParse({
        name: "Deploys",
        destinationUrl: "https://user:pass@example.com/hooks",
      }).success,
    ).toBe(false);
  });

  it("rejects IP, localhost and internal destinations", () => {
    for (const destinationUrl of [
      "https://127.0.0.1/hooks",
      "https://[::1]/hooks",
      "https://localhost/hooks",
      "https://service.internal/hooks",
      "https://service/hooks",
      "https://2130706433/hooks",
      "https://hookrelay.anirudhkille.workers.dev/hooks",
      "https://hookrelay.anirudhkille.com/hooks",
    ]) {
      expect(
        createEndpointInputSchema.safeParse({
          name: "Deploys",
          destinationUrl,
        }).success,
      ).toBe(false);
    }
  });
});

describe("updateEndpointInputSchema", () => {
  it("accepts a name update", () => {
    expect(updateEndpointInputSchema.parse({ name: "Renamed" })).toEqual({ name: "Renamed" });
  });

  it("accepts clearing the destination", () => {
    expect(updateEndpointInputSchema.parse({ destinationUrl: null })).toEqual({
      destinationUrl: null,
    });
  });

  it("requires at least one field", () => {
    expect(updateEndpointInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("destinationUrlSchema", () => {
  it("accepts public HTTPS URLs", () => {
    expect(destinationUrlSchema.safeParse("https://example.com/path?q=1").success).toBe(true);
  });

  it("rejects malformed URLs", () => {
    expect(destinationUrlSchema.safeParse("not a url").success).toBe(false);
  });
});
