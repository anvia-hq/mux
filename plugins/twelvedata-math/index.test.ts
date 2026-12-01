import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createTwelveDataClient } from "./index";

const EXPECTED_TOOL_COUNT = 38;
const TEST_ENV = { TWELVEDATA_API_KEY: "td-test-key" };

const createCapturingFetch = (body: unknown = { status: "ok" }) => {
  const calls: { url: URL; authorization: string }[] = [];

  const fakeFetch: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: new URL(String(input)),
      authorization: new Headers(init?.headers).get("Authorization") ?? "",
    });

    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  return { fakeFetch, calls };
};

describe("twelvedata-math plugin manifest", () => {
  test("has valid structure, core tools, and a matching exported handler for every tool", async () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

    expect(manifest.name).toBe("twelvedata-math");
    expect(manifest.entry).toBe("./index.ts");
    expect(manifest.secrets).toEqual(["TWELVEDATA_API_KEY"]);
    expect(manifest.tools).toHaveLength(EXPECTED_TOOL_COUNT);

    const mod = await import("./index");
    const seenNames = new Set<string>();
    const toolNames = manifest.tools.map((tool: { name: string }) => tool.name);

    expect(toolNames).toContain("add");

    for (const tool of manifest.tools) {
      expect(seenNames.has(tool.name)).toBe(false);
      seenNames.add(tool.name);
      expect(tool.readOnly).toBe(true);
      expect(tool.idempotent).toBe(true);
      expect(tool.inputSchema?.type).toBe("object");
      expect(typeof mod[tool.handler as keyof typeof mod]).toBe("function");
    }
  });
});

describe("twelvedata-math client", () => {
  test("cycle, statistic and price transform endpoints", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);
    const args = { symbol: "AAPL", interval: "1day" };

    await client.htSine(args, { env: TEST_ENV });
    await client.variance({ ...args, time_period: 9 }, { env: TEST_ENV });
    await client.add({ ...args, series_type_1: "open", series_type_2: "close" }, { env: TEST_ENV });

    expect(calls.map((call) => call.url.pathname)).toEqual(["/ht_sine", "/var", "/add"]);
    expect(calls[2].url.searchParams.get("series_type_1")).toBe("open");
  });

  test("requires an instrument identifier", async () => {
    const { fakeFetch } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await expect(client.htSine({}, { env: TEST_ENV })).rejects.toThrow(
      "At least one of symbol, figi, isin, or cusip is required.",
    );
  });
});
