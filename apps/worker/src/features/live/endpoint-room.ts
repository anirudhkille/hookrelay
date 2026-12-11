import { ENDPOINT_RATE_LIMIT_MAX, ENDPOINT_RATE_LIMIT_WINDOW_MS } from "@hookrelay/shared";
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../../env";
import { evaluateRateWindow, type RateWindow } from "./rate-window";

const RATE_START_KEY = "rate-window-start";
const RATE_COUNT_KEY = "rate-window-count";

export class EndpointRoom extends DurableObject<Env> {
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/rate-limit" && request.method === "POST") {
      return this.handleRateLimit();
    }

    if (url.pathname === "/broadcast" && request.method === "POST") {
      return this.handleBroadcast(request);
    }

    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      return this.handleWebSocket();
    }

    return new Response("Not found", { status: 404 });
  }

  private async handleRateLimit(): Promise<Response> {
    const start = await this.ctx.storage.get<number>(RATE_START_KEY);
    const count = await this.ctx.storage.get<number>(RATE_COUNT_KEY);
    const current: RateWindow | undefined =
      start === undefined ? undefined : { start, count: count ?? 0 };
    const decision = evaluateRateWindow(
      current,
      Date.now(),
      ENDPOINT_RATE_LIMIT_MAX,
      ENDPOINT_RATE_LIMIT_WINDOW_MS,
    );

    if (decision.allowed) {
      await this.ctx.storage.put({
        [RATE_START_KEY]: decision.next.start,
        [RATE_COUNT_KEY]: decision.next.count,
      });
    }

    return Response.json({
      allowed: decision.allowed,
      retryAfterSeconds: decision.retryAfterSeconds,
    });
  }

  private async handleBroadcast(request: Request): Promise<Response> {
    const event: unknown = await request.json();

    if (typeof event !== "object" || event === null) {
      return new Response("Bad request", { status: 400 });
    }

    const serialized = JSON.stringify(event);

    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(serialized);
      } catch {
        // A closed socket is removed by the runtime; keep broadcasting to the rest.
      }
    }

    return new Response(null, { status: 204 });
  }

  private handleWebSocket(): Response {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ type: "ready" }));

    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    if (message === "ping") {
      socket.send("pong");
    }
  }
}
