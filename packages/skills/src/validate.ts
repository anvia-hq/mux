import { canonicalizeJson, sha256Hex } from "@mux/core/canonical-json";
import { parseSkillDocument } from "./frontmatter";
import type {
  SkillFileInput,
  SkillFileRecord,
  SkillLimits,
  ValidatedSkill,
  ValidateSkillOptions,
} from "./types";

export const SKILL_ENTRY_PATH = "SKILL.md";
export const SKILL_NAME_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;
export const MAX_SKILL_DESCRIPTION_LENGTH = 1024;
export const MAX_SKILL_PATH_LENGTH = 200;

export const DEFAULT_SKILL_LIMITS: SkillLimits = {
  maxFiles: 100,
  maxFileBytes: 256 * 1024,
  maxTotalBytes: 2 * 1024 * 1024,
};

const ALLOWED_DIRECTORIES = new Set(["references", "scripts", "assets"]);
const SEGMENT_PATTERN = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

export class SkillValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SkillValidationError";
  }
}

export const normalizeSkillFilePath = (rawPath: string): string => {
  const normalized = rawPath.startsWith("./") ? rawPath.slice(2) : rawPath;

  if (normalized.length === 0 || normalized.length > MAX_SKILL_PATH_LENGTH) {
    throw new SkillValidationError(`Invalid skill file path '${rawPath}'.`);
  }

  if (normalized === SKILL_ENTRY_PATH) {
    return normalized;
  }

  const segments = normalized.split("/");

  if (segments.length < 2 || !ALLOWED_DIRECTORIES.has(segments[0])) {
    throw new SkillValidationError(
      `Skill file '${rawPath}' must be ${SKILL_ENTRY_PATH} or live under references/, scripts/ or assets/.`,
    );
  }

  for (const segment of segments) {
    if (!SEGMENT_PATTERN.test(segment)) {
      throw new SkillValidationError(`Invalid path segment in skill file path '${rawPath}'.`);
    }
  }

  return normalized;
};

const compareByPath = (left: SkillFileRecord, right: SkillFileRecord): number => {
  if (left.path < right.path) {
    return -1;
  }

  return left.path > right.path ? 1 : 0;
};

const toFileRecord = (
  input: SkillFileInput,
  path: string,
  limits: SkillLimits,
): SkillFileRecord => {
  if (typeof input.content !== "string") {
    throw new SkillValidationError(`Skill file '${path}' content must be a string.`);
  }

  if (!input.content.isWellFormed()) {
    throw new SkillValidationError(`Skill file '${path}' must be valid Unicode text.`);
  }

  if (input.content.includes("\0")) {
    throw new SkillValidationError(`Skill file '${path}' must be text without NUL bytes.`);
  }

  const sizeBytes = Buffer.byteLength(input.content, "utf8");

  if (sizeBytes > limits.maxFileBytes) {
    throw new SkillValidationError(
      `Skill file '${path}' is ${sizeBytes} bytes, above the ${limits.maxFileBytes} byte limit.`,
    );
  }

  return { path, content: input.content, sha256: sha256Hex(input.content), sizeBytes };
};

const assertNoPathCollisions = (files: readonly SkillFileRecord[]): void => {
  const lowered = new Set<string>();

  for (const file of files) {
    const key = file.path.toLowerCase();

    if (lowered.has(key)) {
      throw new SkillValidationError(`Skill file path '${file.path}' collides with another path.`);
    }

    lowered.add(key);
  }

  for (const file of files) {
    const prefix = `${file.path.toLowerCase()}/`;

    for (const key of lowered) {
      if (key.startsWith(prefix)) {
        throw new SkillValidationError(
          `Skill file '${file.path}' cannot also be a directory for other files.`,
        );
      }
    }
  }
};

export const computeSkillContentHash = (
  files: ReadonlyArray<Pick<SkillFileRecord, "path" | "sha256">>,
): string => sha256Hex(canonicalizeJson(files.map(({ path, sha256 }) => ({ path, sha256 }))));

export const validateSkillFiles = (
  inputs: SkillFileInput[],
  options: ValidateSkillOptions = {},
): ValidatedSkill => {
  const limits = options.limits ?? DEFAULT_SKILL_LIMITS;

  if (inputs.length === 0) {
    throw new SkillValidationError("A skill needs at least one file.");
  }

  if (inputs.length > limits.maxFiles) {
    throw new SkillValidationError(`A skill can contain at most ${limits.maxFiles} files.`);
  }

  const seen = new Set<string>();
  const files: SkillFileRecord[] = [];
  let totalBytes = 0;

  for (const input of inputs) {
    const path = normalizeSkillFilePath(input.path);

    if (seen.has(path)) {
      throw new SkillValidationError(`Duplicate skill file path '${path}'.`);
    }

    seen.add(path);

    const record = toFileRecord(input, path, limits);

    totalBytes += record.sizeBytes;
    files.push(record);
  }

  if (totalBytes > limits.maxTotalBytes) {
    throw new SkillValidationError(
      `Skill is ${totalBytes} bytes, above the ${limits.maxTotalBytes} byte limit.`,
    );
  }

  assertNoPathCollisions(files);

  const entry = files.find((file) => file.path === SKILL_ENTRY_PATH);

  if (!entry) {
    throw new SkillValidationError(`Skill must contain ${SKILL_ENTRY_PATH}.`);
  }

  const document = parseSkillDocument(entry.content);

  if (!document) {
    throw new SkillValidationError(`${SKILL_ENTRY_PATH} must start with a frontmatter block.`);
  }

  const name = document.fields.name ?? "";
  const description = document.fields.description ?? "";

  if (!SKILL_NAME_PATTERN.test(name)) {
    throw new SkillValidationError(
      "Skill name must be lowercase letters, numbers and hyphens, starting with a letter (max 64).",
    );
  }

  if (description.length === 0 || description.length > MAX_SKILL_DESCRIPTION_LENGTH) {
    throw new SkillValidationError(
      `Skill description is required and must be at most ${MAX_SKILL_DESCRIPTION_LENGTH} characters.`,
    );
  }

  if (options.expectedName !== undefined && options.expectedName !== name) {
    throw new SkillValidationError(
      `Skill name is immutable: expected '${options.expectedName}' but ${SKILL_ENTRY_PATH} declares '${name}'.`,
    );
  }

  files.sort(compareByPath);

  return {
    name,
    description,
    files,
    totalBytes,
    contentHash: computeSkillContentHash(files),
  };
};
