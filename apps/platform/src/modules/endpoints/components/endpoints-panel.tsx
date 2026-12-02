import type { EndpointMode } from "@mux/core/types";
import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@mux/ui/card";
import { ConfirmDialog } from "@mux/ui/confirm-dialog";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { Select } from "@mux/ui/select";
import { Sheet } from "@mux/ui/sheet";
import { Switch } from "@mux/ui/switch";
import { notify } from "@mux/ui/toast";
import { IconApi, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { CopyButton } from "@/modules/shell/components/copy-button";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { SourceMark } from "@/modules/sources/components/source-mark";
import { useSources } from "@/modules/sources/hooks/use-sources";
import { sourceIconUrl } from "@/modules/sources/source-meta";
import { useTools } from "@/modules/tools/hooks/use-tools";
import type { ToolItem } from "@/modules/tools/types";
import { useEndpoints } from "../hooks/use-endpoints";

const MODES: ReadonlyArray<{ value: EndpointMode; label: string; hint: string }> = [
  { value: "direct", label: "Direct", hint: "Every attached tool is listed to the client." },
  {
    value: "router",
    label: "Router",
    hint: "Clients see 3 meta-tools (search, describe, execute) that reach every attached tool.",
  },
];

const isMode = (value: string): value is EndpointMode => value === "direct" || value === "router";

export function EndpointsPanel({ isAdmin }: { isAdmin: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const {
    endpoints,
    isLoading,
    error: queryError,
    bindings,
    isLoadingBindings,
    bindingsError,
    createEndpoint,
    updateEndpoint,
    deleteEndpoint,
    attachTool,
    detachTool,
    setToolsAttached,
  } = useEndpoints(selectedId);
  const { tools } = useTools();
  const { sources } = useSources(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<EndpointMode>("direct");
  const [createError, setCreateError] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editMode, setEditMode] = useState<EndpointMode>("direct");
  const [editEnabled, setEditEnabled] = useState(true);
  const [toolQuery, setToolQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (endpoints.length === 0) {
      if (selectedId !== null) {
        setSelectedId(null);
      }

      return;
    }

    if (!endpoints.some((ep) => ep.id === selectedId)) {
      setSelectedId(endpoints[0].id);
    }
  }, [endpoints, selectedId]);

  const activeEndpoint = endpoints.find((ep) => ep.id === selectedId) ?? null;

  useEffect(() => {
    if (!activeEndpoint) {
      return;
    }

    setEditName(activeEndpoint.name);
    setEditMode(activeEndpoint.mode);
    setEditEnabled(activeEndpoint.enabled);
  }, [activeEndpoint]);

  const attachedToolIds = new Set(bindings.map((b) => b.toolId));
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const q = toolQuery.trim().toLowerCase();
  const toolGroups = new Map<string, ToolItem[]>();

  for (const tool of tools) {
    if (q && !`${tool.slug} ${tool.description}`.toLowerCase().includes(q)) {
      continue;
    }

    const list = toolGroups.get(tool.sourceId) ?? [];

    list.push(tool);
    toolGroups.set(tool.sourceId, list);
  }

  const visibleToolIds = [...toolGroups.values()].flat().map((tool) => tool.id);
  const toAttach = visibleToolIds.filter((toolId) => !attachedToolIds.has(toolId));
  const toDetach = visibleToolIds.filter((toolId) => attachedToolIds.has(toolId));
  const bulkScope = q ? " shown" : "";
  const togglesBusy = attachTool.isPending || detachTool.isPending || setToolsAttached.isPending;

  const handleBulk = async (attach: boolean) => {
    if (!activeEndpoint) {
      return;
    }

    const toolIds = attach ? toAttach : toDetach;

    if (toolIds.length === 0) {
      return;
    }

    try {
      await setToolsAttached.mutateAsync({ endpointId: activeEndpoint.id, toolIds, attach });
      notify(
        "success",
        `${attach ? "Attached" : "Detached"} ${toolIds.length} ${toolIds.length === 1 ? "tool" : "tools"}`,
      );
    } catch (error) {
      notify("error", "Some tools were not updated", errorMessage(error, "Unknown error"));
    }
  };

  const isDirty =
    activeEndpoint !== null &&
    (editName !== activeEndpoint.name ||
      editMode !== activeEndpoint.mode ||
      editEnabled !== activeEndpoint.enabled);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    try {
      const res = await createEndpoint.mutateAsync({ slug: slug.trim(), name: name.trim(), mode });

      setSlug("");
      setName("");
      setSelectedId(res.endpoint.id);
      setCreateOpen(false);
      notify("success", "Endpoint created", `/mcp/${res.endpoint.slug} is ready for tools.`);
    } catch (error) {
      setCreateError(errorMessage(error, "Failed to create endpoint."));
    }
  };

  const handleUpdate = async (event: FormEvent) => {
    event.preventDefault();

    if (!activeEndpoint) {
      return;
    }

    try {
      await updateEndpoint.mutateAsync({
        id: activeEndpoint.id,
        name: editName.trim(),
        mode: editMode,
        enabled: editEnabled,
      });
      notify("success", "Endpoint saved");
    } catch (error) {
      notify("error", "Could not save endpoint", errorMessage(error, "Unknown error"));
    }
  };

  const handleDelete = async () => {
    if (!activeEndpoint) {
      return;
    }

    const target = activeEndpoint;

    try {
      await deleteEndpoint.mutateAsync(target.id);
      setConfirmDelete(false);
      notify("success", `Deleted /mcp/${target.slug}`);
    } catch (error) {
      notify("error", "Could not delete endpoint", errorMessage(error, "Unknown error"));
    }
  };

  const handleToggleTool = async (endpointId: string, toolId: string, attach: boolean) => {
    try {
      if (attach) {
        await attachTool.mutateAsync({ endpointId, toolId });
      } else {
        await detachTool.mutateAsync({ endpointId, toolId });
      }
    } catch (error) {
      notify("error", "Could not update endpoint tools", errorMessage(error, "Unknown error"));
    }
  };

  const endpointUrl = activeEndpoint ? `${window.location.origin}/mcp/${activeEndpoint.slug}` : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Endpoints"
        description="Bundle tools into scoped MCP URLs. Each endpoint is what one agent connects to."
        actions={
          isAdmin ? (
            <Button onClick={() => setCreateOpen(true)}>
              <IconPlus size={15} stroke={2} />
              New endpoint
            </Button>
          ) : null
        }
      />

      {queryError ? (
        <Notice>Failed to load endpoints: {errorMessage(queryError, "Unknown error")}</Notice>
      ) : null}

      {!isLoading && !queryError && endpoints.length === 0 ? (
        <EmptyState
          icon={IconApi}
          title="No endpoints yet"
          description="Create an endpoint, attach tools, then point an MCP client at its URL."
          action={
            isAdmin ? (
              <Button onClick={() => setCreateOpen(true)}>
                <IconPlus size={15} stroke={2} />
                New endpoint
              </Button>
            ) : null
          }
        />
      ) : null}

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-lg border border-border bg-card" />
      ) : null}

      {endpoints.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
          <nav aria-label="Endpoints" className="flex flex-col gap-1">
            {endpoints.map((ep) => {
              const isActive = ep.id === selectedId;

              return (
                <Button
                  key={ep.id}
                  variant="ghost"
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => setSelectedId(ep.id)}
                  className={`h-auto flex-col items-start gap-0.5 border px-3 py-2 text-left ${
                    isActive
                      ? "border-border bg-card text-foreground hover:bg-card"
                      : "border-transparent"
                  }`}
                >
                  <span className="flex w-full items-center gap-2">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${ep.enabled ? "bg-success" : "bg-muted-foreground/50"}`}
                    />
                    <span className="truncate text-sm font-medium text-foreground">{ep.name}</span>
                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                      {ep.mode}
                    </span>
                  </span>
                  <span className="pl-3.5 font-mono text-xs text-muted-foreground">
                    /mcp/{ep.slug}
                  </span>
                </Button>
              );
            })}
          </nav>

          {activeEndpoint ? (
            <div className="min-w-0 space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex min-w-0 items-center gap-2">
                    <CardTitle className="truncate">{activeEndpoint.name}</CardTitle>
                    <Badge variant={activeEndpoint.enabled ? "success" : "muted"} dot>
                      {activeEndpoint.enabled ? "live" : "disabled"}
                    </Badge>
                  </div>
                  {isAdmin ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <IconTrash size={14} stroke={1.75} />
                      Delete
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-2 rounded-md border border-border bg-background py-1 pr-1 pl-3">
                    <span className="font-mono text-xs font-medium text-primary">POST</span>
                    <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                      {endpointUrl}
                    </code>
                    <CopyButton value={endpointUrl} />
                  </div>

                  {isAdmin ? (
                    <Form
                      onSubmit={handleUpdate}
                      className="grid items-end gap-4 sm:grid-cols-[1fr_10rem_auto_auto]"
                    >
                      <Field label="Name">
                        <Input
                          required
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                        />
                      </Field>
                      <Field label="Mode">
                        <Select
                          value={editMode}
                          onChange={(event) => {
                            if (isMode(event.target.value)) {
                              setEditMode(event.target.value);
                            }
                          }}
                        >
                          {MODES.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <div className="flex h-8 items-center gap-2">
                        <Switch
                          aria-label="Endpoint enabled"
                          checked={editEnabled}
                          onCheckedChange={setEditEnabled}
                        />
                        <span className="text-xs text-muted-foreground">Enabled</span>
                      </div>
                      <Button
                        type="submit"
                        variant={isDirty ? "primary" : "secondary"}
                        disabled={!isDirty || updateEndpoint.isPending}
                      >
                        Save
                      </Button>
                    </Form>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {MODES.find((option) => option.value === editMode)?.hint}
                  </p>
                </CardContent>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>
                    Attached tools{" "}
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {attachedToolIds.size}/{tools.length}
                    </span>
                  </CardTitle>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {isAdmin ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={togglesBusy || toAttach.length === 0}
                          onClick={() => void handleBulk(true)}
                        >
                          Enable all{bulkScope}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={togglesBusy || toDetach.length === 0}
                          onClick={() => void handleBulk(false)}
                        >
                          Disable all{bulkScope}
                        </Button>
                      </>
                    ) : null}
                    <div className="relative w-44">
                      <IconSearch
                        size={13}
                        stroke={1.75}
                        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
                      />
                      <Input
                        aria-label="Filter tools"
                        value={toolQuery}
                        onChange={(event) => setToolQuery(event.target.value)}
                        placeholder="Filter"
                        className="h-7 pl-7 text-xs"
                      />
                    </div>
                  </div>
                </CardHeader>
                {bindingsError ? (
                  <div className="p-4">
                    <Notice>
                      Failed to load attached tools: {errorMessage(bindingsError, "Unknown error")}
                    </Notice>
                  </div>
                ) : null}
                {isLoadingBindings ? (
                  <p className="p-4 text-xs text-muted-foreground">Loading attached tools...</p>
                ) : null}
                {!isLoadingBindings && tools.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">
                    Connect a source first to discover tools.
                  </p>
                ) : null}
                {!isLoadingBindings
                  ? [...toolGroups.entries()].map(([sourceId, groupTools]) => {
                      const source = sourceById.get(sourceId);
                      const groupName = source?.name ?? "Unknown source";

                      return (
                        <div key={sourceId}>
                          <div className="flex items-center gap-2 border-y border-border bg-muted/40 px-4 py-1.5 first:border-t-0">
                            <span className="-m-2 scale-[0.6]">
                              <SourceMark
                                slug={source?.slug ?? sourceId}
                                name={groupName}
                                iconUrl={source ? sourceIconUrl(source) : null}
                              />
                            </span>
                            <span className="text-xs font-medium text-foreground">{groupName}</span>
                          </div>
                          <ul className="divide-y divide-border">
                            {groupTools.map((tool) => {
                              const attached = attachedToolIds.has(tool.id);

                              return (
                                <li
                                  key={tool.id}
                                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                                >
                                  <div className="min-w-0">
                                    <p
                                      className={`font-mono text-xs ${attached ? "text-foreground" : "text-muted-foreground"}`}
                                    >
                                      {tool.slug}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                      {tool.description}
                                    </p>
                                  </div>
                                  <Switch
                                    aria-label={`${attached ? "Detach" : "Attach"} ${tool.slug}`}
                                    disabled={!isAdmin || togglesBusy}
                                    checked={attached}
                                    onCheckedChange={(checked) =>
                                      void handleToggleTool(activeEndpoint.id, tool.id, checked)
                                    }
                                  />
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })
                  : null}
              </Card>
            </div>
          ) : null}
        </div>
      ) : null}

      <Sheet
        open={createOpen}
        onOpenChange={(next) => {
          setCreateError(null);
          setCreateOpen(next);
        }}
        title="New endpoint"
        description="You can attach tools right after it is created."
      >
        <Form onSubmit={handleCreate} className="space-y-4">
          {createError ? <Notice>{createError}</Notice> : null}
          <Field label="Slug" hint={`URL becomes /mcp/${slug.trim() || "<slug>"}`}>
            <Input
              required
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="support-agent"
              className="font-mono"
            />
          </Field>
          <Field label="Display name">
            <Input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Support agent"
            />
          </Field>
          <Field label="Mode" hint={MODES.find((option) => option.value === mode)?.hint}>
            <Select
              value={mode}
              onChange={(event) => {
                if (isMode(event.target.value)) {
                  setMode(event.target.value);
                }
              }}
            >
              {MODES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createEndpoint.isPending}>
              Create endpoint
            </Button>
          </div>
        </Form>
      </Sheet>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete /mcp/${activeEndpoint?.slug ?? ""}?`}
        description="Agents using this URL will stop working. API keys scoped to it stop authorizing."
        confirmLabel="Delete endpoint"
        pending={deleteEndpoint.isPending}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
