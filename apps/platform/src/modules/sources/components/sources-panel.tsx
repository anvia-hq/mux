import { Button } from "@mux/ui/button";
import { ConfirmDialog } from "@mux/ui/confirm-dialog";
import { Input } from "@mux/ui/input";
import type { MenuItemSpec } from "@mux/ui/menu";
import { Tabs } from "@mux/ui/tabs";
import { notify } from "@mux/ui/toast";
import {
  IconCode,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlugConnected,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { errorMessage } from "@/lib/errors";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { useTools } from "@/modules/tools/hooks/use-tools";
import type { ToolItem } from "@/modules/tools/types";
import { useSources } from "../hooks/use-sources";
import {
  categoryOf,
  isSyncableSource,
  localPluginIconUrl,
  SOURCE_CATEGORIES,
  type SourceCategory,
} from "../source-meta";
import type { LocalPluginItem, SourceItem } from "../types";
import { AddSourceSheet, type AddSourceTab } from "./add-source-sheet";
import { GhostCard, SourceCard } from "./source-card";
import { SourceDetailSheet } from "./source-detail-sheet";
import { SourceMark } from "./source-mark";

type Filter = "all" | SourceCategory;

const GRID = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";

function SkeletonGrid() {
  return (
    <div className={GRID}>
      {["a", "b", "c", "d", "e", "f"].map((key) => (
        <div key={key} className="h-[92px] animate-pulse rounded-lg border border-border bg-card" />
      ))}
    </div>
  );
}

const matchesQuery = (source: SourceItem, query: string): boolean => {
  if (query.length === 0) {
    return true;
  }

  const config = source.config.kind === "mcp_remote" ? source.config.url : "";

  return `${source.name} ${source.slug} ${config}`.toLowerCase().includes(query);
};

export function SourcesPanel({ isAdmin }: { isAdmin: boolean }) {
  const {
    sources,
    isLoading,
    error: queryError,
    localPlugins,
    syncSource,
    toggleStatus,
    deleteSource,
  } = useSources(isAdmin);
  const { tools } = useTools();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [addTab, setAddTab] = useState<AddSourceTab>("mcp");
  const [addLocalDir, setAddLocalDir] = useState("");
  const [openSourceId, setOpenSourceId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SourceItem | null>(null);

  const toolsBySource = new Map<string, ToolItem[]>();

  for (const tool of tools) {
    const list = toolsBySource.get(tool.sourceId) ?? [];

    list.push(tool);
    toolsBySource.set(tool.sourceId, list);
  }

  const registeredLocalDirs = new Set<string>();

  for (const source of sources) {
    if (source.config.kind === "plugin_code" && source.config.origin === "local") {
      registeredLocalDirs.add(source.config.directoryName);
    }
  }

  const availableLocal: LocalPluginItem[] = isAdmin
    ? localPlugins.filter((plugin) => !registeredLocalDirs.has(plugin.directoryName))
    : [];

  const normalizedQuery = query.trim().toLowerCase();
  const grouped: Record<SourceCategory, SourceItem[]> = {
    mcp: [],
    local: [],
    uploaded: [],
    skills: [],
  };

  for (const source of sources) {
    if (matchesQuery(source, normalizedQuery)) {
      grouped[categoryOf(source)].push(source);
    }
  }

  const visibleAvailable = availableLocal.filter((plugin) =>
    `${plugin.name} ${plugin.directoryName}`.toLowerCase().includes(normalizedQuery),
  );

  const openAdd = (tab: AddSourceTab, localDir = "") => {
    setAddTab(tab);
    setAddLocalDir(localDir);
    setAddOpen(true);
  };

  const handleSync = async (source: SourceItem) => {
    try {
      await syncSource.mutateAsync(source.id);
      notify("success", `Synced ${source.name}`);
    } catch (error) {
      notify("error", `Sync failed for ${source.name}`, errorMessage(error, "Unknown error"));
    }
  };

  const handleToggle = async (source: SourceItem) => {
    const nextStatus = source.status === "disabled" ? "active" : "disabled";

    try {
      await toggleStatus.mutateAsync({ id: source.id, status: nextStatus });
      notify("success", `${source.name} ${nextStatus === "active" ? "enabled" : "disabled"}`);
    } catch (error) {
      notify("error", "Could not update source", errorMessage(error, "Unknown error"));
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) {
      return;
    }

    const target = pendingDelete;

    try {
      await deleteSource.mutateAsync(target.id);
      setPendingDelete(null);
      setDetailOpen(false);
      notify("success", `Deleted ${target.name}`);
    } catch (error) {
      notify("error", "Could not delete source", errorMessage(error, "Unknown error"));
    }
  };

  const actionsFor = (source: SourceItem): MenuItemSpec[] => {
    if (!isAdmin) {
      return [];
    }

    const items: MenuItemSpec[] = [];

    if (isSyncableSource(source.config)) {
      items.push({
        key: "sync",
        label: "Sync tools",
        icon: <IconRefresh size={14} stroke={1.75} />,
        onSelect: () => void handleSync(source),
        disabled: syncSource.isPending,
      });
    }

    items.push(
      {
        key: "toggle",
        label: source.status === "disabled" ? "Enable" : "Disable",
        icon:
          source.status === "disabled" ? (
            <IconPlayerPlay size={14} stroke={1.75} />
          ) : (
            <IconPlayerPause size={14} stroke={1.75} />
          ),
        onSelect: () => void handleToggle(source),
        disabled: toggleStatus.isPending,
      },
      {
        key: "delete",
        label: "Delete",
        icon: <IconTrash size={14} stroke={1.75} />,
        onSelect: () => setPendingDelete(source),
        tone: "destructive",
      },
    );

    return items;
  };

  const counts: Record<Filter, number> = {
    all: sources.length,
    mcp: 0,
    local: 0,
    uploaded: 0,
    skills: 0,
  };

  for (const source of sources) {
    counts[categoryOf(source)] += 1;
  }

  const filterItems: Array<{ value: Filter; label: ReactNode }> = [
    {
      value: "all" as const,
      label: (
        <>
          All <Count n={counts.all} />
        </>
      ),
    },
    {
      value: "mcp" as const,
      label: (
        <>
          Remote MCP <Count n={counts.mcp} />
        </>
      ),
    },
    {
      value: "local" as const,
      label: (
        <>
          Local <Count n={counts.local} />
        </>
      ),
    },
    {
      value: "uploaded" as const,
      label: (
        <>
          Uploaded <Count n={counts.uploaded} />
        </>
      ),
    },
  ];

  if (counts.skills > 0) {
    filterItems.push({
      value: "skills",
      label: (
        <>
          Skills <Count n={counts.skills} />
        </>
      ),
    });
  }

  const ghostFor = (category: SourceCategory) => {
    if (!isAdmin) {
      return null;
    }

    if (category === "mcp") {
      return (
        <GhostCard
          icon={<IconPlugConnected size={18} stroke={1.6} />}
          title="Connect an MCP server"
          subtitle="Any Streamable HTTP endpoint"
          actionLabel="Connect a remote MCP server"
          onClick={() => openAdd("mcp")}
        />
      );
    }

    if (category === "uploaded") {
      return (
        <GhostCard
          icon={<IconUpload size={18} stroke={1.6} />}
          title="Upload a plugin bundle"
          subtitle="manifest.json plus handler code"
          actionLabel="Upload a code plugin bundle"
          onClick={() => openAdd("upload")}
        />
      );
    }

    return null;
  };

  const activeFilter: Filter = filter === "skills" && counts.skills === 0 ? "all" : filter;

  const sections = SOURCE_CATEGORIES.filter((category) => {
    if (activeFilter !== "all" && activeFilter !== category.id) {
      return false;
    }

    if (category.id === "skills") {
      return grouped.skills.length > 0;
    }

    if (category.id === "local") {
      return grouped.local.length > 0 || visibleAvailable.length > 0 || activeFilter === "local";
    }

    return grouped[category.id].length > 0 || isAdmin || activeFilter === category.id;
  });

  const openSource = sources.find((source) => source.id === openSourceId) ?? null;
  const hasNothing =
    !isLoading && !queryError && sources.length === 0 && availableLocal.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sources"
        description="Remote MCP servers and code plugins. Every tool they expose is merged into one catalog."
        actions={
          isAdmin ? (
            <Button onClick={() => openAdd("mcp")}>
              <IconPlus size={15} stroke={2} />
              Add source
            </Button>
          ) : null
        }
      />

      {queryError ? (
        <Notice>Failed to load sources: {errorMessage(queryError, "Unknown error")}</Notice>
      ) : null}

      {hasNothing ? (
        <EmptyState
          icon={IconPlugConnected}
          title="No sources yet"
          description={
            isAdmin
              ? "Connect a remote MCP server or register a code plugin to start building your tool catalog."
              : "An admin has not connected any MCP servers or plugins yet."
          }
          action={
            isAdmin ? (
              <Button onClick={() => openAdd("mcp")}>
                <IconPlus size={15} stroke={2} />
                Add source
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={activeFilter} onValueChange={setFilter} items={filterItems} />
            <div className="relative w-full sm:w-64">
              <IconSearch
                size={14}
                stroke={1.75}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label="Search sources"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search sources"
                className="pl-8"
              />
            </div>
          </div>

          {isLoading ? <SkeletonGrid /> : null}

          {!isLoading
            ? sections.map((category) => {
                const items = grouped[category.id];
                const ghost = ghostFor(category.id);
                const extras = category.id === "local" ? visibleAvailable : [];

                return (
                  <section key={category.id} className="space-y-3">
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="text-sm font-semibold text-foreground">{category.title}</h2>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {items.length}
                      </span>
                      <p className="hidden text-xs text-muted-foreground md:block">
                        {category.description}
                      </p>
                    </div>
                    {items.length === 0 && !ghost && extras.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                        {normalizedQuery ? "No sources match your search." : "Nothing here yet."}
                      </p>
                    ) : (
                      <div className={GRID}>
                        {items.map((source) => (
                          <SourceCard
                            key={source.id}
                            source={source}
                            toolCount={toolsBySource.get(source.id)?.length ?? 0}
                            actions={actionsFor(source)}
                            onOpen={() => {
                              setOpenSourceId(source.id);
                              setDetailOpen(true);
                            }}
                          />
                        ))}
                        {ghost}
                      </div>
                    )}
                    {extras.length > 0 ? (
                      <div className="space-y-2.5 pt-2">
                        <p className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                          Available in plugins/ · {extras.length}
                        </p>
                        <div className={GRID}>
                          {extras.map((plugin) => (
                            <GhostCard
                              key={plugin.directoryName}
                              icon={<IconCode size={18} stroke={1.6} />}
                              mark={
                                plugin.hasIcon ? (
                                  <SourceMark
                                    slug={plugin.directoryName}
                                    name={plugin.name}
                                    iconUrl={localPluginIconUrl(plugin.directoryName)}
                                    muted
                                  />
                                ) : undefined
                              }
                              title={plugin.name}
                              subtitle={`plugins/${plugin.directoryName} · ${plugin.toolCount} tools`}
                              actionLabel={`Register local plugin ${plugin.directoryName}`}
                              onClick={() => openAdd("local", plugin.directoryName)}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </section>
                );
              })
            : null}
        </>
      )}

      {isAdmin ? (
        <AddSourceSheet
          open={addOpen}
          onOpenChange={setAddOpen}
          tab={addTab}
          onTabChange={setAddTab}
          localDir={addLocalDir}
          onLocalDirChange={setAddLocalDir}
          registeredLocalDirs={registeredLocalDirs}
        />
      ) : null}

      <SourceDetailSheet
        open={detailOpen}
        source={openSource}
        tools={openSource ? (toolsBySource.get(openSource.id) ?? []) : []}
        isAdmin={isAdmin}
        isBusy={syncSource.isPending || toggleStatus.isPending}
        onClose={() => setDetailOpen(false)}
        onSync={(source) => void handleSync(source)}
        onToggle={(source) => void handleToggle(source)}
        onDelete={setPendingDelete}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingDelete(null);
          }
        }}
        title={`Delete ${pendingDelete?.name ?? "source"}?`}
        description="Its tools are removed from the catalog and detached from every endpoint. Agents calling them will get errors."
        confirmLabel="Delete source"
        pending={deleteSource.isPending}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">{n}</span>;
}
