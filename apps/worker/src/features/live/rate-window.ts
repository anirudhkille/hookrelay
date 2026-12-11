import { ENDPOINT_RATE_LIMIT_MAX, ENDPOINT_RATE_LIMIT_WINDOW_MS } from "@hookrelay/shared";

export interface RateWindow {
  start: number;
  count: number;
}

export interface RateWindowDecision {
  next: RateWindow;
  allowed: boolean;
  retryAfterSeconds: number;
}

export function evaluateRateWindow(
  current: RateWindow | undefined,
  now: number,
  maximum = ENDPOINT_RATE_LIMIT_MAX,
  windowMs = ENDPOINT_RATE_LIMIT_WINDOW_MS,
): RateWindowDecision {
  if (!current || now < current.start || now - current.start >= windowMs) {
    return {
      next: { start: now, count: 1 },
      allowed: true,
      retryAfterSeconds: 0,
    };
  }

  if (current.count < maximum) {
    return {
      next: { start: current.start, count: current.count + 1 },
      allowed: true,
      retryAfterSeconds: 0,
    };
  }

  return {
    next: current,
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((current.start + windowMs - now) / 1000)),
  };
}
