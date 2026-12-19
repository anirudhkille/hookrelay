import { describe, expect, it } from "bun:test";
import { encodeRequestBody } from "./body";

describe("encodeRequestBody", () => {
  it("decodes UTF-8 bodies", () => {
    const body = new TextEncoder().encode("héllo").buffer as ArrayBuffer;

    expect(encodeRequestBody(body)).toEqual({
      encoding: "utf8",
      content: "héllo",
      byteLength: 6,
    });
  });

  it("keeps an empty body as empty UTF-8", () => {
    expect(encodeRequestBody(new ArrayBuffer(0))).toEqual({
      encoding: "utf8",
      content: "",
      byteLength: 0,
    });
  });

  it("returns invalid UTF-8 as base64", () => {
    const body = new Uint8Array([0xff, 0x00, 0x01]).buffer;

    expect(encodeRequestBody(body)).toEqual({
      encoding: "base64",
      content: "/wAB",
      byteLength: 3,
    });
  });

  it("round-trips a large binary body", () => {
    const bytes = new Uint8Array(70_000);
    bytes.fill(0xff);

    const encoded = encodeRequestBody(bytes.buffer);

    expect(encoded.encoding).toBe("base64");
    expect(encoded.byteLength).toBe(70_000);
    expect(atob(encoded.content)[0]).toBe("\u00ff");
  });
});
