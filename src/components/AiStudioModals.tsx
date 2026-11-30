import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KitColorToken } from '../engine/kits';
import { AiProviderConfig } from '../engine/preferences';
import { ServerHealthStatus } from '../engine/serverHealth';
import { CustomCheckbox, LerpHeightBox, SlidingSegmentedControl } from './Controls';
import {
  IconAlert,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconCopy,
  IconExport,
  IconExternalLink,
  IconGlobeSearch,
  IconImage,
  IconImageSparkle,
  IconImport,
  IconSparkles,
} from './Icons';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface GroundingData {
  sources: GroundingSource[];
  queries: string[];
}

export interface SelectedCanvasImageSource {
  nodeId: string;
  name: string;
  type: 'image' | 'raster';
  dataUrl: string;
  width: number;
  height: number;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function getHostnameLabel(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return raw;
  }
}

/* -------------------------------------------------------------------------- */
/* Shared Grounding Sources Strip                                             */
/* -------------------------------------------------------------------------- */
export const GroundingSourcesPanel: React.FC<{
  sources: GroundingSource[];
  queries?: string[];
  compact?: boolean;
}> = ({ sources, queries = [], compact = false }) => {
  const safeSources = useMemo(
    () => sources.filter((s) => isSafeHttpUrl(s.uri)),
    [sources]
  );

  if (safeSources.length === 0 && queries.length === 0) return null;

  return (
    <div
      className={`rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] ${
        compact ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
          <IconGlobeSearch className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Google Search Sources ({safeSources.length})</span>
        </span>
        {queries.length > 0 && (
          <span className="text-[10px] text-[var(--text-muted)] truncate max-w-[240px]">
            Query: {queries[0]}
          </span>
        )}
      </div>

      {safeSources.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {safeSources.slice(0, 8).map((src, idx) => (
            <a
              key={`${src.uri}-${idx}`}
              href={src.uri}
              target="_blank"
              rel="noopener noreferrer"
              title={`${src.title} — ${src.uri}`}
              className="inline-flex items-center gap-1 max-w-[220px] h-6 px-2 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
            >
              <span className="truncate">{src.title || getHostnameLabel(src.uri)}</span>
              <IconExternalLink className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. AI IMAGE STUDIO MODAL (Create & Edit Images via gemini-nano-banana-2.1) */
/* -------------------------------------------------------------------------- */
type ImageStudioMode = 'create' | 'edit';
type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4' | '4:1' | '1:4' | '8:1' | '1:8';
type ImageResolution = '1K' | '2K' | '4K';

const ASPECT_RATIO_OPTIONS: { value: ImageAspectRatio; label: string }[] = [
  { value: '1:1', label: '1:1 Square' },
  { value: '16:9', label: '16:9 Landscape' },
  { value: '9:16', label: '9:16 Portrait' },
  { value: '4:3', label: '4:3 Classic' },
  { value: '3:4', label: '3:4 Vertical' },
  { value: '4:1', label: '4:1 Wide Banner' },
  { value: '1:4', label: '1:4 Tall Strip' },
  { value: '8:1', label: '8:1 Ultra Banner' },
  { value: '1:8', label: '1:8 Skyscraper' },
];

const IMAGE_PROMPT_PRESETS: Record<ImageStudioMode, string[]> = {
  create: [
    'Minimalist 3D glassmorphic fintech icon set on clean matte background, studio lighting',
    'Editorial geometric abstract hero artwork in vibrant cobalt and warm sand tones',
    'Isometric smart home interior illustration with soft architectural shadows',
  ],
  edit: [
    'Transform lighting to warm golden hour with crisp studio reflections',
    'Convert into a clean flat vector-style editorial illustration with bold shapes',
    'Remove cluttered background and replace with a clean soft neutral studio backdrop',
  ],
};

function guessAspectRatio(width: number, height: number): ImageAspectRatio {
  if (!width || !height) return '1:1';
  const ratio = width / height;
  const candidates: Array<{ value: ImageAspectRatio; ratio: number }> = [
    { value: '1:1', ratio: 1 },
    { value: '16:9', ratio: 16 / 9 },
    { value: '9:16', ratio: 9 / 16 },
    { value: '4:3', ratio: 4 / 3 },
    { value: '3:4', ratio: 3 / 4 },
    { value: '4:1', ratio: 4 },
    { value: '1:4', ratio: 0.25 },
    { value: '8:1', ratio: 8 },
    { value: '1:8', ratio: 0.125 },
  ];
  let best = candidates[0];
  let bestDiff = Math.abs(ratio - best.ratio);
  for (const c of candidates.slice(1)) {
    const diff = Math.abs(ratio - c.ratio);
    if (diff < bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best.value;
}

export const AiImageModal: React.FC<{
  initialMode?: ImageStudioMode;
  selectedImageSource?: SelectedCanvasImageSource | null;
  hasAnySelection: boolean;
  onCaptureCanvasSnapshot: (scope: 'selection' | 'page') => { dataUrl: string; width: number; height: number } | null;
  activeKitTokens?: KitColorToken[];
  defaultMatchPalette?: boolean;
  aiConfig?: AiProviderConfig;
  serverHealth?: ServerHealthStatus;
  onLoadingChange?: (loading: boolean) => void;
  onPlaceImage: (dataUrl: string, name: string) => void;
  onReplaceImage?: (nodeId: string, dataUrl: string, name: string) => void;
  onClose: () => void;
}> = ({
  initialMode = 'create',
  selectedImageSource,
  hasAnySelection,
  onCaptureCanvasSnapshot,
  activeKitTokens,
  defaultMatchPalette = false,
  aiConfig,
  serverHealth,
  onLoadingChange,
  onPlaceImage,
  onReplaceImage,
  onClose,
}) => {
  const serverOffline = Boolean(serverHealth?.checked && !serverHealth.online);
  const [mode, setMode] = useState<ImageStudioMode>(
    initialMode === 'edit' || selectedImageSource ? initialMode : 'create'
  );
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>(() =>
    selectedImageSource ? guessAspectRatio(selectedImageSource.width, selectedImageSource.height) : '1:1'
  );
  const [imageSize, setImageSize] = useState<ImageResolution>('1K');
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [usePalette, setUsePalette] = useState(
    Boolean(defaultMatchPalette && activeKitTokens && activeKitTokens.length > 0)
  );

  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(() =>
    selectedImageSource ? selectedImageSource.dataUrl : null
  );
  const [sourceLabel, setSourceLabel] = useState<string>(() =>
    selectedImageSource
      ? `${selectedImageSource.name} (${selectedImageSource.width}×${selectedImageSource.height})`
      : ''
  );
  const [sourceNodeId, setSourceNodeId] = useState<string | null>(() =>
    selectedImageSource?.type === 'image' ? selectedImageSource.nodeId : null
  );

  const [loading, setLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<{ message: string; retryable?: boolean } | null>(null);
  const [result, setResult] = useState<{
    imageDataUrl: string;
    text?: string;
    grounding?: GroundingData;
    promptUsed: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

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
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 150);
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

  const handleLoadSelectedLayer = () => {
    if (!selectedImageSource) return;
    setSourceDataUrl(selectedImageSource.dataUrl);
    setSourceLabel(`${selectedImageSource.name} (${selectedImageSource.width}×${selectedImageSource.height})`);
    setSourceNodeId(selectedImageSource.type === 'image' ? selectedImageSource.nodeId : null);
    setAspectRatio(guessAspectRatio(selectedImageSource.width, selectedImageSource.height));
    setError(null);
  };

  const handleSnapshot = (scope: 'selection' | 'page') => {
    const snap = onCaptureCanvasSnapshot(scope);
    if (!snap) {
      setError({
        message:
          scope === 'selection'
            ? 'No renderable selection found on the canvas.'
            : 'The current page has no visible layers to snapshot.',
        retryable: false,
      });
      return;
    }
    setSourceDataUrl(snap.dataUrl);
    setSourceLabel(
      scope === 'selection'
        ? `Canvas Selection (${snap.width}×${snap.height})`
        : `Page Snapshot (${snap.width}×${snap.height})`
    );
    setSourceNodeId(null);
    setAspectRatio(guessAspectRatio(snap.width, snap.height));
    setError(null);
  };

  const handleFileUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError({ message: 'Please select a PNG, JPEG, or WebP image file.', retryable: false });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        const img = new Image();
        img.onload = () => {
          setSourceDataUrl(dataUrl);
          setSourceLabel(`${file.name} (${img.naturalWidth}×${img.naturalHeight})`);
          setSourceNodeId(null);
          setAspectRatio(guessAspectRatio(img.naturalWidth, img.naturalHeight));
          setError(null);
        };
        img.src = dataUrl;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setError({
        message:
          mode === 'edit'
            ? 'Describe how you want to edit the source image.'
            : 'Describe the image you want to create.',
        retryable: false,
      });
      return;
    }

    if (mode === 'edit' && !sourceDataUrl) {
      setError({
        message: 'Select an image layer, snapshot the canvas, or upload an image to edit.',
        retryable: false,
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), 95000);

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: clean,
          sourceImage: mode === 'edit' ? sourceDataUrl : undefined,
          aspectRatio,
          imageSize,
          useSearchGrounding,
          tokens: usePalette ? activeKitTokens : undefined,
          providerConfig: aiConfig,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        imageDataUrl?: string;
        text?: string;
        grounding?: GroundingData;
        error?: string;
        retryable?: boolean;
      } | null;

      if (!res.ok || !payload?.ok || !payload.imageDataUrl) {
        setError({
          message: payload?.error || `Image generation failed (HTTP ${res.status}).`,
          retryable: payload?.retryable ?? res.status >= 500,
        });
        return;
      }

      setResult({
        imageDataUrl: payload.imageDataUrl,
        text: payload.text,
        grounding: payload.grounding,
        promptUsed: clean,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setError({
          message:
            controller.signal.reason === 'timeout'
              ? 'Image generation timed out after 95s. Try 1K resolution or retry.'
              : 'Image generation cancelled.',
          retryable: true,
        });
        return;
      }
      setError({
        message: err instanceof Error ? err.message : 'Could not reach the image generation server.',
        retryable: true,
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  };

  const handleDownloadResult = () => {
    if (!result) return;
    const slug = result.promptUsed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36);
    const a = document.createElement('a');
    a.href = result.imageDataUrl;
    a.download = `${slug || 'vectorflow-ai-image'}.png`;
    a.click();
  };

  const derivedLayerName = useMemo(() => {
    const words = (result?.promptUsed || prompt).trim().split(/\s+/).slice(0, 5).join(' ');
    return words ? `AI: ${words}` : 'AI Image';
  }, [result, prompt]);

  const elapsedSec = Math.floor(elapsedMs / 1000);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={() => {
        if (!loading) onClose();
      }}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[580px] max-w-full rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between h-10 px-3.5">
          <span className="text-[12px] font-medium truncate">AI Image Studio</span>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <IconClose />
          </button>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileUpload(file);
            e.target.value = '';
          }}
        />

        <LerpHeightBox maxHeight={700}>
          <div className="p-3.5 space-y-3">
            {/* Mode Switch */}
            <SlidingSegmentedControl
              variant="accent"
              value={mode}
              options={[
                { value: 'create', label: 'Create Image', disabled: loading },
                { value: 'edit', label: 'Edit Image', disabled: loading },
              ]}
              onChange={(val) => {
                if (loading) return;
                setMode(val);
                setError(null);
              }}
            />

            {/* Source Image Picker (Edit Mode) */}
            {mode === 'edit' && (
              <div className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Source Image
                  </span>
                  {sourceDataUrl && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-6 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] text-[var(--text-primary)] disabled:opacity-50"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleSnapshot('page')}
                        className="h-6 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] text-[var(--text-primary)] disabled:opacity-50"
                      >
                        Page Snapshot
                      </button>
                    </div>
                  )}
                </div>

                {sourceDataUrl ? (
                  <div className="flex items-center gap-3 p-2 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)]">
                    <img
                      src={sourceDataUrl}
                      alt="Source to edit"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-[4px] object-contain bg-[var(--bg-input)] border border-[var(--border-hairline)] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-medium text-[var(--text-primary)] truncate">
                        {sourceLabel || 'Loaded image'}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                        {sourceNodeId
                          ? 'Linked to selected canvas image layer'
                          : 'Ready for prompt-guided image editing'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      title="Clear source image"
                      onClick={() => {
                        setSourceDataUrl(null);
                        setSourceLabel('');
                        setSourceNodeId(null);
                      }}
                      className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                    >
                      <IconClose className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)]/50 p-3.5 flex flex-col items-center justify-center gap-2.5 text-center">
                    <div className="flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)]">
                      <IconImage />
                      <span>Choose an image or capture from your canvas</span>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-7 px-2.5 rounded-[5px] flex items-center gap-1.5 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-50"
                      >
                        <IconImport className="w-3.5 h-3.5" />
                        <span>Upload File</span>
                      </button>
                      {selectedImageSource && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={handleLoadSelectedLayer}
                          className="h-7 px-2.5 rounded-[5px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11px] text-[var(--text-primary)] disabled:opacity-50"
                        >
                          Selected Layer
                        </button>
                      )}
                      {hasAnySelection && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleSnapshot('selection')}
                          className="h-7 px-2.5 rounded-[5px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11px] text-[var(--text-primary)] disabled:opacity-50"
                        >
                          Snapshot Selection
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleSnapshot('page')}
                        className="h-7 px-2.5 rounded-[5px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11px] text-[var(--text-primary)] disabled:opacity-50"
                      >
                        Snapshot Page
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Prompt Input */}
            <div className="space-y-1.5">
              <div
                className={`rounded-[6px] border overflow-hidden ${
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
                    mode === 'edit'
                      ? 'Describe your edit — e.g. "Change background to misty alpine mountains at dusk and add warm rim lighting"...'
                      : 'Describe the image to create — e.g. "Minimalist ceramic coffee cup on travertine stone, soft daylight, editorial photography"...'
                  }
                  className="w-full h-20 p-2.5 bg-[var(--bg-input)] outline-none text-[12px] leading-[1.45] resize-none panel-scroll block disabled:opacity-70"
                />
              </div>

              {/* Starter Prompts */}
              <div className="flex flex-wrap gap-1">
                {IMAGE_PROMPT_PRESETS[mode].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setPrompt(preset);
                      setError(null);
                    }}
                    className="max-w-full truncate h-6 px-2 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-left disabled:opacity-45"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio & Resolution Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="text-[10px] text-[var(--text-muted)]">Aspect Ratio</span>
                <div className="relative">
                  <select
                    aria-label="Aspect Ratio"
                    disabled={loading}
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as ImageAspectRatio)}
                    className="w-full h-7 pl-2 pr-6 rounded-[5px] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[11px] font-mono-num appearance-none cursor-pointer disabled:opacity-60"
                  >
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-[var(--text-muted)]">Output Resolution</span>
                <SlidingSegmentedControl
                  size="sm"
                  value={imageSize}
                  options={[
                    { value: '1K', label: <span className="font-mono-num">1K</span>, disabled: loading },
                    { value: '2K', label: <span className="font-mono-num">2K</span>, disabled: loading },
                    { value: '4K', label: <span className="font-mono-num">4K</span>, disabled: loading },
                  ]}
                  onChange={(val) => {
                    if (!loading) setImageSize(val);
                  }}
                />
              </div>
            </div>

            {/* Grounding & Palette Checkboxes */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CustomCheckbox
                checked={useSearchGrounding}
                onChange={(next) => {
                  if (!loading) setUseSearchGrounding(next);
                }}
                label="Use Google Web & Image Search reference"
              />
              {activeKitTokens && activeKitTokens.length > 0 && (
                <CustomCheckbox
                  checked={usePalette}
                  onChange={(next) => {
                    if (!loading) setUsePalette(next);
                  }}
                  label="Match kit palette"
                />
              )}
              <span className="ml-auto font-mono-num text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-muted)] shrink-0">
                gemini-nano-banana-2.1
              </span>
            </div>

            {/* Loading State */}
            {loading && (
              <div className="p-3 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                    <span>
                      {mode === 'edit'
                        ? 'Editing image with Nano Banana 2.1...'
                        : 'Creating image with Nano Banana 2.1...'}
                    </span>
                  </span>
                  <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">
                    {imageSize} · {aspectRatio} · {elapsedSec}s
                  </span>
                </div>
                <div className="h-32 rounded-[5px] ai-skeleton border border-[var(--border-hairline)]" />
              </div>
            )}

            {/* Error State */}
            {!loading && error && (
              <div className="flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-[6px] bg-[#DC2626]/10 border border-[#DC2626]/30 text-[#DC2626] text-[11px]">
                <div className="flex items-start gap-2 min-w-0">
                  <IconAlert className="shrink-0 mt-0.5" />
                  <span className="leading-[1.45] break-words">{error.message}</span>
                </div>
                {error.retryable && (
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="h-6 px-2 rounded-[4px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10.5px] font-medium shrink-0"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* Result Preview */}
            {!loading && result && (
              <div className="p-2.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="relative rounded-[5px] overflow-hidden bg-[var(--bg-input)] border border-[var(--border-hairline)] flex items-center justify-center max-h-[260px]">
                  <img
                    src={result.imageDataUrl}
                    alt={result.promptUsed}
                    referrerPolicy="no-referrer"
                    className="max-h-[260px] w-auto object-contain block"
                  />
                </div>

                {result.text && (
                  <p className="m-0 text-[11px] leading-[1.45] text-[var(--text-secondary)]">
                    {result.text}
                  </p>
                )}

                {result.grounding && (
                  <GroundingSourcesPanel
                    sources={result.grounding.sources}
                    queries={result.grounding.queries}
                    compact
                  />
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {mode === 'edit' && sourceNodeId && onReplaceImage && (
                    <button
                      type="button"
                      onClick={() => {
                        onReplaceImage(sourceNodeId, result.imageDataUrl, derivedLayerName);
                        onClose();
                      }}
                      className="flex-1 min-w-[140px] h-8 px-3 rounded-[6px] flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[11.5px] font-medium transition-colors"
                    >
                      <IconCheck />
                      <span>Replace Selected Layer</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onPlaceImage(result.imageDataUrl, derivedLayerName);
                      onClose();
                    }}
                    className={`flex-1 min-w-[130px] h-8 px-3 rounded-[6px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors ${
                      mode === 'edit' && sourceNodeId && onReplaceImage
                        ? 'bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-primary)]'
                        : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
                    }`}
                  >
                    <IconImage />
                    <span>Place on Canvas</span>
                  </button>
                  <button
                    type="button"
                    title="Use this generated image as the source for further edits"
                    onClick={() => {
                      setMode('edit');
                      setSourceDataUrl(result.imageDataUrl);
                      setSourceLabel(`Generated (${aspectRatio} · ${imageSize})`);
                      setSourceNodeId(null);
                      setPrompt('');
                    }}
                    className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11px] font-medium text-[var(--text-primary)]"
                  >
                    Edit Result
                  </button>
                  <button
                    type="button"
                    title="Download PNG"
                    onClick={handleDownloadResult}
                    className="h-8 px-2.5 rounded-[6px] flex items-center gap-1 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11px] text-[var(--text-primary)]"
                  >
                    <IconExport />
                    <span>PNG</span>
                  </button>
                </div>
              </div>
            )}

            {/* Server Offline Warning */}
            {serverOffline && (
              <div className="flex items-start gap-2.5 px-3 py-2 rounded-[6px] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[11px]">
                <IconAlert className="shrink-0 mt-0.5" />
                <span className="leading-[1.45]">
                  Backend AI server is not running. Built-in AI Image Studio is disabled on static hosting—run <code className="font-mono-num">npm run dev</code> locally to enable it.
                </span>
              </div>
            )}

            {/* Generate / Cancel CTA */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading || serverOffline}
                onClick={() => void handleGenerate()}
                className={`flex-1 h-8 rounded-[6px] flex items-center justify-center gap-1.5 text-[12px] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  loading
                    ? 'ai-shimmer-btn bg-[var(--accent)] text-white cursor-wait'
                    : result
                      ? 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
                }`}
              >
                <IconImageSparkle className={loading ? 'animate-pulse' : ''} />
                <span>
                  {loading
                    ? mode === 'edit'
                      ? `Editing image... (${elapsedSec}s)`
                      : `Creating image... (${elapsedSec}s)`
                    : result
                      ? 'Generate Again'
                      : mode === 'edit'
                        ? 'Edit Image'
                        : 'Create Image'}
                </span>
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    abortRef.current = null;
                    setLoading(false);
                  }}
                  className="h-8 px-3 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#DC2626] hover:text-[#DC2626] text-[11.5px] font-medium shrink-0"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </LerpHeightBox>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. GOOGLE SEARCH GROUNDING RESEARCH MODAL (gemini-4-hydrogen)              */
/* -------------------------------------------------------------------------- */
const SEARCH_STARTER_QUERIES = [
  'Latest Material Design 3 color roles, elevation tokens, and shape scale guidelines',
  'Current top 5 global tech companies by market cap for a finance dashboard mockup',
  'WCAG 2.2 AA & AAA contrast ratio requirements for UI text and interactive components',
  '2026 flagship smartphone screen resolutions and viewport breakpoints for mobile design',
];

function renderGroundedLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[12px] leading-[1.55] text-[var(--text-primary)] select-text">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (/^#{1,3}\s+/.test(line)) {
          const cleanHeading = line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
          return (
            <div key={idx} className="text-[12px] font-semibold text-[var(--text-primary)] pt-1">
              {cleanHeading}
            </div>
          );
        }

        if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
          const bulletText = line.replace(/^([-*•]|\d+\.)\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1 h-1 rounded-full bg-[var(--accent)] mt-2 shrink-0" />
              <span className="min-w-0 break-words">{formatInlineBold(bulletText)}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="m-0 break-words">
            {formatInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

function formatInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const AiSearchModal: React.FC<{
  aiConfig?: AiProviderConfig;
  serverHealth?: ServerHealthStatus;
  onInsertResearchCard: (title: string, summary: string, sources: GroundingSource[]) => void;
  onDesignFromSearch: (designPrompt: string) => void;
  onClose: () => void;
}> = ({ aiConfig, serverHealth, onInsertResearchCard, onDesignFromSearch, onClose }) => {
  const serverOffline = Boolean(serverHealth?.checked && !serverHealth.online);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<{ message: string; retryable?: boolean } | null>(null);
  const [result, setResult] = useState<{
    queryUsed: string;
    answer: string;
    sources: GroundingSource[];
    queries: string[];
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 150);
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

  const handleSearch = async (overrideQuery?: string) => {
    const clean = (overrideQuery ?? query).trim();
    if (!clean) {
      setError({ message: 'Enter a topic or question to research with Google Search.', retryable: false });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), 65000);

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          query: clean,
          providerConfig: aiConfig,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        answer?: string;
        sources?: GroundingSource[];
        queries?: string[];
        error?: string;
        retryable?: boolean;
      } | null;

      if (!res.ok || !payload?.ok || !payload.answer) {
        setError({
          message: payload?.error || `Search grounding failed (HTTP ${res.status}).`,
          retryable: payload?.retryable ?? res.status >= 500,
        });
        return;
      }

      setResult({
        queryUsed: clean,
        answer: payload.answer,
        sources: Array.isArray(payload.sources) ? payload.sources : [],
        queries: Array.isArray(payload.queries) ? payload.queries : [],
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setError({
          message:
            controller.signal.reason === 'timeout'
              ? 'Search request timed out. Please retry.'
              : 'Search cancelled.',
          retryable: true,
        });
        return;
      }
      setError({
        message: err instanceof Error ? err.message : 'Could not reach the search server.',
        retryable: true,
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    const sourcesText =
      result.sources.length > 0
        ? `\n\nSources:\n${result.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`
        : '';
    void navigator.clipboard?.writeText(`${result.answer}${sourcesText}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const elapsedSec = Math.floor(elapsedMs / 1000);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={() => {
        if (!loading) onClose();
      }}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[600px] max-w-full rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between h-10 px-3.5">
          <span className="text-[12px] font-medium truncate">Web Research &amp; Live Data</span>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <IconClose />
          </button>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

        <LerpHeightBox maxHeight={680}>
          <div className="p-3.5 space-y-3">
            {/* Search Input */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={query}
                  disabled={loading}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !loading) {
                      e.preventDefault();
                      void handleSearch();
                    }
                  }}
                  placeholder="Ask for live facts, design specs, real metrics, or up-to-date copy..."
                  className="flex-1 h-8 px-2.5 rounded-[6px] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[12px] disabled:opacity-70"
                />
                <button
                  type="button"
                  disabled={loading || serverOffline}
                  onClick={() => void handleSearch()}
                  className={`h-8 px-3 rounded-[6px] flex items-center gap-1.5 text-[11.5px] font-medium shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                    loading
                      ? 'ai-shimmer-btn bg-[var(--accent)] text-white cursor-wait'
                      : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
                  }`}
                >
                  <IconGlobeSearch className={loading ? 'animate-pulse' : ''} />
                  <span>{loading ? `Searching (${elapsedSec}s)` : 'Search'}</span>
                </button>
                {loading && (
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      abortRef.current = null;
                      setLoading(false);
                    }}
                    className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#DC2626] hover:text-[#DC2626] text-[11px] font-medium shrink-0"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {serverOffline && (
                <div className="flex items-start gap-2.5 px-3 py-2 rounded-[6px] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[11px]">
                  <IconAlert className="shrink-0 mt-0.5" />
                  <span className="leading-[1.45]">
                    Backend AI server is not running. Built-in Web Research is disabled on static hosting—run <code className="font-mono-num">npm run dev</code> locally to enable it.
                  </span>
                </div>
              )}

              {/* Starter Queries */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[var(--text-muted)]">Design research prompts</span>
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                    gemini-4-hydrogen · Google Search
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {SEARCH_STARTER_QUERIES.map((starter, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setQuery(starter);
                        void handleSearch(starter);
                      }}
                      className="max-w-full truncate h-6 px-2 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-left disabled:opacity-45"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Loading State */}
            {loading && (
              <div className="p-3 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-[var(--text-primary)] font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                    <span>Querying Google Search &amp; grounding response...</span>
                  </span>
                  <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">{elapsedSec}s</span>
                </div>
                <div className="space-y-1.5">
                  <div className="h-3.5 w-3/4 rounded-[3px] ai-skeleton" />
                  <div className="h-3.5 w-full rounded-[3px] ai-skeleton" />
                  <div className="h-3.5 w-5/6 rounded-[3px] ai-skeleton" />
                </div>
              </div>
            )}

            {/* Error State */}
            {!loading && error && (
              <div className="flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-[6px] bg-[#DC2626]/10 border border-[#DC2626]/30 text-[#DC2626] text-[11px]">
                <div className="flex items-start gap-2 min-w-0">
                  <IconAlert className="shrink-0 mt-0.5" />
                  <span className="leading-[1.45] break-words">{error.message}</span>
                </div>
                {error.retryable && (
                  <button
                    type="button"
                    onClick={() => void handleSearch()}
                    className="h-6 px-2 rounded-[4px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10.5px] font-medium shrink-0"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* Grounded Answer + Sources */}
            {!loading && result && (
              <div className="p-3 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                    Grounded Answer
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-6 px-2 rounded-[4px] flex items-center gap-1 bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px]"
                  >
                    {copied ? <IconCheck className="text-[var(--accent)]" /> : <IconCopy />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="max-h-[240px] overflow-y-auto panel-scroll pr-1">
                  {renderGroundedLines(result.answer)}
                </div>

                <GroundingSourcesPanel sources={result.sources} queries={result.queries} />

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const cleanTitle =
                        result.queryUsed.length > 48
                          ? `${result.queryUsed.slice(0, 45)}...`
                          : result.queryUsed;
                      const plainSummary = result.answer.replace(/\*\*/g, '').replace(/^#{1,3}\s+/gm, '');
                      onInsertResearchCard(cleanTitle, plainSummary, result.sources);
                      onClose();
                    }}
                    className="flex-1 min-w-[160px] h-8 px-3 rounded-[6px] flex items-center justify-center gap-1.5 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11.5px] font-medium text-[var(--text-primary)]"
                  >
                    <IconCheck />
                    <span>Insert Card on Canvas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const trimmedFacts = result.answer.replace(/\*\*/g, '').slice(0, 1400);
                      onDesignFromSearch(
                        `Design a polished UI screen presenting these up-to-date facts about "${result.queryUsed}":\n\n${trimmedFacts}`
                      );
                    }}
                    className="flex-1 min-w-[170px] h-8 px-3 rounded-[6px] flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[11.5px] font-medium transition-colors"
                  >
                    <IconSparkles />
                    <span>Design Page from Data</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </LerpHeightBox>
      </div>
    </div>
  );
};
