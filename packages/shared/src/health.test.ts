import { describe, expect, it } from "bun:test";
import { healthResponseSchema } from "./health";

describe("healthResponseSchema", () => {
  it("accepts a healthy response", () => {
    const parsed = healthResponseSchema.parse({
      service: "hookrelay",
      status: "ok",
      database: "ok",
      checkedAt: "2026-12-05T10:00:00.000Z",
    });

    expect(parsed.database).toBe("ok");
  });

  it("accepts a degraded response", () => {
    const parsed = healthResponseSchema.parse({
      service: "hookrelay",
      status: "degraded",
      database: "error",
      checkedAt: "2026-12-05T10:00:00.000Z",
    });

    expect(parsed.status).toBe("degraded");
  });

  it("rejects an unknown database state", () => {
    const result = healthResponseSchema.safeParse({
      service: "hookrelay",
      status: "ok",
      database: "unknown",
      checkedAt: "2026-12-05T10:00:00.000Z",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a non-ISO timestamp", () => {
    const result = healthResponseSchema.safeParse({
      service: "hookrelay",
      status: "ok",
      database: "ok",
      checkedAt: "yesterday",
    });

    expect(result.success).toBe(false);
  });
});
