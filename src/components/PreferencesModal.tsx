import React, { useEffect, useState } from 'react';
import {
  ACCENT_PRESETS,
  AI_PROVIDER_PRESETS,
  AiProviderId,
  AppPreferences,
  DEFAULT_PREFERENCES,
  getAiProviderPreset,
  PAGE_BG_PRESETS,
} from '../engine/preferences';
import { ServerHealthStatus } from '../engine/serverHealth';
import { CustomCheckbox, CustomSelect, SlidingSegmentedControl } from './Controls';
import {
  IconAlert,
  IconCheck,
  IconClose,
  IconCode,
  IconEye,
  IconEyeOff,
  IconGrid,
  IconKeyboard,
  IconSparkles,
  IconSun,
} from './Icons';

export type PreferencesCategory = 'appearance' | 'canvas' | 'ai' | 'shortcuts';

interface PreferencesModalProps {
  prefs: AppPreferences;
  serverHealth: ServerHealthStatus;
  showGrid: boolean;
  activeKitName?: string;
  shortcutCount: number;
  initialCategory?: PreferencesCategory;
  onChangePrefs: (updater: (prev: AppPreferences) => AppPreferences) => void;
  onToggleGrid: (visible: boolean) => void;
  onOpenShortcuts: () => void;
  onOpenSchemaGuide: () => void;
  onOpenAiDesigner: () => void;
  onResetWorkspace: () => void;
  onClose: () => void;
}

const CATEGORIES: { id: PreferencesCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'appearance', label: 'Appearance', icon: <IconSun /> },
  { id: 'canvas', label: 'Canvas & Snap', icon: <IconGrid /> },
  { id: 'ai', label: 'AI Designer', icon: <IconSparkles /> },
  { id: 'shortcuts', label: 'Shortcuts & Data', icon: <IconKeyboard /> },
];

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  prefs,
  serverHealth,
  showGrid,
  activeKitName,
  shortcutCount,
  initialCategory = 'appearance',
  onChangePrefs,
  onToggleGrid,
  onOpenShortcuts,
  onOpenSchemaGuide,
  onOpenAiDesigner,
  onResetWorkspace,
  onClose,
}) => {
  const [category, setCategory] = useState<PreferencesCategory>(initialCategory);
  const [confirmResetWorkspace, setConfirmResetWorkspace] = useState(false);
  const [resetPrefsDone, setResetPrefsDone] = useState(false);
  const [revealApiKey, setRevealApiKey] = useState(false);

  const aiPreset = getAiProviderPreset(prefs.aiProvider);
  const [customModelMode, setCustomModelMode] = useState(
    () => !aiPreset.suggestedModels.some((m) => m.id === prefs.aiModel)
  );

  useEffect(() => {
    setCustomModelMode(!aiPreset.suggestedModels.some((m) => m.id === prefs.aiModel));
  }, [aiPreset, prefs.aiModel]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const resetAllPreferences = () => {
    onChangePrefs(() => ({ ...DEFAULT_PREFERENCES }));
    onToggleGrid(DEFAULT_PREFERENCES.showGridDefault);
    setResetPrefsDone(true);
    window.setTimeout(() => setResetPrefsDone(false), 1800);
  };

  const handleProviderChange = (nextProvider: AiProviderId) => {
    const nextPreset = getAiProviderPreset(nextProvider);
    onChangePrefs((prev) => {
      const prevPreset = getAiProviderPreset(prev.aiProvider);
      const keepModel = nextPreset.suggestedModels.some((m) => m.id === prev.aiModel);
      const nextBaseUrl =
        nextProvider === 'builtin' || nextProvider === 'gemini-custom'
          ? ''
          : !prev.aiBaseUrl.trim() || prev.aiBaseUrl === prevPreset.defaultBaseUrl
            ? nextPreset.defaultBaseUrl
            : prev.aiBaseUrl;
      return {
        ...prev,
        aiProvider: nextProvider,
        aiModel: keepModel ? prev.aiModel : nextPreset.defaultModel,
        aiBaseUrl: nextBaseUrl,
      };
    });
    setCustomModelMode(false);
  };

  const activeAccentPreset = ACCENT_PRESETS.find(
    (p) => p.light.toUpperCase() === prefs.accentColor.toUpperCase()
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[760px] max-w-[94vw] h-[540px] max-h-[88vh] rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden flex flex-col"
      >
        {/* Top Title Bar */}
        <div className="flex items-center justify-between h-11 px-4 shrink-0">
          <span className="text-[12.5px] font-medium">Preferences</span>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-[4px] flex items-center justify-center hover:bg-[var(--bg-hover)]"
          >
            <IconClose />
          </button>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

        {/* Body: Left Category Rail + Right Settings Content */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Left Category Sidebar */}
          <nav
            aria-label="Preference Categories"
            className="sm:w-48 shrink-0 bg-[var(--bg-surface)] border-b sm:border-b-0 sm:border-r border-[var(--border-hairline)] p-2.5 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto panel-scroll"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onPointerDown={(e) => {
                    if (e.button === 0) setCategory(cat.id);
                  }}
                  onClick={() => setCategory(cat.id)}
                  className={`h-8.5 px-2.5 rounded-[6px] flex items-center gap-2.5 text-[12px] font-normal whitespace-nowrap shrink-0 active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className={active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}>
                    {cat.icon}
                  </span>
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Settings Panel */}
          <div className="flex-1 min-w-0 overflow-y-auto panel-scroll p-6 space-y-6">
            {category === 'appearance' && (
              <>
                <SectionHeader title="Appearance & Workspace" />

                <SettingCard>
                  <PrefRow
                    label="Color Theme"
                    description="Follow system appearance or lock Light / Dark mode."
                  >
                    <SlidingSegmentedControl
                      size="sm"
                      variant="accent"
                      value={prefs.theme}
                      options={[
                        { value: 'system', label: 'System' },
                        { value: 'light', label: 'Light' },
                        { value: 'dark', label: 'Dark' },
                      ]}
                      onChange={(val) => onChangePrefs((p) => ({ ...p, theme: val }))}
                      className="w-48"
                    />
                  </PrefRow>

                  <div className="border-t border-[var(--border-hairline)] pt-4 flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--text-primary)]">
                        UI Accent Color
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {activeAccentPreset ? activeAccentPreset.name : prefs.accentColor}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {ACCENT_PRESETS.map((preset) => {
                        const selected =
                          prefs.accentColor.toUpperCase() === preset.light.toUpperCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            title={preset.name}
                            aria-label={preset.name}
                            onClick={() =>
                              onChangePrefs((p) => ({ ...p, accentColor: preset.light }))
                            }
                            style={{ backgroundColor: preset.light }}
                            className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                              selected
                                ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--accent)] scale-105'
                                : 'hover:scale-105 opacity-90 hover:opacity-100'
                            }`}
                          >
                            {selected && <IconCheck className="w-3.5 h-3.5 text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-[var(--border-hairline)] pt-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[12px] font-medium text-[var(--text-primary)]">
                          UI Contrast
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          Adjust panel surface and border separation.
                        </div>
                      </div>
                      {prefs.uiContrast !== 0 && (
                        <button
                          type="button"
                          onClick={() => onChangePrefs((p) => ({ ...p, uiContrast: 0 }))}
                          className="text-[11px] text-[var(--accent)] hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <SliderField
                      label="Contrast"
                      value={prefs.uiContrast}
                      min={-50}
                      max={50}
                      unit="%"
                      onChange={(v) => onChangePrefs((p) => ({ ...p, uiContrast: v }))}
                    />
                  </div>

                  <div className="border-t border-[var(--border-hairline)] pt-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[12px] font-medium text-[var(--text-primary)]">
                          Display Size
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          Scale the entire workspace interface for high-DPI or 1080p screens.
                        </div>
                      </div>
                      {prefs.uiScale !== 100 && (
                        <button
                          type="button"
                          onClick={() => onChangePrefs((p) => ({ ...p, uiScale: 100 }))}
                          className="text-[11px] text-[var(--accent)] hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <SliderField
                      label="UI Scale"
                      value={prefs.uiScale}
                      min={90}
                      max={125}
                      step={5}
                      unit="%"
                      ticks={[90, 100, 110, 120, 125]}
                      onChange={(v) => onChangePrefs((p) => ({ ...p, uiScale: v }))}
                    />
                  </div>
                </SettingCard>

                <SettingCard>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--text-primary)]">
                        Panel Widths
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Adjust default sidebar widths in pixels.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onChangePrefs((p) => ({ ...p, leftWidth: 256, rightWidth: 258 }))
                      }
                      className="text-[11px] text-[var(--accent)] hover:underline"
                    >
                      Reset defaults
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <SliderField
                      label="Left Panel (Layers & Kits)"
                      value={prefs.leftWidth}
                      min={210}
                      max={380}
                      unit="px"
                      onChange={(v) => onChangePrefs((p) => ({ ...p, leftWidth: v }))}
                    />
                    <SliderField
                      label="Right Panel (Inspector)"
                      value={prefs.rightWidth}
                      min={228}
                      max={340}
                      unit="px"
                      onChange={(v) => onChangePrefs((p) => ({ ...p, rightWidth: v }))}
                    />
                  </div>
                </SettingCard>
              </>
            )}

            {category === 'canvas' && (
              <>
                <SectionHeader title="Canvas, Grid & Snapping" />

                <SettingCard>
                  <PrefRow
                    label="Show Pixel Grid"
                    description="Overlay 1px unit lines across the canvas viewport."
                  >
                    <CustomCheckbox
                      checked={showGrid}
                      onChange={(checked) => {
                        onToggleGrid(checked);
                        onChangePrefs((p) => ({ ...p, showGridDefault: checked }));
                      }}
                    />
                  </PrefRow>

                  <div className="border-t border-[var(--border-hairline)] pt-4 space-y-3.5">
                    <PrefRow
                      label="Smart Alignment Guides"
                      description="Snap layers to sibling edges and centers (hold Ctrl/Cmd to bypass)."
                    >
                      <CustomCheckbox
                        checked={prefs.snapToGuides}
                        onChange={(checked) =>
                          onChangePrefs((p) => ({ ...p, snapToGuides: checked }))
                        }
                      />
                    </PrefRow>

                    <SliderField
                      label="Snap Distance Threshold"
                      value={prefs.snapThresholdPx}
                      min={2}
                      max={16}
                      unit="px"
                      disabled={!prefs.snapToGuides}
                      onChange={(v) => onChangePrefs((p) => ({ ...p, snapThresholdPx: v }))}
                    />
                  </div>

                  <div className="border-t border-[var(--border-hairline)] pt-4 space-y-3.5">
                    <PrefRow
                      label="Smooth Scrolling"
                      description="Interpolate wheel and trackpad panning smoothly across the canvas."
                    >
                      <CustomCheckbox
                        checked={prefs.smoothScroll}
                        onChange={(checked) =>
                          onChangePrefs((p) => ({ ...p, smoothScroll: checked }))
                        }
                      />
                    </PrefRow>

                    <PrefRow
                      label="Smooth Zooming"
                      description="Interpolate Ctrl/Cmd + wheel zoom transitions smoothly at the cursor."
                    >
                      <CustomCheckbox
                        checked={prefs.smoothZoom}
                        onChange={(checked) =>
                          onChangePrefs((p) => ({ ...p, smoothZoom: checked }))
                        }
                      />
                    </PrefRow>
                  </div>
                </SettingCard>

                <SettingCard>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--text-primary)]">
                        Keyboard Movement (Nudge)
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Customize step distance when nudging selected layers with arrow keys.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onChangePrefs((p) => ({
                          ...p,
                          nudgeSmall: DEFAULT_PREFERENCES.nudgeSmall,
                          nudgeLarge: DEFAULT_PREFERENCES.nudgeLarge,
                        }))
                      }
                      className="text-[11px] text-[var(--accent)] hover:underline shrink-0"
                    >
                      Reset defaults
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <SliderField
                      label="Small Nudge"
                      kbdHint="Arrow"
                      value={prefs.nudgeSmall}
                      min={1}
                      max={5}
                      unit="px"
                      ticks={[1, 2, 3, 4, 5]}
                      onChange={(v) => onChangePrefs((p) => ({ ...p, nudgeSmall: v }))}
                    />
                    <SliderField
                      label="Large Nudge"
                      kbdHint="Shift + Arrow"
                      value={prefs.nudgeLarge}
                      min={4}
                      max={25}
                      unit="px"
                      ticks={[4, 10, 15, 20, 25]}
                      onChange={(v) => onChangePrefs((p) => ({ ...p, nudgeLarge: v }))}
                    />
                  </div>

                  <NudgeVisualPreview
                    nudgeSmall={prefs.nudgeSmall}
                    nudgeLarge={prefs.nudgeLarge}
                  />

                  <div className="border-t border-[var(--border-hairline)] pt-4 flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--text-primary)]">
                        Default New Page Background
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--text-muted)] mt-0.5">
                        {prefs.defaultPageBg}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {PAGE_BG_PRESETS.map((hex) => {
                        const active = prefs.defaultPageBg.toUpperCase() === hex.toUpperCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            title={hex}
                            onClick={() => onChangePrefs((p) => ({ ...p, defaultPageBg: hex }))}
                            style={{ backgroundColor: hex }}
                            className={`w-6.5 h-6.5 rounded-[5px] border transition-transform ${
                              active
                                ? 'border-[var(--accent)] ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--accent)] scale-105'
                                : 'border-[var(--border-strong)] hover:scale-105'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </SettingCard>
              </>
            )}

            {category === 'ai' && (
              <>
                <SectionHeader title="AI Designer & Providers" />

                <SettingCard>
                  {prefs.aiProvider === 'builtin' && serverHealth.checked && !serverHealth.online && (
                    <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-[6px] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[11px]">
                      <IconAlert className="shrink-0 mt-0.5" />
                      <span className="leading-[1.45]">
                        Backend server is not running. Built-in AI requires the local VectorFlow server (<code className="font-mono-num">npm run dev</code>) and is disabled in static deployments.
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                        Provider
                      </label>
                      <CustomSelect
                        value={prefs.aiProvider}
                        options={AI_PROVIDER_PRESETS.map((preset) => {
                          const builtinOffline =
                            preset.id === 'builtin' && serverHealth.checked && !serverHealth.online;
                          return {
                            value: preset.id,
                            label: builtinOffline ? `${preset.label} (Server Offline)` : preset.label,
                            disabled: builtinOffline,
                          };
                        })}
                        onChange={(val) => handleProviderChange(val as AiProviderId)}
                        triggerClassName="w-full h-8 px-2.5 flex items-center justify-between gap-2 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] text-[12px] text-[var(--text-primary)] cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                          Model
                        </label>
                        {customModelMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomModelMode(false);
                              onChangePrefs((p) => ({ ...p, aiModel: aiPreset.defaultModel }));
                            }}
                            className="text-[10.5px] text-[var(--accent)] hover:underline"
                          >
                            Use preset
                          </button>
                        )}
                      </div>
                      {!customModelMode ? (
                        <CustomSelect
                          value={prefs.aiModel}
                          options={[
                            ...aiPreset.suggestedModels.map((m) => ({
                              value: m.id,
                              label: m.label,
                            })),
                            { value: '__custom__', label: 'Custom model ID...' },
                          ]}
                          onChange={(val) => {
                            if (val === '__custom__') {
                              setCustomModelMode(true);
                            } else {
                              onChangePrefs((p) => ({ ...p, aiModel: String(val) }));
                            }
                          }}
                          triggerClassName="w-full h-8 px-2.5 flex items-center justify-between gap-2 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] text-[11.5px] font-mono-num text-[var(--text-primary)] cursor-pointer"
                        />
                      ) : (
                        <input
                          type="text"
                          value={prefs.aiModel}
                          onChange={(e) =>
                            onChangePrefs((p) => ({ ...p, aiModel: e.target.value }))
                          }
                          placeholder="e.g. meta/llama-3.3-70b-instruct"
                          className="w-full h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[11.5px] font-mono-num"
                        />
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-[var(--text-muted)] m-0">
                    {aiPreset.description}
                  </p>

                  {prefs.aiProvider !== 'builtin' && (
                    <div className="border-t border-[var(--border-hairline)] pt-3.5 space-y-3">
                      {prefs.aiProvider !== 'gemini-custom' && (
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                            API Base URL
                          </label>
                          <input
                            type="url"
                            value={prefs.aiBaseUrl}
                            onChange={(e) =>
                              onChangePrefs((p) => ({ ...p, aiBaseUrl: e.target.value }))
                            }
                            placeholder={aiPreset.defaultBaseUrl}
                            className="w-full h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[11.5px] font-mono-num"
                          />
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                          API Key (stored locally in your browser)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type={revealApiKey ? 'text' : 'password'}
                            value={prefs.aiApiKey}
                            onChange={(e) =>
                              onChangePrefs((p) => ({ ...p, aiApiKey: e.target.value }))
                            }
                            placeholder={aiPreset.keyPlaceholder || 'Enter API key'}
                            className="flex-1 h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[11.5px] font-mono-num"
                          />
                          <button
                            type="button"
                            title={revealApiKey ? 'Hide key' : 'Show key'}
                            onClick={() => setRevealApiKey((v) => !v)}
                            className="w-8 h-8 rounded-[6px] flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[var(--text-secondary)] shrink-0"
                          >
                            {revealApiKey ? <IconEyeOff /> : <IconEye />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </SettingCard>

                <SettingCard>
                  <PrefRow
                    label="Match Active Kit Color Palette"
                    description={`Pass ${activeKitName ? `"${activeKitName}"` : 'active kit'} color tokens to AI prompts by default.`}
                  >
                    <CustomCheckbox
                      checked={prefs.aiMatchPalette}
                      onChange={(checked) =>
                        onChangePrefs((p) => ({ ...p, aiMatchPalette: checked }))
                      }
                    />
                  </PrefRow>

                  <div className="border-t border-[var(--border-hairline)] pt-4">
                    <PrefRow
                      label="Auto-Fit Canvas After Generation"
                      description="Center camera bounds automatically when applying a generated page or project."
                    >
                      <CustomCheckbox
                        checked={prefs.aiAutoFitCamera}
                        onChange={(checked) =>
                          onChangePrefs((p) => ({ ...p, aiAutoFitCamera: checked }))
                        }
                      />
                    </PrefRow>
                  </div>
                </SettingCard>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAiDesigner();
                    }}
                    className="h-8 px-3 rounded-[6px] flex items-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[11.5px] font-medium"
                  >
                    <IconSparkles />
                    <span>Open AI Designer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSchemaGuide();
                    }}
                    className="h-8 px-3 rounded-[6px] flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11.5px]"
                  >
                    <IconCode />
                    <span>View Schema Guide</span>
                  </button>
                </div>
              </>
            )}

            {category === 'shortcuts' && (
              <>
                <SectionHeader title="Shortcuts & Local Storage" />

                <SettingCard>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--text-primary)]">
                        Keyboard Shortcuts
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {shortcutCount} customizable tool, arrange, view, and file bindings.
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-1.5 flex items-center gap-2 flex-wrap">
                        <span>
                          Nudge steps:{' '}
                          <span className="font-mono-num text-[var(--text-primary)]">
                            {prefs.nudgeSmall}px
                          </span>{' '}
                          / Shift{' '}
                          <span className="font-mono-num text-[var(--text-primary)]">
                            {prefs.nudgeLarge}px
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setCategory('canvas')}
                          className="text-[11px] text-[var(--accent)] hover:underline"
                        >
                          Adjust nudge sliders
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenShortcuts();
                      }}
                      className="h-8 px-3 rounded-[6px] flex items-center gap-1.5 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11.5px] font-medium shrink-0"
                    >
                      <IconKeyboard />
                      <span>Customize...</span>
                    </button>
                  </div>
                </SettingCard>

                <SettingCard>
                  <div>
                    <div className="text-[12px] font-medium text-[var(--text-primary)]">
                      Reset &amp; Recovery
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Your project autosaves locally to IndexedDB after every edit.
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={resetAllPreferences}
                      className="h-8 px-3 rounded-[6px] flex items-center gap-1.5 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[11.5px]"
                    >
                      {resetPrefsDone && <IconCheck className="text-[var(--accent)]" />}
                      <span>{resetPrefsDone ? 'Preferences Restored' : 'Restore Default Preferences'}</span>
                    </button>

                    {!confirmResetWorkspace ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetWorkspace(true)}
                        className="h-8 px-3 rounded-[6px] bg-[#DC2626]/10 border border-[#DC2626]/30 hover:bg-[#DC2626] hover:text-white text-[#DC2626] text-[11.5px] font-medium transition-colors"
                      >
                        Reset Workspace to Starter...
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] bg-[#DC2626]/10 border border-[#DC2626]/30 text-[11px]">
                        <IconAlert className="text-[#DC2626] shrink-0" />
                        <span className="text-[#DC2626]">Replace current canvas?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onResetWorkspace();
                            setConfirmResetWorkspace(false);
                            onClose();
                          }}
                          className="h-6 px-2 rounded-[4px] bg-[#DC2626] text-white text-[10.5px] font-medium"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetWorkspace(false)}
                          className="h-6 px-2 rounded-[4px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] text-[10.5px]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </SettingCard>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const SectionHeader: React.FC<{ title: string }> = ({ title }) => (
  <div>
    <h3 className="text-[18px] leading-[24px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] m-0">
      {title}
    </h3>
  </div>
);

const SettingCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="p-4 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-4">
    {children}
  </div>
);

const PrefRow: React.FC<{
  label: string;
  description: string;
  children: React.ReactNode;
}> = ({ label, description, children }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="text-[12px] font-medium text-[var(--text-primary)]">{label}</div>
      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{description}</div>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const SliderField: React.FC<{
  label: string;
  kbdHint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  ticks?: number[];
  disabled?: boolean;
  onChange: (val: number) => void;
}> = ({ label, kbdHint, value, min, max, step = 1, unit, ticks, disabled, onChange }) => {
  const span = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));

  return (
    <div className={`space-y-2 ${disabled ? 'opacity-45 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="text-[var(--text-secondary)] font-medium truncate">{label}</span>
          {kbdHint && (
            <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] font-mono-num text-[9.5px] text-[var(--text-muted)] leading-none shrink-0">
              {kbdHint}
            </kbd>
          )}
        </span>
        <span className="font-mono-num text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] shrink-0">
          {value} {unit}
        </span>
      </div>

      {/* Custom visual track + accessible native range input */}
      <div className="relative h-5 flex items-center group">
        <div className="relative w-full h-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-hidden">
          <div
            style={{ width: `${pct}%` }}
            className="h-full rounded-full bg-[var(--accent)]"
          />
        </div>

        {/* Visual thumb */}
        <div
          aria-hidden="true"
          style={{ left: `${pct}%` }}
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[var(--accent)] shadow-xs pointer-events-none transition-transform duration-100 group-hover:scale-110 group-focus-within:scale-115 group-focus-within:ring-2 group-focus-within:ring-[var(--accent-soft)]"
        />

        <input
          type="range"
          aria-label={kbdHint ? `${label} (${kbdHint})` : label}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
        />
      </div>

      {ticks && ticks.length > 0 && (
        <div className="flex items-center justify-between px-0.5">
          {ticks.map((t) => {
            const active = t === value;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onChange(t)}
                className={`font-mono-num text-[9.5px] leading-none px-1 py-0.5 rounded-[3px] transition-colors ${
                  active
                    ? 'text-[var(--accent)] font-semibold bg-[var(--accent-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t}
                {unit}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const NudgeVisualPreview: React.FC<{
  nudgeSmall: number;
  nudgeLarge: number;
}> = ({ nudgeSmall, nudgeLarge }) => {
  const [offset, setOffset] = useState(0);
  const [lastMode, setLastMode] = useState<'small' | 'large' | null>(null);

  const nudgeBy = (delta: number, mode: 'small' | 'large') => {
    setLastMode(mode);
    setOffset((prev) => Math.max(-40, Math.min(80, prev + delta)));
  };

  // Magnify 1px steps visibly inside the compact preview strip (1px -> 2px visual scale)
  const scale = 2;

  return (
    <div className="rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          Step Distance Preview
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title={`Nudge left ${nudgeSmall}px`}
            onClick={() => nudgeBy(-nudgeSmall, 'small')}
            className="h-6 px-2 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] font-mono-num text-[var(--text-primary)]"
          >
            ← {nudgeSmall}px
          </button>
          <button
            type="button"
            title={`Nudge right ${nudgeSmall}px`}
            onClick={() => nudgeBy(nudgeSmall, 'small')}
            className="h-6 px-2 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[10.5px] font-mono-num text-[var(--text-primary)]"
          >
            {nudgeSmall}px →
          </button>
          <button
            type="button"
            title={`Large nudge right ${nudgeLarge}px`}
            onClick={() => nudgeBy(nudgeLarge, 'large')}
            className="h-6 px-2 rounded-[4px] bg-[var(--accent-soft)] border border-[var(--accent)]/30 hover:bg-[var(--accent)] hover:text-white text-[10.5px] font-mono-num text-[var(--accent)] transition-colors"
          >
            Shift +{nudgeLarge}px →
          </button>
          {offset !== 0 && (
            <button
              type="button"
              onClick={() => {
                setOffset(0);
                setLastMode(null);
              }}
              className="h-6 px-2 rounded-[4px] hover:bg-[var(--bg-hover)] text-[10.5px] text-[var(--text-muted)]"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Visual step comparison tracks */}
      <div className="space-y-2">
        <div className="flex items-center gap-2.5 text-[10.5px]">
          <span className="w-24 text-[var(--text-muted)] shrink-0">Small step</span>
          <div className="flex-1 h-4 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center px-1.5 relative overflow-hidden">
            <div
              style={{ width: `${Math.max(4, nudgeSmall * scale)}px` }}
              className="h-1.5 rounded-full bg-[var(--text-secondary)] transition-[width] duration-120"
            />
          </div>
          <span className="w-10 text-right font-mono-num text-[var(--text-primary)] shrink-0">
            {nudgeSmall}px
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-[10.5px]">
          <span className="w-24 text-[var(--text-muted)] shrink-0">Large step</span>
          <div className="flex-1 h-4 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center px-1.5 relative overflow-hidden">
            <div
              style={{ width: `${Math.max(8, nudgeLarge * scale)}px` }}
              className="h-1.5 rounded-full bg-[var(--accent)] transition-[width] duration-120"
            />
          </div>
          <span className="w-10 text-right font-mono-num text-[var(--text-primary)] shrink-0">
            {nudgeLarge}px
          </span>
        </div>
      </div>

      {/* Interactive micro-canvas */}
      <div
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--border-hairline) 1px, transparent 1px), linear-gradient(to bottom, var(--border-hairline) 1px, transparent 1px)',
          backgroundSize: '10px 10px',
        }}
        className="relative h-12 rounded-[5px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-12"
      >
        {/* Origin outline */}
        <div className="w-7 h-7 rounded-[4px] border border-dashed border-[var(--border-strong)] pointer-events-none" />
        {/* Movable layer preview */}
        <div
          style={{ transform: `translateX(${offset * scale}px)` }}
          className={`absolute left-12 w-7 h-7 rounded-[4px] border-2 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center font-mono-num text-[9px] font-semibold ${
            lastMode === 'large'
              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
              : 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
          }`}
        >
          {offset >= 0 ? `+${offset}` : offset}
        </div>
        <span className="ml-auto font-mono-num text-[10px] text-[var(--text-muted)] bg-[var(--bg-panel)]/90 px-1.5 py-0.5 rounded-[3px] border border-[var(--border-hairline)]">
          Δ {offset}px
        </span>
      </div>
    </div>
  );
};
