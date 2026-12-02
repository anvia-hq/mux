import type { BadgeVariant } from "@mux/ui/badge";
import type { SourceItem } from "./types";

export type SourceCategory = "mcp" | "local" | "uploaded" | "skills";

export const SOURCE_CATEGORIES: ReadonlyArray<{
  id: SourceCategory;
  title: string;
  description: string;
}> = [
  {
    id: "mcp",
    title: "Remote MCP servers",
    description: "Streamable HTTP servers proxied through the gateway.",
  },
  {
    id: "local",
    title: "Local plugins",
    description: "Code plugins discovered in the workspace plugins/ directory.",
  },
  {
    id: "uploaded",
    title: "Uploaded plugins",
    description: "Code plugin bundles uploaded through the dashboard.",
  },
  {
    id: "skills",
    title: "Skills",
    description: "Skill collections exposed as tools.",
  },
];

export const categoryOf = (source: SourceItem): SourceCategory => {
  if (source.config.kind === "mcp_remote") {
    return "mcp";
  }

  if (source.config.kind === "plugin_code") {
    return source.config.origin === "local" ? "local" : "uploaded";
  }

  return "skills";
};

export const describeSourceTarget = (config: SourceItem["config"]): string => {
  if (config.kind === "mcp_remote") {
    try {
      const url = new URL(config.url);

      return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
    } catch {
      return config.url;
    }
  }

  if (config.kind === "plugin_code") {
    return `${config.directoryName}@${config.version}`;
  }

  return config.manageEnabled ? "skills · manage on" : "skills";
};

export const describeSourceConfig = (config: SourceItem["config"]): string => {
  if (config.kind === "mcp_remote") {
    return config.url;
  }

  if (config.kind === "plugin_code") {
    return `${config.origin}://${config.directoryName}/${config.entry}`;
  }

  return config.manageEnabled ? "Skills collection (manage tools on)" : "Skills collection";
};

export const isSyncableSource = (config: SourceItem["config"]): boolean =>
  config.kind === "mcp_remote" || (config.kind === "plugin_code" && config.origin === "local");

export const SOURCE_STATUS: Record<SourceItem["status"], { label: string; variant: BadgeVariant }> =
  {
    active: { label: "active", variant: "success" },
    error: { label: "error", variant: "destructive" },
    disabled: { label: "disabled", variant: "muted" },
  };

export const localPluginIconUrl = (directoryName: string): string =>
  `/v1/sources/plugins/local/${encodeURIComponent(directoryName)}/icon`;

export const sourceIconUrl = (source: SourceItem): string | null =>
  source.config.kind === "plugin_code" && source.config.origin === "local"
    ? localPluginIconUrl(source.config.directoryName)
    : null;
