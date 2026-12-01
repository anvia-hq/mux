const ALPHAVANTAGE_BASE_URL = "https://www.alphavantage.co/query";
const REQUEST_TIMEOUT_MS = 12_000;

export interface PluginContext {
  env: Readonly<Record<string, string>>;
}

type QueryParamValue = string | number | boolean | string[] | undefined;
type QueryParams = Record<string, QueryParamValue>;
type ToolArgs = Record<string, QueryParamValue>;
type FetchFn = typeof fetch;

const CSV_ONLY_FUNCTIONS = new Set(["LISTING_STATUS", "EARNINGS_CALENDAR", "IPO_CALENDAR"]);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const extractApiError = (payload: Record<string, unknown>): string | undefined => {
  if (typeof payload["Error Message"] === "string" && payload["Error Message"].length > 0) {
    return payload["Error Message"];
  }

  const keys = Object.keys(payload);

  if (keys.length === 1 && typeof payload.Information === "string") {
    return payload.Information;
  }

  if (keys.length === 1 && typeof payload.Note === "string") {
    return payload.Note;
  }

  return undefined;
};

const readCsvBody = async (response: Response): Promise<string> => {
  const body = await response.text();

  if (!body.trimStart().startsWith("{")) {
    return body;
  }

  let payload: unknown;

  try {
    payload = JSON.parse(body);
  } catch {
    return body;
  }

  const apiError = isPlainObject(payload) ? extractApiError(payload) : undefined;

  if (apiError) {
    throw new Error(`Alpha Vantage API error: ${apiError}`);
  }

  return body;
};

export const createAlphaVantageClient = (fetchFn: FetchFn = fetch) => {
  const callApi = async (
    fn: string,
    params: QueryParams,
    ctx: PluginContext,
  ): Promise<Record<string, unknown> | string> => {
    const apiKey = ctx.env.ALPHAVANTAGE_API_KEY?.trim();

    if (!apiKey) {
      throw new Error("Missing ALPHAVANTAGE_API_KEY secret.");
    }

    const url = new URL(ALPHAVANTAGE_BASE_URL);
    url.searchParams.set("function", fn);
    url.searchParams.set("apikey", apiKey);

    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) {
        continue;
      }

      if (Array.isArray(value)) {
        for (const item of value) {
          url.searchParams.append(key, item);
        }

        continue;
      }

      if (typeof value === "boolean") {
        url.searchParams.set(key, value ? "true" : "false");
        continue;
      }

      if (typeof value === "number") {
        url.searchParams.set(key, String(value));
        continue;
      }

      if (value.length > 0) {
        url.searchParams.set(key, value);
      }
    }

    const response = await fetchFn(url.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json, text/csv;q=0.9",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Alpha Vantage request failed with HTTP ${response.status}.`);
    }

    if (CSV_ONLY_FUNCTIONS.has(fn)) {
      return readCsvBody(response);
    }

    if (params.datatype === "csv") {
      return response.text();
    }

    const payload: unknown = await response.json();

    if (!isPlainObject(payload)) {
      throw new Error("Unexpected non-object JSON response from Alpha Vantage.");
    }

    const apiError = extractApiError(payload);

    if (apiError) {
      throw new Error(`Alpha Vantage API error: ${apiError}`);
    }

    return payload;
  };

  const endpoint =
    (fn: string) =>
    (args: ToolArgs, ctx: PluginContext): Promise<Record<string, unknown> | string> =>
      callApi(fn, args, ctx);

  return {
    timeSeriesIntraday: (
      args: {
        symbol: string;
        interval: "1min" | "5min" | "15min" | "30min" | "60min";
        adjusted?: boolean;
        extended_hours?: boolean;
        month?: string;
        outputsize?: "compact" | "full";
        datatype?: "json" | "csv";
        entitlement?: "realtime" | "delayed";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_INTRADAY", args, ctx),

    timeSeriesDaily: (
      args: {
        symbol: string;
        outputsize?: "compact" | "full";
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_DAILY", args, ctx),

    timeSeriesDailyAdjusted: (
      args: {
        symbol: string;
        outputsize?: "compact" | "full";
        datatype?: "json" | "csv";
        entitlement?: "realtime" | "delayed";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_DAILY_ADJUSTED", args, ctx),

    timeSeriesWeekly: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_WEEKLY", args, ctx),

    timeSeriesWeeklyAdjusted: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_WEEKLY_ADJUSTED", args, ctx),

    timeSeriesMonthly: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_MONTHLY", args, ctx),

    timeSeriesMonthlyAdjusted: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("TIME_SERIES_MONTHLY_ADJUSTED", args, ctx),

    globalQuote: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
        entitlement?: "realtime" | "delayed";
      },
      ctx: PluginContext,
    ) => callApi("GLOBAL_QUOTE", args, ctx),

    realtimeBulkQuotes: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("REALTIME_BULK_QUOTES", args, ctx),

    realtimeBulkBidAskPrices: (
      args: {
        symbol: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("REALTIME_BULK_BID_ASK_PRICES", args, ctx),

    symbolSearch: (
      args: {
        keywords: string;
        datatype?: "json" | "csv";
      },
      ctx: PluginContext,
    ) => callApi("SYMBOL_SEARCH", args, ctx),

    marketStatus: (_args: Record<string, never>, ctx: PluginContext) =>
      callApi("MARKET_STATUS", {}, ctx),
    realtimeOptions: endpoint("REALTIME_OPTIONS"),
    historicalOptions: endpoint("HISTORICAL_OPTIONS"),
    realtimePutCallRatio: endpoint("REALTIME_PUT_CALL_RATIO"),
    realtimeVolumeOpenInterestRatio: endpoint("REALTIME_VOLUME_OPEN_INTEREST_RATIO"),
    historicalPutCallRatio: endpoint("HISTORICAL_PUT_CALL_RATIO"),
    historicalVolumeOpenInterestRatio: endpoint("HISTORICAL_VOLUME_OPEN_INTEREST_RATIO"),
    newsSentiment: endpoint("NEWS_SENTIMENT"),
    earningsCallTranscript: endpoint("EARNINGS_CALL_TRANSCRIPT"),
    topGainersLosers: endpoint("TOP_GAINERS_LOSERS"),
    insiderTransactions: endpoint("INSIDER_TRANSACTIONS"),
    congressTrades: endpoint("CONGRESS_TRADES"),
    politicianMetadata: endpoint("POLITICIAN_METADATA"),
    institutionalHoldings: endpoint("INSTITUTIONAL_HOLDINGS"),
    analyticsFixedWindow: endpoint("ANALYTICS_FIXED_WINDOW"),
    analyticsSlidingWindow: endpoint("ANALYTICS_SLIDING_WINDOW"),
    overview: endpoint("OVERVIEW"),
    companyLogo: endpoint("COMPANY_LOGO"),
    etfProfile: endpoint("ETF_PROFILE"),
    dividends: endpoint("DIVIDENDS"),
    splits: endpoint("SPLITS"),
    incomeStatement: endpoint("INCOME_STATEMENT"),
    balanceSheet: endpoint("BALANCE_SHEET"),
    cashFlow: endpoint("CASH_FLOW"),
    sharesOutstanding: endpoint("SHARES_OUTSTANDING"),
    earnings: endpoint("EARNINGS"),
    earningsEstimates: endpoint("EARNINGS_ESTIMATES"),
    listingStatus: endpoint("LISTING_STATUS"),
    earningsCalendar: endpoint("EARNINGS_CALENDAR"),
    ipoCalendar: endpoint("IPO_CALENDAR"),
    currencyExchangeRate: endpoint("CURRENCY_EXCHANGE_RATE"),
    fxIntraday: endpoint("FX_INTRADAY"),
    fxDaily: endpoint("FX_DAILY"),
    fxWeekly: endpoint("FX_WEEKLY"),
    fxMonthly: endpoint("FX_MONTHLY"),
    cryptoIntraday: endpoint("CRYPTO_INTRADAY"),
    digitalCurrencyDaily: endpoint("DIGITAL_CURRENCY_DAILY"),
    digitalCurrencyWeekly: endpoint("DIGITAL_CURRENCY_WEEKLY"),
    digitalCurrencyMonthly: endpoint("DIGITAL_CURRENCY_MONTHLY"),
    goldSilverSpot: endpoint("GOLD_SILVER_SPOT"),
    goldSilverHistory: endpoint("GOLD_SILVER_HISTORY"),
    wti: endpoint("WTI"),
    brent: endpoint("BRENT"),
    naturalGas: endpoint("NATURAL_GAS"),
    copper: endpoint("COPPER"),
    aluminum: endpoint("ALUMINUM"),
    wheat: endpoint("WHEAT"),
    corn: endpoint("CORN"),
    cotton: endpoint("COTTON"),
    sugar: endpoint("SUGAR"),
    coffee: endpoint("COFFEE"),
    allCommodities: endpoint("ALL_COMMODITIES"),
    realGdp: endpoint("REAL_GDP"),
    realGdpPerCapita: endpoint("REAL_GDP_PER_CAPITA"),
    treasuryYield: endpoint("TREASURY_YIELD"),
    federalFundsRate: endpoint("FEDERAL_FUNDS_RATE"),
    cpi: endpoint("CPI"),
    inflation: endpoint("INFLATION"),
    retailSales: endpoint("RETAIL_SALES"),
    durables: endpoint("DURABLES"),
    unemployment: endpoint("UNEMPLOYMENT"),
    nonfarmPayroll: endpoint("NONFARM_PAYROLL"),
    indexData: endpoint("INDEX_DATA"),
    indexCatalog: endpoint("INDEX_CATALOG"),
  };
};

const defaultClient = createAlphaVantageClient();

export const timeSeriesIntraday = defaultClient.timeSeriesIntraday;
export const timeSeriesDaily = defaultClient.timeSeriesDaily;
export const timeSeriesDailyAdjusted = defaultClient.timeSeriesDailyAdjusted;
export const timeSeriesWeekly = defaultClient.timeSeriesWeekly;
export const timeSeriesWeeklyAdjusted = defaultClient.timeSeriesWeeklyAdjusted;
export const timeSeriesMonthly = defaultClient.timeSeriesMonthly;
export const timeSeriesMonthlyAdjusted = defaultClient.timeSeriesMonthlyAdjusted;
export const globalQuote = defaultClient.globalQuote;
export const realtimeBulkQuotes = defaultClient.realtimeBulkQuotes;
export const realtimeBulkBidAskPrices = defaultClient.realtimeBulkBidAskPrices;
export const symbolSearch = defaultClient.symbolSearch;
export const marketStatus = defaultClient.marketStatus;
export const realtimeOptions = defaultClient.realtimeOptions;
export const historicalOptions = defaultClient.historicalOptions;
export const realtimePutCallRatio = defaultClient.realtimePutCallRatio;
export const realtimeVolumeOpenInterestRatio = defaultClient.realtimeVolumeOpenInterestRatio;
export const historicalPutCallRatio = defaultClient.historicalPutCallRatio;
export const historicalVolumeOpenInterestRatio = defaultClient.historicalVolumeOpenInterestRatio;
export const newsSentiment = defaultClient.newsSentiment;
export const earningsCallTranscript = defaultClient.earningsCallTranscript;
export const topGainersLosers = defaultClient.topGainersLosers;
export const insiderTransactions = defaultClient.insiderTransactions;
export const congressTrades = defaultClient.congressTrades;
export const politicianMetadata = defaultClient.politicianMetadata;
export const institutionalHoldings = defaultClient.institutionalHoldings;
export const analyticsFixedWindow = defaultClient.analyticsFixedWindow;
export const analyticsSlidingWindow = defaultClient.analyticsSlidingWindow;
export const overview = defaultClient.overview;
export const companyLogo = defaultClient.companyLogo;
export const etfProfile = defaultClient.etfProfile;
export const dividends = defaultClient.dividends;
export const splits = defaultClient.splits;
export const incomeStatement = defaultClient.incomeStatement;
export const balanceSheet = defaultClient.balanceSheet;
export const cashFlow = defaultClient.cashFlow;
export const sharesOutstanding = defaultClient.sharesOutstanding;
export const earnings = defaultClient.earnings;
export const earningsEstimates = defaultClient.earningsEstimates;
export const listingStatus = defaultClient.listingStatus;
export const earningsCalendar = defaultClient.earningsCalendar;
export const ipoCalendar = defaultClient.ipoCalendar;
export const currencyExchangeRate = defaultClient.currencyExchangeRate;
export const fxIntraday = defaultClient.fxIntraday;
export const fxDaily = defaultClient.fxDaily;
export const fxWeekly = defaultClient.fxWeekly;
export const fxMonthly = defaultClient.fxMonthly;
export const cryptoIntraday = defaultClient.cryptoIntraday;
export const digitalCurrencyDaily = defaultClient.digitalCurrencyDaily;
export const digitalCurrencyWeekly = defaultClient.digitalCurrencyWeekly;
export const digitalCurrencyMonthly = defaultClient.digitalCurrencyMonthly;
export const goldSilverSpot = defaultClient.goldSilverSpot;
export const goldSilverHistory = defaultClient.goldSilverHistory;
export const wti = defaultClient.wti;
export const brent = defaultClient.brent;
export const naturalGas = defaultClient.naturalGas;
export const copper = defaultClient.copper;
export const aluminum = defaultClient.aluminum;
export const wheat = defaultClient.wheat;
export const corn = defaultClient.corn;
export const cotton = defaultClient.cotton;
export const sugar = defaultClient.sugar;
export const coffee = defaultClient.coffee;
export const allCommodities = defaultClient.allCommodities;
export const realGdp = defaultClient.realGdp;
export const realGdpPerCapita = defaultClient.realGdpPerCapita;
export const treasuryYield = defaultClient.treasuryYield;
export const federalFundsRate = defaultClient.federalFundsRate;
export const cpi = defaultClient.cpi;
export const inflation = defaultClient.inflation;
export const retailSales = defaultClient.retailSales;
export const durables = defaultClient.durables;
export const unemployment = defaultClient.unemployment;
export const nonfarmPayroll = defaultClient.nonfarmPayroll;
export const indexData = defaultClient.indexData;
export const indexCatalog = defaultClient.indexCatalog;
