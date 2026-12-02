import { Field } from "@mux/ui/field";
import { Input } from "@mux/ui/input";
import { Select } from "@mux/ui/select";
import { Switch } from "@mux/ui/switch";
import { Textarea } from "@mux/ui/textarea";
import type { FieldSpec, FieldValue, FieldValues } from "../schema-form";

const KIND_LABEL: Record<FieldSpec["kind"], string> = {
  text: "string",
  number: "number",
  integer: "integer",
  boolean: "boolean",
  enum: "enum",
  list: "array",
  json: "object",
};

const labelFor = (spec: FieldSpec): string =>
  `${spec.name}${spec.required ? " *" : ""} · ${KIND_LABEL[spec.kind]}`;

interface SchemaFieldsProps {
  fields: FieldSpec[];
  values: FieldValues;
  errors: Record<string, string>;
  onChange: (name: string, value: FieldValue) => void;
}

export function SchemaFields({ fields, values, errors, onChange }: SchemaFieldsProps) {
  if (fields.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
        This tool takes no arguments.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {fields.map((spec) => {
        const value = values[spec.name];
        const text = typeof value === "string" ? value : "";
        const hint = spec.description ?? undefined;

        if (spec.kind === "boolean") {
          return (
            <div
              key={spec.name}
              className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="font-mono text-xs text-foreground">{labelFor(spec)}</p>
                {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
              </div>
              {value === true || value === false ? null : (
                <span className="ml-auto font-mono text-xs text-muted-foreground">not set</span>
              )}
              <Switch
                aria-label={spec.name}
                checked={value === true}
                onCheckedChange={(checked) => onChange(spec.name, checked)}
              />
            </div>
          );
        }

        return (
          <Field key={spec.name} label={labelFor(spec)} hint={hint} error={errors[spec.name]}>
            {spec.kind === "enum" ? (
              <Select value={text} onChange={(event) => onChange(spec.name, event.target.value)}>
                <option value="">{spec.required ? "Choose a value" : "Not set"}</option>
                {spec.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            ) : null}
            {spec.kind === "text" || spec.kind === "number" || spec.kind === "integer" ? (
              <Input
                type={spec.kind === "text" ? "text" : "number"}
                step={spec.kind === "integer" ? 1 : "any"}
                min={spec.minimum ?? undefined}
                max={spec.maximum ?? undefined}
                value={text}
                aria-invalid={errors[spec.name] ? true : undefined}
                placeholder={spec.placeholder}
                onChange={(event) => onChange(spec.name, event.target.value)}
                className="font-mono"
              />
            ) : null}
            {spec.kind === "list" || spec.kind === "json" ? (
              <Textarea
                rows={spec.kind === "json" ? 4 : 3}
                spellCheck={false}
                value={text}
                aria-invalid={errors[spec.name] ? true : undefined}
                placeholder={spec.placeholder}
                onChange={(event) => onChange(spec.name, event.target.value)}
                className="font-mono text-xs"
              />
            ) : null}
          </Field>
        );
      })}
    </div>
  );
}
