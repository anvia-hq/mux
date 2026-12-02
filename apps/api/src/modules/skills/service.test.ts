import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnprocessableError } from "../../errors";
import { createMemorySkillsRepository } from "../../testing/memory-skills-repository";
import { createSkillsService } from "./service";
import type { SkillScope } from "./types";

const scope: SkillScope = { sourceId: "source-1", maxVersions: 3 };

const skillMd = (description = "Handle PDFs") =>
  `---\nname: pdf-tools\ndescription: ${description}\n---\n\n# PDF tools\nUse scripts/run.py\n`;

const files = (extra: Array<{ path: string; content: string }> = []) => [
  { path: "SKILL.md", content: skillMd() },
  { path: "references/guide.md", content: "guide text" },
  { path: "scripts/run.py", content: "print('hello')" },
  ...extra,
];

const setup = () => {
  const changes: string[] = [];
  const service = createSkillsService({
    skillsRepo: createMemorySkillsRepository(),
    onChange: async (sourceId) => {
      changes.push(sourceId);
    },
  });

  return { service, changes };
};

describe("skills service uploads", () => {
  test("creates version 1, lists it and notifies listeners", async () => {
    const { service, changes } = setup();
    const created = await service.upload(null, scope, files());

    expect(created).toMatchObject({ name: "pdf-tools", version: 1, fileCount: 3, enabled: true });
    expect(await service.list(scope)).toHaveLength(1);
    expect(changes).toEqual(["source-1"]);
  });

  test("uploading changed content appends a version and identical content is a no-op", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());

    const same = await service.upload(null, scope, files());
    const changed = await service.upload(
      null,
      scope,
      files([{ path: "assets/data.json", content: "{}" }]),
    );

    expect(same.version).toBe(1);
    expect(changed.version).toBe(2);
  });

  test("rejects invalid bundles as unprocessable", async () => {
    const { service } = setup();

    await expect(service.upload(null, scope, [{ path: "SKILL.md", content: "x" }])).rejects.toThrow(
      UnprocessableError,
    );
  });
});

describe("skills service reads", () => {
  test("get returns body and file list; readFile pages long content", async () => {
    const { service } = setup();
    const long = "a".repeat(50);

    await service.upload(null, scope, files([{ path: "references/long.md", content: long }]));

    const detail = await service.get(scope, "pdf-tools");
    const first = await service.readFile(scope, "pdf-tools", "references/long.md", { limit: 20 });
    const rest = await service.readFile(scope, "pdf-tools", "references/long.md", {
      offset: first.nextOffset ?? 0,
      limit: 100,
    });

    expect(detail.body).toContain("# PDF tools");
    expect(detail.files.map((file) => file.path)).toContain("scripts/run.py");
    expect(first).toMatchObject({ truncated: true, nextOffset: 20, content: "a".repeat(20) });
    expect(rest).toMatchObject({ truncated: false, nextOffset: null, content: "a".repeat(30) });
  });

  test("readFile reports missing files and getBundle filters directories", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());

    await expect(service.readFile(scope, "pdf-tools", "scripts/nope.sh")).rejects.toThrow(
      NotFoundError,
    );

    const scriptsOnly = await service.getBundle(scope, "pdf-tools", { include: ["scripts"] });

    expect(scriptsOnly.files.map((file) => file.path)).toEqual(["SKILL.md", "scripts/run.py"]);
  });

  test("getBundle omits files that exceed the response budget", async () => {
    const { service } = setup();
    const big = "b".repeat(200 * 1024);

    await service.upload(
      null,
      { ...scope, maxVersions: 3 },
      files([
        { path: "references/big-1.md", content: big },
        { path: "references/big-2.md", content: big },
      ]),
    );

    const bundle = await service.getBundle(scope, "pdf-tools");

    expect(bundle.omitted).toEqual(["references/big-2.md"]);
    expect(bundle.files.map((file) => file.path)).toContain("references/big-1.md");
  });
});

describe("skills service edits and versions", () => {
  test("putFile and deleteFile create versions with notes", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());

    const put = await service.putFile(null, scope, "pdf-tools", "references/new.md", "new");
    const removed = await service.deleteFile(null, scope, "pdf-tools", "scripts/run.py");
    const versions = await service.listVersions(scope, "pdf-tools");

    expect(put.version).toBe(2);
    expect(removed.version).toBe(3);
    expect(versions.map((version) => version.note)).toEqual([
      "Deleted scripts/run.py",
      "Edited references/new.md",
      null,
    ]);
    expect(versions[0].current).toBe(true);
  });

  test("expectedVersion mismatch conflicts", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());
    await service.putFile(null, scope, "pdf-tools", "references/a.md", "a");

    await expect(
      service.putFile(null, scope, "pdf-tools", "references/b.md", "b", { expectedVersion: 1 }),
    ).rejects.toThrow(ConflictError);
  });

  test("SKILL.md cannot be deleted and name cannot be changed through edits", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());

    await expect(service.deleteFile(null, scope, "pdf-tools", "SKILL.md")).rejects.toThrow(
      UnprocessableError,
    );
    await expect(
      service.putFile(
        null,
        scope,
        "pdf-tools",
        "SKILL.md",
        "---\nname: renamed\ndescription: x\n---\n",
      ),
    ).rejects.toThrow("immutable");
  });

  test("rollback restores old content as a new version", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());
    await service.putFile(null, scope, "pdf-tools", "references/guide.md", "changed");

    const rolled = await service.rollback(null, scope, "pdf-tools", 1);
    const file = await service.readFile(scope, "pdf-tools", "references/guide.md");

    expect(rolled.version).toBe(3);
    expect(file.content).toBe("guide text");
    expect((await service.listVersions(scope, "pdf-tools"))[0].note).toBe("Rollback to version 1");
  });

  test("retention prunes old unpinned versions but keeps pinned ones", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());
    await service.setPinned(scope, "pdf-tools", 1, true);

    for (const text of ["a", "b", "c", "d"]) {
      await service.putFile(null, scope, "pdf-tools", "references/guide.md", text);
    }

    const seqs = (await service.listVersions(scope, "pdf-tools")).map((version) => version.seq);

    expect(seqs).toEqual([5, 4, 3, 1]);
    await expect(service.get(scope, "pdf-tools", 2)).rejects.toThrow(NotFoundError);
  });

  test("reads a specific version", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());
    await service.putFile(null, scope, "pdf-tools", "references/guide.md", "v2 text");

    const old = await service.readFile(scope, "pdf-tools", "references/guide.md", { version: 1 });

    expect(old.content).toBe("guide text");
  });
});

describe("skills service enable and disable", () => {
  test("disabled skills are hidden from agents but visible to admins and keep their version", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());

    const disabled = await service.setEnabled(scope, "pdf-tools", false);

    expect(disabled).toMatchObject({ enabled: false, version: 1 });
    expect(await service.list(scope)).toEqual([]);
    await expect(service.get(scope, "pdf-tools")).rejects.toThrow(NotFoundError);
    await expect(service.readFile(scope, "pdf-tools", "SKILL.md")).rejects.toThrow(NotFoundError);
    expect(await service.list({ ...scope, includeDisabled: true })).toHaveLength(1);

    const enabled = await service.setEnabled(scope, "pdf-tools", true);

    expect(enabled).toMatchObject({ enabled: true, version: 1 });
    expect(await service.list(scope)).toHaveLength(1);
  });

  test("admins can edit a disabled skill, and remove deletes it", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());
    await service.setEnabled(scope, "pdf-tools", false);

    const edited = await service.putFile(null, scope, "pdf-tools", "references/x.md", "x");

    expect(edited.version).toBe(2);

    await service.remove(scope, "pdf-tools");

    expect(await service.list({ ...scope, includeDisabled: true })).toEqual([]);
  });

  test("skills are isolated per source", async () => {
    const { service } = setup();

    await service.upload(null, scope, files());

    await expect(service.get({ ...scope, sourceId: "source-2" }, "pdf-tools")).rejects.toThrow(
      NotFoundError,
    );
  });
});
