import { describe, expect, test } from "bun:test";
import { putSkillFile, removeSkillFile } from "./edit";
import { parseSkillDocument } from "./frontmatter";
import { selectVersionsToPrune } from "./retention";
import {
  computeSkillContentHash,
  normalizeSkillFilePath,
  SkillValidationError,
  validateSkillFiles,
} from "./validate";

const skillMd = (name = "pdf-tools", description = "Work with PDF files") =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n# Body\n`;

const baseFiles = () => [
  { path: "SKILL.md", content: skillMd() },
  { path: "references/guide.md", content: "guide" },
  { path: "scripts/run.py", content: "print('hi')" },
];

describe("parseSkillDocument", () => {
  test("parses plain, quoted and folded block values", () => {
    const parsed = parseSkillDocument(
      `---\nname: demo\ndescription: >\n  first line\n  second line\nlicense: "MIT"\n---\nbody text\n`,
    );

    expect(parsed?.fields).toEqual({
      name: "demo",
      description: "first line second line",
      license: "MIT",
    });
    expect(parsed?.body).toBe("body text\n");
  });

  test("keeps newlines for literal blocks and returns null without frontmatter", () => {
    const parsed = parseSkillDocument(`---\ndescription: |\n  a\n  b\n---\n`);

    expect(parsed?.fields.description).toBe("a\nb");
    expect(parseSkillDocument("# no frontmatter")).toBeNull();
  });
});

describe("normalizeSkillFilePath", () => {
  test("accepts SKILL.md and the three allowed directories", () => {
    expect(normalizeSkillFilePath("./SKILL.md")).toBe("SKILL.md");
    expect(normalizeSkillFilePath("references/a/b.md")).toBe("references/a/b.md");
    expect(normalizeSkillFilePath("scripts/run.sh")).toBe("scripts/run.sh");
    expect(normalizeSkillFilePath("assets/data.json")).toBe("assets/data.json");
  });

  test.each([
    "",
    "README.md",
    "other/file.md",
    "references",
    "references/../SKILL.md",
    "references/.hidden",
    "/references/a.md",
    "references//a.md",
    "references\\a.md",
    "scripts/a b.sh",
  ])("rejects %p", (path) => {
    expect(() => normalizeSkillFilePath(path)).toThrow(SkillValidationError);
  });
});

describe("validateSkillFiles", () => {
  test("returns sorted files with hashes, name, description and a stable content hash", () => {
    const result = validateSkillFiles(baseFiles());
    const reordered = validateSkillFiles([...baseFiles()].reverse());

    expect(result.name).toBe("pdf-tools");
    expect(result.description).toBe("Work with PDF files");
    expect(result.files.map((file) => file.path)).toEqual([
      "SKILL.md",
      "references/guide.md",
      "scripts/run.py",
    ]);
    expect(result.contentHash).toBe(reordered.contentHash);
    expect(result.contentHash).toBe(computeSkillContentHash(result.files));
    expect(result.totalBytes).toBe(result.files.reduce((sum, file) => sum + file.sizeBytes, 0));
  });

  test("content hash changes when any file changes", () => {
    const first = validateSkillFiles(baseFiles());
    const changed = baseFiles();

    changed[1] = { path: "references/guide.md", content: "guide v2" };

    expect(validateSkillFiles(changed).contentHash).not.toBe(first.contentHash);
  });

  test("requires SKILL.md with valid frontmatter", () => {
    expect(() => validateSkillFiles([{ path: "references/a.md", content: "x" }])).toThrow(
      "must contain SKILL.md",
    );
    expect(() => validateSkillFiles([{ path: "SKILL.md", content: "# nope" }])).toThrow(
      "frontmatter",
    );
    expect(() => validateSkillFiles([{ path: "SKILL.md", content: skillMd("Bad Name") }])).toThrow(
      "Skill name",
    );
    expect(() =>
      validateSkillFiles([{ path: "SKILL.md", content: "---\nname: ok\n---\n" }]),
    ).toThrow("description");
  });

  test("rejects duplicates, NUL bytes and over-limit content", () => {
    expect(() => validateSkillFiles([...baseFiles(), baseFiles()[1]])).toThrow("Duplicate");
    expect(() =>
      validateSkillFiles([...baseFiles(), { path: "assets/x.bin", content: "a\0b" }]),
    ).toThrow("NUL");

    const limits = { maxFiles: 2, maxFileBytes: 10, maxTotalBytes: 1000 };

    expect(() => validateSkillFiles(baseFiles(), { limits })).toThrow("at most 2 files");
    expect(() =>
      validateSkillFiles([{ path: "SKILL.md", content: skillMd() }], { limits }),
    ).toThrow("byte limit");
    expect(() =>
      validateSkillFiles(baseFiles(), {
        limits: { maxFiles: 10, maxFileBytes: 1000, maxTotalBytes: 20 },
      }),
    ).toThrow("above the 20 byte limit");
  });

  test("rejects lone surrogates and colliding paths", () => {
    expect(() =>
      validateSkillFiles([...baseFiles(), { path: "assets/bad.txt", content: "\ud800" }]),
    ).toThrow("valid Unicode");
    expect(() =>
      validateSkillFiles([...baseFiles(), { path: "references/Guide.md", content: "x" }]),
    ).toThrow("collides");
    expect(() =>
      validateSkillFiles([...baseFiles(), { path: "references/guide.md/inner.md", content: "x" }]),
    ).toThrow("directory");
  });

  test("enforces an immutable name when expectedName is given", () => {
    expect(() => validateSkillFiles(baseFiles(), { expectedName: "other-skill" })).toThrow(
      "immutable",
    );
    expect(validateSkillFiles(baseFiles(), { expectedName: "pdf-tools" }).name).toBe("pdf-tools");
  });
});

describe("skill file edits", () => {
  const current = () => validateSkillFiles(baseFiles()).files;

  test("putSkillFile adds and replaces files", () => {
    const added = validateSkillFiles(putSkillFile(current(), "references/new.md", "new"));
    const replaced = validateSkillFiles(putSkillFile(current(), "scripts/run.py", "print(2)"));

    expect(added.files.map((file) => file.path)).toContain("references/new.md");
    expect(replaced.files.find((file) => file.path === "scripts/run.py")?.content).toBe("print(2)");
    expect(replaced.files).toHaveLength(3);
  });

  test("putSkillFile rejects unsafe paths", () => {
    expect(() => putSkillFile(current(), "../x", "y")).toThrow(SkillValidationError);
  });

  test("removeSkillFile deletes a file but never SKILL.md or missing files", () => {
    const removed = validateSkillFiles(removeSkillFile(current(), "scripts/run.py"));

    expect(removed.files.map((file) => file.path)).toEqual(["SKILL.md", "references/guide.md"]);
    expect(() => removeSkillFile(current(), "SKILL.md")).toThrow("cannot be deleted");
    expect(() => removeSkillFile(current(), "scripts/missing.sh")).toThrow("does not exist");
  });
});

describe("selectVersionsToPrune", () => {
  const versions = (count: number, pinnedSeqs: number[] = []) =>
    Array.from({ length: count }, (_, index) => ({
      id: `v${index + 1}`,
      seq: index + 1,
      pinned: pinnedSeqs.includes(index + 1),
    }));

  test("keeps everything at or under the limit", () => {
    expect(selectVersionsToPrune(versions(3), "v3", 3)).toEqual([]);
  });

  test("prunes the oldest unpinned versions beyond the limit", () => {
    expect(selectVersionsToPrune(versions(6), "v6", 3)).toEqual(["v3", "v2", "v1"]);
  });

  test("pinned versions do not use up the limit for unpinned ones", () => {
    expect(selectVersionsToPrune(versions(5, [3]), "v5", 3)).toEqual(["v1"]);
  });

  test("never prunes pinned or current versions", () => {
    expect(selectVersionsToPrune(versions(6, [1]), "v3", 3)).toEqual(["v4", "v2"]);
  });
});
