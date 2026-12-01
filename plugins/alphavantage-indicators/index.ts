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
    sma: endpoint("SMA"),
    ema: endpoint("EMA"),
    wma: endpoint("WMA"),
    dema: endpoint("DEMA"),
    tema: endpoint("TEMA"),
    trima: endpoint("TRIMA"),
    kama: endpoint("KAMA"),
    mama: endpoint("MAMA"),
    vwap: endpoint("VWAP"),
    t3: endpoint("T3"),
    macd: endpoint("MACD"),
    macdext: endpoint("MACDEXT"),
    stoch: endpoint("STOCH"),
    stochf: endpoint("STOCHF"),
    rsi: endpoint("RSI"),
    stochrsi: endpoint("STOCHRSI"),
    willr: endpoint("WILLR"),
    adx: endpoint("ADX"),
    adxr: endpoint("ADXR"),
    apo: endpoint("APO"),
    ppo: endpoint("PPO"),
    mom: endpoint("MOM"),
    bop: endpoint("BOP"),
    cci: endpoint("CCI"),
    cmo: endpoint("CMO"),
    roc: endpoint("ROC"),
    rocr: endpoint("ROCR"),
    aroon: endpoint("AROON"),
    aroonosc: endpoint("AROONOSC"),
    mfi: endpoint("MFI"),
    trix: endpoint("TRIX"),
    ultosc: endpoint("ULTOSC"),
    dx: endpoint("DX"),
    minusDi: endpoint("MINUS_DI"),
    plusDi: endpoint("PLUS_DI"),
    minusDm: endpoint("MINUS_DM"),
    plusDm: endpoint("PLUS_DM"),
    bbands: endpoint("BBANDS"),
    midpoint: endpoint("MIDPOINT"),
    midprice: endpoint("MIDPRICE"),
    sar: endpoint("SAR"),
    trange: endpoint("TRANGE"),
    atr: endpoint("ATR"),
    natr: endpoint("NATR"),
    ad: endpoint("AD"),
    adosc: endpoint("ADOSC"),
    obv: endpoint("OBV"),
    htTrendline: endpoint("HT_TRENDLINE"),
    htSine: endpoint("HT_SINE"),
    htTrendmode: endpoint("HT_TRENDMODE"),
    htDcperiod: endpoint("HT_DCPERIOD"),
    htDcphase: endpoint("HT_DCPHASE"),
    htPhasor: endpoint("HT_PHASOR"),
  };
};

const defaultClient = createAlphaVantageClient();

export const sma = defaultClient.sma;
export const ema = defaultClient.ema;
export const wma = defaultClient.wma;
export const dema = defaultClient.dema;
export const tema = defaultClient.tema;
export const trima = defaultClient.trima;
export const kama = defaultClient.kama;
export const mama = defaultClient.mama;
export const vwap = defaultClient.vwap;
export const t3 = defaultClient.t3;
export const macd = defaultClient.macd;
export const macdext = defaultClient.macdext;
export const stoch = defaultClient.stoch;
export const stochf = defaultClient.stochf;
export const rsi = defaultClient.rsi;
export const stochrsi = defaultClient.stochrsi;
export const willr = defaultClient.willr;
export const adx = defaultClient.adx;
export const adxr = defaultClient.adxr;
export const apo = defaultClient.apo;
export const ppo = defaultClient.ppo;
export const mom = defaultClient.mom;
export const bop = defaultClient.bop;
export const cci = defaultClient.cci;
export const cmo = defaultClient.cmo;
export const roc = defaultClient.roc;
export const rocr = defaultClient.rocr;
export const aroon = defaultClient.aroon;
export const aroonosc = defaultClient.aroonosc;
export const mfi = defaultClient.mfi;
export const trix = defaultClient.trix;
export const ultosc = defaultClient.ultosc;
export const dx = defaultClient.dx;
export const minusDi = defaultClient.minusDi;
export const plusDi = defaultClient.plusDi;
export const minusDm = defaultClient.minusDm;
export const plusDm = defaultClient.plusDm;
export const bbands = defaultClient.bbands;
export const midpoint = defaultClient.midpoint;
export const midprice = defaultClient.midprice;
export const sar = defaultClient.sar;
export const trange = defaultClient.trange;
export const atr = defaultClient.atr;
export const natr = defaultClient.natr;
export const ad = defaultClient.ad;
export const adosc = defaultClient.adosc;
export const obv = defaultClient.obv;
export const htTrendline = defaultClient.htTrendline;
export const htSine = defaultClient.htSine;
export const htTrendmode = defaultClient.htTrendmode;
export const htDcperiod = defaultClient.htDcperiod;
export const htDcphase = defaultClient.htDcphase;
export const htPhasor = defaultClient.htPhasor;
