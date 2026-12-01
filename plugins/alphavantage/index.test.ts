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

describe("alphavantage plugin manifest", () => {
  test("has valid structure, 75 tools, and matching exported handlers", async () => {
    const manifest = readManifest();

    expect(manifest.name).toBe("alphavantage");
    expect(manifest.version).toBe("1.2.0");
    expect(manifest.entry).toBe("./index.ts");
    expect(manifest.secrets).toEqual(["ALPHAVANTAGE_API_KEY"]);
    expect(manifest.tools).toHaveLength(75);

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

  test("client covers its 75 documented Alpha Vantage functions with matching function names", async () => {
    const { client, capturedUrls } = createCapturingClient();
    const handlers = Object.keys(client);

    expect(handlers).toHaveLength(75);

    for (const handler of handlers) {
      capturedUrls.length = 0;
      await client[handler as keyof typeof client]({} as never, ctx);

      expect(capturedUrls[0].searchParams.get("function")).toBe(toFunctionName(handler));
    }
  });
});

describe("alphavantage client", () => {
  test("throws when ALPHAVANTAGE_API_KEY is missing", async () => {
    const client = createAlphaVantageClient();

    await expect(client.globalQuote({ symbol: "IBM" }, { env: {} })).rejects.toThrow(
      "Missing ALPHAVANTAGE_API_KEY secret.",
    );
  });

  test("builds query parameters and returns parsed JSON", async () => {
    const capturedUrls: string[] = [];
    const fakeFetch: typeof fetch = (async (input: RequestInfo | URL) => {
      capturedUrls.push(String(input));

      return new Response(JSON.stringify({ "Global Quote": { "01. symbol": "IBM" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const client = createAlphaVantageClient(fakeFetch);
    const result = await client.timeSeriesIntraday(
      { symbol: "IBM", interval: "5min", adjusted: false, outputsize: "compact" },
      { env: { ALPHAVANTAGE_API_KEY: "test-key" } },
    );

    expect(capturedUrls).toHaveLength(1);
    const parsedUrl = new URL(capturedUrls[0]);
    expect(parsedUrl.searchParams.get("function")).toBe("TIME_SERIES_INTRADAY");
    expect(parsedUrl.searchParams.get("symbol")).toBe("IBM");
    expect(parsedUrl.searchParams.get("interval")).toBe("5min");
    expect(parsedUrl.searchParams.get("adjusted")).toBe("false");
    expect(parsedUrl.searchParams.get("outputsize")).toBe("compact");
    expect(parsedUrl.searchParams.get("apikey")).toBe("test-key");
    expect(result).toEqual({ "Global Quote": { "01. symbol": "IBM" } });
  });

  test("returns raw CSV text when datatype is csv", async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response("timestamp,open,high,low,close,volume\n2026-01-01,1,2,1,2,100", {
        status: 200,
        headers: { "Content-Type": "text/csv" },
      })) as typeof fetch;

    const client = createAlphaVantageClient(fakeFetch);
    const result = await client.timeSeriesDaily(
      { symbol: "IBM", datatype: "csv" },
      { env: { ALPHAVANTAGE_API_KEY: "test-key" } },
    );

    expect(typeof result).toBe("string");
    expect(result).toContain("timestamp,open,high,low,close,volume");
  });

  test("throws on Alpha Vantage API error or rate-limit note", async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response(JSON.stringify({ Note: "API rate limit reached." }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const client = createAlphaVantageClient(fakeFetch);

    await expect(
      client.marketStatus({}, { env: { ALPHAVANTAGE_API_KEY: "test-key" } }),
    ).rejects.toThrow("Alpha Vantage API error: API rate limit reached.");
  });
});

describe("alphavantage extended coverage", () => {
  test("options: sends boolean and contract filters to realtime options", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.realtimeOptions(
      { symbol: "IBM", require_greeks: true, contract: "IBM240119C00150000" },
      ctx,
    );

    expect(capturedUrls[0].searchParams.get("function")).toBe("REALTIME_OPTIONS");
    expect(capturedUrls[0].searchParams.get("require_greeks")).toBe("true");
    expect(capturedUrls[0].searchParams.get("contract")).toBe("IBM240119C00150000");
  });

  test("alpha intelligence: repeats RANGE for analytics and sends numeric news limit", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.analyticsFixedWindow(
      {
        SYMBOLS: "AAPL,MSFT",
        RANGE: ["2023-07-01", "2023-07-31"],
        INTERVAL: "DAILY",
        CALCULATIONS: "MEAN,STDDEV(annualized=True)",
      },
      ctx,
    );
    await client.newsSentiment({ tickers: "IBM", limit: 50, sort: "RELEVANCE" }, ctx);

    expect(capturedUrls[0].searchParams.getAll("RANGE")).toEqual(["2023-07-01", "2023-07-31"]);
    expect(capturedUrls[0].searchParams.get("INTERVAL")).toBe("DAILY");
    expect(capturedUrls[1].searchParams.get("function")).toBe("NEWS_SENTIMENT");
    expect(capturedUrls[1].searchParams.get("limit")).toBe("50");
  });

  test("fundamentals: returns parsed JSON for company overview", async () => {
    const { client } = createCapturingClient(
      JSON.stringify({ Symbol: "IBM", Sector: "TECHNOLOGY" }),
    );

    const result = await client.overview({ symbol: "IBM" }, ctx);

    expect(result).toEqual({ Symbol: "IBM", Sector: "TECHNOLOGY" });
  });

  test("CSV-only calendars: returns CSV text without JSON parsing", async () => {
    const csv =
      "symbol,name,ipoDate,priceRangeLow,priceRangeHigh,currency,exchange\nACME,Acme Inc,2027-01-15,10,12,USD,NYSE";
    const { client, capturedUrls } = createCapturingClient(csv, "text/csv");

    const result = await client.ipoCalendar({}, ctx);

    expect(capturedUrls[0].searchParams.get("function")).toBe("IPO_CALENDAR");
    expect(result).toBe(csv);
  });

  test("CSV-only endpoints surface JSON rate-limit payloads as errors", async () => {
    const { client } = createCapturingClient(
      JSON.stringify({ Information: "Please consider upgrading." }),
    );

    await expect(client.listingStatus({ state: "active" }, ctx)).rejects.toThrow(
      "Alpha Vantage API error: Please consider upgrading.",
    );
  });

  test("forex: builds from and to symbols for daily FX series", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.fxDaily({ from_symbol: "EUR", to_symbol: "USD", outputsize: "full" }, ctx);

    expect(capturedUrls[0].searchParams.get("function")).toBe("FX_DAILY");
    expect(capturedUrls[0].searchParams.get("from_symbol")).toBe("EUR");
    expect(capturedUrls[0].searchParams.get("to_symbol")).toBe("USD");
    expect(capturedUrls[0].searchParams.get("outputsize")).toBe("full");
  });

  test("crypto: sends symbol and market for digital currency series", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.digitalCurrencyWeekly({ symbol: "BTC", market: "EUR" }, ctx);

    expect(capturedUrls[0].searchParams.get("function")).toBe("DIGITAL_CURRENCY_WEEKLY");
    expect(capturedUrls[0].searchParams.get("symbol")).toBe("BTC");
    expect(capturedUrls[0].searchParams.get("market")).toBe("EUR");
  });

  test("commodities and economic indicators: forward interval and maturity enums", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.wti({ interval: "daily" }, ctx);
    await client.treasuryYield({ maturity: "2year", interval: "weekly" }, ctx);

    expect(capturedUrls[0].searchParams.get("function")).toBe("WTI");
    expect(capturedUrls[0].searchParams.get("interval")).toBe("daily");
    expect(capturedUrls[1].searchParams.get("function")).toBe("TREASURY_YIELD");
    expect(capturedUrls[1].searchParams.get("maturity")).toBe("2year");
  });

  test("index data: sends index symbol and interval", async () => {
    const { client, capturedUrls } = createCapturingClient();

    await client.indexData({ symbol: "SPX", interval: "monthly" }, ctx);

    expect(capturedUrls[0].searchParams.get("function")).toBe("INDEX_DATA");
    expect(capturedUrls[0].searchParams.get("symbol")).toBe("SPX");
    expect(capturedUrls[0].searchParams.get("interval")).toBe("monthly");
  });
});
