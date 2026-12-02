const EXA_BASE_URL = "https://api.exa.ai";
const REQUEST_TIMEOUT_MS = 55_000;

export interface PluginContext {
  env: Readonly<Record<string, string>>;
}

type FetchFn = typeof fetch;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const extractErrorMessage = (payload: unknown, status: number): string => {
  if (isPlainObject(payload)) {
    if (typeof payload.error === "string" && payload.error.length > 0) {
      return payload.error;
    }

    if (isPlainObject(payload.error) && typeof payload.error.message === "string") {
      return payload.error.message;
    }

    if (typeof payload.message === "string" && payload.message.length > 0) {
      return payload.message;
    }
  }

  return `Exa request failed with HTTP ${status}.`;
};

export const createExaClient = (fetchFn: FetchFn = fetch) => {
  const getApiKey = (ctx: PluginContext): string => {
    const apiKey = ctx.env.EXA_API_KEY?.trim();

    if (!apiKey) {
      throw new Error("Missing EXA_API_KEY secret.");
    }

    return apiKey;
  };

  const postJson = async (
    path: string,
    ctx: PluginContext,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> => {
    const apiKey = getApiKey(ctx);
    const response = await fetchFn(`${EXA_BASE_URL}${path}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const rawText = await response.text();
    let payload: unknown;

    if (rawText.length > 0) {
      try {
        payload = JSON.parse(rawText);
      } catch {
        if (!response.ok) {
          throw new Error(`Exa request failed with HTTP ${response.status}.`);
        }

        throw new Error("Unexpected non-JSON response from Exa.");
      }
    }

    if (!response.ok) {
      throw new Error(extractErrorMessage(payload, response.status));
    }

    if (!isPlainObject(payload)) {
      throw new Error("Unexpected non-object JSON response from Exa.");
    }

    return payload;
  };

  return {
    exaSearch: (args: Record<string, unknown>, ctx: PluginContext) =>
      postJson("/search", ctx, { ...args, stream: false }),

    exaContents: (args: Record<string, unknown>, ctx: PluginContext) =>
      postJson("/contents", ctx, args),

    exaAnswer: (args: Record<string, unknown>, ctx: PluginContext) =>
      postJson("/answer", ctx, { ...args, stream: false }),
  };
};

const defaultClient = createExaClient();

export const exaSearch = defaultClient.exaSearch;
export const exaContents = defaultClient.exaContents;
export const exaAnswer = defaultClient.exaAnswer;
