import type { Database } from "@mux/db";
import { workspaceSecrets } from "@mux/db/schema/workspace-secrets";
import { asc, eq, inArray } from "drizzle-orm";
import type { SharedSecretsRepository } from "./types";

export const createDrizzleSharedSecretsRepository = (db: Database): SharedSecretsRepository => ({
  list: async () => db.select().from(workspaceSecrets).orderBy(asc(workspaceSecrets.name)),

  findByNames: async (names) => {
    if (names.length === 0) {
      return [];
    }

    return db.select().from(workspaceSecrets).where(inArray(workspaceSecrets.name, names));
  },

  upsert: async (name, encryptedValue, actorId) => {
    const [row] = await db
      .insert(workspaceSecrets)
      .values({ name, encryptedValue, createdById: actorId, updatedById: actorId })
      .onConflictDoUpdate({
        target: workspaceSecrets.name,
        set: { encryptedValue, updatedById: actorId, updatedAt: new Date() },
      })
      .returning();

    return row;
  },

  remove: async (name) => {
    const rows = await db
      .delete(workspaceSecrets)
      .where(eq(workspaceSecrets.name, name))
      .returning({ name: workspaceSecrets.name });

    return rows.length > 0;
  },
});
