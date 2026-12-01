const TWELVEDATA_BASE_URL = "https://api.twelvedata.com";
const REQUEST_TIMEOUT_MS = 12_000;

export interface PluginContext {
  env: Readonly<Record<string, string>>;
}

type QueryParamValue = string | number | boolean | undefined;
type QueryParams = Record<string, QueryParamValue>;
type FetchFn = typeof fetch;

interface InstrumentIdentifierArgs {
  symbol?: string;
  figi?: string;
  isin?: string;
  cusip?: string;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isCsvFormat = (value: QueryParamValue): boolean =>
  typeof value === "string" && value.toUpperCase() === "CSV";

const requireInstrumentIdentifier = (args: InstrumentIdentifierArgs): void => {
  if (!args.symbol && !args.figi && !args.isin && !args.cusip) {
    throw new Error("At least one of symbol, figi, isin, or cusip is required.");
  }
};

const extractErrorMessage = (payload: unknown, status: number): string => {
  if (isPlainObject(payload) && typeof payload.message === "string" && payload.message.length > 0) {
    return payload.message;
  }

  return `Twelve Data request failed with HTTP ${status}.`;
};

export const createTwelveDataClient = (fetchFn: FetchFn = fetch) => {
  const getApiKey = (ctx: PluginContext): string => {
    const apiKey = ctx.env.TWELVEDATA_API_KEY?.trim();

    if (!apiKey) {
      throw new Error("Missing TWELVEDATA_API_KEY secret.");
    }

    return apiKey;
  };

  const requestGet = async (
    path: string,
    params: QueryParams,
    ctx: PluginContext,
  ): Promise<unknown> => {
    const apiKey = getApiKey(ctx);
    const url = new URL(`${TWELVEDATA_BASE_URL}${path}`);

    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) {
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
        Authorization: `apikey ${apiKey}`,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorPayload: unknown;

      if (errorText.length > 0) {
        try {
          errorPayload = JSON.parse(errorText);
        } catch {
          throw new Error(`Twelve Data request failed with HTTP ${response.status}.`);
        }
      }

      throw new Error(extractErrorMessage(errorPayload, response.status));
    }

    if (isCsvFormat(params.format)) {
      return response.text();
    }

    const payload: unknown = await response.json();

    if (Array.isArray(payload)) {
      return payload;
    }

    if (!isPlainObject(payload)) {
      throw new Error("Unexpected non-object JSON response from Twelve Data.");
    }

    if (payload.status === "error") {
      throw new Error(extractErrorMessage(payload, response.status));
    }

    return payload;
  };

  const plain = (path: string) => (args: QueryParams, ctx: PluginContext) =>
    requestGet(path, args, ctx);

  const identified =
    (path: string) => async (args: InstrumentIdentifierArgs & QueryParams, ctx: PluginContext) => {
      requireInstrumentIdentifier(args);
      return requestGet(path, args, ctx);
    };

  const withPathParam =
    (template: string, param: string) => async (args: QueryParams, ctx: PluginContext) => {
      const { [param]: pathValue, ...queryParams } = args;

      if (typeof pathValue !== "string" || pathValue.length === 0) {
        throw new Error(`${param} is required.`);
      }

      return requestGet(
        template.replace(`{${param}}`, encodeURIComponent(pathValue)),
        queryParams,
        ctx,
      );
    };

  return {
    timeSeries: identified("/time_series"),
    timeSeriesCross: plain("/time_series/cross"),
    quote: identified("/quote"),
    latestPrice: identified("/price"),
    endOfDayPrice: identified("/eod"),
    marketMovers: withPathParam("/market_movers/{market}", "market"),
    priceTarget: identified("/price_target"),
    recommendations: identified("/recommendations"),
    symbolSearch: plain("/symbol_search"),
    etfsWorld: identified("/etfs/world"),
    etfsWorldComposition: identified("/etfs/world/composition"),
    etfsWorldPerformance: identified("/etfs/world/performance"),
    balanceSheet: identified("/balance_sheet"),
    cashFlow: identified("/cash_flow"),
    incomeStatement: identified("/income_statement"),
    statistics: identified("/statistics"),
    exchanges: plain("/exchanges"),
    mutualFundsWorld: identified("/mutual_funds/world"),
    mutualFundsWorldComposition: identified("/mutual_funds/world/composition"),
    mutualFundsWorldPerformance: identified("/mutual_funds/world/performance"),
    analystRatingsLight: identified("/analyst_ratings/light"),
    analystRatingsUsEquities: identified("/analyst_ratings/us_equities"),
    earningsEstimate: identified("/earnings_estimate"),
    epsRevisions: identified("/eps_revisions"),
    epsTrend: identified("/eps_trend"),
    growthEstimates: identified("/growth_estimates"),
    revenueEstimate: identified("/revenue_estimate"),
    bonds: plain("/bonds"),
    commodities: plain("/commodities"),
    cryptocurrencies: plain("/cryptocurrencies"),
    etfs: plain("/etfs"),
    forexPairs: plain("/forex_pairs"),
    funds: plain("/funds"),
    stocks: plain("/stocks"),
    currencyConversion: plain("/currency_conversion"),
    exchangeRate: plain("/exchange_rate"),
    crossListings: plain("/cross_listings"),
    earliestTimestamp: identified("/earliest_timestamp"),
    etfsFamily: plain("/etfs/family"),
    etfsWorldRisk: identified("/etfs/world/risk"),
    etfsWorldSummary: identified("/etfs/world/summary"),
    etfsType: plain("/etfs/type"),
    etfsList: plain("/etfs/list"),
    balanceSheetConsolidated: identified("/balance_sheet/consolidated"),
    cashFlowConsolidated: identified("/cash_flow/consolidated"),
    dividendsCalendar: plain("/dividends_calendar"),
    dividends: identified("/dividends"),
    earningsCalendar: plain("/earnings_calendar"),
    earnings: identified("/earnings"),
    incomeStatementConsolidated: identified("/income_statement/consolidated"),
    ipoCalendar: plain("/ipo_calendar"),
    keyExecutives: identified("/key_executives"),
    lastChange: withPathParam("/last_change/{endpoint}", "endpoint"),
    logo: plain("/logo"),
    marketCap: identified("/market_cap"),
    pressReleases: identified("/press_releases"),
    profile: identified("/profile"),
    splitsCalendar: plain("/splits_calendar"),
    splits: identified("/splits"),
    cryptocurrencyExchanges: plain("/cryptocurrency_exchanges"),
    exchangeSchedule: plain("/exchange_schedule"),
    marketState: plain("/market_state"),
    moneyMarketFundsWorld: identified("/money_market_funds/world"),
    moneyMarketFundsList: plain("/money_market_funds/list"),
    mutualFundsWorldPurchaseInfo: identified("/mutual_funds/world/purchase_info"),
    mutualFundsWorldRatings: identified("/mutual_funds/world/ratings"),
    mutualFundsWorldRisk: identified("/mutual_funds/world/risk"),
    mutualFundsWorldSummary: identified("/mutual_funds/world/summary"),
    mutualFundsWorldSustainability: identified("/mutual_funds/world/sustainability"),
    mutualFundsFamily: plain("/mutual_funds/family"),
    mutualFundsType: plain("/mutual_funds/type"),
    mutualFundsList: plain("/mutual_funds/list"),
    directHolders: identified("/direct_holders"),
    edgarFilingsArchive: identified("/edgar_filings/archive"),
    fundHolders: identified("/fund_holders"),
    insiderTransactions: identified("/insider_transactions"),
    institutionalHolders: identified("/institutional_holders"),
    sanctions: withPathParam("/sanctions/{source}", "source"),
    taxInfo: identified("/tax_info"),
    countries: plain("/countries"),
    instrumentType: plain("/instrument_type"),
    technicalIndicators: plain("/technical_indicators"),
  };
};

const defaultClient = createTwelveDataClient();

export const {
  timeSeries,
  timeSeriesCross,
  quote,
  latestPrice,
  endOfDayPrice,
  marketMovers,
  priceTarget,
  recommendations,
  symbolSearch,
  etfsWorld,
  etfsWorldComposition,
  etfsWorldPerformance,
  balanceSheet,
  cashFlow,
  incomeStatement,
  statistics,
  exchanges,
  mutualFundsWorld,
  mutualFundsWorldComposition,
  mutualFundsWorldPerformance,
  analystRatingsLight,
  analystRatingsUsEquities,
  earningsEstimate,
  epsRevisions,
  epsTrend,
  growthEstimates,
  revenueEstimate,
  bonds,
  commodities,
  cryptocurrencies,
  etfs,
  forexPairs,
  funds,
  stocks,
  currencyConversion,
  exchangeRate,
  crossListings,
  earliestTimestamp,
  etfsFamily,
  etfsWorldRisk,
  etfsWorldSummary,
  etfsType,
  etfsList,
  balanceSheetConsolidated,
  cashFlowConsolidated,
  dividendsCalendar,
  dividends,
  earningsCalendar,
  earnings,
  incomeStatementConsolidated,
  ipoCalendar,
  keyExecutives,
  lastChange,
  logo,
  marketCap,
  pressReleases,
  profile,
  splitsCalendar,
  splits,
  cryptocurrencyExchanges,
  exchangeSchedule,
  marketState,
  moneyMarketFundsWorld,
  moneyMarketFundsList,
  mutualFundsWorldPurchaseInfo,
  mutualFundsWorldRatings,
  mutualFundsWorldRisk,
  mutualFundsWorldSummary,
  mutualFundsWorldSustainability,
  mutualFundsFamily,
  mutualFundsType,
  mutualFundsList,
  directHolders,
  edgarFilingsArchive,
  fundHolders,
  insiderTransactions,
  institutionalHolders,
  sanctions,
  taxInfo,
  countries,
  instrumentType,
  technicalIndicators,
} = defaultClient;
