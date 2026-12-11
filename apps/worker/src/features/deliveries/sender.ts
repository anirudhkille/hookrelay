import { destinationUrlSchema } from "@hookrelay/shared";
import { hmacSha256HexBytes } from "../../shared/lib/crypto";
import type { DeliveryAttempt, DeliveryJob, DeliverySender } from "./types";

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "content-length",
  "expect",
  "host",
  "keep-alive",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const DELIVERY_TIMEOUT_MS = 10_000;

function buildDestinationUrl(job: DeliveryJob): string {
  const url = new URL(job.destinationUrl);

  for (const [name, value] of job.query) {
    url.searchParams.append(name, value);
  }

  return url.toString();
}

function buildHeaders(job: DeliveryJob, signature: string, attempt: number): Headers {
  const headers = new Headers();

  for (const [name, value] of job.headers) {
    const normalized = name.toLowerCase();

    if (HOP_BY_HOP_HEADERS.has(normalized) || normalized.startsWith("x-hookrelay-")) {
      continue;
    }

    headers.append(name, value);
  }

  headers.set("x-hookrelay-id", job.id);
  headers.set("x-hookrelay-attempt", String(attempt));
  headers.set("x-hookrelay-signature", `sha256=${signature}`);

  return headers;
}

function failure(error: string, retryable: boolean, durationMs: number): DeliveryAttempt {
  return {
    status: "failed",
    responseCode: null,
    durationMs,
    error,
    retryable,
  };
}

export function createDeliverySender(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DELIVERY_TIMEOUT_MS,
): DeliverySender {
  return {
    async send(job: DeliveryJob, attempt: number): Promise<DeliveryAttempt> {
      if (!destinationUrlSchema.safeParse(job.destinationUrl).success) {
        return failure("invalid_destination", false, 0);
      }

      const startedAt = performance.now();
      const signature = await hmacSha256HexBytes(job.signingSecret, job.body);
      const method = job.method.toUpperCase();
      const hasBody = method !== "GET" && method !== "HEAD" && job.body.byteLength > 0;

      try {
        const response = await fetchImpl(buildDestinationUrl(job), {
          method,
          headers: buildHeaders(job, signature, attempt),
          ...(hasBody ? { body: job.body } : {}),
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
        });
        const durationMs = Math.max(0, Math.round(performance.now() - startedAt));

        await response.body?.cancel();

        if (response.status >= 200 && response.status < 300) {
          return {
            status: "success",
            responseCode: response.status,
            durationMs,
            error: null,
            retryable: false,
          };
        }

        return {
          status: "failed",
          responseCode: response.status,
          durationMs,
          error: `http_${response.status}`,
          retryable: response.status === 429 || response.status >= 500,
        };
      } catch (error) {
        const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
        const timeout = error instanceof Error && error.name === "AbortError";

        return failure(timeout ? "timeout" : "network_error", true, durationMs);
      }
    },
  };
}
