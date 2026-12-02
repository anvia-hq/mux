import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@mux/ui/card";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { IconTrash } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { formatTimestamp } from "@/lib/format";
import { useSecrets } from "../hooks/use-secrets";
import type { SharedSecretItem } from "../types";

const SECRET_NAME_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

const describeUsage = (secret: SharedSecretItem): string => {
  if (secret.usedBy.length === 0) {
    return "Not used by any plugin yet";
  }

  return `Used by ${secret.usedBy.map((usage) => usage.slug).join(", ")}`;
};

export function SecretsPanel() {
  const { secrets, isLoading, error: queryError, setSecret, deleteSecret } = useSecrets(true);
  const [newName, setNewName] = useState("");
  const [newValue, setNewValue] = useState("");
  const [rotating, setRotating] = useState<string | null>(null);
  const [rotateValue, setRotateValue] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setErrorMsg(null);

    try {
      await action();

      return true;
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : fallback);

      return false;
    }
  };

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();

    const name = newName.trim();

    if (!SECRET_NAME_PATTERN.test(name)) {
      setErrorMsg("Use UPPER_SNAKE_CASE for the name, for example TWELVEDATA_API_KEY.");

      return;
    }

    const saved = await run(
      () => setSecret.mutateAsync({ name, value: newValue }),
      "Failed to save secret.",
    );

    if (saved) {
      setNewName("");
      setNewValue("");
    }
  };

  const handleRotate = async (name: string) => {
    const saved = await run(
      () => setSecret.mutateAsync({ name, value: rotateValue }),
      "Failed to rotate secret.",
    );

    if (saved) {
      setRotating(null);
      setRotateValue("");
    }
  };

  const handleDelete = async (name: string) => {
    const deleted = await run(() => deleteSecret.mutateAsync(name), "Failed to delete secret.");

    if (deleted) {
      setConfirmingDelete(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Shared Secrets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Store an API key once and every plugin that declares it uses the same value. A plugin
          source can still carry its own value to override a shared one.
        </p>
      </div>

      {queryError ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          Failed to load secrets:{" "}
          {queryError instanceof Error ? queryError.message : "Unknown error"}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          {errorMsg}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Add Secret</CardTitle>
          <CardDescription>
            Values are encrypted at rest and never shown again. Saving an existing name replaces it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form onSubmit={handleAdd} className="grid gap-4 md:grid-cols-3">
            <Field label="Name">
              <Input
                required
                value={newName}
                onChange={(event) => setNewName(event.target.value.toUpperCase())}
                placeholder="TWELVEDATA_API_KEY"
                className="font-mono text-xs"
              />
            </Field>
            <Field label="Value">
              <Input
                required
                type="password"
                autoComplete="off"
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
                placeholder="Paste value"
                className="font-mono text-xs"
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={setSecret.isPending} className="w-full">
                Save Secret
              </Button>
            </div>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workspace Secrets ({secrets.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? <p className="text-xs text-muted-foreground">Loading secrets...</p> : null}
          {!isLoading && !queryError && secrets.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No shared secrets yet. They are also created when you register a plugin and leave
              "Save for all plugins" on.
            </p>
          ) : null}
          <div className="divide-y divide-border">
            {secrets.map((secret) => (
              <div key={secret.name} className="space-y-3 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-sm text-foreground">{secret.name}</code>
                      <Badge variant="muted">{secret.usedBy.length} sources</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {describeUsage(secret)} · updated {formatTimestamp(secret.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setRotating(rotating === secret.name ? null : secret.name);
                        setRotateValue("");
                        setConfirmingDelete(null);
                      }}
                    >
                      Rotate
                    </Button>
                    {confirmingDelete === secret.name ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={deleteSecret.isPending}
                          onClick={() => void handleDelete(secret.name)}
                        >
                          {secret.usedBy.length > 0
                            ? `Delete, ${secret.usedBy.length} sources will fail`
                            : "Confirm delete"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmingDelete(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setConfirmingDelete(secret.name);
                          setRotating(null);
                        }}
                      >
                        <IconTrash size={14} stroke={1.75} />
                        <span>Delete</span>
                      </Button>
                    )}
                  </div>
                </div>
                {rotating === secret.name ? (
                  <Form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleRotate(secret.name);
                    }}
                    className="flex items-end gap-2"
                  >
                    <div className="flex-1">
                      <Field label="New value">
                        <Input
                          required
                          autoFocus
                          type="password"
                          autoComplete="off"
                          value={rotateValue}
                          onChange={(event) => setRotateValue(event.target.value)}
                          placeholder="Paste new value"
                          className="font-mono text-xs"
                        />
                      </Field>
                    </div>
                    <Button type="submit" disabled={setSecret.isPending}>
                      Save
                    </Button>
                  </Form>
                ) : null}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
