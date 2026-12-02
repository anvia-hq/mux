import type { ToolExecutionResult } from "@mux/core/types";
import { DomainError, NotFoundError, UnprocessableError } from "../../errors";
import type { ToolSourceExecutor } from "../executions/types";
import { SKILL_TOOL_DEFINITIONS } from "./tools";
import type { BundleOptions, SkillScope, SkillsService } from "./types";

const jsonResult = (value: unknown): ToolExecutionResult => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  structuredContent: { result: value } as Record<string, unknown>,
});

const stringArg = (args: Record<string, unknown>, key: string): string => {
  const value = args[key];

  if (typeof value !== "string") {
    throw new UnprocessableError(`${key} must be a string.`);
  }

  return value;
};

const optionalNumber = (args: Record<string, unknown>, key: string): number | undefined => {
  const value = args[key];

  return typeof value === "number" ? value : undefined;
};

const optionalString = (args: Record<string, unknown>, key: string): string | undefined => {
  const value = args[key];

  return typeof value === "string" ? value : undefined;
};

const writeOptions = (args: Record<string, unknown>) => ({
  expectedVersion: optionalNumber(args, "expected_version"),
  note: optionalString(args, "note") ?? null,
});

const includeArg = (args: Record<string, unknown>): BundleOptions["include"] => {
  const value = args.include;

  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.filter(
    (item): item is "references" | "scripts" | "assets" =>
      item === "references" || item === "scripts" || item === "assets",
  );
};

const runSkillTool = async (
  skillsService: SkillsService,
  scope: SkillScope,
  toolName: string,
  args: Record<string, unknown>,
): Promise<ToolExecutionResult> => {
  switch (toolName) {
    case "list_skills":
      return jsonResult({ skills: await skillsService.list(scope) });
    case "read_skill":
      return jsonResult(
        await skillsService.get(scope, stringArg(args, "name"), optionalNumber(args, "version")),
      );
    case "read_skill_file":
      return jsonResult(
        await skillsService.readFile(scope, stringArg(args, "name"), stringArg(args, "path"), {
          version: optionalNumber(args, "version"),
          offset: optionalNumber(args, "offset"),
          limit: optionalNumber(args, "limit"),
        }),
      );
    case "get_skill_bundle":
      return jsonResult(
        await skillsService.getBundle(scope, stringArg(args, "name"), {
          version: optionalNumber(args, "version"),
          include: includeArg(args),
        }),
      );
    case "put_skill_file":
      return jsonResult(
        await skillsService.putFile(
          null,
          scope,
          stringArg(args, "name"),
          stringArg(args, "path"),
          stringArg(args, "content"),
          writeOptions(args),
        ),
      );
    case "delete_skill_file":
      return jsonResult(
        await skillsService.deleteFile(
          null,
          scope,
          stringArg(args, "name"),
          stringArg(args, "path"),
          writeOptions(args),
        ),
      );
    case "set_skill_enabled":
      return jsonResult(
        await skillsService.setEnabled(scope, stringArg(args, "name"), args.enabled === true),
      );
    case "list_skill_versions":
      return jsonResult({
        versions: await skillsService.listVersions(scope, stringArg(args, "name")),
      });
    case "rollback_skill":
      return jsonResult(
        await skillsService.rollback(
          null,
          scope,
          stringArg(args, "name"),
          Number(args.version),
          writeOptions(args),
        ),
      );
    case "pin_skill_version":
      await skillsService.setPinned(
        scope,
        stringArg(args, "name"),
        Number(args.version),
        args.pinned === true,
      );

      return jsonResult({ ok: true });
    case "delete_skill":
      await skillsService.remove(scope, stringArg(args, "name"));

      return jsonResult({ ok: true });
    default:
      throw new NotFoundError(`Skills tool '${toolName}' is not available.`);
  }
};

export const createSkillsSourceExecutor = ({
  skillsService,
}: {
  skillsService: SkillsService;
}): ToolSourceExecutor => ({
  execute: async ({ source, toolName, args }): Promise<ToolExecutionResult> => {
    if (source.config.kind !== "skills") {
      throw new UnprocessableError("Source is not configured as a skills collection.");
    }

    const definition = SKILL_TOOL_DEFINITIONS.find((candidate) => candidate.name === toolName);

    if (!definition || (definition.manage && !source.config.manageEnabled)) {
      throw new NotFoundError(`Skills tool '${toolName}' is not available.`);
    }

    const scope: SkillScope = { sourceId: source.id, maxVersions: source.config.maxVersions };

    try {
      return await runSkillTool(skillsService, scope, toolName, args);
    } catch (error) {
      if (error instanceof DomainError) {
        return { content: [{ type: "text", text: error.message }], isError: true };
      }

      throw error;
    }
  },
});
