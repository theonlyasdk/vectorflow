import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KitColorToken } from '../../engine/kits';
import { AiProviderConfig } from '../../engine/preferences';
import { ServerHealthStatus } from '../../engine/serverHealth';
import { CustomCheckbox, LerpHeightBox, SlidingSegmentedControl } from '../Controls';
import {
  IconAlert,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconCopy,
  IconExport,
  IconImage,
  IconImageSparkle,
  IconImport,
  IconSparkles,
} from '../Icons';
import { GroundingData, SelectedCanvasImageSource } from './aiTypes';
import { GroundingSourcesPanel } from './GroundingSourcesPanel';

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

const IMAGE_PROMPT_PRESETS: Record<ImageStudioMode, { label: string; prompt: string }[]> = {
  create: [
    {
      label: '3D fintech icons',
      prompt: 'Minimalist 3D glassmorphic fintech icon set on clean matte background, studio lighting',
    },
    {
      label: 'Abstract hero',
      prompt: 'Editorial geometric abstract hero artwork in vibrant cobalt and warm sand tones',
    },
    {
      label: 'Smart home',
      prompt: 'Isometric smart home interior illustration with soft architectural shadows',
    },
  ],
  edit: [
    {
      label: 'Golden hour',
      prompt: 'Transform lighting to warm golden hour with crisp studio reflections',
    },
    {
      label: 'Flat vector',
      prompt: 'Convert into a clean flat vector-style editorial illustration with bold shapes',
    },
    {
      label: 'Clean studio backdrop',
      prompt: 'Remove cluttered background and replace with a clean soft neutral studio backdrop',
    },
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
  const [showOptions, setShowOptions] = useState(false);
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
        className="w-[36rem] max-w-full rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between h-11 px-4">
          <span className="text-[1rem] font-medium truncate">AI Image Studio</span>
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
          <div className="p-4 space-y-3.5">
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

            {/* Source Image Picker (Edit Mode) — single clean row, no nested boxes */}
            {mode === 'edit' && (
              sourceDataUrl ? (
                <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-[0.5em] bg-[var(--bg-surface)]">
                  <img
                    src={sourceDataUrl}
                    alt="Source to edit"
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-[0.3333em] object-contain bg-[var(--bg-input)] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.9167rem] font-medium text-[var(--text-primary)] truncate">
                      {sourceLabel || 'Loaded image'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Replace</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    title="Clear source image"
                    onClick={() => {
                      setSourceDataUrl(null);
                      setSourceLabel('');
                      setSourceNodeId(null);
                    }}
                    className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                  >
                    <IconClose className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[0.5em] bg-[var(--bg-surface)] flex-wrap">
                  <span className="text-[0.9167rem] text-[var(--text-secondary)] flex items-center gap-1.5">
                    <IconImage className="w-4 h-4 text-[var(--text-muted)]" />
                    <span>Source image</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 pl-2 pr-2.5 rounded-[0.4167em] inline-flex items-center gap-1.5 hover:bg-[var(--bg-hover)] text-[0.875rem] font-medium text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <IconImport className="w-3.5 h-3.5" />
                      <span className="[text-box:trim-both_cap_alphabetic]">Upload</span>
                    </button>
                    {selectedImageSource && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleLoadSelectedLayer}
                        className="h-7 px-2.5 rounded-[0.4167em] inline-flex items-center justify-center hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                      >
                        <span className="[text-box:trim-both_cap_alphabetic]">Selected</span>
                      </button>
                    )}
                    {hasAnySelection && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleSnapshot('selection')}
                        className="h-7 px-2.5 rounded-[0.4167em] inline-flex items-center justify-center hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                      >
                        <span className="[text-box:trim-both_cap_alphabetic]">Selection</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleSnapshot('page')}
                      className="h-7 px-2.5 rounded-[0.4167em] inline-flex items-center justify-center hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <span className="[text-box:trim-both_cap_alphabetic]">Snapshot Page</span>
                    </button>
                  </div>
                </div>
              )
            )}

            {/* Prompt Input */}
            <div className="space-y-1.5">
              <div
                className={`rounded-[0.5em] border overflow-hidden ${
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
                      ? 'Describe how to edit the image...'
                      : 'Describe the image to create...'
                  }
                  className="w-full h-20 p-2.5 bg-[var(--bg-input)] outline-none text-[1rem] leading-[1.45] resize-none panel-scroll block disabled:opacity-70"
                />
              </div>

              {/* Compact Starter Chips */}
              <div className="flex flex-wrap gap-1.5">
                {IMAGE_PROMPT_PRESETS[mode].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setPrompt(preset.prompt);
                      setError(null);
                    }}
                    className="h-6 px-2.5 rounded-full inline-flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-45"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Size, Ratio & Options Row */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <select
                    aria-label="Aspect Ratio"
                    disabled={loading}
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as ImageAspectRatio)}
                    className="h-7 pl-2.5 pr-6 rounded-[0.4167em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.875rem] font-mono-num appearance-none cursor-pointer disabled:opacity-60"
                  >
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2" />
                </div>

                <div className="w-32">
                  <SlidingSegmentedControl
                    size="sm"
                    value={imageSize}
                    options={[
                      { value: '1K', label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">1K</span>, disabled: loading },
                      { value: '2K', label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">2K</span>, disabled: loading },
                      { value: '4K', label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">4K</span>, disabled: loading },
                    ]}
                    onChange={(val) => {
                      if (!loading) setImageSize(val);
                    }}
                  />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowOptions((v) => !v)}
                  className={`ml-auto h-7 px-2 rounded-[0.4167em] inline-flex items-center justify-center text-[0.875rem] transition-colors ${
                    showOptions
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="[text-box:trim-both_cap_alphabetic]">Options</span>
                </button>
              </div>

              {showOptions && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
                  <CustomCheckbox
                    checked={useSearchGrounding}
                    onChange={(next) => {
                      if (!loading) setUseSearchGrounding(next);
                    }}
                    label="Use Google Search reference"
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
                </div>
              )}
            </div>

            {/* Loading State */}
            {loading && (
              <div className="p-3 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between text-[0.9167rem]">
                  <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                    <span>
                      {mode === 'edit'
                        ? 'Editing image with Nano Banana 2.1...'
                        : 'Creating image with Nano Banana 2.1...'}
                    </span>
                  </span>
                  <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)]">
                    {imageSize} · {aspectRatio} · {elapsedSec}s
                  </span>
                </div>
                <div className="h-32 rounded-[0.4167em] ai-skeleton border border-[var(--border-hairline)]" />
              </div>
            )}

            {/* Error State */}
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

            {/* Result Preview */}
            {!loading && result && (
              <div className="p-2.5 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="relative rounded-[0.4167em] overflow-hidden bg-[var(--bg-input)] border border-[var(--border-hairline)] flex items-center justify-center max-h-[21.6667rem]">
                  <img
                    src={result.imageDataUrl}
                    alt={result.promptUsed}
                    referrerPolicy="no-referrer"
                    className="max-h-[21.6667rem] w-auto object-contain block"
                  />
                </div>

                {result.text && (
                  <p className="m-0 text-[0.9167rem] leading-[1.45] text-[var(--text-secondary)]">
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
                      className="flex-1 min-w-[11.6667rem] h-8 px-3 rounded-[0.5em] flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[0.9583rem] font-medium transition-colors"
                    >
                      <IconCheck />
                      <span className="[text-box:trim-both_cap_alphabetic]">Replace Selected Layer</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onPlaceImage(result.imageDataUrl, derivedLayerName);
                      onClose();
                    }}
                    className={`flex-1 min-w-[10.8333rem] h-8 px-3 rounded-[0.5em] flex items-center justify-center gap-1.5 border text-[0.9583rem] font-medium transition-colors ${
                      mode === 'edit' && sourceNodeId && onReplaceImage
                        ? 'bg-[var(--bg-panel)] border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-primary)]'
                        : 'bg-[var(--accent)] border-transparent hover:bg-[var(--accent-hover)] text-white'
                    }`}
                  >
                    <IconImage />
                    <span className="[text-box:trim-both_cap_alphabetic]">Place on Canvas</span>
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
                    className="h-8 px-2.5 rounded-[0.5em] inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem] font-medium text-[var(--text-primary)]"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Edit Result</span>
                  </button>
                  <button
                    type="button"
                    title="Download PNG"
                    onClick={handleDownloadResult}
                    className="h-8 pl-2 pr-2.5 rounded-[0.5em] flex items-center gap-1 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem] text-[var(--text-primary)]"
                  >
                    <IconExport />
                    <span className="[text-box:trim-both_cap_alphabetic]">PNG</span>
                  </button>
                </div>
              </div>
            )}

            {/* Server Offline Warning */}
            {serverOffline && (
              <div className="flex items-start gap-2.5 px-3 py-2 rounded-[0.5em] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[0.9167rem]">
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
                className={`flex-1 h-8 rounded-[0.5em] flex items-center justify-center gap-1.5 border text-[1rem] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  loading
                    ? 'ai-shimmer-btn bg-[var(--accent)] border-transparent text-white cursor-wait'
                    : result
                      ? 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--accent)] border-transparent hover:bg-[var(--accent-hover)] text-white'
                }`}
              >
                <IconImageSparkle className={loading ? 'animate-pulse' : ''} />
                <span className="[text-box:trim-both_cap_alphabetic]">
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

/* -------------------------------------------------------------------------- */
/* 2. GOOGLE SEARCH GROUNDING RESEARCH MODAL (gemini-4-hydrogen)              */
/* -------------------------------------------------------------------------- */
