import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createTwelveDataClient } from "./index";

const CORE_TOOLS = ["time_series", "time_series_cross", "quote", "price", "eod", "market_movers"];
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

describe("twelvedata plugin manifest", () => {
  test("has valid structure, core tools, and a matching exported handler for every tool", async () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "manifest.json"), "utf8"));

    expect(manifest.name).toBe("twelvedata");
    expect(manifest.entry).toBe("./index.ts");
    expect(manifest.secrets).toEqual(["TWELVEDATA_API_KEY"]);
    expect(manifest.tools.length).toBeGreaterThanOrEqual(CORE_TOOLS.length);
    expect(manifest.tools).toHaveLength(82);

    const mod = await import("./index");
    const seenNames = new Set<string>();
    const toolNames = manifest.tools.map((tool: { name: string }) => tool.name);

    for (const coreTool of CORE_TOOLS) {
      expect(toolNames).toContain(coreTool);
    }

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

describe("twelvedata client", () => {
  test("throws when TWELVEDATA_API_KEY is missing", async () => {
    const client = createTwelveDataClient();

    await expect(client.latestPrice({ symbol: "AAPL" }, { env: {} })).rejects.toThrow(
      "Missing TWELVEDATA_API_KEY secret.",
    );
  });

  test("throws when no instrument identifier is provided", async () => {
    const client = createTwelveDataClient();

    await expect(client.quote({}, { env: TEST_ENV })).rejects.toThrow(
      "At least one of symbol, figi, isin, or cusip is required.",
    );
  });

  test("sends GET /time_series with apikey Authorization header and query params", async () => {
    let capturedUrl = "";
    let capturedAuth = "";

    const fakeFetch: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get("Authorization") ?? "";

      return new Response(JSON.stringify({ status: "ok", values: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const client = createTwelveDataClient(fakeFetch);
    const result = await client.timeSeries(
      { symbol: "AAPL", interval: "1day", outputsize: 30, prepost: true },
      { env: TEST_ENV },
    );

    const parsed = new URL(capturedUrl);
    expect(parsed.pathname).toBe("/time_series");
    expect(parsed.searchParams.get("symbol")).toBe("AAPL");
    expect(parsed.searchParams.get("interval")).toBe("1day");
    expect(parsed.searchParams.get("outputsize")).toBe("30");
    expect(parsed.searchParams.get("prepost")).toBe("true");
    expect(capturedAuth).toBe("apikey td-test-key");
    expect(result).toEqual({ status: "ok", values: [] });
  });

  test("sends GET /market_movers/{market} without market in query params", async () => {
    let capturedUrl = "";

    const fakeFetch: typeof fetch = (async (input: RequestInfo | URL) => {
      capturedUrl = String(input);

      return new Response(JSON.stringify({ status: "ok", values: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const client = createTwelveDataClient(fakeFetch);
    await client.marketMovers(
      { market: "stocks", direction: "gainers", outputsize: 10 },
      { env: TEST_ENV },
    );

    const parsed = new URL(capturedUrl);
    expect(parsed.pathname).toBe("/market_movers/stocks");
    expect(parsed.searchParams.get("market")).toBeNull();
    expect(parsed.searchParams.get("direction")).toBe("gainers");
    expect(parsed.searchParams.get("outputsize")).toBe("10");
  });

  test("returns raw CSV text when format is CSV", async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response("datetime;open;high;low;close;volume\n2026-01-01;1;2;1;2;100", {
        status: 200,
        headers: { "Content-Type": "text/csv" },
      })) as typeof fetch;

    const client = createTwelveDataClient(fakeFetch);
    const result = await client.timeSeriesCross(
      { base: "BTC", quote: "EUR", interval: "1h", format: "CSV" },
      { env: TEST_ENV },
    );

    expect(typeof result).toBe("string");
    expect(result).toContain("datetime;open;high;low;close;volume");
  });

  test("throws when Twelve Data returns status=error", async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response(JSON.stringify({ code: 401, message: "Invalid API key.", status: "error" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const client = createTwelveDataClient(fakeFetch);

    await expect(
      client.endOfDayPrice({ symbol: "AAPL" }, { env: { TWELVEDATA_API_KEY: "bad" } }),
    ).rejects.toThrow("Invalid API key.");
  });

  test("reference data: GET /stocks passes filters and handles lowercase csv format", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.stocks(
      { exchange: "NASDAQ", type: "Common Stock", outputsize: 5 },
      { env: TEST_ENV },
    );

    expect(calls[0].url.pathname).toBe("/stocks");
    expect(calls[0].url.searchParams.get("exchange")).toBe("NASDAQ");
    expect(calls[0].url.searchParams.get("type")).toBe("Common Stock");
    expect(calls[0].authorization).toBe("apikey td-test-key");

    const fakeCsvFetch: typeof fetch = (async () =>
      new Response("symbol;name\nAAPL;Apple", {
        status: 200,
        headers: { "Content-Type": "text/csv" },
      })) as typeof fetch;
    const csvClient = createTwelveDataClient(fakeCsvFetch);
    const csv = await csvClient.stocks({ format: "csv" }, { env: TEST_ENV });

    expect(csv).toBe("symbol;name\nAAPL;Apple");
  });

  test("discovery: GET /symbol_search requires symbol and /earliest_timestamp requires an identifier", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.symbolSearch({ symbol: "apple", outputsize: 3 }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/symbol_search");
    expect(calls[0].url.searchParams.get("symbol")).toBe("apple");

    await expect(client.earliestTimestamp({ interval: "1day" }, { env: TEST_ENV })).rejects.toThrow(
      "At least one of symbol, figi, isin, or cusip is required.",
    );
  });

  test("markets: GET /exchanges and /market_state send filters and accept array payloads", async () => {
    const { fakeFetch, calls } = createCapturingFetch([{ code: "XNAS" }]);
    const client = createTwelveDataClient(fakeFetch);

    const exchanges = await client.exchanges(
      { code: "XNAS", type: "Common Stock" },
      { env: TEST_ENV },
    );
    expect(exchanges).toEqual([{ code: "XNAS" }]);
    expect(calls[0].url.pathname).toBe("/exchanges");
    expect(calls[0].url.searchParams.get("code")).toBe("XNAS");

    await client.marketState({ code: "XNYS" }, { env: TEST_ENV });
    expect(calls[1].url.pathname).toBe("/market_state");
    expect(calls[1].url.searchParams.get("code")).toBe("XNYS");
  });

  test("currencies: GET /exchange_rate and /currency_conversion send symbol and amount", async () => {
    const { fakeFetch, calls } = createCapturingFetch({ rate: 0.92 });
    const client = createTwelveDataClient(fakeFetch);

    await client.exchangeRate({ symbol: "USD/EUR" }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/exchange_rate");
    expect(calls[0].url.searchParams.get("symbol")).toBe("USD/EUR");

    await client.currencyConversion({ symbol: "USD/EUR", amount: 100 }, { env: TEST_ENV });
    expect(calls[1].url.pathname).toBe("/currency_conversion");
    expect(calls[1].url.searchParams.get("amount")).toBe("100");
  });

  test("fundamentals: GET /income_statement sends identifier and period, and /last_change encodes its path", async () => {
    const { fakeFetch, calls } = createCapturingFetch({ symbol: "AAPL" });
    const client = createTwelveDataClient(fakeFetch);

    await client.incomeStatement({ symbol: "AAPL", period: "quarterly" }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/income_statement");
    expect(calls[0].url.searchParams.get("period")).toBe("quarterly");

    await client.lastChange({ endpoint: "profile" }, { env: TEST_ENV });
    expect(calls[1].url.pathname).toBe("/last_change/profile");
    expect(calls[1].url.searchParams.get("endpoint")).toBeNull();
  });

  test("analysis: GET /price_target uses the instrument identifier and requires one", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.priceTarget({ isin: "US0378331005" }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/price_target");
    expect(calls[0].url.searchParams.get("isin")).toBe("US0378331005");

    await expect(client.recommendations({}, { env: TEST_ENV })).rejects.toThrow(
      "At least one of symbol, figi, isin, or cusip is required.",
    );
  });

  test("ETFs: GET /etfs/world/composition uses the nested path and identifier params", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.etfsWorldComposition({ symbol: "SPY", dp: 2 }, { env: TEST_ENV });

    expect(calls[0].url.pathname).toBe("/etfs/world/composition");
    expect(calls[0].url.searchParams.get("symbol")).toBe("SPY");
    expect(calls[0].url.searchParams.get("dp")).toBe("2");
  });

  test("mutual funds and money market funds: GET nested fund paths", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.mutualFundsWorldRisk({ symbol: "VFIAX" }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/mutual_funds/world/risk");

    await client.moneyMarketFundsWorld({ symbol: "VMFXX" }, { env: TEST_ENV });
    expect(calls[1].url.pathname).toBe("/money_market_funds/world");
  });

  test("regulatory and supporting metadata: GET /insider_transactions and /countries", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.insiderTransactions({ symbol: "AAPL" }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/insider_transactions");

    await client.countries({}, { env: TEST_ENV });
    expect(calls[1].url.pathname).toBe("/countries");
  });

  test("path parameters are URL-encoded and required", async () => {
    const { fakeFetch, calls } = createCapturingFetch();
    const client = createTwelveDataClient(fakeFetch);

    await client.sanctions({ source: "ofac/../x y" }, { env: TEST_ENV });
    expect(calls[0].url.pathname).toBe("/sanctions/ofac%2F..%2Fx%20y");

    await expect(client.sanctions({}, { env: TEST_ENV })).rejects.toThrow("source is required.");
  });

  test("throws the HTTP error message for non-OK responses with a JSON body", async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response(JSON.stringify({ code: 404, message: "Not found.", status: "error" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const client = createTwelveDataClient(fakeFetch);

    await expect(client.logo({ symbol: "NOPE" }, { env: TEST_ENV })).rejects.toThrow("Not found.");
  });
});
