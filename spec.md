# HookRelay

Capture, inspect and replay webhooks, with automatic retries and signed delivery.

## Problem
Webhooks are hard to debug: you can't easily see what was sent, resend it, or recover when your server was down.

## Features
### Phase 1: Capture
- GitHub sign-in
- Create endpoints, each with a unique URL
- Accept any method; store headers, query and raw body (256 KB limit)
- Request list and detail view

### Phase 2: Relay
- Destination URL per endpoint
- Forward through a queue
- 5 attempts with exponential backoff, all within 1 hour
- Delivery log and manual replay

### Phase 3: Live and hardening
- Live updates over WebSocket
- Rate limit per endpoint
- HMAC signature on forwarded requests
- Delete requests older than 7 days

### Out of scope
Teams, billing, payload transformation.

## Stack (Cloudflare free plan)
- Web: Next.js static export, TypeScript, Tailwind CSS, Zustand
- API: Hono on Workers
- Database: D1 with Drizzle ORM
- Queue: Cloudflare Queues
- Live updates and rate limiting: SQLite-backed Durable Objects
- Cleanup and recovery: Cron Triggers
- Tooling: Bun, Wrangler, Oxlint, Prettier, bun test

One Worker serves the static web files and the API on the same origin (hookrelay.anirudhkille.com).

## Architecture
Sender -> Worker `/h/:slug` -> D1 -> Queue -> consumer -> Destination
Worker and consumer -> Durable Object (one per endpoint) -> browser

## Data model
- users: id, githubId, email, createdAt
- sessions: id (hashed token), userId, expiresAt
- endpoints: id, userId, name, slug (unique, random), destinationUrl?, signingSecret, createdAt
- requests: id, endpointId, method, headers, query, body (blob), receivedAt
- deliveries: id, requestId, attempt, status, responseCode?, durationMs?, error?, createdAt

Index requests on (endpointId, receivedAt).

## API
| Method | Path | Purpose |
|---|---|---|
| ANY | /h/:slug | Receive webhook |
| GET | /api/auth/github, /api/auth/callback | Sign in |
| POST | /api/auth/logout | Sign out |
| GET, POST | /api/endpoints | List, create |
| PATCH, DELETE | /api/endpoints/:id | Update, remove |
| GET | /api/endpoints/:id/requests | Paginated list |
| GET | /api/endpoints/:id/live | WebSocket |
| GET | /api/requests/:id | Detail with deliveries |
| POST | /api/requests/:id/replay | Replay |

## Key decisions
- Respond to the sender once the request is stored and queued.
- Queue messages carry IDs only, never bodies.
- Delivery is at-least-once. Send X-HookRelay-Id so receivers can deduplicate.
- A cron job re-queues stored requests that were never queued.
- Retry network errors, timeouts, 429 and 5xx. Not other 4xx.
- SSRF: https only; reject credentials in URLs, IP-address hosts, localhost, internal names and our own domain; do not follow redirects. Workers can't pin the resolved IP, so document this limitation.
- Verify OAuth state; use HttpOnly, Secure, SameSite cookies; check Origin on WebSocket and state-changing requests.
- Check ownership on every private route.
- Never render captured content as HTML.
- Static export: use query parameters for record pages, not server-side dynamic routes.

## Free plan limits
10 ms CPU per request, 100,000 requests a day, 10,000 queue operations a day, 24-hour queue retention. Handle quota errors with a clear message.