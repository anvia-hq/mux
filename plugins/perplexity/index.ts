const PERPLEXITY_BASE_URL = "https://api.perplexity.ai";
const REQUEST_TIMEOUT_MS = 55_000;

export interface PluginContext {
  env: Readonly<Record<string, string>>;
}

type FetchFn = typeof fetch;

interface AskArgs {
  query: string;
  effort?: string;
  instructions?: string;
  max_output_tokens?: number;
  language_preference?: string;
  search_type?: string;
  max_results?: number;
  search_domain_filter?: string[];
  search_recency_filter?: string;
  search_after_date_filter?: string;
  search_before_date_filter?: string;
}

const FILTER_KEYS = [
  "search_domain_filter",
  "search_recency_filter",
  "search_after_date_filter",
  "search_before_date_filter",
] as const;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const extractErrorMessage = (payload: unknown, status: number): string => {
  if (isPlainObject(payload)) {
    if (isPlainObject(payload.error) && typeof payload.error.message === "string") {
      return payload.error.message;
    }

    if (typeof payload.error === "string" && payload.error.length > 0) {
      return payload.error;
    }

    if (typeof payload.detail === "string" && payload.detail.length > 0) {
      return payload.detail;
    }
  }

  return `Perplexity request failed with HTTP ${status}.`;
};

const buildAgentRequest = (
  args: AskArgs,
  defaults: { effort: string; background: boolean },
): Record<string, unknown> => {
  const filters: Record<string, unknown> = {};

  for (const key of FILTER_KEYS) {
    if (args[key] !== undefined) {
      filters[key] = args[key];
    }
  }

  const webSearch: Record<string, unknown> = { type: "web_search" };

  if (Object.keys(filters).length > 0) {
    webSearch.filters = filters;
  }

  if (args.max_results !== undefined) {
    webSearch.max_results = args.max_results;
  }

  if (args.search_type !== undefined) {
    webSearch.search_type = args.search_type;
  }

  const body: Record<string, unknown> = {
    input: args.query,
    effort: args.effort ?? defaults.effort,
    tools: [webSearch],
    stream: false,
  };

  if (defaults.background) {
    body.background = true;
  }

  if (args.instructions !== undefined) {
    body.instructions = args.instructions;
  }

  if (args.max_output_tokens !== undefined) {
    body.max_output_tokens = args.max_output_tokens;
  }

  if (args.language_preference !== undefined) {
    body.language_preference = args.language_preference;
  }

  return body;
};

export const summarizeAgentResponse = (payload: Record<string, unknown>) => {
  const textParts: string[] = [];
  const citations: Array<{ url: unknown; title: unknown }> = [];
  const sources: unknown[] = [];
  const output = Array.isArray(payload.output) ? payload.output : [];

  for (const item of output) {
    if (!isPlainObject(item)) {
      continue;
    }

    if (item.type === "search_results" && Array.isArray(item.results)) {
      sources.push(...item.results);
      continue;
    }

    if (item.type !== "message" || !Array.isArray(item.content)) {
      continue;
    }

    for (const part of item.content) {
      if (!isPlainObject(part) || part.type !== "output_text") {
        continue;
      }

      if (typeof part.text === "string") {
        textParts.push(part.text);
      }

      if (!Array.isArray(part.annotations)) {
        continue;
      }

      for (const annotation of part.annotations) {
        if (isPlainObject(annotation) && typeof annotation.url === "string") {
          citations.push({ url: annotation.url, title: annotation.title ?? null });
        }
      }
    }
  }

  return {
    id: payload.id ?? null,
    status: payload.status ?? null,
    model: payload.model ?? null,
    answer: textParts.join(""),
    citations,
    sources,
    usage: payload.usage ?? null,
    error: payload.error ?? null,
  };
};

export const createPerplexityClient = (fetchFn: FetchFn = fetch) => {
  const getApiKey = (ctx: PluginContext): string => {
    const apiKey = ctx.env.PERPLEXITY_API_KEY?.trim();

    if (!apiKey) {
      throw new Error("Missing PERPLEXITY_API_KEY secret.");
    }

    return apiKey;
  };

  const requestJson = async (
    method: "GET" | "POST",
    path: string,
    ctx: PluginContext,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> => {
    const apiKey = getApiKey(ctx);
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
    };

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetchFn(`${PERPLEXITY_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const rawText = await response.text();
    let payload: unknown;

    if (rawText.length > 0) {
      try {
        payload = JSON.parse(rawText);
      } catch {
        if (!response.ok) {
          throw new Error(`Perplexity request failed with HTTP ${response.status}.`);
        }

        throw new Error("Unexpected non-JSON response from Perplexity.");
      }
    }

    if (!response.ok) {
      throw new Error(extractErrorMessage(payload, response.status));
    }

    if (!isPlainObject(payload)) {
      throw new Error("Unexpected non-object JSON response from Perplexity.");
    }

    return payload;
  };

  return {
    perplexitySearch: (args: Record<string, unknown>, ctx: PluginContext) =>
      requestJson("POST", "/search", ctx, args),

    perplexityAsk: async (args: AskArgs, ctx: PluginContext) => {
      const payload = await requestJson(
        "POST",
        "/v1/agent",
        ctx,
        buildAgentRequest(args, { effort: "fast", background: false }),
      );

      return summarizeAgentResponse(payload);
    },

    perplexityResearch: async (args: AskArgs, ctx: PluginContext) => {
      const payload = await requestJson(
        "POST",
        "/v1/agent",
        ctx,
        buildAgentRequest(args, { effort: "high", background: true }),
      );

      return { id: payload.id ?? null, status: payload.status ?? null };
    },

    perplexityResearchGet: async (args: { id: string }, ctx: PluginContext) => {
      const payload = await requestJson("GET", `/v1/agent/${encodeURIComponent(args.id)}`, ctx);

      return summarizeAgentResponse(payload);
    },
  };
};

const defaultClient = createPerplexityClient();

export const perplexitySearch = defaultClient.perplexitySearch;
export const perplexityAsk = defaultClient.perplexityAsk;
export const perplexityResearch = defaultClient.perplexityResearch;
export const perplexityResearchGet = defaultClient.perplexityResearchGet;
