import { and, desc, eq } from "drizzle-orm";
import type { Database } from "@hookrelay/db";
import { endpoints } from "@hookrelay/db";
import {
  SlugConflictError,
  type CreateEndpointRecordInput,
  type EndpointRecord,
  type EndpointRepository,
  type UpdateEndpointRecordInput,
} from "./types";

function isSlugConflict(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed: endpoints\.slug/i.test(error.message);
}

export function createEndpointRepository(db: Database): EndpointRepository {
  return {
    async listByUser(userId) {
      return db
        .select()
        .from(endpoints)
        .where(eq(endpoints.userId, userId))
        .orderBy(desc(endpoints.createdAt))
        .all();
    },

    async create(input: CreateEndpointRecordInput) {
      try {
        const row = await db.insert(endpoints).values(input).returning().get();

        if (!row) {
          throw new Error("failed to create endpoint");
        }

        return row;
      } catch (error) {
        if (isSlugConflict(error)) {
          throw new SlugConflictError();
        }

        throw error;
      }
    },

    async update(userId, id, input) {
      const changes: UpdateEndpointRecordInput = {};

      if (input.name !== undefined) {
        changes.name = input.name;
      }

      if (input.destinationUrl !== undefined) {
        changes.destinationUrl = input.destinationUrl;
      }

      if (Object.keys(changes).length === 0) {
        return null;
      }

      const row = await db
        .update(endpoints)
        .set(changes)
        .where(and(eq(endpoints.id, id), eq(endpoints.userId, userId)))
        .returning()
        .get();

      return row ?? null;
    },

    async remove(userId, id) {
      const result = await db
        .delete(endpoints)
        .where(and(eq(endpoints.id, id), eq(endpoints.userId, userId)))
        .run();

      return result.meta.changes > 0;
    },
  };
}

export type { EndpointRecord };
