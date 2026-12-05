import { DurableObject } from "cloudflare:workers";
import type { Env } from "../../env";

/**
 * One Durable Object per endpoint. SQLite-backed storage and WebSocket updates
 * are used by the live feature; this skeleton only declares the class so the
 * binding and `exports` entry are valid.
 */
export class EndpointRoom extends DurableObject<Env> {}
