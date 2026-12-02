import type { ToolCache } from "@mux/core/cache/types";
import type { SecretVault } from "@mux/core/types";
import type { AuthenticatedUser, SessionResolver } from "../../auth";
import type { SourcesRepository } from "../sources/types";
import type { ToolsRepository } from "../tools/types";

export interface SharedSecretRecord {
  name: string;
  encryptedValue: string;
  createdById: string | null;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SharedSecretUsage {
  id: string;
  slug: string;
  name: string;
}

export interface PublicSharedSecret {
  name: string;
  updatedAt: Date;
  usedBy: SharedSecretUsage[];
}

export interface SharedSecretsRepository {
  list: () => Promise<SharedSecretRecord[]>;
  findByNames: (names: string[]) => Promise<SharedSecretRecord[]>;
  upsert: (name: string, encryptedValue: string, actorId: string) => Promise<SharedSecretRecord>;
  remove: (name: string) => Promise<boolean>;
}

export interface SharedSecretsService {
  list: () => Promise<PublicSharedSecret[]>;
  set: (actor: AuthenticatedUser, name: string, value: string) => Promise<PublicSharedSecret>;
  remove: (name: string) => Promise<void>;
  resolve: (names: string[]) => Promise<Record<string, string>>;
}

export interface SharedSecretsServiceDeps {
  secretsRepo: SharedSecretsRepository;
  sourcesRepo: Pick<SourcesRepository, "list">;
  secretVault: SecretVault;
  toolsRepo: Pick<ToolsRepository, "list">;
  toolCache: Pick<ToolCache, "invalidateTool">;
  onCacheError?: (error: unknown, toolId: string) => void;
}

export interface SharedSecretsRouterDeps {
  sessionResolver: SessionResolver;
  secretsService: SharedSecretsService;
}
