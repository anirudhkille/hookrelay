import { describe, expect, it } from "bun:test";
import { hmacSha256Hex, hmacSha256HexBytes, randomToken, timingSafeEqual } from "./crypto";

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

describe("hmacSha256HexBytes", () => {
  it("signs raw bytes", async () => {
    const digest = await hmacSha256HexBytes(
      "signing-secret",
      new Uint8Array([0x00, 0x01, 0xff]).buffer,
    );

    expect(digest).toBe("ed0e3038cc1ce48318e64bcab09c23e37ec406af753f4970c90cc5f752599a03");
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
