import { describe, expect, it } from "bun:test";
import { generateSlug } from "./slug";

describe("generateSlug", () => {
  it("creates a 10 character base32 slug", () => {
    const slug = generateSlug();

    expect(slug).toHaveLength(10);
    expect(slug).toMatch(/^[a-z2-7]{10}$/);
  });

  it("supports a custom length", () => {
    expect(generateSlug(16)).toHaveLength(16);
  });

  it("does not repeat across many calls", () => {
    const slugs = new Set(Array.from({ length: 1_000 }, () => generateSlug()));

    expect(slugs.size).toBe(1_000);
  });
});
