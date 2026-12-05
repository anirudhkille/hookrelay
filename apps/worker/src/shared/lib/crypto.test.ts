import { describe, expect, it } from "bun:test";
import { hmacSha256Hex, randomToken, timingSafeEqual } from "./crypto";

describe("hmacSha256Hex", () => {
  it("matches the RFC 4231 test vector", async () => {
    const digest = await hmacSha256Hex("key", "The quick brown fox jumps over the lazy dog");

    expect(digest).toBe("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
  });

  it("changes when the secret changes", async () => {
    const first = await hmacSha256Hex("secret-one", "value");
    const second = await hmacSha256Hex("secret-two", "value");

    expect(first).not.toBe(second);
  });
});

describe("randomToken", () => {
  it("returns a URL-safe token", () => {
    const token = randomToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("does not repeat", () => {
    expect(randomToken()).not.toBe(randomToken());
  });
});

describe("timingSafeEqual", () => {
  it("accepts equal values", () => {
    expect(timingSafeEqual("state-value", "state-value")).toBe(true);
  });

  it("rejects different values", () => {
    expect(timingSafeEqual("state-value", "state-other")).toBe(false);
  });

  it("rejects different lengths", () => {
    expect(timingSafeEqual("short", "a-lot-longer")).toBe(false);
  });
});
