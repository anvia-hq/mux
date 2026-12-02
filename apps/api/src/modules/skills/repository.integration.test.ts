import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createDatabase } from "@mux/db";
import { skills } from "@mux/db/schema/skills";
import { toolSources } from "@mux/db/schema/tool-sources";
import type { SkillFileInput } from "@mux/skills/types";
import { validateSkillFiles } from "@mux/skills/validate";
import { eq } from "drizzle-orm";
import { ConflictError } from "../../errors";
import { createDrizzleSkillsRepository } from "./repository";

const databaseUrl = process.env.MUX_TEST_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;

const bundle = (marker: string): SkillFileInput[] => [
  {
    path: "SKILL.md",
    content: `---\nname: demo-skill\ndescription: Demo ${marker}\n---\n\nbody ${marker}\n`,
  },
  { path: "references/notes.md", content: `notes ${marker}` },
];

const toCreateInput = (sourceId: string, marker: string) => {
  const validated = validateSkillFiles(bundle(marker));

  return {
    sourceId,
    name: validated.name,
    description: validated.description,
    files: validated.files,
    contentHash: validated.contentHash,
    totalBytes: validated.totalBytes,
    note: null,
    createdById: null,
  };
};

const toAppendInput = (skillId: string, marker: string, expectedSeq?: number, maxVersions = 20) => {
  const validated = validateSkillFiles(bundle(marker));

  return {
    skillId,
    expectedSeq,
    files: validated.files,
    description: validated.description,
    contentHash: validated.contentHash,
    totalBytes: validated.totalBytes,
    note: marker,
    createdById: null,
    maxVersions,
  };
};

suite("drizzle skills repository against Postgres", () => {
  const connection = createDatabase(databaseUrl ?? "postgres://unused");
  const repo = createDrizzleSkillsRepository(connection.db);
  const createdSourceIds: string[] = [];

  const newSource = async (): Promise<string> => {
    const rows = await connection.db
      .insert(toolSources)
      .values({
        slug: `skills-it-${crypto.randomUUID().slice(0, 8)}`,
        name: "Skills integration",
        kind: "skills",
        config: { kind: "skills", manageEnabled: true, maxVersions: 20 },
      })
      .returning({ id: toolSources.id });
    const id = rows[0].id;

    createdSourceIds.push(id);

    return id;
  };

  beforeAll(() => {
    expect(databaseUrl).toBeDefined();
  });

  afterAll(async () => {
    for (const id of createdSourceIds) {
      await connection.db.delete(toolSources).where(eq(toolSources.id, id));
    }

    await connection.client.end({ timeout: 5 });
  });

  test("creates a skill at version 1 and rejects a duplicate name in the same source", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "a"));

    expect(created.version.seq).toBe(1);
    expect(created.skill.currentVersionId).toBe(created.version.id);
    await expect(repo.createSkill(toCreateInput(sourceId, "b"))).rejects.toThrow(ConflictError);

    const otherSource = await newSource();

    expect((await repo.createSkill(toCreateInput(otherSource, "a"))).version.seq).toBe(1);
  });

  test("appends versions with increasing seq, updates the description and lists with file counts", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "a"));
    const second = await repo.appendVersion(toAppendInput(created.skill.id, "b", 1));
    const listed = await repo.listBySource(sourceId);

    expect(second.version.seq).toBe(2);
    expect(second.skill.description).toBe("Demo b");
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ version: 2, fileCount: 2, name: "demo-skill" });
    expect((await repo.listVersions(created.skill.id)).map((row) => row.seq)).toEqual([2, 1]);
    expect((await repo.listVersions(created.skill.id))[0].fileCount).toBe(2);
  });

  test("identical content is a no-op and a wrong expectedSeq conflicts", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "a"));
    const same = await repo.appendVersion(toAppendInput(created.skill.id, "a", 1));

    expect(same.created).toBe(false);
    expect(same.version.id).toBe(created.version.id);
    await expect(repo.appendVersion(toAppendInput(created.skill.id, "b", 5))).rejects.toThrow(
      ConflictError,
    );
  });

  test("concurrent writers with the same expectedSeq produce exactly one winner", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "base"));
    const attempts = await Promise.allSettled(
      ["c1", "c2", "c3", "c4", "c5"].map((marker) =>
        repo.appendVersion(toAppendInput(created.skill.id, marker, 1)),
      ),
    );
    const winners = attempts.filter((attempt) => attempt.status === "fulfilled");
    const losers = attempts.flatMap((attempt) =>
      attempt.status === "rejected" ? [attempt.reason] : [],
    );

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(4);
    expect(losers.every((reason) => reason instanceof ConflictError)).toBe(true);
    expect((await repo.listVersions(created.skill.id)).map((row) => row.seq)).toEqual([2, 1]);
  });

  test("concurrent unconditional writers all succeed with distinct sequence numbers", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "base"));

    await Promise.all(
      ["d1", "d2", "d3", "d4"].map((marker) =>
        repo.appendVersion(toAppendInput(created.skill.id, marker, undefined)),
      ),
    );

    const seqs = (await repo.listVersions(created.skill.id)).map((row) => row.seq);

    expect(seqs).toEqual([5, 4, 3, 2, 1]);
  });

  test("prunes the oldest unpinned versions, keeping pinned and current ones", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "v1"));

    expect(await repo.setPinned(created.skill.id, 1, true)).toBe(true);
    expect(await repo.setPinned(created.skill.id, 99, true)).toBe(false);

    for (const [index, marker] of ["v2", "v3", "v4", "v5"].entries()) {
      await repo.appendVersion(toAppendInput(created.skill.id, marker, index + 1, 3));
    }

    const seqs = (await repo.listVersions(created.skill.id)).map((row) => row.seq);

    expect(seqs).toEqual([5, 4, 3, 1]);
    expect(await repo.getVersionBySeq(created.skill.id, 2)).toBeNull();
    expect((await repo.getVersionBySeq(created.skill.id, 5))?.files).toHaveLength(2);
  });

  test("toggles enabled, reads versions by id, and cascades on delete", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "a"));
    const disabled = await repo.setEnabled(created.skill.id, false);

    expect(disabled?.enabled).toBe(false);
    expect((await repo.getVersionById(created.version.id))?.seq).toBe(1);
    expect(await repo.remove(created.skill.id)).toBe(true);
    expect(await repo.getVersionById(created.version.id)).toBeNull();
    expect(await connection.db.select().from(skills).where(eq(skills.sourceId, sourceId))).toEqual(
      [],
    );
  });

  test("deleting the source cascades to its skills and versions", async () => {
    const sourceId = await newSource();
    const created = await repo.createSkill(toCreateInput(sourceId, "a"));

    await connection.db.delete(toolSources).where(eq(toolSources.id, sourceId));

    expect(await repo.getVersionById(created.version.id)).toBeNull();
    expect(await repo.findByName(sourceId, "demo-skill")).toBeNull();
  });
});
