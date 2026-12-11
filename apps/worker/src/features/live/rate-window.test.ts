import { describe, expect, it } from "bun:test";
import { evaluateRateWindow } from "./rate-window";

describe("rate window", () => {
  it("starts a new window", () => {
    const decision = evaluateRateWindow(undefined, 1_000);

    expect(decision.allowed).toBe(true);
    expect(decision.next).toEqual({ start: 1_000, count: 1 });
    expect(decision.retryAfterSeconds).toBe(0);
  });

  it("allows requests up to the maximum", () => {
    const decision = evaluateRateWindow({ start: 1_000, count: 59 }, 2_000, 60, 60_000);

    expect(decision.allowed).toBe(true);
    expect(decision.next).toEqual({ start: 1_000, count: 60 });
  });

  it("blocks the request after the maximum", () => {
    const decision = evaluateRateWindow({ start: 1_000, count: 60 }, 2_000, 60, 60_000);

    expect(decision.allowed).toBe(false);
    expect(decision.next).toEqual({ start: 1_000, count: 60 });
    expect(decision.retryAfterSeconds).toBe(59);
  });

  it("resets after the window", () => {
    const decision = evaluateRateWindow({ start: 1_000, count: 60 }, 61_000, 60, 60_000);

    expect(decision.allowed).toBe(true);
    expect(decision.next).toEqual({ start: 61_000, count: 1 });
  });

  it("resets if the clock moves backwards", () => {
    const decision = evaluateRateWindow({ start: 10_000, count: 10 }, 2_000);

    expect(decision.allowed).toBe(true);
    expect(decision.next).toEqual({ start: 2_000, count: 1 });
  });
});
