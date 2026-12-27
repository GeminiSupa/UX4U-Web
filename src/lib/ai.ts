import "server-only";

/**
 * Minimal kie.ai client (no SDK) for the OpenAI Responses endpoint KIE serves.
 * Server only: the key never reaches the browser. KIE_MODEL overrides the default model.
 * Model ids come from GET https://api.kie.ai/openai/v1/models.
 */

const ENDPOINT = "https://api.kie.ai/openai/v1/responses";
export const DEFAULT_MODEL = "gpt-6.1-terra";
const FALLBACK_MODEL = "gpt-6.2-sol";

export type Citation = { url: string; title: string };
export type AiResult = { text: string; citations: Citation[] };

type JsonSchema = Record<string, unknown>;
type Json = Record<string, unknown>;

export function aiConfigured() {
  return Boolean(process.env.KIE_API_KEY);
}

export class AiError extends Error {}

function modelCandidates() {
  const configured = process.env.KIE_MODEL?.trim();
  return Array.from(new Set([configured, DEFAULT_MODEL, FALLBACK_MODEL].filter((model): model is string => Boolean(model))));
}

function finalError(status: number, message: string) {
  if (status === 401 || status === 403) return new AiError(`kie.ai rejected the API key: ${message}`);
  if (status === 402) return new AiError("The kie.ai account is out of credits. Top up at kie.ai, then try again.");
  if (status === 429) return new AiError("kie.ai rate limit reached. Wait a minute and try again.");
  if (status >= 500) return new AiError("kie.ai is temporarily busy. Try again in a minute.");
  return new AiError(`kie.ai request failed: ${message}`);
}

/**
 * KIE answers with either a JSON body or a server-sent event stream, and reports failures
 * as {code, msg} even on HTTP 200. Returns the final response object or an error.
 */
async function readResponse(response: Response): Promise<{ data?: Json; status: number; message: string }> {
  const raw = await response.text().catch(() => "");
  let data: Json | undefined;
  if (raw.trimStart().startsWith("{")) {
    try {
      data = JSON.parse(raw) as Json;
    } catch {
      data = undefined;
    }
  } else {
    for (const line of raw.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      try {
        const event = JSON.parse(line.slice(5).trim()) as Json;
        if (event.type === "response.completed" || event.type === "response.failed" || event.type === "response.incomplete") {
          data = event.response as Json;
        } else if (event.type === "error" || (typeof event.code === "number" && event.code !== 200)) {
          data = event;
        }
      } catch {
        // Ignore keep-alive and non-JSON lines.
      }
    }
  }

  if (!data) return { status: response.ok ? 502 : response.status, message: "kie.ai sent an empty answer." };
  if (typeof data.code === "number" && data.code !== 200) return { status: data.code, message: String(data.msg || `code ${data.code}`) };
  const error = data.error as { message?: string; code?: string } | null | undefined;
  if (error?.message) return { status: response.ok ? 500 : response.status, message: error.message };
  if (!response.ok) return { status: response.status, message: `HTTP ${response.status}` };
  if (data.status === "failed") return { status: 500, message: "The model could not finish the answer." };
  return { data, status: 200, message: "" };
}

export async function askAi({
  instructions,
  input,
  schema,
  schemaName = "result",
  webSearch = false,
  maxOutputTokens = 4000,
  timeoutMs = 90000
}: {
  instructions: string;
  input: string;
  schema?: JsonSchema;
  schemaName?: string;
  /** true searches the whole web; a list of domains searches only those. */
  webSearch?: boolean | string[];
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<AiResult> {
  const key = process.env.KIE_API_KEY;
  if (!key) throw new AiError("Add KIE_API_KEY to the server environment to use AI features.");

  const body: Json = {
    instructions,
    input,
    store: false,
    max_output_tokens: maxOutputTokens
  };
  if (webSearch) body.tools = [{ type: "web_search", ...(Array.isArray(webSearch) ? { filters: { allowed_domains: webSearch } } : {}) }];
  if (schema) body.text = { format: { type: "json_schema", name: schemaName, strict: true, schema } };

  let lastStatus = 503;
  let lastMessage = "The service did not answer in time.";
  const deadline = Date.now() + timeoutMs;

  for (const model of modelCandidates()) {
    const remaining = deadline - Date.now();
    if (remaining < 5000) break;
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, model }),
        signal: AbortSignal.timeout(remaining),
        cache: "no-store"
      });
    } catch {
      lastStatus = 503;
      lastMessage = "The service did not answer in time.";
      continue;
    }

    const result = await readResponse(response);
    if (result.data) return readOutput(result.data);

    lastStatus = result.status;
    lastMessage = result.message;
    if (lastStatus === 401 || lastStatus === 402 || lastStatus === 403) break;
  }

  throw finalError(lastStatus, lastMessage);
}

/** Pulls text and URL citations out of a Responses API payload. */
export function readOutput(json: Json): AiResult {
  const parts: string[] = [];
  const citations: Citation[] = [];
  const output = Array.isArray(json.output) ? (json.output as Json[]) : [];
  for (const item of output) {
    if (item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const content of item.content as Json[]) {
      if (content.type !== "output_text") continue;
      parts.push(String(content.text || ""));
      const notes = Array.isArray(content.annotations) ? (content.annotations as Json[]) : [];
      for (const note of notes) {
        if (note.type === "url_citation" && typeof note.url === "string") {
          citations.push({ url: note.url, title: String(note.title || note.url) });
        }
      }
    }
  }
  const unique = new Map(citations.map((citation) => [citation.url, citation]));
  return { text: parts.join("").trim(), citations: Array.from(unique.values()) };
}

export async function askAiJson<T>(options: Parameters<typeof askAi>[0] & { schema: JsonSchema }): Promise<T> {
  const result = await askAi(options);
  try {
    return JSON.parse(result.text) as T;
  } catch {
    throw new AiError("The AI answer was not in the expected format. Try again.");
  }
}
