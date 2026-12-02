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
import { Tabs } from "@mux/ui/tabs";
import { notify } from "@mux/ui/toast";
import { IconApi, IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { CopyButton } from "@/modules/shell/components/copy-button";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { useSources } from "@/modules/sources/hooks/use-sources";
import { useTools } from "@/modules/tools/hooks/use-tools";
import { useEndpoints } from "../hooks/use-endpoints";
import { EndpointSidebar } from "./endpoint-sidebar";
import { EndpointTools } from "./endpoint-tools";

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
  const togglesBusy = attachTool.isPending || detachTool.isPending || setToolsAttached.isPending;

  const handleBulk = async (toolIds: string[], attach: boolean) => {
    if (!activeEndpoint || toolIds.length === 0) {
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

  const modeHint = MODES.find((option) => option.value === editMode)?.hint;

  return (
    <div className="flex min-h-[calc(100dvh-3rem)] lg:min-h-dvh">
      <EndpointSidebar
        endpoints={endpoints}
        selectedId={selectedId}
        onSelect={setSelectedId}
        isAdmin={isAdmin}
        isLoading={isLoading}
        onCreate={() => setCreateOpen(true)}
      />

      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="space-y-3 lg:hidden">
            <PageHeader
              title="Endpoints"
              actions={
                isAdmin ? (
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <IconPlus size={14} stroke={2} />
                    New
                  </Button>
                ) : null
              }
            />
            {endpoints.length > 0 ? (
              <Select
                aria-label="Endpoint"
                value={selectedId ?? ""}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.name} · /mcp/{ep.slug}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>

          {queryError ? (
            <Notice>Failed to load endpoints: {errorMessage(queryError, "Unknown error")}</Notice>
          ) : null}

          {isLoading ? (
            <div className="h-64 animate-pulse rounded-lg border border-border bg-card" />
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

          {activeEndpoint ? (
            <>
              <header className="space-y-3 border-b border-border pb-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">
                    {activeEndpoint.name}
                  </h2>
                  <Badge variant={activeEndpoint.enabled ? "success" : "muted"} dot>
                    {activeEndpoint.enabled ? "live" : "disabled"}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    {activeEndpoint.mode}
                  </span>
                  {isAdmin ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto text-destructive hover:text-destructive"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <IconTrash size={14} stroke={1.75} />
                      Delete
                    </Button>
                  ) : null}
                </div>
                <div className="flex max-w-2xl items-center gap-2 rounded-md border border-border bg-card py-1 pr-1 pl-3">
                  <span className="font-mono text-xs font-medium text-muted-foreground">POST</span>
                  <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                    {endpointUrl}
                  </code>
                  <CopyButton value={endpointUrl} />
                </div>
              </header>

              <Card>
                <CardHeader>
                  <CardTitle>Settings</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {isAdmin ? (
                    <Form
                      onSubmit={handleUpdate}
                      className="grid items-end gap-4 sm:grid-cols-[1fr_auto_auto_auto]"
                    >
                      <Field label="Name">
                        <Input
                          required
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                        />
                      </Field>
                      <Field label="Mode">
                        <Tabs<EndpointMode>
                          value={editMode}
                          onValueChange={setEditMode}
                          items={MODES.map((option) => ({
                            value: option.value,
                            label: option.label,
                          }))}
                        />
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
                  <p className="text-xs text-muted-foreground">{modeHint}</p>
                </CardContent>
              </Card>

              <EndpointTools
                isAdmin={isAdmin}
                tools={tools}
                sources={sources}
                attachedToolIds={attachedToolIds}
                isLoading={isLoadingBindings}
                error={bindingsError}
                busy={togglesBusy}
                onToggle={(toolId, attach) =>
                  void handleToggleTool(activeEndpoint.id, toolId, attach)
                }
                onSetAttached={(toolIds, attach) => void handleBulk(toolIds, attach)}
              />
            </>
          ) : null}
        </div>
      </div>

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
