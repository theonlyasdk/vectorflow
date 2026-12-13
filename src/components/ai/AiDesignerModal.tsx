import React, { useEffect, useMemo, useState } from 'react';
import {
  normalizeGeneratedKit,
  normalizeGeneratedPage,
  normalizeGeneratedProject,
} from '../../engine/schemaDoc';
import { exportKitAsJson, KitColorToken, KitDefinition } from '../../engine/kits';
import {
  AI_PROVIDER_PRESETS,
  AiProviderConfig,
  AiProviderId,
  DEFAULT_PREFERENCES,
  getAiProviderPreset,
} from '../../engine/preferences';
import { ServerHealthStatus } from '../../engine/serverHealth';
import { Page, ProjectDocument } from '../../engine/types';
import { CustomCheckbox, CustomSelect, LerpHeightBox, SlidingSegmentedControl } from '../Controls';
import {
  IconAlert,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconCode,
  IconCopy,
  IconExport,
  IconEye,
  IconEyeOff,
  IconGlobeSearch,
  IconImport,
  IconM3Kit,
  IconPage,
  IconSliders,
  IconSparkles,
} from '../Icons';
import { GroundingData } from './aiTypes';
import { GroundingSourcesPanel } from './GroundingSourcesPanel';
/* 2. AI DESIGNER & ELEMENT MODIFIER MODAL                                    */
/* -------------------------------------------------------------------------- */
export type AiTargetMode = 'page' | 'project' | 'kit' | 'modify';

export interface ModifyElementsPayload {
  rootIds: string[];
  nodes: Record<string, import('../../engine/types').SceneNode>;
  parentBounds?: { width: number; height: number } | null;
  summaryLabel: string;
}

interface AiErrorState {
  message: string;
  code?: string;
  retryable?: boolean;
}

const LOADING_PHASES: Record<AiTargetMode, string[]> = {
  page: [
    'Composing artboard frames & grid...',
    'Synthesizing cards & vector geometry...',
    'Applying typography & color tokens...',
    'Validating layer hierarchy...',
  ],
  project: [
    'Structuring multi-page flow...',
    'Laying out screen frames & navigation...',
    'Populating components & typography...',
    'Finalizing project document...',
  ],
  kit: [
    'Mapping semantic color tokens...',
    'Building reusable component trees...',
    'Refining spacing, radii & labels...',
    'Finalizing component kit...',
  ],
  modify: [
    'Inspecting selected element geometry...',
    'Applying layout & style updates...',
    'Refining fills, typography & radii...',
    'Preserving coordinates & parent links...',
  ],
};

const OPTIMISTIC_LAYERS: Record<AiTargetMode, string[]> = {
  page: ['Artboard Frame', 'Header & Navigation', 'Primary Content Cards', 'Vector & Typography'],
  project: ['Project Metadata', 'Screen 1 Layout', 'Screen 2 Layout', 'Shared Styles & Tokens'],
  kit: ['Color Token Palette', 'Button & Badge Variants', 'Card & Input Blueprints', 'Component Bounds'],
  modify: ['Target Bounds & Anchor', 'Fill & Stroke Pass', 'Typography & Contrast', 'Subtree Validation'],
};

const PROMPT_PRESETS: Record<AiTargetMode, { label: string; prompt: string }[]> = {
  page: [
    {
      label: 'Fintech wallet',
      prompt: 'Mobile fintech wallet home screen with balance card, quick actions, and transaction list',
    },
    {
      label: 'SaaS dashboard',
      prompt: 'Desktop SaaS analytics dashboard with sidebar, 3 KPI cards, and revenue chart card',
    },
    {
      label: 'Launch hero',
      prompt: 'Editorial product launch hero section with geometric vector badges and primary CTA',
    },
  ],
  project: [
    {
      label: 'Fitness app (2 pages)',
      prompt: '2-page mobile fitness tracker app: Activity Summary and Workout Detail screens',
    },
    {
      label: 'Portfolio site (2 pages)',
      prompt: '2-page minimal portfolio site: Landing Hero and Case Study Grid',
    },
  ],
  kit: [
    {
      label: 'SaaS UI kit',
      prompt: 'Modern SaaS UI component kit: Primary/Outline buttons, KPI card, status badge, search bar, and nav pill',
    },
    {
      label: 'Smart home kit',
      prompt: 'Smart home dashboard widgets kit: thermostat card, light toggle tile, scene pill, and energy card',
    },
  ],
  modify: [
    {
      label: 'Soft shadows & palette',
      prompt: 'Restyle with modern soft shadows, rounded corners, and active palette colors',
    },
    {
      label: 'Polished UI card',
      prompt: 'Convert into a polished UI card with badge, crisp typography hierarchy, and CTA button',
    },
    {
      label: 'Sleek dark look',
      prompt: 'Switch to dark sleek look with subtle gradient fill and 1px hairline border',
    },
  ],
};

const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: DEFAULT_PREFERENCES.aiProvider,
  model: DEFAULT_PREFERENCES.aiModel,
  baseUrl: DEFAULT_PREFERENCES.aiBaseUrl,
  apiKey: DEFAULT_PREFERENCES.aiApiKey,
};

export const AiDesignerModal: React.FC<{
  initialMode?: AiTargetMode;
  initialPrompt?: string;
  serverHealth?: ServerHealthStatus;
  activeKitTokens?: KitColorToken[];
  defaultMatchPalette?: boolean;
  targetElements?: ModifyElementsPayload | null;
  aiConfig?: AiProviderConfig;
  onChangeAiConfig?: (next: AiProviderConfig) => void;
  onLoadingChange?: (loading: boolean) => void;
  onApplyPage: (page: Page) => void;
  onApplyProject: (doc: ProjectDocument) => void;
  onApplyKit: (kit: KitDefinition) => void;
  onApplyModify?: (modified: {
    rootIds: string[];
    nodes: Record<string, import('../../engine/types').SceneNode>;
  }) => void;
  onClose: () => void;
}> = ({
  initialMode = 'page',
  initialPrompt = '',
  serverHealth,
  activeKitTokens,
  defaultMatchPalette = true,
  targetElements,
  aiConfig,
  onChangeAiConfig,
  onLoadingChange,
  onApplyPage,
  onApplyProject,
  onApplyKit,
  onApplyModify,
  onClose,
}) => {
  const hasSelectionTarget = Boolean(targetElements && targetElements.rootIds.length > 0);
  const [mode, setMode] = useState<AiTargetMode>(
    initialMode === 'modify' && !hasSelectionTarget ? 'page' : initialMode
  );
  const [prompt, setPrompt] = useState(initialPrompt);
  const [usePalette, setUsePalette] = useState(
    Boolean(defaultMatchPalette && activeKitTokens && activeKitTokens.length > 0)
  );
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [localConfig, setLocalConfig] = useState<AiProviderConfig>(() => aiConfig || DEFAULT_AI_CONFIG);
  const effectiveConfig = aiConfig || localConfig;
  const updateConfig = (next: AiProviderConfig) => {
    setLocalConfig(next);
    onChangeAiConfig?.(next);
  };

  const activePreset = getAiProviderPreset(effectiveConfig.provider);
  const serverOffline = Boolean(serverHealth?.checked && !serverHealth.online);
  const isGeminiProvider =
    effectiveConfig.provider === 'builtin' || effectiveConfig.provider === 'gemini-custom';
  const isCustomModel = !activePreset.suggestedModels.some((m) => m.id === effectiveConfig.model);
  const [customModelMode, setCustomModelMode] = useState(isCustomModel);
  const [showProviderPanel, setShowProviderPanel] = useState(false);
  const [revealKey, setRevealKey] = useState(false);

  const [loading, setLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<AiErrorState | null>(null);
  const [result, setResult] = useState<
    | { mode: 'page'; data: Page; grounding?: GroundingData }
    | { mode: 'project'; data: ProjectDocument; grounding?: GroundingData }
    | { mode: 'kit'; data: KitDefinition; grounding?: GroundingData }
    | {
        mode: 'modify';
        data: { rootIds: string[]; nodes: Record<string, import('../../engine/types').SceneNode> };
        grounding?: GroundingData;
      }
    | null
  >(null);

  const abortRef = React.useRef<AbortController | null>(null);

  useEffect(() => {
    if (aiConfig) {
      setLocalConfig(aiConfig);
    }
  }, [aiConfig]);

  useEffect(() => {
    const preset = getAiProviderPreset(effectiveConfig.provider);
    setCustomModelMode(!preset.suggestedModels.some((m) => m.id === effectiveConfig.model));
  }, [effectiveConfig.provider, effectiveConfig.model]);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    return () => {
      onLoadingChange?.(false);
      abortRef.current?.abort();
    };
  }, [onLoadingChange]);

  useEffect(() => {
    if (!loading) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 150);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (loading) {
          abortRef.current?.abort();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loading, onClose]);

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const handleProviderChange = (nextProvider: AiProviderId) => {
    const nextPreset = getAiProviderPreset(nextProvider);
    const prevPreset = getAiProviderPreset(effectiveConfig.provider);
    const shouldKeepModel = nextPreset.suggestedModels.some((m) => m.id === effectiveConfig.model);
    const nextModel = shouldKeepModel ? effectiveConfig.model : nextPreset.defaultModel;
    const nextBaseUrl =
      nextProvider === 'builtin' || nextProvider === 'gemini-custom'
        ? ''
        : !effectiveConfig.baseUrl.trim() || effectiveConfig.baseUrl === prevPreset.defaultBaseUrl
          ? nextPreset.defaultBaseUrl
          : effectiveConfig.baseUrl;

    updateConfig({
      ...effectiveConfig,
      provider: nextProvider,
      model: nextModel,
      baseUrl: nextBaseUrl,
    });
    setCustomModelMode(false);
    if (nextPreset.requiresKey && !effectiveConfig.apiKey.trim()) {
      setShowProviderPanel(true);
    }
    if (error) setError(null);
  };

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setError({
        message:
          mode === 'modify'
            ? 'Describe how you want to modify the selected element(s).'
            : 'Describe what you want AI to design before generating.',
        code: 'INVALID_INPUT',
        retryable: false,
      });
      return;
    }

    if (mode === 'modify' && !hasSelectionTarget) {
      setError({
        message: 'Select at least one element on the canvas to modify.',
        code: 'INVALID_INPUT',
        retryable: false,
      });
      return;
    }

    if (activePreset.requiresKey && !effectiveConfig.apiKey.trim()) {
      setShowProviderPanel(true);
      const msg = `An API key is required for ${activePreset.label}. Enter your key below to generate.`;
      console.error('[AI Designer] Missing API key for custom provider:', {
        provider: effectiveConfig.provider,
        model: effectiveConfig.model,
      });
      setError({
        message: msg,
        code: 'MISSING_CUSTOM_API_KEY',
        retryable: false,
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const clientTimeout = window.setTimeout(() => controller.abort('timeout'), 95000);

    setLoading(true);
    setError(null);
    setResult(null);

    const requestProvider = {
      provider: effectiveConfig.provider,
      model: effectiveConfig.model.trim() || activePreset.defaultModel,
      baseUrl: effectiveConfig.baseUrl.trim() || activePreset.defaultBaseUrl,
      apiKey: effectiveConfig.apiKey.trim(),
    };

    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: clean,
          mode,
          tokens: usePalette ? activeKitTokens : undefined,
          useSearchGrounding: isGeminiProvider && useSearchGrounding,
          providerConfig: requestProvider,
          elementsPayload:
            mode === 'modify' && targetElements
              ? {
                  rootIds: targetElements.rootIds,
                  nodes: targetElements.nodes,
                  parentBounds: targetElements.parentBounds ?? null,
                }
              : undefined,
        }),
      });

      interface AiApiResponse {
        ok?: boolean;
        mode?: AiTargetMode;
        data?: unknown;
        grounding?: GroundingData;
        error?: string | { message?: string; code?: string | number; status?: string };
        message?: string;
        detail?: string;
        code?: string;
        retryable?: boolean;
      }

      const rawBody = await res.text();
      const trimmedBody = rawBody.trim();
      const contentType = res.headers.get('content-type') || '';

      let payload: AiApiResponse | null = null;
      let jsonParseError: string | null = null;
      if (trimmedBody) {
        try {
          const parsed = JSON.parse(trimmedBody) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            payload = parsed as AiApiResponse;
          } else {
            jsonParseError = `Unexpected JSON root type (${Array.isArray(parsed) ? 'array' : typeof parsed}).`;
          }
        } catch (parseErr) {
          jsonParseError = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
        }
      }

      const extractPayloadError = (p: AiApiResponse | null): string | null => {
        if (!p) return null;
        if (typeof p.error === 'string' && p.error.trim()) return p.error.trim();
        if (p.error && typeof p.error === 'object' && typeof p.error.message === 'string' && p.error.message.trim()) {
          return p.error.message.trim();
        }
        if (typeof p.message === 'string' && p.message.trim()) return p.message.trim();
        if (typeof p.detail === 'string' && p.detail.trim()) return p.detail.trim();
        return null;
      };

      const snippet = trimmedBody.replace(/\s+/g, ' ').slice(0, 220);

      if (!res.ok || !payload?.ok || !payload.data) {
        const extractedError = extractPayloadError(payload);
        let reason: string;

        if (extractedError) {
          reason = extractedError;
        } else if (!trimmedBody) {
          reason = `Server returned an empty response (HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}).`;
        } else if (jsonParseError !== null) {
          const looksLikeHtml =
            /^<!doctype\s+html|^<html[\s>]/i.test(trimmedBody) ||
            contentType.toLowerCase().includes('text/html');
          if (looksLikeHtml) {
            const titleMatch = trimmedBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
            const htmlTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
            const redirectNote = res.redirected && res.url ? `, redirected to ${res.url}` : '';
            const titleNote = htmlTitle ? ` ("${htmlTitle}")` : '';
            reason = `The /api/ai/generate endpoint returned an HTML page instead of JSON (HTTP ${res.status}${redirectNote}${titleNote}). The backend AI server may not be running or an auth/SPA proxy intercepted the request.`;
          } else {
            reason = `Invalid JSON from server (HTTP ${res.status}${contentType ? `, ${contentType}` : ''}): ${snippet}`;
          }
        } else if (payload && !payload.ok) {
          reason = `AI API returned failure without details (HTTP ${res.status}): ${snippet}`;
        } else {
          reason = `AI API returned HTTP ${res.status} with no generated design data${snippet ? `: ${snippet}` : '.'}`;
        }

        console.error('[AI Designer] Generation failed:', {
          status: res.status,
          statusText: res.statusText,
          url: res.url,
          redirected: res.redirected,
          contentType,
          provider: requestProvider.provider,
          model: requestProvider.model,
          code: payload?.code,
          reason,
          jsonParseError,
          rawBodyPreview: trimmedBody.slice(0, 1000),
          payload,
        });

        setError({
          message: reason,
          code: payload?.code,
          retryable: payload?.retryable ?? (res.status >= 500 || res.status === 429),
        });
        return;
      }

      if (mode === 'modify') {
        const d = payload.data as {
          rootIds?: string[];
          nodes?: Record<string, import('../../engine/types').SceneNode>;
        };
        if (!d || !Array.isArray(d.rootIds) || !d.nodes || d.rootIds.length === 0) {
          const msg = 'AI returned modification data with no valid target layers.';
          console.error('[AI Designer] Empty modify payload:', { payloadData: payload.data });
          setError({
            message: msg,
            code: 'EMPTY_MODIFY',
            retryable: true,
          });
          return;
        }
        setResult({
          mode: 'modify',
          data: { rootIds: d.rootIds, nodes: d.nodes },
          grounding: payload.grounding,
        });
      } else if (mode === 'project') {
        const doc = normalizeGeneratedProject(payload.data);
        setResult({ mode: 'project', data: doc, grounding: payload.grounding });
      } else if (mode === 'kit') {
        const kit = normalizeGeneratedKit(payload.data);
        if (kit.items.length === 0) {
          const msg = 'Generated kit contained no valid components.';
          console.error('[AI Designer] Empty kit normalized:', { payloadData: payload.data });
          setError({
            message: msg,
            code: 'EMPTY_KIT',
            retryable: true,
          });
          return;
        }
        setResult({ mode: 'kit', data: kit, grounding: payload.grounding });
      } else {
        const pg = normalizeGeneratedPage(payload.data);
        if (pg.rootIds.length === 0) {
          const msg = 'Generated page contained no layers.';
          console.error('[AI Designer] Empty page normalized:', { payloadData: payload.data });
          setError({
            message: msg,
            code: 'EMPTY_PAGE',
            retryable: true,
          });
          return;
        }
        setResult({ mode: 'page', data: pg, grounding: payload.grounding });
      }
    } catch (err) {
      if (controller.signal.aborted) {
        if (controller.signal.reason === 'timeout') {
          const msg = 'Request timed out after 95s. Try a faster model or simpler prompt and retry.';
          console.error('[AI Designer] Client timeout (95s):', {
            provider: requestProvider.provider,
            model: requestProvider.model,
            mode,
          });
          setError({
            message: msg,
            code: 'TIMEOUT',
            retryable: true,
          });
        } else {
          setError({
            message: 'Generation cancelled.',
            code: 'CANCELLED',
            retryable: true,
          });
        }
        return;
      }
      const msg = err instanceof Error && err.message ? err.message : '';
      console.error('[AI Designer] Request exception:', {
        provider: requestProvider.provider,
        model: requestProvider.model,
        mode,
        message: msg,
        error: err,
      });
      setError({
        message: msg
          ? `Request failed: ${msg}`
          : 'Could not reach the AI server. Check your connection and try again.',
        code: 'NETWORK_ERROR',
        retryable: true,
      });
    } finally {
      window.clearTimeout(clientTimeout);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
    }
  };

  const applyResult = () => {
    if (!result) return;
    if (result.mode === 'modify') {
      onApplyModify?.(result.data);
    } else if (result.mode === 'page') {
      onApplyPage(result.data);
    } else if (result.mode === 'project') {
      onApplyProject(result.data);
    } else {
      onApplyKit(result.data);
    }
    onClose();
  };

  const downloadResultJson = () => {
    if (!result) return;
    if (result.mode === 'kit') {
      exportKitAsJson(result.data);
      return;
    }
    const baseName =
      result.mode === 'modify' ? 'modified-elements' : result.data.name;
    const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resultSummary = useMemo(() => {
    if (!result) return null;
    if (result.mode === 'modify') {
      const firstRoot = result.data.nodes[result.data.rootIds[0]];
      const count = Object.keys(result.data.nodes).length;
      return {
        title: firstRoot ? `Updated "${firstRoot.name}"` : 'Updated Selection',
        meta: `${count} ${count === 1 ? 'layer' : 'layers'} ready to apply (Undo supported)`,
        actionLabel: 'Apply Changes to Selection',
      };
    }
    if (result.mode === 'page') {
      return {
        title: result.data.name,
        meta: `${Object.keys(result.data.nodes).length} layers · ${result.data.rootIds.length} top-level`,
        actionLabel: 'Add Page to Canvas',
      };
    }
    if (result.mode === 'project') {
      const total = result.data.pages.reduce((s, p) => s + Object.keys(p.nodes).length, 0);
      return {
        title: result.data.name,
        meta: `${result.data.pages.length} ${result.data.pages.length === 1 ? 'page' : 'pages'} · ${total} layers`,
        actionLabel: 'Open Generated Project',
      };
    }
    return {
      title: result.data.name,
      meta: `${result.data.items.length} reusable components`,
      actionLabel: 'Save & Open Kit',
    };
  }, [result]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const progressPct = loading
    ? Math.min(94, Math.round((1 - Math.exp(-(elapsedMs / 1000) / 8.5)) * 95))
    : 0;
  const phaseIdx = Math.min(3, Math.floor((elapsedMs / 1000) / 3.2));
  const phaseLabel = LOADING_PHASES[mode][phaseIdx];
  const optimisticSteps = OPTIMISTIC_LAYERS[mode];
  const paletteAccentHex = usePalette && activeKitTokens?.[0]?.hex ? activeKitTokens[0].hex : 'var(--accent)';
  const paletteSecondaryHex = usePalette && activeKitTokens?.[1]?.hex ? activeKitTokens[1].hex : 'var(--bg-hover)';

  const modeOptions: { value: AiTargetMode; label: string; disabled?: boolean }[] = [
    ...(hasSelectionTarget ? [{ value: 'modify' as const, label: 'Modify Selected', disabled: loading }] : []),
    { value: 'page', label: 'Add Page', disabled: loading },
    { value: 'project', label: 'New Project', disabled: loading },
    { value: 'kit', label: 'Create Kit', disabled: loading },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={() => {
        if (!loading) onClose();
      }}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[36rem] max-w-full rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between h-11 px-4">
          <span className="text-[1rem] font-medium">
            {mode === 'modify' ? 'Modify Element with AI' : 'AI Designer'}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-7 h-7 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <IconClose />
          </button>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

        <LerpHeightBox maxHeight={680}>
          <div className="p-4 space-y-3.5">
            {/* Target Mode */}
            <SlidingSegmentedControl
              variant="accent"
              value={mode}
              options={modeOptions}
              onChange={(val) => {
                if (loading) return;
                setMode(val);
                setResult(null);
                setError(null);
              }}
            />

            {/* Selected Target Element Summary (in modify mode) */}
            {mode === 'modify' && targetElements && (
              <div className="flex items-center justify-between px-3 py-2 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[0.9167rem]">
                <span className="text-[var(--text-secondary)] truncate">
                  Target:{' '}
                  <span className="font-medium text-[var(--text-primary)]">
                    {targetElements.summaryLabel}
                  </span>
                </span>
                <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0 ml-2">
                  {Object.keys(targetElements.nodes).length}{' '}
                  {Object.keys(targetElements.nodes).length === 1 ? 'layer' : 'layers'}
                </span>
              </div>
            )}

            {/* Prompt Input */}
            <div className="space-y-2">
              <div
                className={`rounded-[0.6667em] border overflow-hidden ${
                  loading
                    ? 'ai-shimmer-surface border-[var(--accent)]/60'
                    : 'border-[var(--border-hairline)] focus-within:border-[var(--accent)]'
                }`}
              >
                <textarea
                  value={prompt}
                  disabled={loading}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !loading) {
                      e.preventDefault();
                      void handleGenerate();
                    }
                  }}
                  placeholder={
                    mode === 'modify'
                      ? 'Describe changes for the selected element(s)...'
                      : mode === 'kit'
                        ? 'Describe the UI or vector component kit...'
                        : 'Describe what you want to design...'
                  }
                  className="w-full h-24 p-3 bg-[var(--bg-input)] outline-none text-[1rem] leading-[1.45] resize-none panel-scroll block disabled:opacity-70"
                />
              </div>

              {/* Compact Starter Chips */}
              <div className="flex items-center flex-wrap gap-1.5">
                {PROMPT_PRESETS[mode].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setPrompt(preset.prompt);
                      setError(null);
                    }}
                    className="h-6 px-2.5 rounded-full inline-flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-45 disabled:pointer-events-none"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Options & Collapsible Model/Provider Settings */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                {activeKitTokens && activeKitTokens.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <CustomCheckbox
                      checked={usePalette}
                      onChange={(next) => {
                        if (!loading) setUsePalette(next);
                      }}
                      label="Match kit palette"
                    />
                    <div className="flex items-center -space-x-1 shrink-0">
                      {activeKitTokens.slice(0, 5).map((t) => (
                        <span
                          key={t.role}
                          title={`${t.name}: ${t.hex}`}
                          style={{ backgroundColor: t.hex }}
                          className="w-3 h-3 rounded-full border border-[var(--bg-panel)]"
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowProviderPanel((v) => !v)}
                  className={`h-6 pl-1.5 pr-2 rounded-[0.4167em] inline-flex items-center gap-1.5 text-[0.875rem] transition-colors ${
                    activePreset.requiresKey && !effectiveConfig.apiKey.trim()
                      ? 'text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626]/15'
                      : showProviderPanel
                        ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <IconSliders className="w-3.5 h-3.5" />
                  <span className="min-w-0 truncate max-w-[14rem] py-1 [text-box:trim-both_cap_alphabetic]">
                    {activePreset.requiresKey && !effectiveConfig.apiKey.trim()
                      ? `${activePreset.label} · Add API key`
                      : `${activePreset.label} · ${effectiveConfig.model || activePreset.defaultModel}`}
                  </span>
                </button>
              </div>

              {isGeminiProvider && (
                <CustomCheckbox
                  checked={useSearchGrounding}
                  onChange={(next) => {
                    if (!loading) setUseSearchGrounding(next);
                  }}
                  label="Use Google Search for live data"
                />
              )}

              {showProviderPanel && (
                <div className="rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-2.5 space-y-2">
                  <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                    <CustomSelect
                      value={effectiveConfig.provider}
                      disabled={loading}
                      title="AI Provider"
                      className="shrink-0 min-w-[10.5rem]"
                      options={AI_PROVIDER_PRESETS.map((preset) => {
                        const builtinDisabled = preset.id === 'builtin' && serverOffline;
                        return {
                          value: preset.id,
                          label: builtinDisabled ? `${preset.label} (Server Offline)` : preset.label,
                          disabled: builtinDisabled,
                        };
                      })}
                      onChange={(val) => handleProviderChange(val as AiProviderId)}
                      triggerClassName="w-full h-7 pl-2.5 pr-1.5 flex items-center justify-between gap-1.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] text-[0.9167rem] font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                    />

                    {!customModelMode ? (
                      <CustomSelect
                        value={effectiveConfig.model}
                        disabled={loading}
                        title="AI Model"
                        className="flex-1 min-w-[12rem]"
                        options={[
                          ...activePreset.suggestedModels.map((m) => ({
                            value: m.id,
                            label: m.label,
                          })),
                          { value: '__custom__', label: 'Custom model ID...' },
                        ]}
                        onChange={(val) => {
                          if (val === '__custom__') {
                            setCustomModelMode(true);
                          } else {
                            updateConfig({ ...effectiveConfig, model: String(val) });
                          }
                          if (error) setError(null);
                        }}
                        triggerClassName="w-full h-7 pl-2.5 pr-1.5 flex items-center justify-between gap-1.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] text-[0.9167rem] font-mono-num text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                      />
                    ) : (
                      <div className="flex-1 min-w-[12rem] flex items-center gap-1">
                        <input
                          type="text"
                          disabled={loading}
                          value={effectiveConfig.model}
                          onChange={(e) => {
                            updateConfig({ ...effectiveConfig, model: e.target.value });
                            if (error) setError(null);
                          }}
                          placeholder="Enter model ID"
                          className="flex-1 h-7 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] font-mono-num"
                        />
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setCustomModelMode(false);
                            if (!activePreset.suggestedModels.some((m) => m.id === effectiveConfig.model)) {
                              updateConfig({ ...effectiveConfig, model: activePreset.defaultModel });
                            }
                          }}
                          className="h-7 px-2 rounded-[0.4167em] inline-flex items-center justify-center bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem] text-[var(--text-secondary)] shrink-0"
                        >
                          <span className="[text-box:trim-both_cap_alphabetic]">Presets</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {effectiveConfig.provider !== 'builtin' && (
                    <div className="space-y-1.5">
                      {effectiveConfig.provider !== 'gemini-custom' && (
                        <div className="flex items-center gap-2">
                          <span className="w-16 text-[0.875rem] text-[var(--text-muted)] shrink-0">Base URL</span>
                          <input
                            type="url"
                            disabled={loading}
                            value={effectiveConfig.baseUrl}
                            onChange={(e) => updateConfig({ ...effectiveConfig, baseUrl: e.target.value })}
                            placeholder={activePreset.defaultBaseUrl}
                            className="flex-1 h-7 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] font-mono-num"
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <span className="w-16 text-[0.875rem] text-[var(--text-muted)] shrink-0">API Key</span>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type={revealKey ? 'text' : 'password'}
                            disabled={loading}
                            value={effectiveConfig.apiKey}
                            onChange={(e) => {
                              updateConfig({ ...effectiveConfig, apiKey: e.target.value });
                              if (error) setError(null);
                            }}
                            placeholder={activePreset.keyPlaceholder || 'Enter API key'}
                            className="flex-1 h-7 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] font-mono-num"
                          />
                          <button
                            type="button"
                            title={revealKey ? 'Hide key' : 'Show key'}
                            onClick={() => setRevealKey((v) => !v)}
                            className="w-7 h-7 rounded-[0.4167em] flex items-center justify-center bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-secondary)] shrink-0"
                          >
                            {revealKey ? <IconEyeOff className="w-3.5 h-3.5" /> : <IconEye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Optimistic Loading Preview */}
            {loading && (
              <div className="p-3 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[0.9167rem]">
                  <span className="flex items-center gap-1.5 text-[var(--text-primary)] font-medium truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse shrink-0" />
                    <span className="truncate">
                      {isGeminiProvider && useSearchGrounding
                        ? 'Searching Google & composing layout...'
                        : phaseLabel}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="inline-flex items-center min-h-[24px] font-mono-num text-[0.8333rem] text-[var(--text-secondary)] px-1.5 rounded-[0.3333em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] max-w-[11.6667rem]">
                      <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                        {isGeminiProvider && useSearchGrounding
                          ? 'gemini-4-hydrogen'
                          : effectiveConfig.model || activePreset.defaultModel}
                      </span>
                    </span>
                    <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)]">
                      {elapsedSec}s
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="h-full rounded-full bg-[var(--accent)] ai-shimmer-btn transition-[width] duration-300 ease-out"
                  />
                </div>

                {/* Optimistic Visual Wireframe + Live Synthesis Steps */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-0.5">
                  <div className="sm:col-span-7 p-2.5 rounded-[0.4167em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.8333rem] font-medium text-[var(--text-secondary)] truncate">
                        {prompt.trim().slice(0, 48) || 'Drafting layout'}
                        {prompt.trim().length > 48 ? '...' : ''}
                      </span>
                      <span className="font-mono-num text-[0.7917rem] text-[var(--accent)] shrink-0">
                        {mode.toUpperCase()}
                      </span>
                    </div>

                    {mode === 'kit' ? (
                      <div className="grid grid-cols-3 gap-1.5">
                        {['Button', 'KPI Card', 'Badge', 'Input', 'Nav Tile', 'Alert'].map((label, idx) => {
                          const ready = phaseIdx > Math.floor(idx / 2);
                          return (
                            <div
                              key={label}
                              className={`p-1.5 rounded-[0.3333em] border transition-colors ${
                                ready
                                  ? 'border-[var(--accent)]/40 bg-[var(--bg-surface)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-input)]'
                              } space-y-1`}
                            >
                              <div
                                className={`h-4 rounded-[0.25em] ${ready ? '' : 'ai-skeleton'}`}
                                style={ready ? { backgroundColor: idx % 2 === 0 ? paletteAccentHex : paletteSecondaryHex, opacity: 0.25 } : undefined}
                              />
                              <div className="text-[0.7917rem] text-[var(--text-muted)] truncate">{label}</div>
                            </div>
                          );
                        })}
                      </div>
                    ) : mode === 'project' ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {['Screen 1', 'Screen 2'].map((screen, idx) => {
                          const active = phaseIdx >= idx + 1;
                          return (
                            <div
                              key={screen}
                              className={`p-2 rounded-[0.3333em] border space-y-1.5 transition-colors ${
                                active
                                  ? 'border-[var(--accent)]/40 bg-[var(--bg-surface)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-input)]'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[0.7917rem] font-medium text-[var(--text-secondary)]">{screen}</span>
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: active ? paletteAccentHex : 'var(--border-strong)' }} />
                              </div>
                              <div className={`h-7 rounded-[0.25em] ${active ? 'bg-[var(--accent-soft)]' : 'ai-skeleton'}`} />
                              <div className="grid grid-cols-2 gap-1">
                                <div className="h-3.5 rounded-[0.1667em] ai-skeleton" />
                                <div className="h-3.5 rounded-[0.1667em] ai-skeleton" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : mode === 'modify' ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 p-1.5 rounded-[0.3333em] bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                          <div
                            className="w-8 h-8 rounded-[0.3333em] shrink-0 ai-shimmer-surface border border-[var(--accent)]/40"
                            style={{ backgroundColor: paletteAccentHex, opacity: 0.25 }}
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="text-[0.875rem] font-medium text-[var(--text-primary)] truncate">
                              {targetElements?.summaryLabel || 'Selected Layer'}
                            </div>
                            <div className="h-2 w-2/3 rounded-[0.1667em] ai-skeleton" />
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="h-5 rounded-[0.25em] ai-skeleton" />
                          <div className="h-5 rounded-[0.25em] ai-skeleton" />
                          <div className="h-5 rounded-[0.25em] ai-skeleton" />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div
                          className={`h-9 rounded-[0.3333em] border flex items-center px-2 justify-between transition-colors ${
                            phaseIdx >= 1
                              ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]'
                              : 'border-[var(--border-hairline)] ai-skeleton'
                          }`}
                        >
                          <span className="h-2.5 w-20 rounded-[0.1667em] bg-[var(--bg-panel)]/80" />
                          <span
                            className="h-4 w-12 rounded-[0.25em]"
                            style={{ backgroundColor: paletteAccentHex, opacity: phaseIdx >= 1 ? 0.8 : 0.2 }}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 1, 2].map((idx) => (
                            <div
                              key={idx}
                              className={`h-8 rounded-[0.3333em] border transition-colors ${
                                phaseIdx >= 2
                                  ? 'border-[var(--accent)]/30 bg-[var(--bg-surface)]'
                                  : 'border-[var(--border-hairline)] ai-skeleton'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optimistic Layer Stream */}
                  <div className="sm:col-span-5 p-2.5 rounded-[0.4167em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex flex-col justify-between gap-1.5">
                    <div className="text-[0.8333rem] font-medium text-[var(--text-muted)] uppercase tracking-wide">
                      Synthesis Queue
                    </div>
                    <div className="space-y-1.5">
                      {optimisticSteps.map((stepLabel, idx) => {
                        const done = idx < phaseIdx;
                        const active = idx === phaseIdx;
                        return (
                          <div key={stepLabel} className="flex items-center gap-1.5 text-[0.875rem]">
                            <span
                              className={`w-3.5 h-3.5 rounded-[0.25em] flex items-center justify-center shrink-0 ${
                                done
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : active
                                    ? 'bg-[var(--accent)] text-white animate-pulse'
                                    : 'bg-[var(--bg-input)] border border-[var(--border-hairline)]'
                              }`}
                            >
                              {done && <IconCheck className="w-2.5 h-2.5" />}
                            </span>
                            <span
                              className={`truncate ${
                                done
                                  ? 'text-[var(--text-primary)]'
                                  : active
                                    ? 'text-[var(--text-primary)] font-medium'
                                    : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {stepLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Inline Error State with Retry */}
            {!loading && error && (
              <div className="flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-[0.5em] bg-[#DC2626]/10 border border-[#DC2626]/30 text-[#DC2626] text-[0.9167rem]">
                <div className="flex items-start gap-2 min-w-0">
                  <IconAlert className="shrink-0 mt-0.5" />
                  <span className="leading-[1.45] break-words">{error.message}</span>
                </div>
                {error.retryable && (
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[0.875rem] font-medium shrink-0"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Retry</span>
                  </button>
                )}
              </div>
            )}

            {/* Generated Preview Summary */}
            {!loading && result && resultSummary && (
              <div className="p-2.5 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[1rem] font-medium text-[var(--text-primary)] truncate">
                      {resultSummary.title}
                    </div>
                    <div className="font-mono-num text-[0.875rem] text-[var(--text-muted)]">
                      {resultSummary.meta}
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Download Generated JSON"
                    onClick={downloadResultJson}
                    className="h-6 pl-1.5 pr-2 rounded-[0.3333em] flex items-center gap-1 bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem] shrink-0"
                  >
                    <IconExport />
                    <span className="[text-box:trim-both_cap_alphabetic]">JSON</span>
                  </button>
                </div>

                {result.mode === 'kit' && (
                  <div className="flex flex-wrap gap-1">
                    {result.data.items.slice(0, 6).map((it) => (
                      <span
                        key={it.id}
                        className="inline-flex items-center min-h-[24px] px-1.5 py-0.5 rounded-[0.3333em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[0.8333rem] text-[var(--text-secondary)]"
                      >
                        <span className="[text-box:trim-both_cap_alphabetic]">{it.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {result.grounding && (
                  <GroundingSourcesPanel
                    sources={result.grounding.sources}
                    queries={result.grounding.queries}
                    compact
                  />
                )}

                <button
                  type="button"
                  onClick={applyResult}
                  className="w-full h-8 rounded-[0.5em] flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[1rem] font-medium transition-colors"
                >
                  <IconCheck />
                  <span className="[text-box:trim-both_cap_alphabetic]">{resultSummary.actionLabel}</span>
                </button>
              </div>
            )}

            {/* Server Offline Warning */}
            {serverOffline && (
              <div className="flex items-start gap-2.5 px-3 py-2 rounded-[0.5em] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[0.9167rem]">
                <IconAlert className="shrink-0 mt-0.5" />
                <span className="leading-[1.45]">
                  Backend AI server is not running. Built-in AI is disabled on static hosting—run <code className="font-mono-num">npm run dev</code> locally to enable AI generation.
                </span>
              </div>
            )}

            {/* Generate / Cancel CTA Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading || serverOffline}
                onClick={() => void handleGenerate()}
                className={`flex-1 h-8 rounded-[0.5em] flex items-center justify-center gap-1.5 border text-[1rem] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  loading
                    ? 'ai-shimmer-btn bg-[var(--accent)] border-transparent text-white cursor-wait'
                    : result
                      ? 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--accent)] border-transparent hover:bg-[var(--accent-hover)] text-white'
                }`}
              >
                <IconSparkles className={loading ? 'animate-pulse' : ''} />
                <span className="[text-box:trim-both_cap_alphabetic]">
                  {loading
                    ? mode === 'modify'
                      ? `Modifying element... (${elapsedSec}s)`
                      : `Generating design... (${elapsedSec}s)`
                    : result
                      ? 'Regenerate'
                      : mode === 'modify'
                        ? 'Modify with AI'
                        : 'Generate with AI'}
                </span>
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="h-8 px-3 rounded-[0.5em] inline-flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#DC2626] hover:text-[#DC2626] text-[0.9583rem] font-medium shrink-0"
                >
                  <span className="[text-box:trim-both_cap_alphabetic]">Cancel</span>
                </button>
              )}
            </div>
          </div>
        </LerpHeightBox>
      </div>
    </div>
  );
};

export const GeminiAiModal = AiDesignerModal;

