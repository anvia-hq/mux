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
    adx: identified("/adx"),
    macd: identified("/macd"),
    percentB: identified("/percent_b"),
    rsi: identified("/rsi"),
    stoch: identified("/stoch"),
    bbands: identified("/bbands"),
    ema: identified("/ema"),
    sma: identified("/sma"),
    adxr: identified("/adxr"),
    apo: identified("/apo"),
    aroon: identified("/aroon"),
    aroonosc: identified("/aroonosc"),
    bop: identified("/bop"),
    cci: identified("/cci"),
    cmo: identified("/cmo"),
    coppock: identified("/coppock"),
    crsi: identified("/crsi"),
    dpo: identified("/dpo"),
    dx: identified("/dx"),
    kst: identified("/kst"),
    macdSlope: identified("/macd_slope"),
    macdext: identified("/macdext"),
    mfi: identified("/mfi"),
    minusDi: identified("/minus_di"),
    minusDm: identified("/minus_dm"),
    mom: identified("/mom"),
    plusDi: identified("/plus_di"),
    plusDm: identified("/plus_dm"),
    ppo: identified("/ppo"),
    roc: identified("/roc"),
    rocp: identified("/rocp"),
    rocr: identified("/rocr"),
    rocr100: identified("/rocr100"),
    stochf: identified("/stochf"),
    stochrsi: identified("/stochrsi"),
    ultosc: identified("/ultosc"),
    willr: identified("/willr"),
    dema: identified("/dema"),
    htTrendline: identified("/ht_trendline"),
    ichimoku: identified("/ichimoku"),
    kama: identified("/kama"),
    keltner: identified("/keltner"),
    ma: identified("/ma"),
    mama: identified("/mama"),
    mcginleyDynamic: identified("/mcginley_dynamic"),
    midpoint: identified("/midpoint"),
    midprice: identified("/midprice"),
    pivotPointsHl: identified("/pivot_points_hl"),
    sar: identified("/sar"),
    sarext: identified("/sarext"),
    t3ma: identified("/t3ma"),
    tema: identified("/tema"),
    trima: identified("/trima"),
    vwap: identified("/vwap"),
    wma: identified("/wma"),
    atr: identified("/atr"),
    natr: identified("/natr"),
    supertrendHeikinashicandles: identified("/supertrend_heikinashicandles"),
    supertrend: identified("/supertrend"),
    trange: identified("/trange"),
    ad: identified("/ad"),
    adosc: identified("/adosc"),
    obv: identified("/obv"),
    rvol: identified("/rvol"),
  };
};

const defaultClient = createTwelveDataClient();

export const {
  adx,
  macd,
  percentB,
  rsi,
  stoch,
  bbands,
  ema,
  sma,
  adxr,
  apo,
  aroon,
  aroonosc,
  bop,
  cci,
  cmo,
  coppock,
  crsi,
  dpo,
  dx,
  kst,
  macdSlope,
  macdext,
  mfi,
  minusDi,
  minusDm,
  mom,
  plusDi,
  plusDm,
  ppo,
  roc,
  rocp,
  rocr,
  rocr100,
  stochf,
  stochrsi,
  ultosc,
  willr,
  dema,
  htTrendline,
  ichimoku,
  kama,
  keltner,
  ma,
  mama,
  mcginleyDynamic,
  midpoint,
  midprice,
  pivotPointsHl,
  sar,
  sarext,
  t3ma,
  tema,
  trima,
  vwap,
  wma,
  atr,
  natr,
  supertrendHeikinashicandles,
  supertrend,
  trange,
  ad,
  adosc,
  obv,
  rvol,
} = defaultClient;
