import type { DeliveryStatus } from "@hookrelay/shared";
import type { DeliveryMessage, Env } from "../../env";

export interface DeliveryJob {
  id: string;
  endpointId: string;
  method: string;
  headers: Array<[string, string]>;
  query: Array<[string, string]>;
  body: ArrayBuffer;
  destinationUrl: string;
  signingSecret: string;
}

export interface DeliveryAttempt {
  status: DeliveryStatus;
  responseCode: number | null;
  durationMs: number;
  error: string | null;
  retryable: boolean;
}

export interface DeliveryRecordInput {
  id: string;
  requestId: string;
  runId: string;
  attempt: number;
  status: DeliveryStatus;
  responseCode: number | null;
  durationMs: number | null;
  error: string | null;
  createdAt: Date;
}

export interface DeliveryRepository {
  findJob(requestId: string): Promise<DeliveryJob | null>;
  recordDelivery(input: DeliveryRecordInput): Promise<void>;
  listUnqueuedRequestIds(limit: number, olderThan: Date): Promise<string[]>;
  markQueued(requestId: string, queuedAt: Date): Promise<void>;
  deleteRequestsOlderThan(cutoff: Date): Promise<number>;
}

export interface DeliveryQueue {
  send(message: DeliveryMessage, delaySeconds?: number): Promise<void>;
}

export interface DeliverySender {
  send(job: DeliveryJob, attempt: number): Promise<DeliveryAttempt>;
}

export interface DeliveryRecordedEvent {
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

export interface DeliveryLiveNotifier {
  deliveryRecorded(event: DeliveryRecordedEvent): Promise<void>;
}

export interface DeliveryServiceDeps {
  repository: DeliveryRepository;
  queue: DeliveryQueue;
  sender: DeliverySender;
  live?: DeliveryLiveNotifier;
  now?: () => Date;
}

export interface DeliveryService {
  process(message: DeliveryMessage): Promise<void>;
  requeuePending(limit: number): Promise<number>;
  cleanup(cutoff: Date): Promise<number>;
}

export type DeliveryServiceFactory = (env: Env) => DeliveryService;

export interface DeliveryEnqueuer {
  enqueue(requestId: string): Promise<{ runId: string }>;
}
