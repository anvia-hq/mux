import { NotFoundError } from "../../errors";
import type { SourcesRepository } from "../sources/types";
import type { SkillScope } from "./types";

export const createSkillScopeResolver =
  (sourcesRepo: Pick<SourcesRepository, "findById">) =>
  async (sourceId: string): Promise<SkillScope> => {
    const source = await sourcesRepo.findById(sourceId);

    if (!source || source.config.kind !== "skills") {
      throw new NotFoundError("Skills source not found.");
    }

    return { sourceId: source.id, maxVersions: source.config.maxVersions };
  };
