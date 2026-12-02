export type FieldKind = "text" | "number" | "integer" | "boolean" | "enum" | "list" | "json";

export interface FieldSpec {
  name: string;
  kind: FieldKind;
  required: boolean;
  description: string | null;
  options: string[];
  enumValues: unknown[];
  itemKind: "text" | "number" | "integer" | "boolean";
  minimum: number | null;
  maximum: number | null;
  placeholder: string;
}

export type FieldValue = string | boolean;

export const UNSET_BOOLEAN = "";

export type FieldValues = Record<string, FieldValue>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const typeOf = (schema: Record<string, unknown>): string => {
  const { type } = schema;

  if (typeof type === "string") {
    return type;
  }

  if (Array.isArray(type)) {
    const first = type.find((entry) => typeof entry === "string" && entry !== "null");

    return typeof first === "string" ? first : "string";
  }

  if (Array.isArray(schema.enum)) {
    return "string";
  }

  return "unknown";
};

const scalarKind = (type: string): FieldSpec["itemKind"] | null => {
  if (type === "string") {
    return "text";
  }

  if (type === "number" || type === "integer" || type === "boolean") {
    return type;
  }

  return null;
};

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const placeholderFor = (schema: Record<string, unknown>, kind: FieldKind): string => {
  if (Array.isArray(schema.examples) && schema.examples.length > 0) {
    const [example] = schema.examples;

    return typeof example === "string" ? example : JSON.stringify(example);
  }

  if (kind === "list") {
    return "One value per line";
  }

  if (kind === "json") {
    return "{}";
  }

  if (typeof schema.format === "string") {
    return schema.format;
  }

  return "";
};

const specFor = (name: string, schema: unknown, required: boolean): FieldSpec => {
  const node = isRecord(schema) ? schema : {};
  const type = typeOf(node);
  const description = typeof node.description === "string" ? node.description : null;
  const enumValues = Array.isArray(node.enum)
    ? node.enum.filter(
        (entry) =>
          typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean",
      )
    : [];
  const options = enumValues.map((entry) => String(entry));
  let kind: FieldKind = "json";
  let itemKind: FieldSpec["itemKind"] = "text";

  if (options.length > 0) {
    kind = "enum";
  } else if (type === "array" && isRecord(node.items)) {
    const itemScalar = scalarKind(typeOf(node.items));

    if (itemScalar && itemScalar !== "boolean") {
      kind = "list";
      itemKind = itemScalar;
    }
  } else {
    const scalar = scalarKind(type);

    if (scalar) {
      kind = scalar;
    }
  }

  return {
    name,
    kind,
    required,
    description,
    options,
    enumValues,
    itemKind,
    minimum: numberOrNull(node.minimum),
    maximum: numberOrNull(node.maximum),
    placeholder: placeholderFor(node, kind),
  };
};

export const fieldsFromSchema = (schema: Record<string, unknown>): FieldSpec[] => {
  const properties = isRecord(schema.properties) ? schema.properties : {};
  const required = new Set(
    Array.isArray(schema.required)
      ? schema.required.flatMap((entry) => (typeof entry === "string" ? [entry] : []))
      : [],
  );
  const specs = Object.entries(properties).map(([name, node]) =>
    specFor(name, node, required.has(name)),
  );

  return specs.sort((a, b) => Number(b.required) - Number(a.required));
};

const toFieldValue = (spec: FieldSpec, value: unknown): FieldValue => {
  if (value === undefined || value === null) {
    return "";
  }

  if (spec.kind === "boolean") {
    return typeof value === "boolean" ? value : UNSET_BOOLEAN;
  }

  if (spec.kind === "list" && Array.isArray(value)) {
    return value.map((entry) => String(entry)).join("\n");
  }

  if (spec.kind === "json" || typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
};

export const defaultValues = (specs: FieldSpec[], schema: Record<string, unknown>): FieldValues => {
  const properties = isRecord(schema.properties) ? schema.properties : {};
  const values: FieldValues = {};

  for (const spec of specs) {
    const node = properties[spec.name];
    const fallback = isRecord(node) ? node.default : undefined;

    values[spec.name] = toFieldValue(spec, fallback);
  }

  return values;
};

export const valuesFromArguments = (
  specs: FieldSpec[],
  args: Record<string, unknown>,
): FieldValues => {
  const values: FieldValues = {};

  for (const spec of specs) {
    values[spec.name] = toFieldValue(spec, args[spec.name]);
  }

  return values;
};

const parseScalar = (
  raw: string,
  kind: FieldSpec["itemKind"],
): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (kind === "text") {
    return { ok: true, value: raw };
  }

  if (kind === "boolean") {
    return { ok: true, value: raw === "true" };
  }

  const parsed = Number(raw);

  if (!Number.isFinite(parsed)) {
    return { ok: false, error: `'${raw}' is not a number.` };
  }

  if (kind === "integer" && !Number.isInteger(parsed)) {
    return { ok: false, error: `'${raw}' must be a whole number.` };
  }

  return { ok: true, value: parsed };
};

export interface BuildResult {
  args: Record<string, unknown>;
  errors: Record<string, string>;
}

export const buildArguments = (specs: FieldSpec[], values: FieldValues): BuildResult => {
  const args: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const spec of specs) {
    const value = values[spec.name];

    if (spec.kind === "boolean") {
      if (typeof value === "boolean") {
        args[spec.name] = value;
      } else if (spec.required) {
        args[spec.name] = false;
      }

      continue;
    }

    const raw = typeof value === "string" ? value.trim() : "";

    if (raw.length === 0) {
      if (spec.required) {
        errors[spec.name] = "Required.";
      }

      continue;
    }

    if (spec.kind === "json") {
      try {
        args[spec.name] = JSON.parse(raw);
      } catch {
        errors[spec.name] = "Must be valid JSON.";
      }

      continue;
    }

    if (spec.kind === "list") {
      const items: unknown[] = [];

      for (const part of raw.split(/\r?\n/)) {
        const trimmed = part.trim();

        if (trimmed.length === 0) {
          continue;
        }

        const parsed = parseScalar(trimmed, spec.itemKind);

        if (!parsed.ok) {
          errors[spec.name] = parsed.error;
          break;
        }

        items.push(parsed.value);
      }

      args[spec.name] = items;
      continue;
    }

    if (spec.kind === "enum") {
      const index = spec.options.indexOf(raw);

      if (index < 0) {
        errors[spec.name] = "Choose one of the allowed values.";
      } else {
        args[spec.name] = spec.enumValues[index];
      }

      continue;
    }

    const parsed = parseScalar(raw, spec.kind);

    if (!parsed.ok) {
      errors[spec.name] = parsed.error;
      continue;
    }

    if (typeof parsed.value === "number") {
      if (spec.minimum !== null && parsed.value < spec.minimum) {
        errors[spec.name] = `Must be at least ${spec.minimum}.`;
        continue;
      }

      if (spec.maximum !== null && parsed.value > spec.maximum) {
        errors[spec.name] = `Must be at most ${spec.maximum}.`;
        continue;
      }
    }

    args[spec.name] = parsed.value;
  }

  return { args, errors };
};

export const extraArguments = (
  specs: FieldSpec[],
  args: Record<string, unknown>,
): Record<string, unknown> => {
  const known = new Set(specs.map((spec) => spec.name));
  const extras: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(args)) {
    if (!known.has(key)) {
      extras[key] = value;
    }
  }

  return extras;
};
