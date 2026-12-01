import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createAlphaVantageClient } from "./index";

const ctx = { env: { ALPHAVANTAGE_API_KEY: "test-key" } };

const readManifest = () => JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

const toFunctionName = (handler: string) => handler.replace(/([A-Z])/g, "_$1").toUpperCase();

const createCapturingClient = (body: string = "{}", contentType = "application/json") => {
  const capturedUrls: URL[] = [];
  const fakeFetch: typeof fetch = (async (input: RequestInfo | URL) => {
    capturedUrls.push(new URL(String(input)));

    return new Response(body, { status: 200, headers: { "Content-Type": contentType } });
  }) as typeof fetch;

  return { client: createAlphaVantageClient(fakeFetch), capturedUrls };
};

const sampleValueFor = (schema: Record<string, unknown>): unknown => {
  if (Array.isArray(schema.enum)) {
    return schema.enum[0];
  }

  if (schema.type === "array") {
    return ["2024-01-01"];
  }

  if (schema.type === "integer" || schema.type === "number") {
    return typeof schema.minimum === "number" ? schema.minimum : 1;
  }

  if (schema.type === "boolean") {
    return true;
  }

  return "sample";
};

describe("alphavantage-indicators plugin manifest", () => {
  test("has valid structure, 53 tools, and matching exported handlers", async () => {
    const manifest = readManifest();

    expect(manifest.name).toBe("alphavantage-indicators");
    expect(manifest.version).toBe("1.0.0");
    expect(manifest.entry).toBe("./index.ts");
    expect(manifest.secrets).toEqual(["ALPHAVANTAGE_API_KEY"]);
    expect(manifest.tools).toHaveLength(53);

    const mod = await import("./index");
    const seenNames = new Set<string>();

    for (const tool of manifest.tools) {
      expect(seenNames.has(tool.name)).toBe(false);
      seenNames.add(tool.name);
      expect(tool.readOnly).toBe(true);
      expect(tool.idempotent).toBe(true);
      expect(tool.inputSchema?.type).toBe("object");
      expect(typeof mod[tool.handler as keyof typeof mod]).toBe("function");
    }
  });

  test("every manifest tool declares its required params as properties and sends them", async () => {
    const manifest = readManifest();
    const { client, capturedUrls } = createCapturingClient();

    for (const tool of manifest.tools) {
      const schema = tool.inputSchema;
      const required: string[] = schema.required ?? [];
      const properties: Record<string, Record<string, unknown>> = schema.properties;

      for (const name of required) {
        expect(Object.hasOwn(properties, name)).toBe(true);
      }

      const sampleArgs: Record<string, unknown> = {};

      for (const name of required) {
        sampleArgs[name] = sampleValueFor(properties[name]);
      }

      expect(Object.keys(sampleArgs).sort()).toEqual([...required].sort());

      capturedUrls.length = 0;
      await client[tool.handler as keyof typeof client](sampleArgs as never, ctx);

      expect(capturedUrls).toHaveLength(1);

      for (const name of required) {
        expect(capturedUrls[0].searchParams.has(name)).toBe(true);
      }
    }
  });

  test("client covers its 53 documented Alpha Vantage functions with matching function names", async () => {
    const { client, capturedUrls } = createCapturingClient();
    const handlers = Object.keys(client);

    expect(handlers).toHaveLength(53);

    for (const handler of handlers) {
      capturedUrls.length = 0;
      await client[handler as keyof typeof client]({} as never, ctx);

      expect(capturedUrls[0].searchParams.get("function")).toBe(toFunctionName(handler));
    }
  });
});

describe("alphavantage-indicators client", () => {
  test("technical indicators: serializes numeric time_period and series_type", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.sma(
      { symbol: "IBM", interval: "daily", time_period: 200, series_type: "close" },
      ctx,
    );

    expect(capturedUrls[0].searchParams.get("function")).toBe("SMA");
    expect(capturedUrls[0].searchParams.get("time_period")).toBe("200");
    expect(capturedUrls[0].searchParams.get("series_type")).toBe("close");
  });
});
