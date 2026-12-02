export interface SkillFileInput {
  path: string;
  content: string;
}

export interface SkillFileRecord {
  path: string;
  content: string;
  sha256: string;
  sizeBytes: number;
}

export interface SkillLimits {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
}

export interface ValidatedSkill {
  name: string;
  description: string;
  files: SkillFileRecord[];
  totalBytes: number;
  contentHash: string;
}

export interface ValidateSkillOptions {
  limits?: SkillLimits;
  expectedName?: string;
}
