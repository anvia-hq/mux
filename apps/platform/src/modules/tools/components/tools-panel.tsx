import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card } from "@mux/ui/card";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { Menu } from "@mux/ui/menu";
import { Select } from "@mux/ui/select";
import { Sheet } from "@mux/ui/sheet";
import { Switch } from "@mux/ui/switch";
import { notify } from "@mux/ui/toast";
import {
  IconAdjustments,
  IconDatabaseOff,
  IconDots,
  IconSearch,
  IconTool,
} from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { SourceMark } from "@/modules/sources/components/source-mark";
import { useSources } from "@/modules/sources/hooks/use-sources";
import { describeSourceTarget, sourceIconUrl } from "@/modules/sources/source-meta";
import type { SourceItem } from "@/modules/sources/types";
import { useTools } from "../hooks/use-tools";
import type { ToolItem } from "../types";
import { CachePolicySheet } from "./cache-policy-sheet";

const cacheLabel = (tool: ToolItem): string => {
  if (tool.cachePolicy.mode === "off") {
    return "no cache";
  }

  if (tool.cachePolicy.mode === "stale_while_revalidate") {
    return `swr ${tool.cachePolicy.ttlSeconds}s`;
  }

  return `ttl ${tool.cachePolicy.ttlSeconds}s`;
};

interface ToolsPanelProps {
  isAdmin: boolean;
  sourceFilter: string;
}

export function ToolsPanel({ isAdmin, sourceFilter }: ToolsPanelProps) {
  const navigate = useNavigate();
  const {
    tools,
    isLoading,
    error: queryError,
    updateTool,
    invalidateToolCache,
    invalidateTagCache,
  } = useTools();
  const { sources } = useSources(false);
  const [search, setSearch] = useState("");
  const [editingTool, setEditingTool] = useState<ToolItem | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purgeTag, setPurgeTag] = useState("");

  const q = search.trim().toLowerCase();
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const groups = new Map<string, ToolItem[]>();
  let visibleCount = 0;

  for (const tool of tools) {
    if (sourceFilter && tool.sourceId !== sourceFilter) {
      continue;
    }

    if (q && !`${tool.slug} ${tool.description}`.toLowerCase().includes(q)) {
      continue;
    }

    const list = groups.get(tool.sourceId) ?? [];

    list.push(tool);
    groups.set(tool.sourceId, list);
    visibleCount += 1;
  }

  const orderedGroups = [...groups.entries()].sort(([a], [b]) =>
    (sourceById.get(a)?.name ?? a).localeCompare(sourceById.get(b)?.name ?? b),
  );

  const setSourceFilter = (value: string) => {
    void navigate({ to: "/tools", search: value ? { source: value } : {} });
  };

  const handleToggleTool = async (tool: ToolItem, enabled: boolean) => {
    try {
      await updateTool.mutateAsync({ id: tool.id, enabled });
    } catch (error) {
      notify("error", "Could not update tool", errorMessage(error, "Unknown error"));
    }
  };

  const handlePurgeTool = async (tool: ToolItem) => {
    try {
      const res = await invalidateToolCache.mutateAsync(tool.id);

      notify("success", "Cache purged", `${res.deleted} entries removed for ${tool.slug}.`);
    } catch (error) {
      notify("error", "Could not purge cache", errorMessage(error, "Unknown error"));
    }
  };

  const handlePurgeTag = async (event: FormEvent) => {
    event.preventDefault();

    const tag = purgeTag.trim();

    if (tag.length === 0) {
      return;
    }

    try {
      const res = await invalidateTagCache.mutateAsync(tag);

      notify("success", "Cache purged", `${res.deleted} entries removed for tag '${tag}'.`);
      setPurgeTag("");
      setPurgeOpen(false);
    } catch (error) {
      notify("error", "Could not purge tag", errorMessage(error, "Unknown error"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tools & cache"
        description="One catalog of every tool across sources, with per-tool Redis cache policies."
        actions={
          isAdmin ? (
            <Button variant="secondary" onClick={() => setPurgeOpen(true)}>
              <IconDatabaseOff size={15} stroke={1.75} />
              Purge by tag
            </Button>
          ) : null
        }
      />

      {queryError ? (
        <Notice>Failed to load tools: {errorMessage(queryError, "Unknown error")}</Notice>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <IconSearch
            size={14}
            stroke={1.75}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Filter tools by name or description"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter tools"
            className="pl-8"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value)}
          >
            <option value="">All sources</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </Select>
        </div>
        <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums">
          {visibleCount} of {tools.length} tools
        </span>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {["a", "b"].map((key) => (
            <div key={key} className="h-40 animate-pulse rounded-lg border border-border bg-card" />
          ))}
        </div>
      ) : null}

      {!isLoading && !queryError && visibleCount === 0 ? (
        <EmptyState
          icon={IconTool}
          title={tools.length === 0 ? "No tools discovered yet" : "No tools match"}
          description={
            tools.length === 0
              ? "Tools appear here once a source is connected and synced."
              : "Try another search or source filter."
          }
        />
      ) : null}

      {!isLoading
        ? orderedGroups.map(([sourceId, groupTools]) => (
            <ToolGroup
              key={sourceId}
              source={sourceById.get(sourceId)}
              tools={groupTools}
              isAdmin={isAdmin}
              togglePending={updateTool.isPending}
              purgePending={invalidateToolCache.isPending}
              onToggle={(tool, enabled) => void handleToggleTool(tool, enabled)}
              onEdit={setEditingTool}
              onPurge={(tool) => void handlePurgeTool(tool)}
            />
          ))
        : null}

      <CachePolicySheet tool={editingTool} onClose={() => setEditingTool(null)} />

      <Sheet
        open={purgeOpen}
        onOpenChange={setPurgeOpen}
        title="Purge cache by tag"
        description="Removes every cached result carrying this tag, across all tools."
      >
        <Form onSubmit={handlePurgeTag} className="space-y-4">
          <Field label="Tag">
            <Input
              required
              value={purgeTag}
              onChange={(event) => setPurgeTag(event.target.value)}
              placeholder="github:issues"
              className="font-mono"
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="secondary" onClick={() => setPurgeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={invalidateTagCache.isPending}>
              Purge tag
            </Button>
          </div>
        </Form>
      </Sheet>
    </div>
  );
}

interface ToolGroupProps {
  source: SourceItem | undefined;
  tools: ToolItem[];
  isAdmin: boolean;
  togglePending: boolean;
  purgePending: boolean;
  onToggle: (tool: ToolItem, enabled: boolean) => void;
  onEdit: (tool: ToolItem) => void;
  onPurge: (tool: ToolItem) => void;
}

function ToolGroup({
  source,
  tools,
  isAdmin,
  togglePending,
  purgePending,
  onToggle,
  onEdit,
  onPurge,
}: ToolGroupProps) {
  const name = source?.name ?? "Unknown source";
  const slug = source?.slug ?? "unknown";
  const hint = source?.config.kind === "mcp_remote" ? source.config.url : "";
  const enabledCount = tools.filter((tool) => tool.enabled).length;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
        <span className="scale-75 -m-1.5">
          <SourceMark
            slug={slug}
            name={name}
            hint={hint}
            iconUrl={source ? sourceIconUrl(source) : null}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{name}</p>
        </div>
        {source ? (
          <span className="hidden truncate font-mono text-xs text-muted-foreground sm:block">
            {describeSourceTarget(source.config)}
          </span>
        ) : null}
        <Badge variant="muted">
          {enabledCount}/{tools.length} on
        </Badge>
      </div>
      <ul className="divide-y divide-border">
        {tools.map((tool) => (
          <li
            key={tool.id}
            className={`flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/30 ${tool.enabled ? "" : "opacity-60"}`}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-sm font-medium text-foreground">{tool.name}</span>
                {tool.annotations.readOnlyHint ? <Badge variant="muted">read-only</Badge> : null}
              </div>
              <p className="line-clamp-1 text-xs text-muted-foreground">
                {tool.description || "No description"}
              </p>
            </div>
            <Badge
              variant={tool.cachePolicy.mode === "off" ? "muted" : "default"}
              className="hidden sm:inline-flex"
            >
              {cacheLabel(tool)}
            </Badge>
            {isAdmin ? (
              <div className="flex items-center gap-1.5">
                <Switch
                  aria-label={`${tool.enabled ? "Disable" : "Enable"} ${tool.slug}`}
                  disabled={togglePending}
                  checked={tool.enabled}
                  onCheckedChange={(checked) => onToggle(tool, checked)}
                />
                <Menu
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Actions for ${tool.slug}`}>
                      <IconDots size={15} stroke={1.75} />
                    </Button>
                  }
                  items={[
                    {
                      key: "policy",
                      label: "Edit cache policy",
                      icon: <IconAdjustments size={14} stroke={1.75} />,
                      onSelect: () => onEdit(tool),
                    },
                    {
                      key: "purge",
                      label: "Purge cached results",
                      icon: <IconDatabaseOff size={14} stroke={1.75} />,
                      onSelect: () => onPurge(tool),
                      disabled: purgePending,
                    },
                  ]}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
