import type {
  DeliveryStatus,
  ReplayResponse,
  RequestDetail,
  RequestListQuery,
  RequestListResponse,
  RequestSummary,
  WebhookAcceptedResponse,
} from "@hookrelay/shared";
import type { Env } from "../../env";

export interface RequestHeader {
  name: string;
  value: string;
}

export interface RequestListRecord {
  id: string;
  method: string;
  query: Array<[string, string]>;
  receivedAt: Date;
}

export interface RequestRecord extends RequestListRecord {
  endpointId: string;
  headers: Array<[string, string]>;
  body: ArrayBuffer;
}

export interface DeliveryRecord {
  id: string;
  attempt: number;
  status: DeliveryStatus;
  responseCode: number | null;
  durationMs: number | null;
  error: string | null;
  createdAt: Date;
}

export interface RequestEndpointRecord {
  id: string;
  name: string;
  slug: string;
}

export interface RequestDetailRecord {
  request: RequestRecord;
  endpoint: RequestEndpointRecord;
  deliveries: DeliveryRecord[];
}

export interface CreateRequestRecordInput {
  id: string;
  endpointId: string;
  method: string;
  headers: Array<[string, string]>;
  query: Array<[string, string]>;
  body: ArrayBuffer;
  receivedAt: Date;
}

export interface ListRequestsOptions {
  limit: number;
  before?: Date;
  beforeId?: string;
}

export interface ReplayTarget {
  id: string;
  destinationUrl: string | null;
}

export interface RequestRepository {
  findEndpointBySlug(
    slug: string,
  ): Promise<{ id: string; slug: string; destinationUrl: string | null } | null>;
  createRequest(input: CreateRequestRecordInput): Promise<void>;
  markQueued(requestId: string, queuedAt: Date): Promise<void>;
  findOwnedEndpoint(userId: string, endpointId: string): Promise<RequestEndpointRecord | null>;
  findReplayTarget(userId: string, requestId: string): Promise<ReplayTarget | null>;
  listByEndpoint(endpointId: string, options: ListRequestsOptions): Promise<RequestListRecord[]>;
  findDetail(userId: string, requestId: string): Promise<RequestDetailRecord | null>;
}

export interface DeliveryEnqueuer {
  enqueue(requestId: string): Promise<{ runId: string }>;
}

export interface RequestCapturedEvent {
  endpointId: string;
  request: RequestSummary;
}

export interface RequestLiveNotifier {
  requestCaptured(event: RequestCapturedEvent): Promise<void>;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface EndpointRateLimiter {
  consume(endpointId: string): Promise<RateLimitDecision>;
}

export interface RequestServiceDeps {
  repository: RequestRepository;
  enqueuer?: DeliveryEnqueuer;
  rateLimiter?: EndpointRateLimiter;
  live?: RequestLiveNotifier;
  now?: () => Date;
}

export interface CaptureRequestInput {
  method: string;
  headers: Array<[string, string]>;
  query: Array<[string, string]>;
  body: ArrayBuffer;
}

export interface RequestService {
  receive(slug: string, input: CaptureRequestInput): Promise<WebhookAcceptedResponse>;
  list(userId: string, endpointId: string, query: RequestListQuery): Promise<RequestListResponse>;
  get(userId: string, requestId: string): Promise<RequestDetail>;
  replay(userId: string, requestId: string): Promise<ReplayResponse>;
  verifyEndpoint(userId: string, endpointId: string): Promise<void>;
}

export type RequestServiceFactory = (env: Env) => RequestService;
