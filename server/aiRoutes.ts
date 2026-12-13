import type { Express } from 'express';
import { ThinkingLevel } from '@google/genai';
import {
  buildGeminiModifyInstruction,
  buildGeminiSystemInstruction,
  normalizeGeneratedKit,
  normalizeGeneratedPage,
  normalizeGeneratedProject,
  normalizeModifiedNodes,
} from '../src/engine/schemaDoc.ts';
import type { KitColorToken } from '../src/engine/kits/index.ts';
import type { SceneNode } from '../src/engine/types.ts';
import {
  AiMode,
  AiProvider,
  callOpenAiCompatible,
  DEFAULT_BASE_URLS,
  extractGroundingData,
  extractJsonPayload,
  formatGeminiError,
  getGeminiClient,
  GroundingPayload,
  parseDataUrlImage,
  ProviderConfigInput,
  VALID_IMAGE_ASPECT_RATIOS,
  VALID_IMAGE_SIZES,
} from './aiProviders.ts';

export function registerAiRoutes(app: Express): void {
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
}
