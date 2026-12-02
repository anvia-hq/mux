import { Field } from "@mux/ui/field";
import { Input } from "@mux/ui/input";

interface SecretFieldsProps {
  names: string[];
  values: Record<string, string>;
  onChange: (name: string, value: string) => void;
}

export function SecretFields({ names, values, onChange }: SecretFieldsProps) {
  if (names.length === 0) {
    return (
      <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        This plugin does not need any secrets.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {names.map((name) => (
        <Field key={name} label={name} hint="Encrypted at rest. Never shown again.">
          <Input
            type="password"
            required
            autoComplete="off"
            value={values[name] ?? ""}
            onChange={(event) => onChange(name, event.target.value)}
            placeholder="Paste value"
            className="font-mono text-xs"
          />
        </Field>
      ))}
    </div>
  );
}
