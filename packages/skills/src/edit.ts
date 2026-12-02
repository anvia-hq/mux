import type { SkillFileInput, SkillFileRecord } from "./types";
import { normalizeSkillFilePath, SKILL_ENTRY_PATH, SkillValidationError } from "./validate";

const toInputs = (files: readonly SkillFileRecord[]): SkillFileInput[] =>
  files.map(({ path, content }) => ({ path, content }));

export const putSkillFile = (
  current: readonly SkillFileRecord[],
  rawPath: string,
  content: string,
): SkillFileInput[] => {
  const path = normalizeSkillFilePath(rawPath);
  const kept = toInputs(current).filter((file) => file.path !== path);

  return [...kept, { path, content }];
};

export const removeSkillFile = (
  current: readonly SkillFileRecord[],
  rawPath: string,
): SkillFileInput[] => {
  const path = normalizeSkillFilePath(rawPath);

  if (path === SKILL_ENTRY_PATH) {
    throw new SkillValidationError(`${SKILL_ENTRY_PATH} cannot be deleted.`);
  }

  if (!current.some((file) => file.path === path)) {
    throw new SkillValidationError(`Skill file '${path}' does not exist.`);
  }

  return toInputs(current).filter((file) => file.path !== path);
};
