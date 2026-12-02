import type { SkillFileInput, SkillFileRecord } from "@mux/skills/types";
import type { AuthenticatedUser, SessionResolver } from "../../auth";

export interface SkillRecord {
  id: string;
  sourceId: string;
  name: string;
  description: string;
  enabled: boolean;
  currentVersionId: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SkillVersionRecord {
  id: string;
  skillId: string;
  seq: number;
  contentHash: string;
  files: SkillFileRecord[];
  totalBytes: number;
  note: string | null;
  pinned: boolean;
  createdById: string | null;
  createdAt: Date;
}

export interface SkillListItem extends SkillRecord {
  version: number;
  contentHash: string;
  fileCount: number;
}

export interface SkillVersionRow {
  id: string;
  seq: number;
  contentHash: string;
  fileCount: number;
  totalBytes: number;
  note: string | null;
  pinned: boolean;
  createdById: string | null;
  createdAt: Date;
}

export interface SkillVersionSummary extends SkillVersionRow {
  current: boolean;
}

export interface SkillFileSummary {
  path: string;
  sha256: string;
  sizeBytes: number;
}

export interface SkillSummary {
  name: string;
  description: string;
  enabled: boolean;
  version: number;
  contentHash: string;
  fileCount: number;
  updatedAt: Date;
}

export interface SkillDetail {
  name: string;
  description: string;
  enabled: boolean;
  version: number;
  contentHash: string;
  files: SkillFileSummary[];
  body: string;
  updatedAt: Date;
}

export interface SkillFileContent {
  path: string;
  version: number;
  sha256: string;
  sizeBytes: number;
  offset: number;
  content: string;
  truncated: boolean;
  nextOffset: number | null;
}

export interface SkillBundle {
  name: string;
  version: number;
  contentHash: string;
  files: SkillFileRecord[];
  omitted: string[];
}

export interface AppendVersionInput {
  skillId: string;
  expectedSeq?: number;
  files: SkillFileRecord[];
  description: string;
  contentHash: string;
  totalBytes: number;
  note: string | null;
  createdById: string | null;
  maxVersions: number;
}

export interface AppendVersionResult {
  skill: SkillRecord;
  version: SkillVersionRecord;
  created: boolean;
}

export interface CreateSkillInput {
  sourceId: string;
  name: string;
  description: string;
  files: SkillFileRecord[];
  contentHash: string;
  totalBytes: number;
  note: string | null;
  createdById: string | null;
}

export interface SkillsRepository {
  listBySource: (sourceId: string) => Promise<SkillListItem[]>;
  findByName: (sourceId: string, name: string) => Promise<SkillRecord | null>;
  createSkill: (input: CreateSkillInput) => Promise<AppendVersionResult>;
  appendVersion: (input: AppendVersionInput) => Promise<AppendVersionResult>;
  getVersionBySeq: (skillId: string, seq: number) => Promise<SkillVersionRecord | null>;
  getVersionById: (versionId: string) => Promise<SkillVersionRecord | null>;
  listVersions: (skillId: string) => Promise<SkillVersionRow[]>;
  setEnabled: (skillId: string, enabled: boolean) => Promise<SkillRecord | null>;
  setPinned: (skillId: string, seq: number, pinned: boolean) => Promise<boolean>;
  remove: (skillId: string) => Promise<boolean>;
}

export interface SkillScope {
  sourceId: string;
  maxVersions: number;
  includeDisabled?: boolean;
}

export interface WriteOptions {
  note?: string | null;
  expectedVersion?: number;
}

export interface ReadFileOptions {
  version?: number;
  offset?: number;
  limit?: number;
}

export interface BundleOptions {
  version?: number;
  include?: Array<"references" | "scripts" | "assets">;
}

export interface SkillsService {
  list: (scope: SkillScope) => Promise<SkillSummary[]>;
  get: (scope: SkillScope, name: string, version?: number) => Promise<SkillDetail>;
  readFile: (
    scope: SkillScope,
    name: string,
    path: string,
    options?: ReadFileOptions,
  ) => Promise<SkillFileContent>;
  getBundle: (scope: SkillScope, name: string, options?: BundleOptions) => Promise<SkillBundle>;
  upload: (
    actor: AuthenticatedUser | null,
    scope: SkillScope,
    files: SkillFileInput[],
    options?: WriteOptions,
  ) => Promise<SkillSummary>;
  putFile: (
    actor: AuthenticatedUser | null,
    scope: SkillScope,
    name: string,
    path: string,
    content: string,
    options?: WriteOptions,
  ) => Promise<SkillSummary>;
  deleteFile: (
    actor: AuthenticatedUser | null,
    scope: SkillScope,
    name: string,
    path: string,
    options?: WriteOptions,
  ) => Promise<SkillSummary>;
  setEnabled: (scope: SkillScope, name: string, enabled: boolean) => Promise<SkillSummary>;
  listVersions: (scope: SkillScope, name: string) => Promise<SkillVersionSummary[]>;
  rollback: (
    actor: AuthenticatedUser | null,
    scope: SkillScope,
    name: string,
    version: number,
    options?: WriteOptions,
  ) => Promise<SkillSummary>;
  setPinned: (scope: SkillScope, name: string, version: number, pinned: boolean) => Promise<void>;
  remove: (scope: SkillScope, name: string) => Promise<void>;
}

export interface SkillsServiceDeps {
  skillsRepo: SkillsRepository;
  onChange?: (sourceId: string) => Promise<void>;
}

export interface SkillsRouterDeps {
  sessionResolver: SessionResolver;
  skillsService: SkillsService;
  resolveScope: (sourceId: string) => Promise<SkillScope>;
}
