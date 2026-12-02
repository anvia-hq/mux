import { isValidSecretName } from "@mux/core/manifest";
import { z } from "zod";
import type { AuthenticatedUser } from "../../auth";
import { NotFoundError, UnavailableError, UnprocessableError } from "../../errors";
import type {
  PublicSharedSecret,
  SharedSecretRecord,
  SharedSecretsService,
  SharedSecretsServiceDeps,
} from "./types";

const storedValueSchema = z.object({ value: z.string() });

export const createSharedSecretsService = ({
  secretsRepo,
  sourcesRepo,
  secretVault,
}: SharedSecretsServiceDeps): SharedSecretsService => {
  const buildUsage = async (): Promise<Map<string, PublicSharedSecret["usedBy"]>> => {
    const sources = await sourcesRepo.list();
    const usage = new Map<string, PublicSharedSecret["usedBy"]>();

    for (const source of sources) {
      if (source.config.kind !== "plugin_code") {
        continue;
      }

      for (const secretName of source.config.requiredSecrets) {
        const current = usage.get(secretName) ?? [];

        current.push({ id: source.id, slug: source.slug, name: source.name });
        usage.set(secretName, current);
      }
    }

    return usage;
  };

  const toPublic = (
    record: SharedSecretRecord,
    usage: Map<string, PublicSharedSecret["usedBy"]>,
  ): PublicSharedSecret => ({
    name: record.name,
    updatedAt: record.updatedAt,
    usedBy: usage.get(record.name) ?? [],
  });

  return {
    list: async () => {
      const [records, usage] = await Promise.all([secretsRepo.list(), buildUsage()]);

      return records.map((record) => toPublic(record, usage));
    },

    set: async (actor: AuthenticatedUser, name: string, value: string) => {
      if (!isValidSecretName(name)) {
        throw new UnprocessableError(
          "Secret names must be UPPER_SNAKE_CASE and must not be reserved runtime variable names.",
        );
      }

      const trimmed = value.trim();

      if (trimmed.length === 0) {
        throw new UnprocessableError("Secret value must not be empty.");
      }

      const record = await secretsRepo.upsert(
        name,
        secretVault.encryptJson({ value: trimmed }),
        actor.id,
      );

      return toPublic(record, await buildUsage());
    },

    remove: async (name: string) => {
      const removed = await secretsRepo.remove(name);

      if (!removed) {
        throw new NotFoundError("Shared secret not found.");
      }
    },

    resolve: async (names: string[]) => {
      if (names.length === 0) {
        return {};
      }

      const records = await secretsRepo.findByNames(names);
      const resolved: Record<string, string> = {};

      for (const record of records) {
        try {
          resolved[record.name] = secretVault.decryptJson(
            record.encryptedValue,
            (value) => storedValueSchema.parse(value).value,
          );
        } catch {
          throw new UnavailableError(`Shared secret '${record.name}' could not be decrypted.`);
        }
      }

      return resolved;
    },
  };
};
