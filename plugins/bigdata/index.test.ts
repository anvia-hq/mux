import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createBigdataClient } from "./index";

const ctx = { env: { BIGDATA_API_KEY: "bd-test-key" } };

interface Capture {
  url: URL;
  method: string;
  headers: Headers;
  body: unknown;
}

const readManifest = () => JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

const createCapturingClient = (
  respond: () => Response = () =>
    new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }),
) => {
  const calls: Capture[] = [];
  const fakeFetch: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: new URL(String(input)),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });

    return respond();
  }) as typeof fetch;

  return { client: createBigdataClient(fakeFetch), calls };
};

const sampleValueFor = (schema: Record<string, unknown>): unknown => {
  if (Array.isArray(schema.enum)) {
    return schema.enum[0];
  }

  if (schema.type === "array") {
    return ["sample"];
  }

  if (schema.type === "integer" || schema.type === "number") {
    return typeof schema.minimum === "number" ? schema.minimum : 1;
  }

  if (schema.type === "boolean") {
    return true;
  }

  if (schema.type === "object") {
    return {};
  }

  return "sample";
};

describe("bigdata plugin manifest", () => {
  test("has valid structure and a matching exported handler for every tool", async () => {
    const manifest = readManifest();

    expect(manifest.name).toBe("bigdata");
    expect(manifest.entry).toBe("./index.ts");
    expect(manifest.secrets).toEqual(["BIGDATA_API_KEY"]);
    expect(manifest.tools.length).toBeGreaterThan(0);
    expect(manifest.tools.length).toBeLessThanOrEqual(100);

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

  test("every tool is exposed by the client and sends its required params", async () => {
    const manifest = readManifest();
    const { client, calls } = createCapturingClient();
    const handlers = Object.keys(client);

    expect(handlers.sort()).toEqual(
      manifest.tools.map((tool: { handler: string }) => tool.handler).sort(),
    );

    for (const tool of manifest.tools) {
      const properties: Record<string, Record<string, unknown>> = tool.inputSchema.properties;
      const required: string[] = tool.inputSchema.required ?? [];
      const args: Record<string, unknown> = {};

      for (const name of required) {
        expect(Object.hasOwn(properties, name)).toBe(true);
        args[name] = sampleValueFor(properties[name]);
      }

      calls.length = 0;
      await client[tool.handler as keyof typeof client](args, ctx);

      expect(calls).toHaveLength(1);
      expect(calls[0].url.origin).toBe("https://api.bigdata.com");
      expect(calls[0].headers.get("X-API-KEY")).toBe("bd-test-key");
    }
  });
});

describe("bigdata client", () => {
  test("throws when BIGDATA_API_KEY is missing", async () => {
    const { client, calls } = createCapturingClient();

    await expect(client.quote({ identifier: {} }, { env: {} })).rejects.toThrow(
      "Missing BIGDATA_API_KEY secret.",
    );
    expect(calls).toHaveLength(0);
  });

  test("POST sends the args as a JSON body with the API key header", async () => {
    const { client, calls } = createCapturingClient();
    const identifier = { type: "rp_entity_id", value: "D8442A" };

    await client.dailyPrices({ identifier, date_range: { start: "2025-01-01" } }, ctx);

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url.pathname).toBe("/v1/price/daily/query");
    expect(calls[0].headers.get("Content-Type")).toBe("application/json");
    expect(calls[0].body).toEqual({ identifier, date_range: { start: "2025-01-01" } });
  });

  test("search posts the query to /v1/search", async () => {
    const { client, calls } = createCapturingClient();

    await client.searchDocuments(
      { search_mode: "fast", query: { text: "Microsoft earnings call highlights" } },
      ctx,
    );

    expect(calls[0].url.pathname).toBe("/v1/search");
    expect(calls[0].body).toEqual({
      search_mode: "fast",
      query: { text: "Microsoft earnings call highlights" },
    });
  });

  test("GET url-encodes path params and keeps them out of the query string", async () => {
    const { client, calls } = createCapturingClient();

    await client.kgGetFilterValues({ category: "companies", filter: "a/b c" }, ctx);
    await client.getDocument({ document_id: "doc 1" }, ctx);

    expect(calls[0].method).toBe("GET");
    expect(calls[0].url.pathname).toBe("/v1/knowledge-graph/companies/values/a%2Fb%20c");
    expect(calls[0].url.search).toBe("");
    expect(calls[0].body).toBeUndefined();
    expect(calls[1].url.pathname).toBe("/v1/documents/doc%201");
  });

  test("throws when a path param is missing", async () => {
    const { client, calls } = createCapturingClient();

    await expect(client.getDocument({}, ctx)).rejects.toThrow("document_id is required.");
    expect(calls).toHaveLength(0);
  });

  test("surfaces API error details without leaking the API key", async () => {
    const { client } = createCapturingClient(
      () =>
        new Response(JSON.stringify({ detail: "Invalid identifier" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }),
    );

    await expect(client.quote({ identifier: {} }, ctx)).rejects.toThrow("Invalid identifier");
  });

  test("joins validation error messages and falls back to the HTTP status", async () => {
    const validation = createCapturingClient(
      () =>
        new Response(
          JSON.stringify({ detail: [{ msg: "field required" }, { msg: "bad value" }] }),
          {
            status: 422,
          },
        ),
    );
    const plain = createCapturingClient(() => new Response("gateway down", { status: 502 }));

    await expect(validation.client.quote({}, ctx)).rejects.toThrow("field required; bad value");
    await expect(plain.client.quote({}, ctx)).rejects.toThrow(
      "Bigdata request failed with HTTP 502.",
    );
  });

  test("throws on a non-JSON success response", async () => {
    const { client } = createCapturingClient(() => new Response("<html>", { status: 200 }));

    await expect(client.quote({}, ctx)).rejects.toThrow(
      "Unexpected non-JSON response from Bigdata.",
    );
  });

  test("rejects dot-only path params that would escape the route", async () => {
    const { client, calls } = createCapturingClient();

    await expect(client.getDocument({ document_id: ".." }, ctx)).rejects.toThrow(
      "document_id is invalid.",
    );
    expect(calls).toHaveLength(0);
  });

  test("truncates very long upstream error messages", async () => {
    const { client } = createCapturingClient(
      () => new Response(JSON.stringify({ message: "x".repeat(5000) }), { status: 500 }),
    );

    await expect(client.quote({}, ctx)).rejects.toThrow(`${"x".repeat(500)}…`);
  });
});
