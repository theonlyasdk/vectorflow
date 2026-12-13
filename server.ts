import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildGeminiModifyInstruction,
  buildGeminiSystemInstruction,
  normalizeGeneratedKit,
  normalizeGeneratedPage,
  normalizeGeneratedProject,
  normalizeModifiedNodes,
} from './src/engine/schemaDoc.ts';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { KitColorToken } from './src/engine/kits/index.ts';
import type { ProjectDocument, SceneNode } from './src/engine/types.ts';
import {
  LiveDocHub,
  loadMcpEnabledState,
  RevConflictError,
  saveMcpEnabledState,
} from './src/mcp/liveDocHub.ts';
import { HubBridge } from './src/mcp/bridge.ts';
import { createVectorFlowMcpServer } from './src/mcp/server.ts';

type AiMode = 'page' | 'project' | 'kit' | 'modify';
type AiProvider = 'builtin' | 'nvidia-nim' | 'openrouter' | 'openai-compatible' | 'gemini-custom';

interface ProviderConfigInput {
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

const DEFAULT_BASE_URLS: Record<'nvidia-nim' | 'openrouter' | 'openai-compatible', string> = {
  'nvidia-nim': 'https://integrate.api.nvidia.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  'openai-compatible': 'https://api.openai.com/v1',
};

function getGeminiClient(customApiKey?: string): GoogleGenAI {
  const apiKey = customApiKey && customApiKey.trim() ? customApiKey.trim() : process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(customApiKey !== undefined ? 'MISSING_CUSTOM_API_KEY' : 'MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
  });
}

function extractJsonPayload(raw: string): string {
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

function extractReadableErrorMessage(rawMessage: string): {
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

function formatGeminiError(err: unknown, providerLabel = 'AI provider'): ApiErrorPayload {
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

async function callOpenAiCompatible(opts: {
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

interface GroundingPayload {
  sources: GroundingSource[];
  queries: string[];
}

function extractGroundingData(response: {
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

function parseDataUrlImage(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;
  return { mimeType, data };
}

const VALID_IMAGE_ASPECT_RATIOS = new Set([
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

const VALID_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  const liveHub = new LiveDocHub();
  const hubBridge = new HubBridge(liveHub);
  let mcpEnabled = process.env.VECTORFLOW_MCP === '1' || loadMcpEnabledState();
  const mcpCliPath = path.resolve(process.cwd(), 'dist-mcp', 'cli.js').replace(/\\/g, '/');
  const opencodeConfigPath = path.join(os.homedir(), '.config', 'opencode', 'opencode.json');

  const isOpencodeInstalled = (): boolean => {
    try {
      if (!fs.existsSync(opencodeConfigPath)) return false;
      const cfg = JSON.parse(fs.readFileSync(opencodeConfigPath, 'utf8')) as {
        mcp?: { vectorflow?: unknown; servers?: { vectorflow?: unknown } };
      };
      return Boolean(cfg?.mcp?.servers?.vectorflow || cfg?.mcp?.vectorflow);
    } catch {
      return false;
    }
  };

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      mcp: mcpEnabled,
    });
  });

  app.get('/api/mcp/status', (_req, res) => {
    res.json({
      enabled: mcpEnabled,
      httpUrl: `http://localhost:${port}/mcp`,
      cliPath: mcpCliPath,
      opencodeInstalled: isOpencodeInstalled(),
    });
  });

  app.post('/api/mcp/install-opencode', (_req, res) => {
    try {
      const dir = path.dirname(opencodeConfigPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let cfg: Record<string, unknown> = { $schema: 'https://opencode.ai/config.json' };
      if (fs.existsSync(opencodeConfigPath)) {
        cfg = JSON.parse(fs.readFileSync(opencodeConfigPath, 'utf8')) as Record<string, unknown>;
      }
      if (!cfg.mcp || typeof cfg.mcp !== 'object') {
        cfg.mcp = {};
      }
      const mcpObj = cfg.mcp as Record<string, unknown>;
      const targetContainer =
        mcpObj.servers && typeof mcpObj.servers === 'object'
          ? (mcpObj.servers as Record<string, unknown>)
          : mcpObj;

      targetContainer.vectorflow = {
        type: 'local',
        command: ['node', path.resolve(process.cwd(), 'dist-mcp', 'cli.js')],
        environment: {
          VECTORFLOW_URL: `http://localhost:${port}`,
        },
      };

      fs.writeFileSync(opencodeConfigPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
      return res.json({ ok: true, configPath: opencodeConfigPath, opencodeInstalled: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update opencode.json';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/mcp/toggle', (req, res) => {
    const body = req.body as { enabled?: unknown };
    mcpEnabled = Boolean(body?.enabled);
    saveMcpEnabledState(mcpEnabled);
    res.json({
      enabled: mcpEnabled,
      httpUrl: `http://localhost:${port}/mcp`,
      cliPath: mcpCliPath,
    });
  });

  // Live Document Sync Hub (for OpenCode / MCP <-> Browser sync)
  app.get('/api/live/doc', (_req, res) => {
    res.json(liveHub.getSnapshot());
  });

  app.post('/api/live/doc', (req, res) => {
    const body = req.body as { doc?: ProjectDocument; selectedIds?: string[] };
    if (!body?.doc || !Array.isArray(body.doc.pages) || body.doc.pages.length === 0) {
      return res.status(400).json({ error: 'Invalid ProjectDocument payload' });
    }
    return res.json(liveHub.applyFromBrowser(body.doc, body.selectedIds));
  });

  app.post('/api/live/mcp-doc', (req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    const body = req.body as { doc?: ProjectDocument; selectedIds?: string[]; baseRev?: number };
    if (!body?.doc || !Array.isArray(body.doc.pages) || body.doc.pages.length === 0) {
      return res.status(400).json({ error: 'Invalid ProjectDocument payload' });
    }
    try {
      return res.json(liveHub.replaceFromMcp(body.doc, body.selectedIds, body.baseRev));
    } catch (err) {
      if (err instanceof RevConflictError) {
        return res.status(409).json({
          error: err.message,
          code: 'REV_CONFLICT',
          currentRev: err.currentRev,
          recentChanges: err.recentChanges,
        });
      }
      throw err;
    }
  });

  app.get('/api/live/changes', (req, res) => {
    const sinceRev = Number(req.query.sinceRev) || 0;
    return res.json(liveHub.getChanges(sinceRev));
  });

  app.post('/api/live/cursor', (req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    const body = req.body as Record<string, unknown>;
    return res.json({ cursor: liveHub.setCursor(body) });
  });

  app.post('/api/live/undo', (_req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    return res.json(liveHub.undoFromMcp());
  });

  app.post('/api/live/redo', (_req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    return res.json(liveHub.redoFromMcp());
  });

  app.get('/api/live/events', (_req, res) => {
    liveHub.subscribeSse(res);
  });

  // Live Custom Kits Sync
  app.get('/api/live/kits', (_req, res) => {
    res.json({ kits: liveHub.getCustomKits() });
  });

  app.post('/api/live/kits', (req, res) => {
    const body = req.body as { kit?: import('./src/engine/kits/types.ts').KitDefinition };
    if (!body?.kit || !body.kit.id || !body.kit.name) {
      return res.status(400).json({ error: 'Invalid KitDefinition payload' });
    }
    return res.json({ kits: liveHub.saveCustomKit(body.kit) });
  });

  app.delete('/api/live/kits/:kitId', (req, res) => {
    return res.json({ kits: liveHub.deleteCustomKit(req.params.kitId) });
  });

  // Streamable HTTP MCP Endpoint (installable on remote/HTTP MCP clients)
  app.all('/mcp', async (req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is not started. Enable MCP in VectorFlow first.' });
    }
    try {
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      const mcpServer = createVectorFlowMcpServer(hubBridge);
      res.on('close', () => {
        transport.close().catch(() => {});
        mcpServer.close().catch(() => {});
      });
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[VectorFlow MCP] HTTP transport error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'MCP transport error' });
      }
    }
  });

  app.post('/api/ai/generate', async (req, res) => {
    let activeProviderLabel = 'AI provider';
    try {
      const body = req.body as {
        prompt?: unknown;
        mode?: unknown;
        tokens?: unknown;
        useSearchGrounding?: unknown;
        providerConfig?: ProviderConfigInput;
        elementsPayload?: {
          rootIds?: string[];
          nodes?: Record<string, SceneNode>;
          parentBounds?: { width: number; height: number } | null;
        };
      };

      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt) {
        res.status(400).json({
          error: 'Please enter a design description before generating.',
          code: 'INVALID_INPUT',
          retryable: false,
        });
        return;
      }

      if (prompt.length > 6000) {
        res.status(400).json({
          error: 'Prompt is too long (max 6,000 characters). Please shorten your description.',
          code: 'INVALID_INPUT',
          retryable: false,
        });
        return;
      }

      const mode: AiMode =
        body?.mode === 'project' || body?.mode === 'kit' || body?.mode === 'modify'
          ? body.mode
          : 'page';

      const useSearchGrounding = Boolean(body?.useSearchGrounding);

      const tokens = Array.isArray(body?.tokens)
        ? (body.tokens as KitColorToken[]).filter(
            (t) => t && typeof t.hex === 'string' && typeof t.name === 'string'
          )
        : undefined;

      if (mode === 'modify') {
        const ep = body.elementsPayload;
        if (!ep || !Array.isArray(ep.rootIds) || ep.rootIds.length === 0 || !ep.nodes || typeof ep.nodes !== 'object') {
          res.status(400).json({
            error: 'No target element data was provided to modify.',
            code: 'INVALID_INPUT',
            retryable: false,
          });
          return;
        }
      }

      const rawProvider = body?.providerConfig?.provider;
      const provider: AiProvider =
        rawProvider === 'nvidia-nim' ||
        rawProvider === 'openrouter' ||
        rawProvider === 'openai-compatible' ||
        rawProvider === 'gemini-custom'
          ? rawProvider
          : 'builtin';

      const modelInput =
        typeof body?.providerConfig?.model === 'string' && body.providerConfig.model.trim()
          ? body.providerConfig.model.trim()
          : '';
      const customApiKey =
        typeof body?.providerConfig?.apiKey === 'string' ? body.providerConfig.apiKey.trim() : '';
      const customBaseUrl =
        typeof body?.providerConfig?.baseUrl === 'string' ? body.providerConfig.baseUrl.trim() : '';

      const baseSystemInstruction =
        mode === 'modify'
          ? buildGeminiModifyInstruction(tokens)
          : buildGeminiSystemInstruction(mode, tokens);

      const systemInstruction = useSearchGrounding
        ? `${baseSystemInstruction}\n\nGOOGLE SEARCH GROUNDING:\n- Use Google Search to look up accurate, up-to-date real-world facts, figures, dates, product names, or references relevant to the user's design brief.\n- Incorporate those verified up-to-date facts naturally into the design's text layers, KPIs, labels, and copy.\n- Output ONLY the final valid JSON object (no prose before or after the JSON).`
        : baseSystemInstruction;

      const contents =
        mode === 'modify'
          ? `Modification instruction:\n${prompt}\n\nTarget element(s) JSON:\n${JSON.stringify(body.elementsPayload)}`
          : `Design brief:\n${prompt}`;

      const timeoutMs = 90000;
      let rawText: string | undefined;
      let finishReason: string | undefined;
      let grounding: GroundingPayload | undefined;

      if (provider === 'builtin' || provider === 'gemini-custom') {
        activeProviderLabel = provider === 'gemini-custom' ? 'Custom Gemini' : 'Built-in AI';
        // When Google Search Grounding is requested, always route to gemini-4-hydrogen with googleSearch tool
        const model = useSearchGrounding ? 'gemini-4-hydrogen' : modelInput || 'gemini-4-hydrogen';
        const ai = getGeminiClient(provider === 'gemini-custom' ? customApiKey : undefined);
        const supportsThinkingLevel = /^gemini-[34]/i.test(model);

        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const response = await Promise.race([
          ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction,
              ...(useSearchGrounding
                ? { tools: [{ googleSearch: {} }] }
                : { responseMimeType: 'application/json' }),
              ...(supportsThinkingLevel ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          }),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs);
          }),
        ]).finally(() => {
          if (timeoutId !== undefined) clearTimeout(timeoutId);
        });

        finishReason = response.candidates?.[0]?.finishReason;
        rawText = response.text;
        if (useSearchGrounding) {
          grounding = extractGroundingData(response);
        }
      } else {
        activeProviderLabel =
          provider === 'nvidia-nim'
            ? 'NVIDIA NIM'
            : provider === 'openrouter'
              ? 'OpenRouter'
              : 'Custom OpenAI-Compatible API';

        const baseUrl = customBaseUrl || DEFAULT_BASE_URLS[provider];
        const model =
          modelInput ||
          (provider === 'nvidia-nim'
            ? 'meta/llama-3.3-70b-instruct'
            : provider === 'openrouter'
              ? 'openai/gpt-4o-mini'
              : 'gpt-4o-mini');

        const result = await callOpenAiCompatible({
          providerLabel: activeProviderLabel,
          baseUrl,
          apiKey: customApiKey,
          model,
          systemInstruction,
          contents,
          timeoutMs,
        });
        rawText = result.rawText;
        finishReason = result.finishReason;
      }

      if (!rawText || !rawText.trim()) {
        const msg =
          finishReason === 'SAFETY'
            ? 'Generation was blocked by content safety filters. Try rephrasing your prompt.'
            : `${activeProviderLabel} returned an empty response (finishReason: ${finishReason || 'unknown'}). Try refining your prompt or switching models.`;
        console.error('[AI API] Empty response:', { provider, finishReason });
        res.status(502).json({
          error: msg,
          code: 'EMPTY_RESPONSE',
          retryable: finishReason !== 'SAFETY',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(extractJsonPayload(rawText));
      } catch (parseErr) {
        const isTruncated = finishReason === 'MAX_TOKENS' || finishReason === 'length';
        const parseMsg = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
        console.error('[AI API] JSON parse error:', {
          provider,
          finishReason,
          parseMsg,
          preview: rawText.slice(0, 400),
        });
        res.status(502).json({
          error: isTruncated
            ? 'Generated design exceeded output length and was truncated. Try requesting fewer elements or a different model.'
            : `${activeProviderLabel} returned malformed JSON (${parseMsg}). Please retry.`,
          code: 'PARSE_ERROR',
          retryable: true,
        });
        return;
      }

      if (mode === 'modify') {
        const ep = body.elementsPayload!;
        const modified = normalizeModifiedNodes(parsed, ep.rootIds || [], ep.nodes || {});
        if (modified.rootIds.length === 0 || Object.keys(modified.nodes).length === 0) {
          console.error('[AI API] Empty modified nodes:', { provider, parsed });
          res.status(502).json({
            error: `${activeProviderLabel} did not return valid modified element nodes. Please retry.`,
            code: 'EMPTY_MODIFY',
            retryable: true,
          });
          return;
        }
        res.json({
          ok: true,
          mode,
          data: modified,
          grounding,
        });
        return;
      }

      const normalized =
        mode === 'project'
          ? normalizeGeneratedProject(parsed)
          : mode === 'kit'
            ? normalizeGeneratedKit(parsed)
            : normalizeGeneratedPage(parsed);

      if (mode === 'kit') {
        const kit = normalized as ReturnType<typeof normalizeGeneratedKit>;
        if (kit.items.length === 0) {
          console.error('[AI API] Empty kit generated:', { provider, parsed });
          res.status(502).json({
            error: 'Generated kit contained no usable components. Please retry with more detail.',
            code: 'EMPTY_KIT',
            retryable: true,
          });
          return;
        }
      } else if (mode === 'page') {
        const pg = normalized as ReturnType<typeof normalizeGeneratedPage>;
        if (pg.rootIds.length === 0) {
          console.error('[AI API] Empty page generated:', { provider, parsed });
          res.status(502).json({
            error: 'Generated page contained no layers. Please retry with a clearer layout prompt.',
            code: 'EMPTY_PAGE',
            retryable: true,
          });
          return;
        }
      }

      res.json({
        ok: true,
        mode,
        data: normalized,
        grounding,
      });
    } catch (err) {
      console.error(`[AI API] Request failed (${activeProviderLabel}):`, err);
      const formatted = formatGeminiError(err, activeProviderLabel);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  // Google Search Grounding endpoint powered by gemini-4-hydrogen + googleSearch tool
  app.post('/api/ai/search', async (req, res) => {
    try {
      const body = req.body as {
        query?: unknown;
        providerConfig?: ProviderConfigInput;
      };

      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      if (!query) {
        res.status(400).json({
          error: 'Please enter a search question or design research topic.',
          code: 'INVALID_INPUT',
          retryable: false,
        });
        return;
      }

      if (query.length > 3000) {
        res.status(400).json({
          error: 'Search query is too long (max 3,000 characters).',
          code: 'INVALID_INPUT',
          retryable: false,
        });
        return;
      }

      const useCustomGemini =
        body?.providerConfig?.provider === 'gemini-custom' &&
        typeof body?.providerConfig?.apiKey === 'string' &&
        body.providerConfig.apiKey.trim().length > 0;

      const ai = getGeminiClient(
        useCustomGemini ? (body.providerConfig!.apiKey as string).trim() : undefined
      );

      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: query,
          config: {
            systemInstruction:
              'You are a design and research assistant inside VectorFlow design studio. Use Google Search to provide accurate, up-to-date, well-structured factual information (key numbers, dates, specs, UI/brand details, or copy) in concise bullet points and short paragraphs so a designer can immediately reference or place it in their designs. Keep the response focused and scannable (under 250 words unless detailed specs are requested).',
            tools: [{ googleSearch: {} }],
          },
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('AI_TIMEOUT')), 60000);
        }),
      ]).finally(() => {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
      });

      const answer = response.text?.trim() || '';
      if (!answer) {
        const finishReason = response.candidates?.[0]?.finishReason;
        res.status(502).json({
          error:
            finishReason === 'SAFETY'
              ? 'Search response was blocked by content safety filters.'
              : 'Search returned an empty response. Please try rephrasing your query.',
          code: 'EMPTY_RESPONSE',
          retryable: finishReason !== 'SAFETY',
        });
        return;
      }

      const grounding = extractGroundingData(response);

      res.json({
        ok: true,
        model: 'gemini-4-hydrogen',
        answer,
        sources: grounding.sources,
        queries: grounding.queries,
      });
    } catch (err) {
      console.error('[AI Search API] Request failed:', err);
      const formatted = formatGeminiError(err, 'Google Search Grounding');
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  // Create & Edit Images endpoint powered by gemini-nano-banana-2.1
  app.post('/api/ai/image', async (req, res) => {
    try {
      const body = req.body as {
        prompt?: unknown;
        sourceImage?: unknown;
        aspectRatio?: unknown;
        imageSize?: unknown;
        useSearchGrounding?: unknown;
        tokens?: unknown;
        providerConfig?: ProviderConfigInput;
      };

      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt) {
        res.status(400).json({
          error: 'Please enter a prompt describing the image to create or edit.',
          code: 'INVALID_INPUT',
          retryable: false,
        });
        return;
      }

      if (prompt.length > 4000) {
        res.status(400).json({
          error: 'Image prompt is too long (max 4,000 characters).',
          code: 'INVALID_INPUT',
          retryable: false,
        });
        return;
      }

      const aspectRatio =
        typeof body?.aspectRatio === 'string' && VALID_IMAGE_ASPECT_RATIOS.has(body.aspectRatio)
          ? body.aspectRatio
          : '1:1';

      const imageSize =
        typeof body?.imageSize === 'string' && VALID_IMAGE_SIZES.has(body.imageSize)
          ? body.imageSize
          : '1K';

      const useSearchGrounding = Boolean(body?.useSearchGrounding);

      const tokens = Array.isArray(body?.tokens)
        ? (body.tokens as KitColorToken[]).filter(
            (t) => t && typeof t.hex === 'string' && typeof t.name === 'string'
          )
        : undefined;

      const paletteHint =
        tokens && tokens.length > 0
          ? `\nColor palette reference: ${tokens.slice(0, 5).map((t) => `${t.name} (${t.hex})`).join(', ')}.`
          : '';

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (typeof body?.sourceImage === 'string' && body.sourceImage.trim()) {
        const parsedImg = parseDataUrlImage(body.sourceImage);
        if (!parsedImg) {
          res.status(400).json({
            error: 'Source image must be a valid base64 PNG, JPEG, or WebP data URL.',
            code: 'INVALID_IMAGE',
            retryable: false,
          });
          return;
        }
        parts.push({
          inlineData: {
            mimeType: parsedImg.mimeType,
            data: parsedImg.data,
          },
        });
      }

      parts.push({ text: `${prompt}${paletteHint}` });

      const useCustomGemini =
        body?.providerConfig?.provider === 'gemini-custom' &&
        typeof body?.providerConfig?.apiKey === 'string' &&
        body.providerConfig.apiKey.trim().length > 0;

      const ai = getGeminiClient(
        useCustomGemini ? (body.providerConfig!.apiKey as string).trim() : undefined
      );

      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-nano-banana-2.1',
          contents: { parts },
          config: {
            imageConfig: {
              aspectRatio,
              imageSize,
            },
            ...(useSearchGrounding
              ? {
                  tools: [
                    {
                      googleSearch: {
                        searchTypes: {
                          webSearch: {},
                          imageSearch: {},
                        },
                      },
                    },
                  ],
                }
              : {}),
          },
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('AI_TIMEOUT')), 90000);
        }),
      ]).finally(() => {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
      });

      let imageDataUrl: string | null = null;
      let mimeType = 'image/png';
      const textNotes: string[] = [];

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data && !imageDataUrl) {
          mimeType = part.inlineData.mimeType ?? 'image/png';
          imageDataUrl = `data:${mimeType};base64,${part.inlineData.data}`;
        } else if (part.text) {
          textNotes.push(part.text);
        }
      }

      if (!imageDataUrl) {
        const finishReason = response.candidates?.[0]?.finishReason;
        const noteText = textNotes.join(' ').trim();
        res.status(502).json({
          error:
            noteText ||
            (finishReason === 'SAFETY'
              ? 'Image generation was blocked by safety filters. Try adjusting your prompt.'
              : `No image was returned by gemini-nano-banana-2.1 (finishReason: ${finishReason || 'unknown'}). Try refining your prompt.`),
          code: 'NO_IMAGE_RETURNED',
          retryable: finishReason !== 'SAFETY',
        });
        return;
      }

      const grounding = useSearchGrounding ? extractGroundingData(response) : undefined;

      res.json({
        ok: true,
        model: 'gemini-nano-banana-2.1',
        imageDataUrl,
        mimeType,
        text: textNotes.join('\n').trim() || undefined,
        grounding,
      });
    } catch (err) {
      console.error('[AI Image API] Request failed:', err);
      const formatted = formatGeminiError(err, 'Nano Banana 2.1');
      const paidKeyHint =
        formatted.code === 'RATE_LIMIT' || formatted.code === 'AUTH_ERROR'
          ? ' gemini-nano-banana-2.1 requires a billing-enabled API key — select one in Settings > Secrets or configure a Custom Gemini Key.'
          : '';
      res.status(formatted.status).json({
        error: `${formatted.message}${paidKeyHint}`,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  // Ensure /api/* errors (e.g., malformed JSON body or 413 payload too large) always return JSON
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const anyErr = err as { status?: number; type?: string; message?: string };
    const status = typeof anyErr?.status === 'number' ? anyErr.status : 400;
    const message =
      anyErr?.type === 'entity.too.large'
        ? 'Request payload exceeds the 25 MB limit.'
        : anyErr?.message || 'Invalid API request.';
    console.error('[AI API] Middleware error:', { status, message, err });
    res.status(status).json({ error: message, code: 'BAD_REQUEST', retryable: false });
  });

  // Ensure unmatched /api/* routes return JSON 404 instead of falling through to SPA HTML
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'ROUTE_NOT_FOUND',
      retryable: false,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    const nets = os.networkInterfaces();
    const networkUrls: string[] = [];
    for (const ifaces of Object.values(nets)) {
      for (const iface of ifaces || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          networkUrls.push(`http://${iface.address}:${port}/`);
        }
      }
    }
    console.log('');
    console.log(`  VECTORFLOW  ready`);
    console.log('');
    console.log(`  ➜  Local:   http://localhost:${port}/`);
    for (const netUrl of networkUrls) {
      console.log(`  ➜  Network: ${netUrl}`);
    }
    console.log(`  ➜  MCP:     http://localhost:${port}/mcp`);
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
