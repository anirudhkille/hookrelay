import type { DeliveryStatus, RequestSummary } from "@hookrelay/shared";

export interface RequestCapturedLiveEvent {
  type: "request";
  endpointId: string;
  request: RequestSummary;
}

export interface DeliveryRecordedLiveEvent {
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

export type LiveEvent = RequestCapturedLiveEvent | DeliveryRecordedLiveEvent;

export interface LiveNotifier {
  requestCaptured(event: Omit<RequestCapturedLiveEvent, "type">): Promise<void>;
  deliveryRecorded(event: Omit<DeliveryRecordedLiveEvent, "type">): Promise<void>;
}

export interface LiveAuthorizer {
  verifyEndpoint(userId: string, endpointId: string): Promise<void>;
}
