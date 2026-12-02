import { describe, expect, test } from "bun:test";
import {
  buildArguments,
  defaultValues,
  extraArguments,
  fieldsFromSchema,
  valuesFromArguments,
} from "./schema-form";

const schema = {
  type: "object",
  required: ["symbol", "interval"],
  properties: {
    market: { type: "string", minLength: 1 },
    symbol: { type: "string", description: "Ticker" },
    interval: { type: "string", enum: ["1min", "5min"] },
    limit: { type: "integer", minimum: 1, maximum: 100, default: 10 },
    adjusted: { type: "boolean" },
    tags: { type: "array", items: { type: "string" } },
    filter: { type: "object" },
  },
};

describe("fieldsFromSchema", () => {
  test("maps property types to field kinds with required first", () => {
    const fields = fieldsFromSchema(schema);

    expect(fields.map((field) => [field.name, field.kind, field.required])).toEqual([
      ["symbol", "text", true],
      ["interval", "enum", true],
      ["market", "text", false],
      ["limit", "integer", false],
      ["adjusted", "boolean", false],
      ["tags", "list", false],
      ["filter", "json", false],
    ]);
  });

  test("returns no fields for a schema without properties", () => {
    expect(fieldsFromSchema({ type: "object" })).toEqual([]);
  });
});

describe("buildArguments", () => {
  const fields = fieldsFromSchema(schema);

  test("coerces values and omits empty optional fields", () => {
    const values = {
      ...defaultValues(fields, schema),
      symbol: "BTC",
      interval: "5min",
      tags: "a\nb\nc",
      filter: '{"x":1}',
    };

    expect(buildArguments(fields, values)).toEqual({
      args: { symbol: "BTC", interval: "5min", limit: 10, tags: ["a", "b", "c"], filter: { x: 1 } },
      errors: {},
    });
  });

  test("reports per-field errors", () => {
    const values = { ...defaultValues(fields, schema), limit: "500", filter: "{" };

    expect(buildArguments(fields, values).errors).toEqual({
      symbol: "Required.",
      interval: "Required.",
      limit: "Must be at most 100.",
      filter: "Must be valid JSON.",
    });
  });

  test("round-trips through valuesFromArguments", () => {
    const args = { symbol: "ETH", interval: "1min", adjusted: true, tags: ["x"] };
    const values = valuesFromArguments(fields, args);

    expect(buildArguments(fields, values).args).toEqual(args);
  });

  test("keeps commas inside list items when round-tripping", () => {
    const args = { symbol: "X", interval: "1min", tags: ["San Francisco, CA", "Austin"] };

    expect(buildArguments(fields, valuesFromArguments(fields, args)).args).toEqual(args);
  });

  test("sends an explicit false and omits an untouched optional boolean", () => {
    const base = valuesFromArguments(fields, { symbol: "X", interval: "1min" });

    expect(buildArguments(fields, base).args).not.toHaveProperty("adjusted");
    expect(buildArguments(fields, { ...base, adjusted: false }).args.adjusted).toBe(false);
  });

  test("lists keys the schema does not declare", () => {
    expect(extraArguments(fields, { symbol: "X", debug: true })).toEqual({ debug: true });
  });
});

describe("typed enums and boolean defaults", () => {
  const typed = {
    type: "object",
    properties: {
      level: { type: "integer", enum: [1, 2, 3] },
      verbose: { type: "boolean", default: true },
    },
  };
  const fields = fieldsFromSchema(typed);

  test("sends the enum's original value type", () => {
    const values = { ...defaultValues(fields, typed), level: "2" };

    expect(buildArguments(fields, values).args.level).toBe(2);
  });

  test("lets a boolean that defaults to true be turned off", () => {
    const values = { ...defaultValues(fields, typed), verbose: false };

    expect(buildArguments(fields, values).args).toEqual({ verbose: false });
  });
});
