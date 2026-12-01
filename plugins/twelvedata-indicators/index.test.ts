import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createTwelveDataClient } from "./index";

const EXPECTED_TOOL_COUNT = 64;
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

describe("twelvedata-indicators plugin manifest", () => {
  test("has valid structure, core tools, and a matching exported handler for every tool", async () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

    expect(manifest.name).toBe("twelvedata-indicators");
    expect(manifest.entry).toBe("./index.ts");
    expect(manifest.secrets).toEqual(["TWELVEDATA_API_KEY"]);
    expect(manifest.tools).toHaveLength(EXPECTED_TOOL_COUNT);

    const mod = await import("./index");
    const seenNames = new Set<string>();
    const toolNames = manifest.tools.map((tool: { name: string }) => tool.name);

    expect(toolNames).toContain("sma");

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

describe("twelvedata-indicators client", () => {
  test("technical indicators: GET /sma sends interval, time_period, and series_type", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.sma(
      { symbol: "AAPL", interval: "1day", time_period: 20, series_type: "close" },
      { env: TEST_ENV },
    );

    expect(calls[0].url.pathname).toBe("/sma");
    expect(calls[0].url.searchParams.get("interval")).toBe("1day");
    expect(calls[0].url.searchParams.get("time_period")).toBe("20");
    expect(calls[0].url.searchParams.get("series_type")).toBe("close");
  });

  test("momentum, volume and volatility endpoints", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);
    const args = { symbol: "AAPL", interval: "1day" };

    await client.macd({ ...args, fast_period: 12 }, { env: TEST_ENV });
    await client.obv(args, { env: TEST_ENV });
    await client.atr({ ...args, time_period: 14 }, { env: TEST_ENV });

    expect(calls.map((call) => call.url.pathname)).toEqual(["/macd", "/obv", "/atr"]);
    expect(calls[0].url.searchParams.get("fast_period")).toBe("12");
  });
});
