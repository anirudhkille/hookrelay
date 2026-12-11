/** Messages on the delivery queue carry identifiers only, never payloads. */
export interface DeliveryMessage {
  requestId: string;
  runId: string;
  attempt: number;
  deadline: number;
}

export interface Env {
  DB: D1Database;
  DELIVERY_QUEUE: Queue<DeliveryMessage>;
  ENDPOINT_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
}
