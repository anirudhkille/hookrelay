# AGENTS.md

Read spec.md (what to build) and design.md (how it looks) before working.

## Stack
Bun, strict TypeScript, Next.js (static export), Hono, Cloudflare Workers, D1, Drizzle, Queues, Durable Objects, Wrangler, Oxlint, Prettier, bun test.
Do not use npm, pnpm, yarn, ESLint, Express, Prisma or Redis.
Deployed code runs on the Workers runtime: no Bun-only or unsupported Node APIs.

## Folder structure (by feature)
    apps/web/src/
      app/                 routes only, kept thin
      features/<feature>/  components/ hooks/ api/ store.ts types.ts index.ts
      shared/              ui/ lib/
    apps/worker/src/
      features/<feature>/  routes.ts service.ts repository.ts consumer.ts index.ts *.test.ts
      shared/              middleware/ lib/
      index.ts             fetch, queue and scheduled handlers
    packages/db            Drizzle schema and migrations
    packages/shared        Zod schemas and types

Features: auth, endpoints, requests, deliveries, live. Create only the files a feature needs.
Import another feature only through its index.ts. Shared code never imports features.

## SOLID
- Single responsibility: routes handle HTTP, services hold rules, repositories access D1.
- Open/closed: add a new retry policy as a new implementation.
- Liskov: implementations honour return values and errors.
- Interface segregation: small interfaces.
- Dependency inversion: services receive repository and queue interfaces, wired in one place.

No interface or layer without a purpose.

## Code rules
- No `any`. Validate input with Zod.
- Files: kebab-case. Components: kebab-case.
- One error handler. Never log secrets or payloads.
- Secrets via Wrangler secrets; never commit them.

## Workflow
Plan first, one feature at a time, add tests, run lint, type check and bun test. Ask before adding a dependency or using a paid feature.