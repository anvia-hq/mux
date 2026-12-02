import type { Database } from "@mux/db";
import { skillVersions } from "@mux/db/schema/skill-versions";
import { skills } from "@mux/db/schema/skills";
import { selectVersionsToPrune } from "@mux/skills/retention";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { ConflictError, NotFoundError } from "../../errors";
import type {
  AppendVersionInput,
  AppendVersionResult,
  CreateSkillInput,
  SkillListItem,
  SkillRecord,
  SkillsRepository,
  SkillVersionRecord,
  SkillVersionRow,
} from "./types";

const hasPgErrorCode = (error: unknown, code: string): boolean => {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("code" in error && error.code === code) {
    return true;
  }

  if ("cause" in error && typeof error.cause === "object" && error.cause !== null) {
    return "code" in error.cause && error.cause.code === code;
  }

  return false;
};

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const insertVersion = async (
  tx: Transaction,
  input: Omit<typeof skillVersions.$inferInsert, "id" | "createdAt">,
): Promise<SkillVersionRecord> => {
  const rows = await tx.insert(skillVersions).values(input).returning();
  const inserted = rows[0];

  if (!inserted) {
    throw new Error("Failed to insert skill version.");
  }

  return inserted;
};

const activateVersion = async (
  tx: Transaction,
  skillId: string,
  versionId: string,
  description: string,
): Promise<SkillRecord> => {
  const rows = await tx
    .update(skills)
    .set({ currentVersionId: versionId, description, updatedAt: new Date() })
    .where(eq(skills.id, skillId))
    .returning();
  const updated = rows[0];

  if (!updated) {
    throw new NotFoundError("Skill not found.");
  }

  return updated;
};

export const createDrizzleSkillsRepository = (db: Database): SkillsRepository => ({
  listBySource: async (sourceId): Promise<SkillListItem[]> => {
    const rows = await db
      .select({
        skill: skills,
        version: skillVersions.seq,
        contentHash: skillVersions.contentHash,
        fileCount: sql<number>`jsonb_array_length(${skillVersions.files})`,
      })
      .from(skills)
      .innerJoin(skillVersions, eq(skills.currentVersionId, skillVersions.id))
      .where(eq(skills.sourceId, sourceId))
      .orderBy(asc(skills.name));

    return rows.map((row) => ({
      ...row.skill,
      version: row.version,
      contentHash: row.contentHash,
      fileCount: Number(row.fileCount),
    }));
  },

  findByName: async (sourceId, name): Promise<SkillRecord | null> => {
    const rows = await db
      .select()
      .from(skills)
      .where(and(eq(skills.sourceId, sourceId), eq(skills.name, name)))
      .limit(1);

    return rows[0] ?? null;
  },

  createSkill: async (input: CreateSkillInput): Promise<AppendVersionResult> => {
    try {
      return await db.transaction(async (tx) => {
        const created = await tx
          .insert(skills)
          .values({
            sourceId: input.sourceId,
            name: input.name,
            description: input.description,
            createdById: input.createdById,
          })
          .returning();
        const skill = created[0];

        if (!skill) {
          throw new Error("Failed to insert skill.");
        }

        const version = await insertVersion(tx, {
          skillId: skill.id,
          seq: 1,
          contentHash: input.contentHash,
          files: input.files,
          totalBytes: input.totalBytes,
          note: input.note,
          createdById: input.createdById,
        });
        const activated = await activateVersion(tx, skill.id, version.id, input.description);

        return { skill: activated, version, created: true };
      });
    } catch (error) {
      if (hasPgErrorCode(error, "23505")) {
        throw new ConflictError(`Skill '${input.name}' already exists.`);
      }

      throw error;
    }
  },

  appendVersion: async (input: AppendVersionInput): Promise<AppendVersionResult> =>
    db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(skills)
        .where(eq(skills.id, input.skillId))
        .for("update")
        .limit(1);
      const skill = locked[0];

      if (!skill) {
        throw new NotFoundError("Skill not found.");
      }

      const history = await tx
        .select({
          id: skillVersions.id,
          seq: skillVersions.seq,
          pinned: skillVersions.pinned,
          contentHash: skillVersions.contentHash,
        })
        .from(skillVersions)
        .where(eq(skillVersions.skillId, skill.id))
        .orderBy(desc(skillVersions.seq));
      const current = history.find((row) => row.id === skill.currentVersionId);

      if (input.expectedSeq !== undefined && current?.seq !== input.expectedSeq) {
        throw new ConflictError(
          `Skill '${skill.name}' changed to version ${current?.seq ?? 0}. Re-read it and retry.`,
        );
      }

      if (current && current.contentHash === input.contentHash) {
        const existing = await tx
          .select()
          .from(skillVersions)
          .where(eq(skillVersions.id, current.id))
          .limit(1);

        return { skill, version: existing[0], created: false };
      }

      const nextSeq = (history[0]?.seq ?? 0) + 1;
      const version = await insertVersion(tx, {
        skillId: skill.id,
        seq: nextSeq,
        contentHash: input.contentHash,
        files: input.files,
        totalBytes: input.totalBytes,
        note: input.note,
        createdById: input.createdById,
      });
      const activated = await activateVersion(tx, skill.id, version.id, input.description);
      const prunable = selectVersionsToPrune(
        [...history, { id: version.id, seq: version.seq, pinned: false }],
        version.id,
        input.maxVersions,
      );

      if (prunable.length > 0) {
        await tx
          .delete(skillVersions)
          .where(and(inArray(skillVersions.id, prunable), eq(skillVersions.pinned, false)));
      }

      return { skill: activated, version, created: true };
    }),

  getVersionBySeq: async (skillId, seq): Promise<SkillVersionRecord | null> => {
    const rows = await db
      .select()
      .from(skillVersions)
      .where(and(eq(skillVersions.skillId, skillId), eq(skillVersions.seq, seq)))
      .limit(1);

    return rows[0] ?? null;
  },

  getVersionById: async (versionId): Promise<SkillVersionRecord | null> => {
    const rows = await db
      .select()
      .from(skillVersions)
      .where(eq(skillVersions.id, versionId))
      .limit(1);

    return rows[0] ?? null;
  },

  listVersions: async (skillId): Promise<SkillVersionRow[]> =>
    db
      .select({
        id: skillVersions.id,
        seq: skillVersions.seq,
        contentHash: skillVersions.contentHash,
        fileCount: sql<number>`jsonb_array_length(${skillVersions.files})`.mapWith(Number),
        totalBytes: skillVersions.totalBytes,
        note: skillVersions.note,
        pinned: skillVersions.pinned,
        createdById: skillVersions.createdById,
        createdAt: skillVersions.createdAt,
      })
      .from(skillVersions)
      .where(eq(skillVersions.skillId, skillId))
      .orderBy(desc(skillVersions.seq)),

  setEnabled: async (skillId, enabled): Promise<SkillRecord | null> => {
    const rows = await db
      .update(skills)
      .set({ enabled, updatedAt: new Date() })
      .where(eq(skills.id, skillId))
      .returning();

    return rows[0] ?? null;
  },

  setPinned: async (skillId, seq, pinned): Promise<boolean> => {
    const rows = await db
      .update(skillVersions)
      .set({ pinned })
      .where(and(eq(skillVersions.skillId, skillId), eq(skillVersions.seq, seq)))
      .returning({ id: skillVersions.id });

    return rows.length > 0;
  },

  remove: async (skillId): Promise<boolean> => {
    const rows = await db.delete(skills).where(eq(skills.id, skillId)).returning({ id: skills.id });

    return rows.length > 0;
  },
});
