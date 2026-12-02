import { z } from "zod";

const SKILL_NAME_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;
const MAX_FILE_CHARS = 262_144;

const skillFileSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(MAX_FILE_CHARS),
});

const writeOptionFields = {
  note: z.string().max(500).nullable().optional(),
  expectedVersion: z.number().int().min(1).optional(),
};

export const skillSourceParamSchema = z.object({
  id: z.uuid(),
});

export const skillParamSchema = z.object({
  id: z.uuid(),
  name: z.string().regex(SKILL_NAME_PATTERN),
});

export const skillVersionParamSchema = z.object({
  id: z.uuid(),
  name: z.string().regex(SKILL_NAME_PATTERN),
  version: z.coerce.number().int().min(1),
});

export const skillVersionQuerySchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
});

export const skillFileQuerySchema = z.object({
  path: z.string().min(1).max(200),
  version: z.coerce.number().int().min(1).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(100_000).optional(),
});

export const deleteSkillFileQuerySchema = z.object({
  path: z.string().min(1).max(200),
  expectedVersion: z.coerce.number().int().min(1).optional(),
  note: z.string().max(500).optional(),
});

export const uploadSkillBodySchema = z.object({
  files: z.array(skillFileSchema).min(1).max(100),
  ...writeOptionFields,
});

export const putSkillFileBodySchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(MAX_FILE_CHARS),
  ...writeOptionFields,
});

export const setSkillEnabledBodySchema = z.object({
  enabled: z.boolean(),
});

export const rollbackSkillBodySchema = z.object({
  version: z.number().int().min(1),
  ...writeOptionFields,
});

export const pinSkillVersionBodySchema = z.object({
  pinned: z.boolean(),
});
