const BIGDATA_BASE_URL = "https://api.bigdata.com";
const REQUEST_TIMEOUT_MS = 28_000;
const MAX_ERROR_MESSAGE_LENGTH = 500;
const DOT_SEGMENT_PATTERN = /^\.+$/;

export interface PluginContext {
  env: Readonly<Record<string, string>>;
}

type FetchFn = typeof fetch;
type HttpMethod = "GET" | "POST";
type ToolArgs = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const stringifyDetail = (detail: unknown): string | undefined => {
  if (typeof detail === "string" && detail.length > 0) {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages: string[] = [];

    for (const item of detail) {
      if (isPlainObject(item) && typeof item.msg === "string") {
        messages.push(item.msg);
      }
    }

    return messages.length > 0 ? messages.join("; ") : undefined;
  }

  return undefined;
};

const clipMessage = (message: string): string =>
  message.length > MAX_ERROR_MESSAGE_LENGTH
    ? `${message.slice(0, MAX_ERROR_MESSAGE_LENGTH)}…`
    : message;

const extractErrorMessage = (payload: unknown, status: number): string => {
  if (isPlainObject(payload)) {
    const detail = stringifyDetail(payload.detail);

    if (detail) {
      return clipMessage(detail);
    }

    if (typeof payload.message === "string" && payload.message.length > 0) {
      return clipMessage(payload.message);
    }

    if (typeof payload.error === "string" && payload.error.length > 0) {
      return clipMessage(payload.error);
    }
  }

  return `Bigdata request failed with HTTP ${status}.`;
};

const parseJson = (text: string): unknown => {
  if (text.length === 0) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const appendQueryValue = (url: URL, key: string, value: unknown): void => {
  if (value === undefined || value === null) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      url.searchParams.append(key, String(item));
    }

    return;
  }

  url.searchParams.set(key, typeof value === "object" ? JSON.stringify(value) : String(value));
};

export const createBigdataClient = (fetchFn: FetchFn = fetch) => {
  const getApiKey = (ctx: PluginContext): string => {
    const apiKey = ctx.env.BIGDATA_API_KEY?.trim();

    if (!apiKey) {
      throw new Error("Missing BIGDATA_API_KEY secret.");
    }

    return apiKey;
  };

  const resolvePath = (template: string, pathParams: readonly string[], args: ToolArgs) => {
    let path = template;
    const rest: ToolArgs = { ...args };

    for (const param of pathParams) {
      const value = rest[param];

      if ((typeof value !== "string" && typeof value !== "number") || String(value).length === 0) {
        throw new Error(`${param} is required.`);
      }

      if (DOT_SEGMENT_PATTERN.test(String(value))) {
        throw new Error(`${param} is invalid.`);
      }

      path = path.replace(`{${param}}`, encodeURIComponent(String(value)));
      delete rest[param];
    }

    return { path, rest };
  };

  const call = async (
    method: HttpMethod,
    template: string,
    pathParams: readonly string[],
    args: ToolArgs,
    ctx: PluginContext,
  ): Promise<unknown> => {
    const apiKey = getApiKey(ctx);
    const { path, rest } = resolvePath(template, pathParams, args);
    const url = new URL(`${BIGDATA_BASE_URL}${path}`);
    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-API-KEY": apiKey,
    };
    let body: string | undefined;

    if (method === "POST") {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(rest);
    }

    if (method === "GET") {
      for (const [key, value] of Object.entries(rest)) {
        appendQueryValue(url, key, value);
      }
    }

    const response = await fetchFn(url.toString(), {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const payload = parseJson(await response.text());

    if (!response.ok) {
      throw new Error(extractErrorMessage(payload, response.status));
    }

    if (payload === undefined) {
      throw new Error("Unexpected non-JSON response from Bigdata.");
    }

    return payload;
  };

  const route =
    (method: HttpMethod, path: string, pathParams: readonly string[] = []) =>
    (args: ToolArgs, ctx: PluginContext): Promise<unknown> =>
      call(method, path, pathParams, args, ctx);

  return {
    dailyPrices: route("POST", "/v1/price/daily/query"),
    intradayPrices: route("POST", "/v1/price/intraday/query"),
    aftermarketPrices: route("POST", "/v1/price/aftermarket/query"),
    dividends: route("POST", "/v1/dividends/query"),
    priceChanges: route("POST", "/v1/price/changes/query"),
    quote: route("POST", "/v1/quote/query"),
    analystEstimates: route("POST", "/v1/analyst-estimates/query"),
    analystRatings: route("POST", "/v1/analyst-ratings/query"),
    earningsSurprises: route("POST", "/v1/latest-surprise/query"),
    targetPrice: route("POST", "/v1/price/target/query"),
    balanceSheet: route("POST", "/v1/balance-sheet/query"),
    cashFlowStatement: route("POST", "/v1/cash-flow-statement/query"),
    companyRatiosTtm: route("POST", "/v1/company-ratios-ttm/query"),
    incomeStatement: route("POST", "/v1/income-statement/query"),
    keyMetricsTtm: route("POST", "/v1/key-metrics-ttm/query"),
    revenueGeographicSegments: route("POST", "/v1/company-revenue-geographic-segments/query"),
    revenueProductSegments: route("POST", "/v1/company-revenue-product-segments/query"),
    companyProfile: route("POST", "/v1/company-profile/query"),
    stocksFundsScreener: route("POST", "/v1/company-screener/query"),
    eventsCalendar: route("POST", "/v1/events-calendar/query"),
    fundHoldings: route("POST", "/v1/holdings/funds/stocks/"),
    stockFundHoldings: route("POST", "/v1/holdings/stocks/funds"),
    fundPositionSignals: route("POST", "/v1/holdings/funds/trends/"),
    entitySentiment: route("POST", "/v1/entity-sentiment/"),
    esgScores: route("POST", "/v1/esg-performance-score/query"),
    economicCalendar: route("POST", "/v1/economic-calendar/query"),
    privateCompanyOverview: route("POST", "/v1/private-companies/query"),
    privateCompanyFundingRounds: route("POST", "/v1/funding-rounds/query"),
    bondsByIssuer: route("POST", "/v1/fixed-income/corporate/issuer/query"),
    privateCompanyPeople: route("POST", "/v1/private-company-people/query"),
    bondsByIsin: route("POST", "/v1/fixed-income/corporate/isin/query"),
    bondPrices: route("POST", "/v1/fixed-income/corporate/prices/query"),
    shortInterest: route("POST", "/v1/short-interest/query"),
    shortInterestHistory: route("POST", "/v1/short-interest/history/query"),
    searchDocuments: route("POST", "/v1/search"),
    searchVolume: route("POST", "/v1/search/volume"),
    searchWatchlist: route("POST", "/v1/search/watchlist"),
    searchCoMentionsEntities: route("POST", "/v1/search/co-mentions/entities"),
    searchCoMentionsTopics: route("POST", "/v1/search/co-mentions/topics"),
    getDocument: route("GET", "/v1/documents/{document_id}", ["document_id"]),
    kgFindCompanies: route("POST", "/v1/knowledge-graph/companies"),
    kgGetCompaniesByIsin: route("POST", "/v1/knowledge-graph/companies/isin"),
    kgGetCompaniesByCusip: route("POST", "/v1/knowledge-graph/companies/cusip"),
    kgGetCompaniesBySedol: route("POST", "/v1/knowledge-graph/companies/sedol"),
    kgGetCompaniesByListing: route("POST", "/v1/knowledge-graph/companies/listing"),
    kgFindEtfs: route("POST", "/v1/knowledge-graph/etfs"),
    kgFindSources: route("POST", "/v1/knowledge-graph/sources"),
    kgFindOrganizations: route("POST", "/v1/knowledge-graph/organizations"),
    kgFindPeople: route("POST", "/v1/knowledge-graph/people"),
    kgFindPlaces: route("POST", "/v1/knowledge-graph/places"),
    kgFindProducts: route("POST", "/v1/knowledge-graph/products"),
    kgFindConcepts: route("POST", "/v1/knowledge-graph/concepts"),
    kgFindTopics: route("POST", "/v1/knowledge-graph/topics"),
    kgFindFunds: route("POST", "/v1/knowledge-graph/funds"),
    kgFindPositions: route("POST", "/v1/knowledge-graph/positions"),
    kgGetFilterValues: route("GET", "/v1/knowledge-graph/{category}/values/{filter}", [
      "category",
      "filter",
    ]),
    kgGetSectors: route("GET", "/v1/knowledge-graph/companies/sectors"),
    kgGetCompanySubsidiaries: route("POST", "/v1/knowledge-graph/subsidiaries/query"),
    kgGetEntitiesById: route("POST", "/v1/knowledge-graph/entities/id"),
  };
};

const defaultClient = createBigdataClient();

export const {
  dailyPrices,
  intradayPrices,
  aftermarketPrices,
  dividends,
  priceChanges,
  quote,
  analystEstimates,
  analystRatings,
  earningsSurprises,
  targetPrice,
  balanceSheet,
  cashFlowStatement,
  companyRatiosTtm,
  incomeStatement,
  keyMetricsTtm,
  revenueGeographicSegments,
  revenueProductSegments,
  companyProfile,
  stocksFundsScreener,
  eventsCalendar,
  fundHoldings,
  stockFundHoldings,
  fundPositionSignals,
  entitySentiment,
  esgScores,
  economicCalendar,
  privateCompanyOverview,
  privateCompanyFundingRounds,
  bondsByIssuer,
  privateCompanyPeople,
  bondsByIsin,
  bondPrices,
  shortInterest,
  shortInterestHistory,
  searchDocuments,
  searchVolume,
  searchWatchlist,
  searchCoMentionsEntities,
  searchCoMentionsTopics,
  getDocument,
  kgFindCompanies,
  kgGetCompaniesByIsin,
  kgGetCompaniesByCusip,
  kgGetCompaniesBySedol,
  kgGetCompaniesByListing,
  kgFindEtfs,
  kgFindSources,
  kgFindOrganizations,
  kgFindPeople,
  kgFindPlaces,
  kgFindProducts,
  kgFindConcepts,
  kgFindTopics,
  kgFindFunds,
  kgFindPositions,
  kgGetFilterValues,
  kgGetSectors,
  kgGetCompanySubsidiaries,
  kgGetEntitiesById,
} = defaultClient;
