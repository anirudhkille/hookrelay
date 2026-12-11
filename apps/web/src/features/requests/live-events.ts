import type { DeliveryStatus, RequestSummary } from "@hookrelay/shared";

export interface RequestCapturedEvent {
  type: "request";
  endpointId: string;
  request: RequestSummary;
}

export interface DeliveryRecordedEvent {
  type: "delivery";
  endpointId: string;
  requestId: string;
  delivery: {
    id: string;
    attempt: number;
    status: DeliveryStatus;
    responseCode: number | null;
    durationMs: number | null;
    error: string | null;
    createdAt: string;
  };
}

export type LiveEvent = RequestCapturedEvent | DeliveryRecordedEvent;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRequestSummary(value: unknown): value is RequestSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.method === "string" &&
    typeof value.path === "string" &&
    typeof value.receivedAt === "string"
  );
}

function isDelivery(value: unknown): value is DeliveryRecordedEvent["delivery"] {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.attempt === "number" &&
    (value.status === "success" || value.status === "failed") &&
    (value.responseCode === null || typeof value.responseCode === "number") &&
    (value.durationMs === null || typeof value.durationMs === "number") &&
    (value.error === null || typeof value.error === "string") &&
    typeof value.createdAt === "string"
  );
}

export function parseLiveEvent(data: string): LiveEvent | null {
  let value: unknown;

  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }

  if (!isRecord(value) || typeof value.endpointId !== "string") {
    return null;
  }

  if (value.type === "request" && isRequestSummary(value.request)) {
    return {
      type: "request",
      endpointId: value.endpointId,
      request: value.request,
    };
  }

  if (
    value.type === "delivery" &&
    typeof value.requestId === "string" &&
    isDelivery(value.delivery)
  ) {
    return {
      type: "delivery",
      endpointId: value.endpointId,
      requestId: value.requestId,
      delivery: value.delivery,
    };
  }

  return null;
}
