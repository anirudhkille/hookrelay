# HookRelay

Capture, inspect and replay webhooks, with automatic retries and signed delivery.

This repository contains GitHub authentication, endpoint management, webhook capture and inspection,
queued relay with retries and HMAC signing, manual replay, live updates, per-endpoint rate limiting,
and retention cleanup.

The Worker is deployed at <https://hookrelay.anirudhkille.com>.

## Stack

- Bun workspaces, strict TypeScript, Oxlint, Prettier, `bun test`, Vitest, GitHub Actions
- Next.js static export with Tailwind CSS v4 and Geist fonts
- Hono on Cloudflare Workers
- D1 with Drizzle ORM, Cloudflare Queues, SQLite-backed Durable Objects, Cron Triggers

One Worker serves the exported web app and the API on the same origin.

## Layout

```
apps/web/src/app/          routes only
apps/web/src/features/     feature components, hooks, api, store, types
apps/web/src/shared/       ui and lib
apps/worker/src/features/  routes, service, repository, consumer per feature
apps/worker/src/shared/    middleware and lib
apps/worker/src/index.ts   fetch, queue and scheduled handlers
packages/db                Drizzle schema and migrations
packages/shared            Zod schemas and shared types
```

Features are `auth`, `endpoints`, `requests`, `deliveries` and `live`. Import another feature only
through its `index.ts`; shared code never imports features.

## Prerequisites

- Bun 1.4 or newer
- A Cloudflare account only for deploying (local development runs entirely on your machine)
- A GitHub OAuth App for sign-in (see below)

## Local development

```sh
bun install
```

Create a GitHub OAuth App for local development. GitHub allows one callback URL per app, so use a
separate app (or update the callback) when you deploy.

- Homepage URL: `http://localhost:8787`
- Authorization callback URL: `http://localhost:8787/api/auth/callback`

Then copy the example secrets file and fill in the three values:

```sh
# macOS / Linux
cp apps/worker/.dev.vars.example apps/worker/.dev.vars
# Windows PowerShell
Copy-Item apps/worker/.dev.vars.example apps/worker/.dev.vars
```

`SESSION_SECRET` must be at least 32 random characters; `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET` come from the OAuth App. Health checks work without these values; sign-in
returns `503 auth_not_configured` until they are set.

Apply the migrations to the local D1 database:

```sh
bun run db:migrate:local
```

Start the Worker; the dev script exports the web app first:

```sh
bun run dev
```

Open <http://localhost:8787>. The exported files are served from `apps/web/out`, and everything
under `/api/*` and `/h/*` goes to the Worker first. Sign in from the landing page with GitHub, then
open the endpoints page to create your first webhook URL and send it a request. Open Requests from
the endpoint row to inspect what arrived.

Authentication uses an opaque session token in an `HttpOnly`, `SameSite=Lax` cookie (marked
`Secure` over HTTPS). D1 stores only an HMAC of the token. Sessions last 30 days, and the cron
trigger removes expired rows. GitHub access tokens are never stored.

### Endpoints

Signed-in users can create, rename and delete endpoints. Each endpoint gets a random 10-character
slug and a URL under `/h/:slug`; every endpoint also gets a signing secret used to sign relayed
requests. Signing secrets are never returned by the API.

- `GET /api/endpoints` lists the signed-in user's endpoints
- `POST /api/endpoints` creates an endpoint from `{ "name": "...", "destinationUrl"?: "..." }`
- `PATCH /api/endpoints/:id` updates the name or destination; send `"destinationUrl": null` to clear it
- `DELETE /api/endpoints/:id` deletes the endpoint and its captured data

All endpoint routes require a session. Writes also require a same-origin `Origin` (or `Referer`)
header. Destinations must be public HTTPS URLs: credentials, IP literals, localhost, internal names
and single-label hosts are rejected. Ownership is enforced in every query, so another user's
endpoint is reported as `404 endpoint_not_found`.

### Requests

Send any HTTP method to `/h/:slug` to capture a request. The Worker stores the method, headers,
query parameters and raw body, then answers `202` with the new request id. Bodies are limited to
256 KB; larger requests are rejected with `413 payload_too_large`. Unknown or malformed slugs return
`404 endpoint_not_found`. Each endpoint accepts at most 60 requests per minute; excess requests get
`429 rate_limited` with a `Retry-After` header.

- `GET /api/endpoints/:id/requests` lists captured requests, newest first
- `GET /api/requests/:id` returns headers, query, body and deliveries
- List pagination uses `limit` (default 25, maximum 100) plus the `before` and `beforeId` cursor
  values returned as `nextCursor`

Request routes require a session and enforce endpoint ownership. Responses are never cached. The
detail view returns a body as UTF-8 when it is valid UTF-8, otherwise as base64; captured content is
rendered as text, never as HTML.

### Relay and deliveries

Requests are forwarded only when the endpoint has a destination URL. The queue message contains
IDs and retry metadata, never the body. The consumer loads the stored request and sends the original
method, query, headers and raw body to the destination. `GET` and `HEAD` requests are sent without a
body.

Relayed requests include:

- `X-HookRelay-Id`: the request id, for deduplication
- `X-HookRelay-Attempt`: the attempt number, starting at 1
- `X-HookRelay-Signature`: `sha256=<hex>`, an HMAC-SHA256 of the raw body using the endpoint's
  signing secret

Delivery is at-least-once. A request gets up to five attempts with 30, 120, 480 and 1800 second
backoff, all within a one-hour deadline. Network errors, timeouts, `429` and `5xx` responses are
retried; other `4xx` responses are recorded as failures without retrying. Every attempt writes a
delivery row with status, response code, duration and error.

Destinations are revalidated at delivery time. Only public HTTPS URLs are accepted, credentials and
internal hosts are rejected, and redirects are not followed. Workers cannot pin the resolved IP
address, so this validation is not a complete defense against DNS rebinding.

### Replay and live updates

- `POST /api/requests/:id/replay` queues a new delivery run and returns `202` with
  `{ "requestId": "...", "runId": "..." }`. It returns `400 no_destination` when the endpoint has no
  destination and `503 delivery_unavailable` when the queue is unavailable.
- `GET /api/endpoints/:id/live` upgrades to a WebSocket for the signed-in owner. The requests page
  uses it to prepend newly captured requests and refresh delivery details live.
- WebSocket upgrades and all state-changing routes require a same-origin request.

### Recovery and retention

The five-minute cron trigger requeues requests that were stored but never queued because of a
transient failure, and deletes requests older than seven days along with their deliveries. Expired
sessions are removed by the same trigger.

Check the database connection:

```sh
curl http://localhost:8787/api/health
# {"service":"hookrelay","status":"ok","database":"ok","checkedAt":"..."}
```

If D1 cannot be reached the endpoint answers `503` with `"status":"degraded"` and
`"database":"error"`, so monitoring can tell the two cases apart.

To work on the UI with hot reload, run `bun run dev:web` and open <http://localhost:3000>. API
routes are not proxied in that mode; use `bun run dev` for the combined app.

### Scripts

| Command                     | What it does                                                  |
| --------------------------- | ------------------------------------------------------------- |
| `bun run dev`               | Build the web app, then run the Worker locally on port 8787   |
| `bun run dev:web`           | Next.js dev server for UI work only                           |
| `bun run build`             | Static export of the web app to `apps/web/out`                |
| `bun run lint`              | Oxlint with warnings treated as errors                        |
| `bun run format`            | Prettier write                                                |
| `bun run typecheck`         | `tsc --noEmit` in every workspace                             |
| `bun test`                  | Unit tests in every workspace with Bun                        |
| `bun run test:vitest`       | Run the same suite with Vitest                                |
| `bun run check`             | Lint, typecheck, both test runs and build in one go           |
| `bun run db:generate`       | Generate a Drizzle migration from `packages/db/src/schema.ts` |
| `bun run db:migrate:local`  | Apply migrations to the local D1 database                     |
| `bun run db:migrate:remote` | Apply migrations to the deployed D1 database                  |
| `bun run deploy:dry-run`    | Bundle and validate the Worker without uploading anything     |

### Continuous integration

`.github/workflows/ci.yml` runs `bun install --frozen-lockfile` and `bun run check` for pull
requests, pushes to `main`, and GitHub merge queue entries. The job is named `check`; branch
protection on `main` requires that check to pass before merging. `vitest.config.ts` maps the
existing `bun:test` imports to Vitest so the same tests run under both runners.

## Configuration

`apps/worker/wrangler.jsonc` declares:

- `DB`: D1 binding, migrations read from `packages/db/migrations`
- `DELIVERY_QUEUE`: queue producer and consumer for `hookrelay-deliveries`
- `ENDPOINT_ROOM`: Durable Object class `EndpointRoom`, declared through the top-level `exports`
  field with SQLite storage (one object per endpoint)
- `ASSETS`: the exported web app in `apps/web/out`, with `/api/*` and `/h/*` routed to the Worker
- A cron trigger every 5 minutes for cleanup and recovery

Auth secrets are read from Wrangler secrets in production and from `apps/worker/.dev.vars` locally:

- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`: the GitHub OAuth App credentials
- `SESSION_SECRET`: at least 32 random characters, used to HMAC session tokens before storage

The D1 database and queue for the deployed Worker already exist; `database_id` is set in
`wrangler.jsonc`. The Worker is served on the custom domain `hookrelay.anirudhkille.com`.

The web build accepts an optional `NEXT_PUBLIC_SITE_URL`. It defaults to
`https://hookrelay.anirudhkille.com` and is used for canonical URLs, Open Graph metadata,
`robots.txt` and `sitemap.xml`. Set it when building for a different origin. Brand assets live in
`apps/web/public`: the favicon, PNG icon sizes, manifest, and the 1200x630 `og-image.png` social
preview. The endpoints and requests screens are marked `noindex` because they contain private data.
`apps/web/public/_headers` tells Cloudflare to cache the content-hashed `/_next/static/*` files as
immutable for a year; HTML keeps the default revalidation behavior.

## Cloudflare deployment

The Worker, D1 database, queue and production secrets are already configured for
`https://hookrelay.anirudhkille.com`.

The production GitHub OAuth App must use this callback URL:

```text
https://hookrelay.anirudhkille.com/api/auth/callback
```

### Redeploying

```sh
bun run build
bun run db:migrate:remote   # only when the schema changed
bun run --cwd apps/worker deploy
```

### Fresh environment

For a different Cloudflare account or project, create the resources first:

```sh
bun run --cwd apps/worker wrangler -- d1 create hookrelay
bun run --cwd apps/worker wrangler -- queues create hookrelay-deliveries
```

Copy the returned D1 id into `database_id` in `apps/worker/wrangler.jsonc`. Then set the three
secrets and deploy:

```sh
bun run --cwd apps/worker wrangler -- secret put GITHUB_CLIENT_ID
bun run --cwd apps/worker wrangler -- secret put GITHUB_CLIENT_SECRET
bun run --cwd apps/worker wrangler -- secret put SESSION_SECRET

bun run build
bun run db:migrate:remote
bun run --cwd apps/worker deploy
```

Secrets are encrypted and available to the Worker as `env.GITHUB_CLIENT_ID`,
`env.GITHUB_CLIENT_SECRET` and `env.SESSION_SECRET`. Never put them in `wrangler.jsonc` or commit
them.

Add a custom domain in `wrangler.jsonc` under `routes` when DNS is ready. A dry run of the deploy,
which uploads nothing, is:

```sh
bun run deploy:dry-run
```

## Design tokens

`apps/web/src/app/globals.css` defines the colors, radii and fonts from `design.md` as CSS
variables and maps them into Tailwind v4 through `@theme`. Dark is the default (`html.dark`); the
light tokens are already defined. Use utilities such as `bg-surface`, `text-muted`,
`border-border`, `rounded-card` and `font-mono` instead of hard-coded values.
