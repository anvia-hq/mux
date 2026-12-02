import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createExaClient } from "./index";

interface Captured {
  url: string;
  apiKey: string;
  body: unknown;
}

const capturingFetch = (captured: Captured, status: number, payload: unknown): typeof fetch =>
  (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.url = String(input);
    captured.apiKey = new Headers(init?.headers).get("x-api-key") ?? "";
    captured.body = typeof init?.body === "string" ? JSON.parse(init.body) : null;

    return new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

describe("exa plugin manifest", () => {
  test("declares 3 tools whose handlers are exported", async () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

    expect(manifest.name).toBe("exa");
    expect(manifest.secrets).toEqual(["EXA_API_KEY"]);
    expect(manifest.tools).toHaveLength(3);

    const mod = await import("./index");

    for (const tool of manifest.tools) {
      expect(tool.inputSchema?.type).toBe("object");
      expect(typeof mod[tool.handler as keyof typeof mod]).toBe("function");
    }
  });
});

describe("exa client", () => {
  test("throws when EXA_API_KEY is missing", async () => {
    await expect(createExaClient().exaSearch({ query: "mcp" }, { env: {} })).rejects.toThrow(
      "Missing EXA_API_KEY secret.",
    );
  });

  test("search posts to /search with x-api-key and forces stream off", async () => {
    const captured: Captured = { url: "", apiKey: "", body: null };
    const client = createExaClient(capturingFetch(captured, 200, { results: [] }));

    const result = await client.exaSearch(
      { query: "mcp gateways", numResults: 3, contents: { text: true } },
      { env: { EXA_API_KEY: "exa-key" } },
    );

    expect(captured.url).toBe("https://api.exa.ai/search");
    expect(captured.apiKey).toBe("exa-key");
    expect(captured.body).toEqual({
      query: "mcp gateways",
      numResults: 3,
      contents: { text: true },
      stream: false,
    });
    expect(result).toEqual({ results: [] });
  });

  test("contents posts urls to /contents unchanged", async () => {
    const captured: Captured = { url: "", apiKey: "", body: null };
    const client = createExaClient(capturingFetch(captured, 200, { results: [] }));

    await client.exaContents(
      { urls: ["https://example.com"], text: true },
      { env: { EXA_API_KEY: "exa-key" } },
    );

    expect(captured.url).toBe("https://api.exa.ai/contents");
    expect(captured.body).toEqual({ urls: ["https://example.com"], text: true });
  });

  test("surfaces the API error message on failure", async () => {
    const captured: Captured = { url: "", apiKey: "", body: null };
    const client = createExaClient(capturingFetch(captured, 401, { error: "Invalid API key" }));

    await expect(client.exaAnswer({ query: "q" }, { env: { EXA_API_KEY: "bad" } })).rejects.toThrow(
      "Invalid API key",
    );
  });
});
