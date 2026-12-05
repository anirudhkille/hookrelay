import { describe, expect, it } from "bun:test";
import { authUserSchema, meResponseSchema } from "./auth";

describe("authUserSchema", () => {
  it("accepts a valid user", () => {
    const parsed = authUserSchema.parse({ id: "user-1", email: "dev@example.com" });

    expect(parsed).toEqual({ id: "user-1", email: "dev@example.com" });
  });

  it("rejects an invalid email", () => {
    expect(authUserSchema.safeParse({ id: "user-1", email: "not-an-email" }).success).toBe(false);
  });

  it("rejects an empty id", () => {
    expect(authUserSchema.safeParse({ id: "", email: "dev@example.com" }).success).toBe(false);
  });
});

describe("meResponseSchema", () => {
  it("accepts a user response", () => {
    const parsed = meResponseSchema.parse({
      user: { id: "user-1", email: "dev@example.com" },
    });

    expect(parsed.user.email).toBe("dev@example.com");
  });

  it("rejects a missing user", () => {
    expect(meResponseSchema.safeParse({}).success).toBe(false);
  });
});
