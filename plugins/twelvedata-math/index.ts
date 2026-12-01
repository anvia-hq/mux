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

  const identified =
    (path: string) => async (args: InstrumentIdentifierArgs & QueryParams, ctx: PluginContext) => {
      requireInstrumentIdentifier(args);
      return requestGet(path, args, ctx);
    };

  return {
    htDcperiod: identified("/ht_dcperiod"),
    htDcphase: identified("/ht_dcphase"),
    htPhasor: identified("/ht_phasor"),
    htSine: identified("/ht_sine"),
    htTrendmode: identified("/ht_trendmode"),
    add: identified("/add"),
    avg: identified("/avg"),
    avgprice: identified("/avgprice"),
    ceil: identified("/ceil"),
    div: identified("/div"),
    exp: identified("/exp"),
    floor: identified("/floor"),
    heikinashicandles: identified("/heikinashicandles"),
    hlc3: identified("/hlc3"),
    ln: identified("/ln"),
    log10: identified("/log10"),
    medprice: identified("/medprice"),
    mult: identified("/mult"),
    sqrt: identified("/sqrt"),
    sub: identified("/sub"),
    sum: identified("/sum"),
    typprice: identified("/typprice"),
    wclprice: identified("/wclprice"),
    beta: identified("/beta"),
    correl: identified("/correl"),
    linearreg: identified("/linearreg"),
    linearregangle: identified("/linearregangle"),
    linearregintercept: identified("/linearregintercept"),
    linearregslope: identified("/linearregslope"),
    max: identified("/max"),
    maxindex: identified("/maxindex"),
    min: identified("/min"),
    minindex: identified("/minindex"),
    minmax: identified("/minmax"),
    minmaxindex: identified("/minmaxindex"),
    stddev: identified("/stddev"),
    tsf: identified("/tsf"),
    variance: identified("/var"),
  };
};

const defaultClient = createTwelveDataClient();

export const {
  htDcperiod,
  htDcphase,
  htPhasor,
  htSine,
  htTrendmode,
  add,
  avg,
  avgprice,
  ceil,
  div,
  exp,
  floor,
  heikinashicandles,
  hlc3,
  ln,
  log10,
  medprice,
  mult,
  sqrt,
  sub,
  sum,
  typprice,
  wclprice,
  beta,
  correl,
  linearreg,
  linearregangle,
  linearregintercept,
  linearregslope,
  max,
  maxindex,
  min,
  minindex,
  minmax,
  minmaxindex,
  stddev,
  tsf,
  variance,
} = defaultClient;
