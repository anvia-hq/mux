import { createDefaultCachePolicy } from "@mux/core/cache/schema";
import { computeSchemaHash } from "@mux/core/canonical-json";
import { buildToolSlug } from "@mux/core/manifest";
import type { ToolAnnotations } from "@mux/core/types";
import type { UpsertSyncedToolInput } from "../tools/types";

type Schema = Record<string, unknown>;

interface SkillToolDefinition {
  name: string;
  description: string;
  inputSchema: Schema;
  annotations: ToolAnnotations;
  manage: boolean;
}

const nameProperty = {
  type: "string",
  minLength: 1,
  maxLength: 64,
  description: "Skill name from list_skills.",
};

const versionProperty = {
  type: "integer",
  minimum: 1,
  description: "Specific version number. Defaults to the current version.",
};

const expectedVersionProperty = {
  type: "integer",
  minimum: 1,
  description: "The version you last read. The write fails if the skill has changed since.",
};

const noteProperty = { type: "string", maxLength: 500, description: "Short note for the history." };

const objectSchema = (properties: Schema, required: string[] = []): Schema => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

const readAnnotations: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
};

const writeAnnotations: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
};

const destructiveAnnotations: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
};

export const SKILL_TOOL_DEFINITIONS: SkillToolDefinition[] = [
  {
    name: "list_skills",
    description:
      "List the available skills with their name, description, current version and file count. Start here, then read the skill whose description matches the task.",
    inputSchema: objectSchema({}),
    annotations: readAnnotations,
    manage: false,
  },
  {
    name: "read_skill",
    description:
      "Read a skill: its instructions (the SKILL.md body) and the list of its reference, script and asset files with sizes and sha256 hashes.",
    inputSchema: objectSchema({ name: nameProperty, version: versionProperty }, ["name"]),
    annotations: readAnnotations,
    manage: false,
  },
  {
    name: "read_skill_file",
    description:
      "Read one file of a skill (a reference, script or asset) as text. Long files are paged: pass nextOffset back as offset. Scripts are returned as text and are not executed by the gateway.",
    inputSchema: objectSchema(
      {
        name: nameProperty,
        path: {
          type: "string",
          minLength: 1,
          maxLength: 200,
          description: "File path from read_skill, such as references/guide.md or scripts/run.py.",
        },
        version: versionProperty,
        offset: { type: "integer", minimum: 0, description: "Character offset to start from." },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100000,
          description: "Maximum characters to return (default 20000).",
        },
      },
      ["name", "path"],
    ),
    annotations: readAnnotations,
    manage: false,
  },
  {
    name: "get_skill_bundle",
    description:
      "Fetch many files of a skill in one call as {path, content, sha256}, so they can be written to disk and used locally. Responses are capped at 256 KB; files that do not fit are listed in omitted and can be read with read_skill_file.",
    inputSchema: objectSchema(
      {
        name: nameProperty,
        version: versionProperty,
        include: {
          type: "array",
          items: { type: "string", enum: ["references", "scripts", "assets"] },
          maxItems: 3,
          description: "Directories to include besides SKILL.md. Defaults to all three.",
        },
      },
      ["name"],
    ),
    annotations: readAnnotations,
    manage: false,
  },
  {
    name: "put_skill_file",
    description:
      "Create or replace one text file in a skill (SKILL.md, or a file under references/, scripts/ or assets/). Creates a new version. The skill name cannot be changed.",
    inputSchema: objectSchema(
      {
        name: nameProperty,
        path: { type: "string", minLength: 1, maxLength: 200 },
        content: { type: "string", maxLength: 262144 },
        expected_version: expectedVersionProperty,
        note: noteProperty,
      },
      ["name", "path", "content"],
    ),
    annotations: writeAnnotations,
    manage: true,
  },
  {
    name: "delete_skill_file",
    description:
      "Delete one file from a skill, creating a new version. SKILL.md cannot be deleted.",
    inputSchema: objectSchema(
      {
        name: nameProperty,
        path: { type: "string", minLength: 1, maxLength: 200 },
        expected_version: expectedVersionProperty,
        note: noteProperty,
      },
      ["name", "path"],
    ),
    annotations: destructiveAnnotations,
    manage: true,
  },
  {
    name: "set_skill_enabled",
    description:
      "Turn a skill on or off. A disabled skill is hidden from list_skills and cannot be read, but keeps its content and version history.",
    inputSchema: objectSchema({ name: nameProperty, enabled: { type: "boolean" } }, [
      "name",
      "enabled",
    ]),
    annotations: writeAnnotations,
    manage: true,
  },
  {
    name: "list_skill_versions",
    description:
      "List the version history of a skill, including disabled skills, with notes, pins and which version is current.",
    inputSchema: objectSchema({ name: nameProperty }, ["name"]),
    annotations: readAnnotations,
    manage: true,
  },
  {
    name: "rollback_skill",
    description:
      "Restore the content of an earlier version as a new current version. History is kept.",
    inputSchema: objectSchema(
      {
        name: nameProperty,
        version: { type: "integer", minimum: 1, description: "Version to restore." },
        expected_version: expectedVersionProperty,
        note: noteProperty,
      },
      ["name", "version"],
    ),
    annotations: writeAnnotations,
    manage: true,
  },
  {
    name: "pin_skill_version",
    description: "Pin or unpin a version so it is never removed by history pruning.",
    inputSchema: objectSchema(
      {
        name: nameProperty,
        version: { type: "integer", minimum: 1 },
        pinned: { type: "boolean" },
      },
      ["name", "version", "pinned"],
    ),
    annotations: writeAnnotations,
    manage: true,
  },
  {
    name: "delete_skill",
    description:
      "Permanently delete a skill and all its versions. Pass confirm: true. Prefer set_skill_enabled to turn a skill off.",
    inputSchema: objectSchema({ name: nameProperty, confirm: { type: "boolean", enum: [true] } }, [
      "name",
      "confirm",
    ]),
    annotations: destructiveAnnotations,
    manage: true,
  },
];

export const buildSkillsSyncedTools = (
  sourceSlug: string,
  manageEnabled: boolean,
): UpsertSyncedToolInput[] =>
  SKILL_TOOL_DEFINITIONS.flatMap((definition) =>
    definition.manage && !manageEnabled
      ? []
      : [
          {
            name: definition.name,
            slug: buildToolSlug(sourceSlug, definition.name),
            description: definition.description,
            inputSchema: definition.inputSchema,
            annotations: definition.annotations,
            defaultCachePolicy: createDefaultCachePolicy(),
            schemaHash: computeSchemaHash(definition.inputSchema),
          },
        ],
  );
