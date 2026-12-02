import { selectVersionsToPrune } from "@mux/skills/retention";
import { ConflictError } from "../errors";
import type {
  AppendVersionInput,
  AppendVersionResult,
  CreateSkillInput,
  SkillRecord,
  SkillsRepository,
  SkillVersionRecord,
} from "../modules/skills/types";

export const createMemorySkillsRepository = (): SkillsRepository => {
  const skills = new Map<string, SkillRecord>();
  const versions = new Map<string, SkillVersionRecord>();
  let counter = 0;

  const nextId = (prefix: string): string => {
    counter += 1;

    return `${prefix}-${counter}`;
  };

  const versionsOf = (skillId: string): SkillVersionRecord[] =>
    [...versions.values()].filter((version) => version.skillId === skillId);

  const addVersion = (
    skill: SkillRecord,
    seq: number,
    input: Pick<
      AppendVersionInput,
      "files" | "contentHash" | "totalBytes" | "note" | "createdById" | "description"
    >,
  ): AppendVersionResult => {
    const version: SkillVersionRecord = {
      id: nextId("version"),
      skillId: skill.id,
      seq,
      contentHash: input.contentHash,
      files: input.files,
      totalBytes: input.totalBytes,
      note: input.note,
      pinned: false,
      createdById: input.createdById,
      createdAt: new Date(),
    };
    const updated: SkillRecord = {
      ...skill,
      currentVersionId: version.id,
      description: input.description,
      updatedAt: new Date(),
    };

    versions.set(version.id, version);
    skills.set(skill.id, updated);

    return { skill: updated, version, created: true };
  };

  return {
    listBySource: async (sourceId) =>
      [...skills.values()]
        .filter((skill) => skill.sourceId === sourceId)
        .sort((left, right) => left.name.localeCompare(right.name))
        .flatMap((skill) => {
          const current = skill.currentVersionId ? versions.get(skill.currentVersionId) : undefined;

          return current
            ? [
                {
                  ...skill,
                  version: current.seq,
                  contentHash: current.contentHash,
                  fileCount: current.files.length,
                },
              ]
            : [];
        }),

    findByName: async (sourceId, name) =>
      [...skills.values()].find((skill) => skill.sourceId === sourceId && skill.name === name) ??
      null,

    createSkill: async (input: CreateSkillInput) => {
      const duplicate = [...skills.values()].some(
        (skill) => skill.sourceId === input.sourceId && skill.name === input.name,
      );

      if (duplicate) {
        throw new ConflictError(`Skill '${input.name}' already exists.`);
      }

      const skill: SkillRecord = {
        id: nextId("skill"),
        sourceId: input.sourceId,
        name: input.name,
        description: input.description,
        enabled: true,
        currentVersionId: null,
        createdById: input.createdById,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      return addVersion(skill, 1, input);
    },

    appendVersion: async (input) => {
      const skill = skills.get(input.skillId);

      if (!skill) {
        throw new Error("Skill not found.");
      }

      const history = versionsOf(skill.id);
      const current = history.find((version) => version.id === skill.currentVersionId);

      if (input.expectedSeq !== undefined && current?.seq !== input.expectedSeq) {
        throw new ConflictError(`Skill '${skill.name}' changed. Re-read it and retry.`);
      }

      if (current && current.contentHash === input.contentHash) {
        return { skill, version: current, created: false };
      }

      const nextSeq = Math.max(0, ...history.map((version) => version.seq)) + 1;
      const result = addVersion(skill, nextSeq, input);
      const prunable = selectVersionsToPrune(
        versionsOf(skill.id),
        result.version.id,
        input.maxVersions,
      );

      for (const id of prunable) {
        versions.delete(id);
      }

      return result;
    },

    getVersionBySeq: async (skillId, seq) =>
      versionsOf(skillId).find((version) => version.seq === seq) ?? null,

    getVersionById: async (versionId) => versions.get(versionId) ?? null,

    listVersions: async (skillId) =>
      versionsOf(skillId)
        .sort((left, right) => right.seq - left.seq)
        .map((version) => ({
          id: version.id,
          seq: version.seq,
          contentHash: version.contentHash,
          fileCount: version.files.length,
          totalBytes: version.totalBytes,
          note: version.note,
          pinned: version.pinned,
          createdById: version.createdById,
          createdAt: version.createdAt,
        })),

    setEnabled: async (skillId, enabled) => {
      const skill = skills.get(skillId);

      if (!skill) {
        return null;
      }

      const updated = { ...skill, enabled, updatedAt: new Date() };

      skills.set(skillId, updated);

      return updated;
    },

    setPinned: async (skillId, seq, pinned) => {
      const version = versionsOf(skillId).find((candidate) => candidate.seq === seq);

      if (!version) {
        return false;
      }

      versions.set(version.id, { ...version, pinned });

      return true;
    },

    remove: async (skillId) => {
      for (const version of versionsOf(skillId)) {
        versions.delete(version.id);
      }

      return skills.delete(skillId);
    },
  };
};
