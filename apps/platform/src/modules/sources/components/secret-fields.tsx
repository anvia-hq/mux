import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Field } from "@mux/ui/field";
import { Input } from "@mux/ui/input";
import { Switch } from "@mux/ui/switch";
import { DEFAULT_SECRET_DRAFT, type SecretDraft } from "../secret-drafts";

interface SecretFieldsProps {
  names: string[];
  sharedNames: ReadonlySet<string>;
  drafts: Record<string, SecretDraft>;
  onChange: (name: string, patch: Partial<SecretDraft>) => void;
}

export function SecretFields({ names, sharedNames, drafts, onChange }: SecretFieldsProps) {
  if (names.length === 0) {
    return (
      <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        This plugin does not need any secrets.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {names.map((name) => {
        const draft = drafts[name] ?? DEFAULT_SECRET_DRAFT;
        const isShared = sharedNames.has(name);

        if (isShared && !draft.override) {
          return (
            <div
              key={name}
              className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <code className="font-mono text-xs text-foreground">{name}</code>
                  <Badge variant="success">Shared</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Using the workspace value. Rotate it once on the Secrets page.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onChange(name, { override: true })}
              >
                Use a different value
              </Button>
            </div>
          );
        }

        return (
          <div key={name} className="space-y-2">
            <Field
              label={name}
              hint={
                isShared
                  ? "Only this source uses this value. Encrypted at rest."
                  : "Encrypted at rest. Never shown again."
              }
            >
              <Input
                type="password"
                required
                autoComplete="off"
                value={draft.value}
                onChange={(event) => onChange(name, { value: event.target.value })}
                placeholder="Paste value"
                className="font-mono text-xs"
              />
            </Field>
            {isShared ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onChange(name, { override: false, value: "" })}
              >
                Use the shared value instead
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Switch
                  checked={draft.saveShared}
                  onCheckedChange={(checked) => onChange(name, { saveShared: checked })}
                  aria-label={`Save ${name} for all plugins`}
                />
                <span className="text-xs text-muted-foreground">
                  Save for all plugins that use {name}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
