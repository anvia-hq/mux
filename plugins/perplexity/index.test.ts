import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createPerplexityClient, summarizeAgentResponse } from "./index";

interface Captured {
  url: string;
  method: string;
  auth: string;
  body: unknown;
}

const capturingFetch = (captured: Captured, status: number, payload: unknown): typeof fetch =>
  (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.url = String(input);
    captured.method = init?.method ?? "";
    captured.auth = new Headers(init?.headers).get("Authorization") ?? "";
    captured.body = typeof init?.body === "string" ? JSON.parse(init.body) : null;

    return new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

const emptyCapture = (): Captured => ({ url: "", method: "", auth: "", body: null });

const AGENT_RESPONSE = {
  id: "resp_1",
  status: "completed",
  model: "perplexity/sonar",
  output: [
    {
      type: "search_results",
      queries: ["mcp"],
      results: [{ id: 1, url: "https://a.example", title: "A", snippet: "s" }],
    },
    {
      type: "message",
      role: "assistant",
      content: [
        {
          type: "output_text",
          text: "MCP is a protocol.",
          annotations: [{ type: "url_citation", url: "https://a.example", title: "A" }],
        },
      ],
    },
  ],
  usage: { total_tokens: 10 },
};

describe("perplexity plugin manifest", () => {
  test("declares 4 tools whose handlers are exported", async () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

    expect(manifest.name).toBe("perplexity");
    expect(manifest.secrets).toEqual(["PERPLEXITY_API_KEY"]);
    expect(manifest.tools).toHaveLength(4);

    const mod = await import("./index");

    for (const tool of manifest.tools) {
      expect(tool.inputSchema?.type).toBe("object");
      expect(typeof mod[tool.handler as keyof typeof mod]).toBe("function");
    }
  });
});

describe("perplexity client", () => {
  test("throws when PERPLEXITY_API_KEY is missing", async () => {
    await expect(
      createPerplexityClient().perplexitySearch({ query: "mcp" }, { env: {} }),
    ).rejects.toThrow("Missing PERPLEXITY_API_KEY secret.");
  });

  test("search posts the arguments to /search with bearer auth", async () => {
    const captured = emptyCapture();
    const client = createPerplexityClient(capturingFetch(captured, 200, { id: "s", results: [] }));

    await client.perplexitySearch(
      { query: "mcp", max_results: 5 },
      { env: { PERPLEXITY_API_KEY: "pplx-key" } },
    );

    expect(captured.url).toBe("https://api.perplexity.ai/search");
    expect(captured.auth).toBe("Bearer pplx-key");
    expect(captured.body).toEqual({ query: "mcp", max_results: 5 });
  });

  test("ask builds an agent request with a web_search tool and summarizes the output", async () => {
    const captured = emptyCapture();
    const client = createPerplexityClient(capturingFetch(captured, 200, AGENT_RESPONSE));

    const result = await client.perplexityAsk(
      { query: "what is mcp", search_recency_filter: "week", max_results: 4 },
      { env: { PERPLEXITY_API_KEY: "pplx-key" } },
    );

    expect(captured.url).toBe("https://api.perplexity.ai/v1/agent");
    expect(captured.body).toEqual({
      input: "what is mcp",
      effort: "fast",
      tools: [{ type: "web_search", filters: { search_recency_filter: "week" }, max_results: 4 }],
      stream: false,
    });
    expect(result.answer).toBe("MCP is a protocol.");
    expect(result.citations).toEqual([{ url: "https://a.example", title: "A" }]);
    expect(result.sources).toHaveLength(1);
  });

  test("research starts a background run and research_get polls it by encoded id", async () => {
    const captured = emptyCapture();
    const client = createPerplexityClient(
      capturingFetch(captured, 200, { id: "resp/2", status: "queued", output: [] }),
    );
    const ctx = { env: { PERPLEXITY_API_KEY: "pplx-key" } };

    const started = await client.perplexityResearch({ query: "deep topic" }, ctx);

    expect(captured.body).toMatchObject({ effort: "high", background: true });
    expect(started).toEqual({ id: "resp/2", status: "queued" });

    await client.perplexityResearchGet({ id: "resp/2" }, ctx);

    expect(captured.method).toBe("GET");
    expect(captured.url).toBe("https://api.perplexity.ai/v1/agent/resp%2F2");
  });

  test("surfaces the nested API error message", async () => {
    const captured = emptyCapture();
    const client = createPerplexityClient(
      capturingFetch(captured, 401, { error: { message: "Invalid API key", code: 401 } }),
    );

    await expect(
      client.perplexitySearch({ query: "q" }, { env: { PERPLEXITY_API_KEY: "bad" } }),
    ).rejects.toThrow("Invalid API key");
  });

  test("summarize tolerates a response without output", () => {
    expect(summarizeAgentResponse({ id: "x", status: "in_progress" })).toMatchObject({
      answer: "",
      citations: [],
      sources: [],
    });
  });
});
