import { Badge, type BadgeVariant } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card } from "@mux/ui/card";
import { ConfirmDialog } from "@mux/ui/confirm-dialog";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { Select } from "@mux/ui/select";
import { Sheet } from "@mux/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@mux/ui/table";
import { notify } from "@mux/ui/toast";
import { IconAlertTriangle, IconKey, IconPlus } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { formatTimestamp } from "@/lib/format";
import { useEndpoints } from "@/modules/endpoints/hooks/use-endpoints";
import { CopyButton } from "@/modules/shell/components/copy-button";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { useApiKeys } from "../hooks/use-api-keys";
import type { ApiKeyItem } from "../types";

const getKeyStatus = (key: ApiKeyItem): { label: string; variant: BadgeVariant } => {
  if (key.revokedAt) {
    return { label: "revoked", variant: "muted" };
  }

  if (key.expiresAt && new Date(key.expiresAt).getTime() <= Date.now()) {
    return { label: "expired", variant: "warning" };
  }

  return { label: "active", variant: "success" };
};

export function ApiKeysPanel({ isAdmin }: { isAdmin: boolean }) {
  const { apiKeys, isLoading, error: queryError, createKey, revokeKey } = useApiKeys();
  const { endpoints } = useEndpoints(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [name, setName] = useState("");
  const [endpointId, setEndpointId] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<ApiKeyItem | null>(null);

  const selectedExists = endpoints.some((ep) => ep.id === endpointId);
  let effectiveEndpointId = "";

  if (selectedExists) {
    effectiveEndpointId = endpointId;
  } else if (!isAdmin) {
    effectiveEndpointId = endpoints[0]?.id ?? "";
  }

  const endpointSlugById = new Map(endpoints.map((ep) => [ep.id, ep.slug]));
  const memberHasNoEndpoints = !isAdmin && endpoints.length === 0;

  let sheetDescription = "Members issue keys scoped to one endpoint.";

  if (revealedKey) {
    sheetDescription = "This is the only time the key is shown.";
  } else if (isAdmin) {
    sheetDescription = "Scope it to one endpoint, or leave it global.";
  }

  const closeSheet = () => {
    setSheetOpen(false);
    setRevealedKey(null);
  };

  const openSheet = () => {
    setRevealedKey(null);
    setFormError(null);
    setSheetOpen(true);
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    try {
      const scopedEndpointId = effectiveEndpointId.length > 0 ? effectiveEndpointId : null;

      if (!isAdmin && scopedEndpointId === null) {
        throw new Error("Members must bind API keys to a specific endpoint.");
      }

      const created = await createKey.mutateAsync({
        name: name.trim(),
        endpointId: scopedEndpointId,
      });

      setName("");
      setRevealedKey(created.rawKey);
    } catch (error) {
      setFormError(errorMessage(error, "Failed to create API key."));
    }
  };

  const handleRevoke = async () => {
    if (!pendingRevoke) {
      return;
    }

    const target = pendingRevoke;

    try {
      await revokeKey.mutateAsync(target.id);
      setPendingRevoke(null);
      notify("success", `Revoked ${target.name}`);
    } catch (error) {
      notify("error", "Could not revoke key", errorMessage(error, "Unknown error"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="API keys"
        description={
          <>
            Bearer tokens agents send to{" "}
            <code className="font-mono text-foreground">/mcp/:slug</code>. Keys are hashed; the raw
            value is shown once.
          </>
        }
        actions={
          <Button onClick={openSheet} disabled={memberHasNoEndpoints}>
            <IconPlus size={15} stroke={2} />
            Issue key
          </Button>
        }
      />

      {queryError ? (
        <Notice>Failed to load API keys: {errorMessage(queryError, "Unknown error")}</Notice>
      ) : null}

      {memberHasNoEndpoints ? (
        <Notice tone="info">
          Members can only issue endpoint-scoped keys, and no endpoint exists yet.
        </Notice>
      ) : null}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-lg border border-border bg-card" />
      ) : null}

      {!isLoading && !queryError && apiKeys.length === 0 ? (
        <EmptyState
          icon={IconKey}
          title="No keys issued"
          description="Issue a key for each agent or machine so you can revoke them one at a time."
        />
      ) : null}

      {!isLoading && apiKeys.length > 0 ? (
        <Card className="overflow-hidden">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Key</TableHeaderCell>
                <TableHeaderCell>Scope</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Last used</TableHeaderCell>
                <TableHeaderCell>
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {apiKeys.map((key) => {
                const status = getKeyStatus(key);

                return (
                  <TableRow key={key.id} className={key.revokedAt ? "opacity-55" : ""}>
                    <TableCell className="font-medium text-foreground">{key.name}</TableCell>
                    <TableCell>
                      <code className="font-mono text-xs text-muted-foreground">
                        {key.keyPrefix}…
                      </code>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs text-muted-foreground">
                        {key.endpointId
                          ? `/mcp/${endpointSlugById.get(key.endpointId) ?? key.endpointId}`
                          : "all endpoints"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={status.variant} dot>
                        {status.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                      {formatTimestamp(key.lastUsedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {key.revokedAt ? null : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setPendingRevoke(key)}
                        >
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      <Sheet
        open={sheetOpen}
        locked={revealedKey !== null}
        onOpenChange={(next) => {
          if (next) {
            setSheetOpen(true);
          } else {
            closeSheet();
          }
        }}
        title={revealedKey ? "Copy your key" : "Issue API key"}
        description={sheetDescription}
      >
        {revealedKey ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning/[0.06] px-3 py-2.5 text-xs text-warning">
              <IconAlertTriangle size={15} stroke={1.75} className="mt-px shrink-0" />
              Store it in your agent's config or a secret manager now. alphax only keeps a hash.
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-card py-1 pr-1 pl-3">
              <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap text-foreground">
                {revealedKey}
              </code>
              <CopyButton value={revealedKey} label="Copy" variant="secondary" />
            </div>
            <div className="flex justify-end border-t border-border pt-4">
              <Button onClick={closeSheet}>I've stored it</Button>
            </div>
          </div>
        ) : (
          <Form onSubmit={handleCreate} className="space-y-4">
            {formError ? <Notice>{formError}</Notice> : null}
            <Field label="Name" hint="Who or what uses it, e.g. Cursor on Ada's laptop">
              <Input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Cursor local agent"
              />
            </Field>
            <Field label="Endpoint scope">
              <Select
                disabled={memberHasNoEndpoints}
                value={effectiveEndpointId}
                onChange={(event) => setEndpointId(event.target.value)}
              >
                {isAdmin ? <option value="">All endpoints (global)</option> : null}
                {endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    /mcp/{ep.slug}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="secondary" onClick={closeSheet}>
                Cancel
              </Button>
              <Button type="submit" disabled={createKey.isPending || memberHasNoEndpoints}>
                {createKey.isPending ? "Issuing..." : "Issue key"}
              </Button>
            </div>
          </Form>
        )}
      </Sheet>

      <ConfirmDialog
        open={pendingRevoke !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingRevoke(null);
          }
        }}
        title={`Revoke ${pendingRevoke?.name ?? "key"}?`}
        description="Agents using this key are rejected immediately. This cannot be undone."
        confirmLabel="Revoke key"
        pending={revokeKey.isPending}
        onConfirm={() => void handleRevoke()}
      />
    </div>
  );
}
