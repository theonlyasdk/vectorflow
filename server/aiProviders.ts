import { GoogleGenAI } from '@google/genai';

export type AiMode = 'page' | 'project' | 'kit' | 'modify';
export type AiProvider = 'builtin' | 'nvidia-nim' | 'openrouter' | 'openai-compatible' | 'gemini-custom';

export interface ProviderConfigInput {
  provider?: unknown;
  model?: unknown;
  baseUrl?: unknown;
  apiKey?: unknown;
}

interface ApiErrorPayload {
  status: number;
  message: string;
  code: string;
  retryable: boolean;
}

export const DEFAULT_BASE_URLS: Record<'nvidia-nim' | 'openrouter' | 'openai-compatible', string> = {
  'nvidia-nim': 'https://integrate.api.nvidia.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  'openai-compatible': 'https://api.openai.com/v1',
};

export function getGeminiClient(customApiKey?: string): GoogleGenAI {
  const apiKey = customApiKey && customApiKey.trim() ? customApiKey.trim() : process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(customApiKey !== undefined ? 'MISSING_CUSTOM_API_KEY' : 'MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
  });
}

export function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const unfenced = fenceMatch ? fenceMatch[1].trim() : trimmed;
  if (unfenced.startsWith('{') || unfenced.startsWith('[')) {
    return unfenced;
  }
  const firstBrace = unfenced.indexOf('{');
  const lastBrace = unfenced.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return unfenced.slice(firstBrace, lastBrace + 1);
  }
  return unfenced;
}

export function extractReadableErrorMessage(rawMessage: string): {
  cleanMessage: string;
  nestedStatus?: number;
  nestedCode?: string;
} {
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; message?: string; status?: string } | string;
        message?: string;
        detail?: string;
      };
      const nestedMsg =
        typeof parsed?.error === 'string'
          ? parsed.error
          : parsed?.error?.message || parsed?.message || parsed?.detail;
      if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
        return {
          cleanMessage: nestedMsg.trim(),
          nestedStatus:
            typeof parsed?.error === 'object' && typeof parsed?.error?.code === 'number'
              ? parsed.error.code
              : undefined,
          nestedCode:
            typeof parsed?.error === 'object' && typeof parsed?.error?.status === 'string'
              ? parsed.error.status
              : undefined,
        };
      }
    } catch {
      // fall through to raw string
    }
  }
  return { cleanMessage: trimmed };
}

export function formatGeminiError(err: unknown, providerLabel = 'AI provider'): ApiErrorPayload {
  if (err instanceof Error && err.message === 'MISSING_API_KEY') {
    return {
      status: 500,
      code: 'MISSING_API_KEY',
      retryable: false,
      message: 'Server AI key (GEMINI_API_KEY) is not configured. Configure it in Settings > Secrets or choose a custom provider.',
    };
  }

  if (err instanceof Error && err.message === 'MISSING_CUSTOM_API_KEY') {
    return {
      status: 400,
      code: 'MISSING_CUSTOM_API_KEY',
      retryable: false,
      message: `API key is required for ${providerLabel}. Enter your API key in the Provider settings.`,
    };
  }

  if (err instanceof Error && err.message === 'AI_TIMEOUT') {
    return {
      status: 504,
      code: 'TIMEOUT',
      retryable: true,
      message: `${providerLabel} took too long to respond (>90s). Try a faster model or simpler prompt and retry.`,
    };
  }

  const anyErr = err as { status?: number; code?: number; message?: string };
  const rawMessage = anyErr?.message || String(err || 'AI request failed');
  const { cleanMessage, nestedStatus, nestedCode } = extractReadableErrorMessage(rawMessage);

  const status =
    typeof anyErr?.status === 'number'
      ? anyErr.status
      : typeof anyErr?.code === 'number'
        ? anyErr.code
        : nestedStatus ?? 500;

  const upperMsg = `${cleanMessage} ${nestedCode ?? ''}`.toUpperCase();

  if (
    status === 401 ||
    status === 403 ||
    upperMsg.includes('API_KEY_INVALID') ||
    upperMsg.includes('API KEY NOT VALID') ||
    upperMsg.includes('PERMISSION_DENIED') ||
    upperMsg.includes('UNAUTHORIZED') ||
    upperMsg.includes('INVALID API KEY')
  ) {
    return {
      status: status >= 400 && status < 500 ? status : 401,
      code: 'AUTH_ERROR',
      retryable: false,
      message: `Authentication failed (${status}): ${cleanMessage}`,
    };
  }

  if (status === 429 || upperMsg.includes('RESOURCE_EXHAUSTED') || upperMsg.includes('QUOTA') || upperMsg.includes('RATE')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      retryable: true,
      message: cleanMessage
        ? `Rate limit or quota reached: ${cleanMessage}`
        : 'Rate limit or quota reached. Wait a moment and retry.',
    };
  }

  if (status === 404 || upperMsg.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      retryable: false,
      message: `Model or endpoint not found (404): ${cleanMessage}`,
    };
  }

  if (status === 503 || upperMsg.includes('UNAVAILABLE') || upperMsg.includes('OVERLOADED')) {
    return {
      status: 503,
      code: 'OVERLOADED',
      retryable: true,
      message: cleanMessage
        ? `${providerLabel} unavailable: ${cleanMessage}`
        : `${providerLabel} is temporarily busy. Please retry in a few seconds.`,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: 'UPSTREAM_ERROR',
    retryable: status >= 500,
    message: cleanMessage || 'An unexpected error occurred while generating the design.',
  };
}

function buildChatCompletionsUrl(rawBaseUrl: string): string {
  const trimmed = rawBaseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export async function callOpenAiCompatible(opts: {
  providerLabel: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  contents: string;
  timeoutMs: number;
}): Promise<{ rawText: string; finishReason?: string }> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(opts.baseUrl);
  } catch {
    const err = new Error(`Invalid API Base URL: "${opts.baseUrl}". Must be a valid http(s) URL.`) as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    const err = new Error(`Unsupported Base URL protocol "${parsedUrl.protocol}". Use http:// or https://.`) as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  const isLocalhost = parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1';
  if (!opts.apiKey.trim() && !isLocalhost) {
    throw new Error('MISSING_CUSTOM_API_KEY');
  }

  const endpoint = buildChatCompletionsUrl(opts.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (opts.apiKey.trim()) {
    headers.Authorization = `Bearer ${opts.apiKey.trim()}`;
  }

  const executeCall = async (useResponseFormat: boolean) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort('timeout'), opts.timeoutMs);
    try {
      const payload: Record<string, unknown> = {
        model: opts.model,
        messages: [
          { role: 'system', content: opts.systemInstruction },
          { role: 'user', content: opts.contents },
        ],
        temperature: 0.35,
        max_tokens: 8192,
      };
      if (useResponseFormat) {
        payload.response_format = { type: 'json_object' };
      }

      const upstreamRes = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const bodyText = await upstreamRes.text();
      return { upstreamRes, bodyText };
    } catch (err) {
      if (controller.signal.aborted && controller.signal.reason === 'timeout') {
        throw new Error('AI_TIMEOUT');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  let { upstreamRes, bodyText } = await executeCall(true);

  // Some OpenAI-compatible/NIM models reject response_format: { type: "json_object" }
  if (
    upstreamRes.status === 400 &&
    /response_format|json_object|structured/i.test(bodyText)
  ) {
    ({ upstreamRes, bodyText } = await executeCall(false));
  }

  if (!upstreamRes.ok) {
    const trimmed = bodyText.trim();
    const { cleanMessage } = extractReadableErrorMessage(trimmed);
    const err = new Error(
      cleanMessage || `${opts.providerLabel} returned HTTP ${upstreamRes.status} (${upstreamRes.statusText || 'Error'}).`
    ) as Error & { status?: number };
    err.status = upstreamRes.status;
    throw err;
  }

  let parsed: {
    choices?: Array<{
      finish_reason?: string;
      message?: { content?: string | Array<{ type?: string; text?: string }> };
    }>;
    error?: { message?: string } | string;
  };
  try {
    parsed = JSON.parse(bodyText) as typeof parsed;
  } catch {
    const preview = bodyText.replace(/\s+/g, ' ').slice(0, 220);
    const err = new Error(
      `${opts.providerLabel} returned non-JSON response (HTTP ${upstreamRes.status}): ${preview || '<empty>'}`
    ) as Error & { status?: number };
    err.status = 502;
    throw err;
  }

  if (parsed.error) {
    const msg = typeof parsed.error === 'string' ? parsed.error : parsed.error.message || JSON.stringify(parsed.error);
    const err = new Error(msg) as Error & { status?: number };
    err.status = 502;
    throw err;
  }

  const choice = parsed.choices?.[0];
  const msgContent = choice?.message?.content;
  const rawText = Array.isArray(msgContent)
    ? msgContent.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('')
    : typeof msgContent === 'string'
      ? msgContent
      : '';

  return {
    rawText,
    finishReason: choice?.finish_reason,
  };
}

interface GroundingSource {
  title: string;
  uri: string;
}

export interface GroundingPayload {
  sources: GroundingSource[];
  queries: string[];
}

export function extractGroundingData(response: {
  candidates?: Array<{
    groundingMetadata?: {
      webSearchQueries?: string[];
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  }>;
}): GroundingPayload {
  const metadata = response.candidates?.[0]?.groundingMetadata;
  const rawChunks = metadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of rawChunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const title =
      typeof chunk?.web?.title === 'string' && chunk.web.title.trim()
        ? chunk.web.title.trim()
        : uri;
    sources.push({ title, uri });
  }

  const queries = Array.isArray(metadata?.webSearchQueries)
    ? metadata.webSearchQueries.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
    : [];

  return { sources, queries };
}

export function parseDataUrlImage(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;
  return { mimeType, data };
}

export const VALID_IMAGE_ASPECT_RATIOS = new Set([
  '1:1',
  '16:9',
  '9:16',
  '4:3',
  '3:4',
  '4:1',
  '1:4',
  '8:1',
  '1:8',
]);

export const VALID_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

