export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(endpointId: string): Promise<RateLimitDecision>;
}

function isDecision(value: unknown): value is RateLimitDecision {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as { allowed?: unknown; retryAfterSeconds?: unknown };

  return typeof candidate.allowed === "boolean" && typeof candidate.retryAfterSeconds === "number";
}

export function createRateLimiter(namespace: DurableObjectNamespace): RateLimiter {
  return {
    async consume(endpointId) {
      try {
        const stub = namespace.get(namespace.idFromName(endpointId));
        const response = await stub.fetch("https://endpoint-room.internal/rate-limit", {
          method: "POST",
        });

        if (!response.ok) {
          return { allowed: true, retryAfterSeconds: 0 };
        }

        const body: unknown = await response.json();

        return isDecision(body) ? body : { allowed: true, retryAfterSeconds: 0 };
      } catch {
        console.error("rate limit check failed");
        return { allowed: true, retryAfterSeconds: 0 };
      }
    },
  };
}
