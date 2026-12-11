import {
  customType,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/**
 * Raw request bodies are bytes. Drizzle's built-in buffer mode types values as
 * Node `Buffer`, which does not exist on the Workers runtime, so map the blob
 * column to `ArrayBuffer` instead.
 */
const bodyBytes = customType<{ data: ArrayBuffer; driverData: ArrayBuffer }>({
  dataType: () => "blob",
});

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  githubId: integer("github_id").notNull().unique(),
  email: text("email").notNull(),
  createdAt: createdAt(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
});

export const endpoints = sqliteTable("endpoints", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  destinationUrl: text("destination_url"),
  signingSecret: text("signing_secret").notNull(),
  createdAt: createdAt(),
});

export const requests = sqliteTable(
  "requests",
  {
    id: text("id").primaryKey(),
    endpointId: text("endpoint_id")
      .notNull()
      .references(() => endpoints.id, { onDelete: "cascade" }),
    method: text("method").notNull(),
    headers: text("headers", { mode: "json" }).$type<Array<[string, string]>>().notNull(),
    query: text("query", { mode: "json" }).$type<Array<[string, string]>>().notNull(),
    body: bodyBytes("body").notNull(),
    receivedAt: integer("received_at", { mode: "timestamp_ms" }).notNull(),
    queuedAt: integer("queued_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("requests_endpoint_received_idx").on(table.endpointId, table.receivedAt),
    index("requests_queued_idx").on(table.queuedAt, table.receivedAt),
  ],
);

export const deliveries = sqliteTable(
  "deliveries",
  {
    id: text("id").primaryKey(),
    requestId: text("request_id")
      .notNull()
      .references(() => requests.id, { onDelete: "cascade" }),
    runId: text("run_id").notNull(),
    attempt: integer("attempt").notNull(),
    status: text("status").notNull(),
    responseCode: integer("response_code"),
    durationMs: integer("duration_ms"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("deliveries_run_attempt_unique").on(table.requestId, table.runId, table.attempt),
  ],
);
