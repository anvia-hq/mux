import { Button } from "@mux/ui/button";
import { Card, CardHeader, CardTitle } from "@mux/ui/card";
import { Collapsible } from "@mux/ui/collapsible";
import { Input } from "@mux/ui/input";
import { Switch } from "@mux/ui/switch";
import { Tabs } from "@mux/ui/tabs";
import { IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { errorMessage } from "@/lib/errors";
import { Notice } from "@/modules/shell/components/notice";
import { SourceMark } from "@/modules/sources/components/source-mark";
import { categoryOf, sourceIconUrl, type SourceCategory } from "@/modules/sources/source-meta";
import type { SourceItem } from "@/modules/sources/types";
import type { ToolItem } from "@/modules/tools/types";

type ToolView = "all" | "attached" | "available";

const CATEGORY_LABEL: Record<SourceCategory, string> = {
  mcp: "mcp",
  local: "plugin",
  uploaded: "upload",
  skills: "skills",
};

interface ToolGroup {
  id: string;
  source: SourceItem | null;
  name: string;
  tools: ToolItem[];
  attached: number;
}

interface EndpointToolsProps {
  isAdmin: boolean;
  tools: ToolItem[];
  sources: SourceItem[];
  attachedToolIds: ReadonlySet<string>;
  isLoading: boolean;
  error: unknown;
  busy: boolean;
  onToggle: (toolId: string, attach: boolean) => void;
  onSetAttached: (toolIds: string[], attach: boolean) => void;
}

const shortName = (tool: ToolItem, source: SourceItem | null): string => {
  const prefix = source ? `${source.slug}__` : "";

  return prefix && tool.slug.startsWith(prefix) ? tool.slug.slice(prefix.length) : tool.slug;
};

export function EndpointTools({
  isAdmin,
  tools,
  sources,
  attachedToolIds,
  isLoading,
  error,
  busy,
  onToggle,
  onSetAttached,
}: EndpointToolsProps) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ToolView>("all");
  const [overrides, setOverrides] = useState<{ key: string; open: Map<string, boolean> }>({
    key: "",
    open: new Map(),
  });

  const q = query.trim().toLowerCase();
  const overrideKey = `${q}|${view}`;
  const openOverrides = overrides.key === overrideKey ? overrides.open : new Map<string, boolean>();
  const autoOpen = q !== "" || view !== "all";
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const groupsById = new Map<string, ToolGroup>();
  let attachedTotal = 0;

  for (const tool of tools) {
    const attached = attachedToolIds.has(tool.id);

    if (attached) {
      attachedTotal += 1;
    }

    if (q && !`${tool.slug} ${tool.description}`.toLowerCase().includes(q)) {
      continue;
    }

    if ((view === "attached" && !attached) || (view === "available" && attached)) {
      continue;
    }

    const source = sourceById.get(tool.sourceId) ?? null;
    const group = groupsById.get(tool.sourceId) ?? {
      id: tool.sourceId,
      source,
      name: source?.name ?? "Unknown source",
      tools: [],
      attached: 0,
    };

    group.tools.push(tool);
    group.attached += attached ? 1 : 0;
    groupsById.set(tool.sourceId, group);
  }

  const groups = [...groupsById.values()].sort((a, b) => a.name.localeCompare(b.name));
  const visibleTools = groups.flatMap((group) => group.tools);
  const toAttach = visibleTools.flatMap((tool) => (attachedToolIds.has(tool.id) ? [] : [tool.id]));
  const toDetach = visibleTools.flatMap((tool) => (attachedToolIds.has(tool.id) ? [tool.id] : []));
  const bulkScope = q || view !== "all" ? " shown" : "";
  const isOpen = (groupId: string): boolean => openOverrides.get(groupId) ?? autoOpen;
  const allOpen = groups.length > 0 && groups.every((group) => isOpen(group.id));

  const setOpen = (groupIds: string[], open: boolean) => {
    const next = new Map(openOverrides);

    for (const groupId of groupIds) {
      next.set(groupId, open);
    }

    setOverrides({ key: overrideKey, open: next });
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>
          Tools{" "}
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {attachedTotal}/{tools.length} attached
          </span>
        </CardTitle>
        {isAdmin ? (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy || toAttach.length === 0}
              onClick={() => onSetAttached(toAttach, true)}
            >
              Enable all{bulkScope}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || toDetach.length === 0}
              onClick={() => onSetAttached(toDetach, false)}
            >
              Disable all{bulkScope}
            </Button>
          </div>
        ) : null}
      </CardHeader>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        <Tabs<ToolView>
          value={view}
          onValueChange={setView}
          items={[
            { value: "all", label: "All" },
            { value: "attached", label: `Attached · ${attachedTotal}` },
            { value: "available", label: "Not attached" },
          ]}
        />
        <div className="relative min-w-40 flex-1 sm:max-w-64">
          <IconSearch
            size={13}
            stroke={1.75}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Filter tools"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter tools"
            className="h-8 pl-7 text-xs"
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          disabled={groups.length === 0}
          onClick={() =>
            setOpen(
              groups.map((group) => group.id),
              !allOpen,
            )
          }
        >
          {allOpen ? "Collapse all" : "Expand all"}
        </Button>
      </div>

      {error ? (
        <div className="p-4">
          <Notice>Failed to load attached tools: {errorMessage(error, "Unknown error")}</Notice>
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-px p-2">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-12 animate-pulse rounded-md bg-muted/60" />
          ))}
        </div>
      ) : null}

      {!isLoading && tools.length === 0 ? (
        <p className="px-4 py-10 text-center text-xs text-muted-foreground">
          Connect a source first to discover tools.
        </p>
      ) : null}

      {!isLoading && tools.length > 0 && groups.length === 0 ? (
        <p className="px-4 py-10 text-center text-xs text-muted-foreground">
          No tools match this filter.
        </p>
      ) : null}

      {isLoading ? null : (
        <div className="divide-y divide-border">
          {groups.map((group) => {
            const groupIds = group.tools.map((tool) => tool.id);
            const allAttached = group.attached === group.tools.length;
            const ratio = group.tools.length > 0 ? group.attached / group.tools.length : 0;

            return (
              <Collapsible
                key={group.id}
                open={isOpen(group.id)}
                onOpenChange={(open) => setOpen([group.id], open)}
                headerClassName="px-4 py-3 transition-colors hover:bg-muted/40"
                trigger={
                  <>
                    <SourceMark
                      slug={group.source?.slug ?? group.id}
                      name={group.name}
                      iconUrl={group.source ? sourceIconUrl(group.source) : null}
                      size="sm"
                    />
                    <span className="truncate text-sm font-medium text-foreground">
                      {group.name}
                    </span>
                    {group.source ? (
                      <span className="hidden font-mono text-[0.6875rem] text-muted-foreground sm:inline">
                        {CATEGORY_LABEL[categoryOf(group.source)]}
                      </span>
                    ) : null}
                  </>
                }
                aside={
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden items-center gap-2 sm:flex">
                      <span className="h-1 w-16 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full bg-foreground transition-[width] duration-300 ease-out"
                          style={{ width: `${Math.round(ratio * 100)}%` }}
                        />
                      </span>
                      <span className="w-12 text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {group.attached}/{group.tools.length}
                      </span>
                    </div>
                    <Switch
                      aria-label={`${allAttached ? "Detach" : "Attach"} every ${group.name} tool`}
                      disabled={!isAdmin || busy}
                      checked={allAttached}
                      onCheckedChange={(checked) => onSetAttached(groupIds, checked)}
                    />
                  </div>
                }
              >
                <ul className="border-t border-border bg-background/40">
                  {group.tools.map((tool) => {
                    const attached = attachedToolIds.has(tool.id);

                    return (
                      <li
                        key={tool.id}
                        className="flex items-center gap-3 py-2 pr-4 pl-14 transition-colors hover:bg-muted/30"
                      >
                        <span
                          aria-hidden="true"
                          className={`size-1.5 shrink-0 rounded-full transition-colors ${attached ? "bg-foreground" : "bg-border"}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            title={tool.slug}
                            className={`truncate font-mono text-xs ${attached ? "font-medium text-foreground" : "text-muted-foreground"}`}
                          >
                            {shortName(tool, group.source)}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {tool.description}
                          </p>
                        </div>
                        <Switch
                          aria-label={`${attached ? "Detach" : "Attach"} ${tool.slug}`}
                          disabled={!isAdmin || busy}
                          checked={attached}
                          onCheckedChange={(checked) => onToggle(tool.id, checked)}
                        />
                      </li>
                    );
                  })}
                </ul>
              </Collapsible>
            );
          })}
        </div>
      )}
    </Card>
  );
}
