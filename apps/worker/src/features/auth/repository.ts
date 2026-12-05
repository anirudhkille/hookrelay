import { and, eq, gt, lt } from "drizzle-orm";
import type { Database } from "@hookrelay/db";
import { sessions, users } from "@hookrelay/db";
import type { AuthRepository } from "./types";

export function createAuthRepository(db: Database): AuthRepository {
  return {
    async upsertUser({ githubId, email }) {
      const [row] = await db
        .insert(users)
        .values({ id: crypto.randomUUID(), githubId, email })
        .onConflictDoUpdate({
          target: users.githubId,
          set: { email },
        })
        .returning({ id: users.id, email: users.email });

      if (!row) {
        throw new Error("failed to upsert user");
      }

      return row;
    },

    async createSession({ id, userId, expiresAt }) {
      await db.insert(sessions).values({ id, userId, expiresAt });
    },

    async findSession(id, now) {
      const row = await db
        .select({
          userId: users.id,
          email: users.email,
          expiresAt: sessions.expiresAt,
        })
        .from(sessions)
        .innerJoin(users, eq(sessions.userId, users.id))
        .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)))
        .get();

      if (!row) {
        return null;
      }

      return {
        user: { id: row.userId, email: row.email },
        expiresAt: row.expiresAt,
      };
    },

    async deleteSession(id) {
      await db.delete(sessions).where(eq(sessions.id, id));
    },

    async deleteExpiredSessions(now) {
      const result = await db.delete(sessions).where(lt(sessions.expiresAt, now)).run();
      return result.meta.changes;
    },
  };
}
