import { parseSkillDocument } from "@mux/skills/frontmatter";
import { putSkillFile, removeSkillFile } from "@mux/skills/edit";
import type { SkillFileInput, SkillFileRecord } from "@mux/skills/types";
import { SKILL_ENTRY_PATH, SkillValidationError, validateSkillFiles } from "@mux/skills/validate";
import type { AuthenticatedUser } from "../../auth";
import { ConflictError, NotFoundError, UnprocessableError } from "../../errors";
import type {
  AppendVersionResult,
  BundleOptions,
  ReadFileOptions,
  SkillBundle,
  SkillDetail,
  SkillFileContent,
  SkillRecord,
  SkillScope,
  SkillsService,
  SkillsServiceDeps,
  SkillSummary,
  SkillVersionRecord,
  WriteOptions,
} from "./types";

const DEFAULT_READ_LIMIT = 20_000;
const MAX_READ_LIMIT = 100_000;
const MAX_BUNDLE_BYTES = 256 * 1024;
const DEFAULT_BUNDLE_DIRECTORIES = ["references", "scripts", "assets"];

const toSummary = (skill: SkillRecord, version: SkillVersionRecord): SkillSummary => ({
  name: skill.name,
  description: skill.description,
  enabled: skill.enabled,
  version: version.seq,
  contentHash: version.contentHash,
  fileCount: version.files.length,
  updatedAt: skill.updatedAt,
});

const validateOrReject = (
  inputs: SkillFileInput[],
  expectedName?: string,
): ReturnType<typeof validateSkillFiles> => {
  try {
    return validateSkillFiles(inputs, { expectedName });
  } catch (error) {
    if (error instanceof SkillValidationError) {
      throw new UnprocessableError(error.message);
    }

    throw error;
  }
};

const editOrReject = (edit: () => SkillFileInput[]): SkillFileInput[] => {
  try {
    return edit();
  } catch (error) {
    if (error instanceof SkillValidationError) {
      throw new UnprocessableError(error.message);
    }

    throw error;
  }
};

const actorId = (actor: AuthenticatedUser | null): string | null => actor?.id ?? null;

export const createSkillsService = ({ skillsRepo, onChange }: SkillsServiceDeps): SkillsService => {
  const notifyChange = async (scope: SkillScope): Promise<void> => {
    await onChange?.(scope.sourceId);
  };

  const requireSkill = async (scope: SkillScope, name: string): Promise<SkillRecord> => {
    const skill = await skillsRepo.findByName(scope.sourceId, name);

    if (!skill || (!skill.enabled && scope.includeDisabled !== true)) {
      throw new NotFoundError(`Skill '${name}' not found.`);
    }

    return skill;
  };

  const loadVersion = async (skill: SkillRecord, seq?: number): Promise<SkillVersionRecord> => {
    let version: SkillVersionRecord | null = null;

    if (seq !== undefined) {
      version = await skillsRepo.getVersionBySeq(skill.id, seq);
    } else if (skill.currentVersionId) {
      version = await skillsRepo.getVersionById(skill.currentVersionId);
    }

    if (!version) {
      throw new NotFoundError(`Version of skill '${skill.name}' not found.`);
    }

    return version;
  };

  const adminScope = (scope: SkillScope): SkillScope => ({ ...scope, includeDisabled: true });

  const appendFiles = async (
    actor: AuthenticatedUser | null,
    scope: SkillScope,
    skill: SkillRecord,
    base: SkillVersionRecord,
    inputs: SkillFileInput[],
    options: WriteOptions,
    defaultNote: string | null,
  ): Promise<SkillSummary> => {
    if (options.expectedVersion !== undefined && options.expectedVersion !== base.seq) {
      throw new ConflictError(
        `Skill '${skill.name}' is at version ${base.seq}, not ${options.expectedVersion}. Re-read it and retry.`,
      );
    }

    const validated = validateOrReject(inputs, skill.name);
    const result: AppendVersionResult = await skillsRepo.appendVersion({
      skillId: skill.id,
      expectedSeq: base.seq,
      files: validated.files,
      description: validated.description,
      contentHash: validated.contentHash,
      totalBytes: validated.totalBytes,
      note: options.note ?? defaultNote,
      createdById: actorId(actor),
      maxVersions: scope.maxVersions,
    });

    await notifyChange(scope);

    return toSummary(result.skill, result.version);
  };

  return {
    list: async (scope) => {
      const items = await skillsRepo.listBySource(scope.sourceId);

      return items.flatMap((item) =>
        item.enabled || scope.includeDisabled === true
          ? [
              {
                name: item.name,
                description: item.description,
                enabled: item.enabled,
                version: item.version,
                contentHash: item.contentHash,
                fileCount: item.fileCount,
                updatedAt: item.updatedAt,
              },
            ]
          : [],
      );
    },

    get: async (scope, name, version): Promise<SkillDetail> => {
      const skill = await requireSkill(scope, name);
      const loaded = await loadVersion(skill, version);
      const entry = loaded.files.find((file) => file.path === SKILL_ENTRY_PATH);

      return {
        name: skill.name,
        description: skill.description,
        enabled: skill.enabled,
        version: loaded.seq,
        contentHash: loaded.contentHash,
        files: loaded.files.map(({ path, sha256, sizeBytes }) => ({ path, sha256, sizeBytes })),
        body: parseSkillDocument(entry?.content ?? "")?.body ?? "",
        updatedAt: skill.updatedAt,
      };
    },

    readFile: async (
      scope,
      name,
      path,
      options: ReadFileOptions = {},
    ): Promise<SkillFileContent> => {
      const skill = await requireSkill(scope, name);
      const loaded = await loadVersion(skill, options.version);
      const file = loaded.files.find((candidate) => candidate.path === path);

      if (!file) {
        throw new NotFoundError(`File '${path}' not found in skill '${name}'.`);
      }

      const offset = Math.min(Math.max(options.offset ?? 0, 0), file.content.length);
      const limit = Math.min(Math.max(options.limit ?? DEFAULT_READ_LIMIT, 1), MAX_READ_LIMIT);
      const end = Math.min(offset + limit, file.content.length);
      const truncated = end < file.content.length;

      return {
        path: file.path,
        version: loaded.seq,
        sha256: file.sha256,
        sizeBytes: file.sizeBytes,
        offset,
        content: file.content.slice(offset, end),
        truncated,
        nextOffset: truncated ? end : null,
      };
    },

    getBundle: async (scope, name, options: BundleOptions = {}): Promise<SkillBundle> => {
      const skill = await requireSkill(scope, name);
      const loaded = await loadVersion(skill, options.version);
      const directories = new Set<string>(options.include ?? DEFAULT_BUNDLE_DIRECTORIES);
      const files: SkillFileRecord[] = [];
      const omitted: string[] = [];
      let usedBytes = 0;

      for (const file of loaded.files) {
        const wanted = file.path === SKILL_ENTRY_PATH || directories.has(file.path.split("/")[0]);

        if (wanted) {
          if (usedBytes + file.sizeBytes <= MAX_BUNDLE_BYTES) {
            usedBytes += file.sizeBytes;
            files.push(file);
          } else {
            omitted.push(file.path);
          }
        }
      }

      return {
        name: skill.name,
        version: loaded.seq,
        contentHash: loaded.contentHash,
        files,
        omitted,
      };
    },

    upload: async (actor, scope, inputs, options = {}) => {
      const validated = validateOrReject(inputs);
      const existing = await skillsRepo.findByName(scope.sourceId, validated.name);

      if (!existing) {
        if (options.expectedVersion !== undefined) {
          throw new ConflictError(`Skill '${validated.name}' does not exist yet.`);
        }

        const created = await skillsRepo.createSkill({
          sourceId: scope.sourceId,
          name: validated.name,
          description: validated.description,
          files: validated.files,
          contentHash: validated.contentHash,
          totalBytes: validated.totalBytes,
          note: options.note ?? null,
          createdById: actorId(actor),
        });

        await notifyChange(scope);

        return toSummary(created.skill, created.version);
      }

      const base = await loadVersion(existing);

      return appendFiles(actor, scope, existing, base, inputs, options, "Uploaded bundle");
    },

    putFile: async (actor, scope, name, path, content, options = {}) => {
      const skill = await requireSkill(adminScope(scope), name);
      const base = await loadVersion(skill);
      const inputs = editOrReject(() => putSkillFile(base.files, path, content));

      return appendFiles(actor, scope, skill, base, inputs, options, `Edited ${path}`);
    },

    deleteFile: async (actor, scope, name, path, options = {}) => {
      const skill = await requireSkill(adminScope(scope), name);
      const base = await loadVersion(skill);
      const inputs = editOrReject(() => removeSkillFile(base.files, path));

      return appendFiles(actor, scope, skill, base, inputs, options, `Deleted ${path}`);
    },

    setEnabled: async (scope, name, enabled) => {
      const skill = await requireSkill(adminScope(scope), name);
      const updated = await skillsRepo.setEnabled(skill.id, enabled);

      if (!updated) {
        throw new NotFoundError(`Skill '${name}' not found.`);
      }

      const version = await loadVersion(updated);

      await notifyChange(scope);

      return toSummary(updated, version);
    },

    listVersions: async (scope, name) => {
      const skill = await requireSkill(adminScope(scope), name);
      const rows = await skillsRepo.listVersions(skill.id);

      return rows.map((row) => ({ ...row, current: row.id === skill.currentVersionId }));
    },

    rollback: async (actor, scope, name, version, options = {}) => {
      const skill = await requireSkill(adminScope(scope), name);
      const base = await loadVersion(skill);
      const target = await loadVersion(skill, version);

      return appendFiles(
        actor,
        scope,
        skill,
        base,
        target.files.map(({ path, content }) => ({ path, content })),
        options,
        `Rollback to version ${target.seq}`,
      );
    },

    setPinned: async (scope, name, version, pinned) => {
      const skill = await requireSkill(adminScope(scope), name);
      const updated = await skillsRepo.setPinned(skill.id, version, pinned);

      if (!updated) {
        throw new NotFoundError(`Version ${version} of skill '${name}' not found.`);
      }
    },

    remove: async (scope, name) => {
      const skill = await requireSkill(adminScope(scope), name);

      await skillsRepo.remove(skill.id);
      await notifyChange(scope);
    },
  };
};
