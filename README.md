# HookRelay

Capture, inspect and replay webhooks, with automatic retries and signed delivery.

This repository contains the project skeleton, GitHub authentication and endpoint management. Webhook
capture and relay features land next.

The Worker is deployed at <https://hookrelay.anirudhkille.workers.dev>.

## Stack

- Bun workspaces, strict TypeScript, Oxlint, Prettier, `bun test`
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
open the endpoints page to create your first webhook URL.

Authentication uses an opaque session token in an `HttpOnly`, `SameSite=Lax` cookie (marked
`Secure` over HTTPS). D1 stores only an HMAC of the token. Sessions last 30 days, and the cron
trigger removes expired rows. GitHub access tokens are never stored.

### Endpoints

Signed-in users can create, rename and delete endpoints. Each endpoint gets a random 10-character
slug and a URL under `/h/:slug`; every endpoint also gets a signing secret stored for the future
HMAC delivery feature. Signing secrets are never returned by the API.

- `GET /api/endpoints` lists the signed-in user's endpoints
- `POST /api/endpoints` creates an endpoint from `{ "name": "...", "destinationUrl"?: "..." }`
- `PATCH /api/endpoints/:id` updates the name or destination; send `"destinationUrl": null` to clear it
- `DELETE /api/endpoints/:id` deletes the endpoint and its captured data

All endpoint routes require a session. Writes also require a same-origin `Origin` (or `Referer`)
header. Destinations must be public HTTPS URLs: credentials, IP literals, localhost, internal names
and single-label hosts are rejected. Ownership is enforced in every query, so another user's
endpoint is reported as `404 endpoint_not_found`.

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
| `bun test`                  | Unit tests in every workspace                                 |
| `bun run check`             | Lint, typecheck, tests and build in one go                    |
| `bun run db:generate`       | Generate a Drizzle migration from `packages/db/src/schema.ts` |
| `bun run db:migrate:local`  | Apply migrations to the local D1 database                     |
| `bun run db:migrate:remote` | Apply migrations to the deployed D1 database                  |
| `bun run deploy:dry-run`    | Bundle and validate the Worker without uploading anything     |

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
`wrangler.jsonc`. The custom domain for `hooks.anirudhkille.com` is intentionally not configured
yet.

## Cloudflare deployment

The Worker, D1 database, queue and production secrets are already configured for
`https://hookrelay.anirudhkille.workers.dev`.

The production GitHub OAuth App must use this callback URL:

```text
https://hookrelay.anirudhkille.workers.dev/api/auth/callback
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
