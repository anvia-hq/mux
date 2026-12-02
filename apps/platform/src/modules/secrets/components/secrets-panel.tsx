import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card } from "@mux/ui/card";
import { ConfirmDialog } from "@mux/ui/confirm-dialog";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { Sheet } from "@mux/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@mux/ui/table";
import { notify } from "@mux/ui/toast";
import { IconLock, IconPlus } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { formatTimestamp } from "@/lib/format";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { useSecrets } from "../hooks/use-secrets";
import type { SharedSecretItem } from "../types";

const SECRET_NAME_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

type SheetState = { mode: "add" } | { mode: "rotate"; name: string } | null;

export function SecretsPanel() {
  const { secrets, isLoading, error: queryError, setSecret, deleteSecret } = useSecrets(true);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [nameInput, setNameInput] = useState("");
  const [valueInput, setValueInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SharedSecretItem | null>(null);

  const openSheet = (next: SheetState) => {
    setNameInput("");
    setValueInput("");
    setFormError(null);
    setSheet(next);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const name = sheet?.mode === "rotate" ? sheet.name : nameInput.trim();

    if (!SECRET_NAME_PATTERN.test(name)) {
      setFormError("Use UPPER_SNAKE_CASE for the name, for example TWELVEDATA_API_KEY.");

      return;
    }

    try {
      await setSecret.mutateAsync({ name, value: valueInput });
      notify("success", sheet?.mode === "rotate" ? `Rotated ${name}` : `Saved ${name}`);
      setSheet(null);
      setValueInput("");
    } catch (error) {
      setFormError(errorMessage(error, "Failed to save secret."));
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) {
      return;
    }

    const target = pendingDelete;

    try {
      await deleteSecret.mutateAsync(target.name);
      setPendingDelete(null);
      notify("success", `Deleted ${target.name}`);
    } catch (error) {
      notify("error", "Could not delete secret", errorMessage(error, "Unknown error"));
    }
  };

  const deleteUsage = pendingDelete?.usedBy.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Secrets"
        description="Store an API key once; every plugin that declares the name uses it. A source can still override it with its own value."
        actions={
          <Button onClick={() => openSheet({ mode: "add" })}>
            <IconPlus size={15} stroke={2} />
            Add secret
          </Button>
        }
      />

      {queryError ? (
        <Notice>Failed to load secrets: {errorMessage(queryError, "Unknown error")}</Notice>
      ) : null}

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-lg border border-border bg-card" />
      ) : null}

      {!isLoading && !queryError && secrets.length === 0 ? (
        <EmptyState
          icon={IconLock}
          title="No shared secrets"
          description='They are also created when you register a plugin with "Save for all plugins" on.'
        />
      ) : null}

      {!isLoading && secrets.length > 0 ? (
        <Card className="overflow-hidden">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Value</TableHeaderCell>
                <TableHeaderCell>Used by</TableHeaderCell>
                <TableHeaderCell>Updated</TableHeaderCell>
                <TableHeaderCell>
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {secrets.map((secret) => (
                <TableRow key={secret.name}>
                  <TableCell>
                    <code className="font-mono text-xs font-medium text-foreground">
                      {secret.name}
                    </code>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs tracking-widest text-muted-foreground">
                      ••••••••
                    </span>
                  </TableCell>
                  <TableCell>
                    {secret.usedBy.length === 0 ? (
                      <span className="text-xs text-muted-foreground">unused</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {secret.usedBy.map((usage) => (
                          <Badge key={usage.slug} variant="muted">
                            {usage.slug}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatTimestamp(secret.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openSheet({ mode: "rotate", name: secret.name })}
                    >
                      Rotate
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setPendingDelete(secret)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      <Sheet
        open={sheet !== null}
        onOpenChange={(next) => {
          if (!next) {
            setSheet(null);
          }
        }}
        title={sheet?.mode === "rotate" ? `Rotate ${sheet.name}` : "Add secret"}
        description="Encrypted at rest with AES-256-GCM and never shown again. Saving an existing name replaces it."
      >
        <Form onSubmit={handleSave} className="space-y-4">
          {formError ? <Notice>{formError}</Notice> : null}
          {sheet?.mode === "add" ? (
            <Field label="Name" hint="UPPER_SNAKE_CASE, matching the name plugins declare">
              <Input
                required
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value.toUpperCase())}
                placeholder="TWELVEDATA_API_KEY"
                className="font-mono"
              />
            </Field>
          ) : null}
          <Field label={sheet?.mode === "rotate" ? "New value" : "Value"}>
            <Input
              required
              autoFocus={sheet?.mode === "rotate"}
              type="password"
              autoComplete="off"
              value={valueInput}
              onChange={(event) => setValueInput(event.target.value)}
              placeholder="Paste value"
              className="font-mono"
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="secondary" onClick={() => setSheet(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={setSecret.isPending}>
              {setSecret.isPending ? "Saving..." : "Save secret"}
            </Button>
          </div>
        </Form>
      </Sheet>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingDelete(null);
          }
        }}
        title={`Delete ${pendingDelete?.name ?? "secret"}?`}
        description={
          deleteUsage > 0
            ? `${deleteUsage} ${deleteUsage === 1 ? "source uses" : "sources use"} this value and will fail until it is added again.`
            : "No plugin uses this secret right now."
        }
        confirmLabel="Delete secret"
        pending={deleteSecret.isPending}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
