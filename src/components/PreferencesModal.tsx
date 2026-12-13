import React, { useEffect, useMemo, useState } from 'react';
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
import { CustomSelect, SlidingSegmentedControl } from './Controls';
import {
  IconAlert,
  IconCheck,
  IconClose,
  IconCode,
  IconEye,
  IconEyeOff,
  IconGrid,
  IconKeyboard,
  IconSearch,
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

interface CategoryItem {
  id: PreferencesCategory;
  label: string;
  icon: React.ReactNode;
  group: 1 | 2;
  keywords: string[];
}

const CATEGORIES: CategoryItem[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    icon: <IconSun />,
    group: 1,
    keywords: ['theme', 'dark', 'light', 'system', 'accent', 'color', 'contrast', 'scale', 'display', 'size', 'panel', 'width'],
  },
  {
    id: 'canvas',
    label: 'Canvas & Snap',
    icon: <IconGrid />,
    group: 1,
    keywords: ['grid', 'pixel', 'snap', 'guides', 'alignment', 'scroll', 'zoom', 'smooth', 'nudge', 'arrow', 'page', 'background'],
  },
  {
    id: 'ai',
    label: 'AI Designer',
    icon: <IconSparkles />,
    group: 2,
    keywords: ['ai', 'provider', 'model', 'gemini', 'api', 'key', 'url', 'palette', 'kit', 'camera', 'fit', 'schema'],
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts & Data',
    icon: <IconKeyboard />,
    group: 2,
    keywords: ['shortcut', 'keyboard', 'keybinding', 'reset', 'restore', 'storage', 'recovery', 'workspace'],
  },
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
  const [searchQuery, setSearchQuery] = useState('');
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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingCategories = useMemo(() => {
    if (!normalizedQuery) return null;
    return CATEGORIES.filter(
      (cat) =>
        cat.label.toLowerCase().includes(normalizedQuery) ||
        cat.keywords.some((kw) => kw.includes(normalizedQuery))
    ).map((cat) => cat.id);
  }, [normalizedQuery]);

  const isCategoryVisible = (id: PreferencesCategory) => {
    if (!matchingCategories) return category === id;
    return matchingCategories.includes(id);
  };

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

  const group1 = CATEGORIES.filter((c) => c.group === 1);
  const group2 = CATEGORIES.filter((c) => c.group === 2);

  const renderCategoryButton = (cat: CategoryItem) => {
    const active = !normalizedQuery && category === cat.id;
    const matched = normalizedQuery ? matchingCategories?.includes(cat.id) : false;
    return (
      <button
        key={cat.id}
        type="button"
        onPointerDown={(e) => {
          if (e.button === 0) {
            setCategory(cat.id);
            setSearchQuery('');
          }
        }}
        onClick={() => {
          setCategory(cat.id);
          setSearchQuery('');
        }}
        className={`h-9 pl-2.5 pr-3 rounded-[0.5em] flex items-center gap-2.5 text-[0.9583rem] font-normal whitespace-nowrap shrink-0 transition-colors duration-120 ${
          active
            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
            : matched
              ? 'bg-[var(--bg-hover)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)]'
        }`}
      >
        <span className={active || matched ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}>
          {cat.icon}
        </span>
        <span className="[text-box:trim-both_cap_alphabetic]">{cat.label}</span>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[62rem] max-w-[94vw] h-[48rem] max-h-[88vh] rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden flex flex-col"
      >
        {/* Top Title Bar — title text on left, close button on right (no titlebar icon) */}
        <div className="flex items-center justify-between h-13 px-6 shrink-0 border-b border-[var(--border-hairline)]">
          <h2
            id="settings-modal-title"
            className="text-[1.1667rem] font-semibold text-[var(--text-primary)] m-0"
          >
            Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="w-7 h-7 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <IconClose />
          </button>
        </div>

        {/* Body: Left Search + Category Rail | Right Settings Content */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Left Sidebar */}
          <aside className="sm:w-56 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--border-hairline)] p-3.5 flex flex-col gap-3 bg-[var(--bg-panel)]">
            {/* Search Box */}
            <div className="relative flex items-center">
              <span className="absolute left-2.5 text-[var(--text-muted)] pointer-events-none">
                <IconSearch />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                aria-label="Search settings"
                className="w-full h-8.5 pl-8 pr-7 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 w-5 h-5 rounded-[0.3333em] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <IconClose className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Category Links */}
            <nav
              aria-label="Settings Categories"
              className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto panel-scroll"
            >
              {group1.map(renderCategoryButton)}
              <hr className="hidden sm:block my-1.5 border-0 border-t border-[var(--border-hairline)]" />
              {group2.map(renderCategoryButton)}
            </nav>
          </aside>

          {/* Right Settings Content */}
          <div className="flex-1 min-w-0 overflow-y-auto panel-scroll px-8 py-6">
            <div className="max-w-[42rem] space-y-8">
              {matchingCategories && matchingCategories.length === 0 && (
                <div className="py-12 text-center space-y-2">
                  <div className="text-[1rem] font-medium text-[var(--text-primary)]">
                    No matching settings
                  </div>
                  <div className="text-[0.9167rem] text-[var(--text-muted)]">
                    No settings matched &ldquo;{searchQuery}&rdquo;. Try another keyword.
                  </div>
                </div>
              )}

              {isCategoryVisible('appearance') && (
                <section className="space-y-6">
                  <div>
                    <SectionHeading title="Appearance" />
                    <div className="divide-y divide-[var(--border-hairline)]">
                      <SettingRow label="Color theme">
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
                      </SettingRow>

                      <SettingRow label="Accent color">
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
                                    ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-panel)] ring-[var(--accent)] scale-105'
                                    : 'hover:scale-105 opacity-90 hover:opacity-100'
                                }`}
                              >
                                {selected && <IconCheck className="w-3.5 h-3.5 text-white" />}
                              </button>
                            );
                          })}
                        </div>
                      </SettingRow>

                      <SettingRow label="UI contrast">
                        <div className="flex items-center gap-3">
                          {prefs.uiContrast !== 0 && (
                            <button
                              type="button"
                              onClick={() => onChangePrefs((p) => ({ ...p, uiContrast: 0 }))}
                              className="inline-flex items-center min-h-[1.167rem] text-[0.875rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]"
                            >
                              Reset
                            </button>
                          )}
                          <SliderField
                            value={prefs.uiContrast}
                            min={-50}
                            max={50}
                            unit="%"
                            onChange={(v) => onChangePrefs((p) => ({ ...p, uiContrast: v }))}
                            className="w-48"
                          />
                        </div>
                      </SettingRow>

                      <SettingRow label="Display size">
                        <div className="flex items-center gap-3">
                          {prefs.uiScale !== 100 && (
                            <button
                              type="button"
                              onClick={() => onChangePrefs((p) => ({ ...p, uiScale: 100 }))}
                              className="inline-flex items-center min-h-[1.167rem] text-[0.875rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]"
                            >
                              Reset
                            </button>
                          )}
                          <SliderField
                            value={prefs.uiScale}
                            min={90}
                            max={125}
                            step={5}
                            unit="%"
                            onChange={(v) => onChangePrefs((p) => ({ ...p, uiScale: v }))}
                            className="w-48"
                          />
                        </div>
                      </SettingRow>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <SectionHeading title="Panels" />
                      {(prefs.leftWidth !== DEFAULT_PREFERENCES.leftWidth ||
                        prefs.rightWidth !== DEFAULT_PREFERENCES.rightWidth) && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangePrefs((p) => ({
                              ...p,
                              leftWidth: DEFAULT_PREFERENCES.leftWidth,
                              rightWidth: DEFAULT_PREFERENCES.rightWidth,
                            }))
                          }
                          className="inline-flex items-center min-h-[1.167rem] text-[0.875rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-[var(--border-hairline)]">
                      <SettingRow label="Left sidebar width">
                        <SliderField
                          value={prefs.leftWidth}
                          min={160}
                          max={720}
                          unit="px"
                          onChange={(v) => onChangePrefs((p) => ({ ...p, leftWidth: v }))}
                          className="w-48"
                        />
                      </SettingRow>
                      <SettingRow label="Right inspector width">
                        <SliderField
                          value={prefs.rightWidth}
                          min={200}
                          max={720}
                          unit="px"
                          onChange={(v) => onChangePrefs((p) => ({ ...p, rightWidth: v }))}
                          className="w-48"
                        />
                      </SettingRow>
                    </div>
                  </div>
                </section>
              )}

              {isCategoryVisible('canvas') && (
                <section className="space-y-6">
                  <div>
                    <SectionHeading title="Canvas & Snapping" />
                    <div className="divide-y divide-[var(--border-hairline)]">
                      <SettingRow label="Show pixel grid">
                        <ToggleSwitch
                          checked={showGrid}
                          label="Show pixel grid"
                          onChange={(checked) => {
                            onToggleGrid(checked);
                            onChangePrefs((p) => ({ ...p, showGridDefault: checked }));
                          }}
                        />
                      </SettingRow>

                      <SettingRow label="Smart alignment guides">
                        <ToggleSwitch
                          checked={prefs.snapToGuides}
                          label="Smart alignment guides"
                          onChange={(checked) =>
                            onChangePrefs((p) => ({ ...p, snapToGuides: checked }))
                          }
                        />
                      </SettingRow>

                      {prefs.snapToGuides && (
                        <SettingRow label="Snap threshold">
                          <SliderField
                            value={prefs.snapThresholdPx}
                            min={2}
                            max={16}
                            unit="px"
                            onChange={(v) => onChangePrefs((p) => ({ ...p, snapThresholdPx: v }))}
                            className="w-48"
                          />
                        </SettingRow>
                      )}

                      <SettingRow label="Smooth scrolling">
                        <ToggleSwitch
                          checked={prefs.smoothScroll}
                          label="Smooth scrolling"
                          onChange={(checked) =>
                            onChangePrefs((p) => ({ ...p, smoothScroll: checked }))
                          }
                        />
                      </SettingRow>

                      <SettingRow label="Smooth zooming">
                        <ToggleSwitch
                          checked={prefs.smoothZoom}
                          label="Smooth zooming"
                          onChange={(checked) =>
                            onChangePrefs((p) => ({ ...p, smoothZoom: checked }))
                          }
                        />
                      </SettingRow>

                      <SettingRow label="New page background">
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
                                className={`w-6.5 h-6.5 rounded-[0.4167em] border transition-transform ${
                                  active
                                    ? 'border-[var(--accent)] ring-2 ring-offset-2 ring-offset-[var(--bg-panel)] ring-[var(--accent)] scale-105'
                                    : 'border-[var(--border-strong)] hover:scale-105'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </SettingRow>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <SectionHeading title="Nudge Distance" />
                      {(prefs.nudgeSmall !== DEFAULT_PREFERENCES.nudgeSmall ||
                        prefs.nudgeLarge !== DEFAULT_PREFERENCES.nudgeLarge) && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangePrefs((p) => ({
                              ...p,
                              nudgeSmall: DEFAULT_PREFERENCES.nudgeSmall,
                              nudgeLarge: DEFAULT_PREFERENCES.nudgeLarge,
                            }))
                          }
                          className="inline-flex items-center min-h-[1.167rem] text-[0.875rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-[var(--border-hairline)]">
                      <SettingRow label="Small nudge (Arrow)">
                        <SliderField
                          value={prefs.nudgeSmall}
                          min={1}
                          max={5}
                          unit="px"
                          onChange={(v) => onChangePrefs((p) => ({ ...p, nudgeSmall: v }))}
                          className="w-48"
                        />
                      </SettingRow>
                      <SettingRow label="Large nudge (Shift + Arrow)">
                        <SliderField
                          value={prefs.nudgeLarge}
                          min={4}
                          max={25}
                          unit="px"
                          onChange={(v) => onChangePrefs((p) => ({ ...p, nudgeLarge: v }))}
                          className="w-48"
                        />
                      </SettingRow>
                    </div>
                  </div>
                </section>
              )}

              {isCategoryVisible('ai') && (
                <section className="space-y-6">
                  <div>
                    <SectionHeading title="AI Designer" />
                    <div className="divide-y divide-[var(--border-hairline)]">
                      <SettingRow
                        label="Enable AI features"
                        description="Show AI Designer, AI Image, AI Search, and AI Kit generation tools across the workspace."
                      >
                        <ToggleSwitch
                          checked={prefs.aiEnabled}
                          label="Enable AI features"
                          onChange={(v) => onChangePrefs((p) => ({ ...p, aiEnabled: v }))}
                        />
                      </SettingRow>

                      {prefs.aiEnabled && (
                        <>
                          <div className="py-4 space-y-4">
                            {prefs.aiProvider === 'builtin' &&
                              serverHealth.checked &&
                              !serverHealth.online && (
                                <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-[0.5em] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[0.9167rem]">
                                  <IconAlert className="shrink-0 mt-0.5" />
                                  <span className="leading-[1.45]">
                                    Backend server is not running. Built-in AI requires the local
                                    VectorFlow server (<code className="font-mono-num">npm run dev</code>)
                                    and is disabled in static deployments.
                                  </span>
                                </div>
                              )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-1.5">
                                <label className="block text-[0.9167rem] font-medium text-[var(--text-secondary)]">
                                  Provider
                                </label>
                                <CustomSelect
                                  value={prefs.aiProvider}
                                  options={AI_PROVIDER_PRESETS.map((preset) => {
                                    const builtinOffline =
                                      preset.id === 'builtin' &&
                                      serverHealth.checked &&
                                      !serverHealth.online;
                                    return {
                                      value: preset.id,
                                      label: builtinOffline
                                        ? `${preset.label} (Server Offline)`
                                        : preset.label,
                                      disabled: builtinOffline,
                                    };
                                  })}
                                  onChange={(val) => handleProviderChange(val as AiProviderId)}
                                  triggerClassName="w-full h-8.5 pl-3 pr-2 flex items-center justify-between gap-2 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] text-[0.9583rem] text-[var(--text-primary)] cursor-pointer"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <label className="block text-[0.9167rem] font-medium text-[var(--text-secondary)]">
                                    Model
                                  </label>
                                  {customModelMode && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCustomModelMode(false);
                                        onChangePrefs((p) => ({
                                          ...p,
                                          aiModel: aiPreset.defaultModel,
                                        }));
                                      }}
                                      className="inline-flex items-center min-h-[1.167rem] text-[0.875rem] text-[var(--accent)] hover:underline [text-box:trim-both_cap_alphabetic]"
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
                                    triggerClassName="w-full h-8.5 pl-3 pr-2 flex items-center justify-between gap-2 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] text-[0.9167rem] font-mono-num text-[var(--text-primary)] cursor-pointer"
                                  />
                                ) : (
                                  <input
                                    type="text"
                                    value={prefs.aiModel}
                                    onChange={(e) =>
                                      onChangePrefs((p) => ({ ...p, aiModel: e.target.value }))
                                    }
                                    placeholder="e.g. meta/llama-3.3-70b-instruct"
                                    className="w-full h-8.5 px-3 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] font-mono-num"
                                  />
                                )}
                              </div>
                            </div>

                            <p className="text-[0.875rem] text-[var(--text-muted)] m-0">
                              {aiPreset.description}
                            </p>

                            {prefs.aiProvider !== 'builtin' && (
                              <div className="pt-2 space-y-3">
                                {prefs.aiProvider !== 'gemini-custom' && (
                                  <div className="space-y-1.5">
                                    <label className="block text-[0.9167rem] font-medium text-[var(--text-secondary)]">
                                      API Base URL
                                    </label>
                                    <input
                                      type="url"
                                      value={prefs.aiBaseUrl}
                                      onChange={(e) =>
                                        onChangePrefs((p) => ({ ...p, aiBaseUrl: e.target.value }))
                                      }
                                      placeholder={aiPreset.defaultBaseUrl}
                                      className="w-full h-8.5 px-3 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] font-mono-num"
                                    />
                                  </div>
                                )}

                                <div className="space-y-1.5">
                                  <label className="block text-[0.9167rem] font-medium text-[var(--text-secondary)]">
                                    API Key (stored locally in your browser)
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type={revealApiKey ? 'text' : 'password'}
                                      value={prefs.aiApiKey}
                                      onChange={(e) =>
                                        onChangePrefs((p) => ({ ...p, aiApiKey: e.target.value }))
                                      }
                                      placeholder={aiPreset.keyPlaceholder || 'Enter API key'}
                                      className="flex-1 h-8.5 px-3 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem] font-mono-num"
                                    />
                                    <button
                                      type="button"
                                      title={revealApiKey ? 'Hide key' : 'Show key'}
                                      onClick={() => setRevealApiKey((v) => !v)}
                                      className="w-8.5 h-8.5 rounded-[0.5em] flex items-center justify-center bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] shrink-0"
                                    >
                                      {revealApiKey ? <IconEyeOff /> : <IconEye />}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>

                          <SettingRow
                            label="Match active kit color palette"
                            description={`Pass ${activeKitName ? `"${activeKitName}"` : 'active kit'} color tokens to AI prompts by default.`}
                          >
                            <ToggleSwitch
                              checked={prefs.aiMatchPalette}
                              label="Match active kit color palette"
                              onChange={(checked) =>
                                onChangePrefs((p) => ({ ...p, aiMatchPalette: checked }))
                              }
                            />
                          </SettingRow>

                          <SettingRow
                            label="Auto-fit canvas after generation"
                            description="Center camera bounds automatically when applying a generated page or project."
                          >
                            <ToggleSwitch
                              checked={prefs.aiAutoFitCamera}
                              label="Auto-fit canvas after generation"
                              onChange={(checked) =>
                                onChangePrefs((p) => ({ ...p, aiAutoFitCamera: checked }))
                              }
                            />
                          </SettingRow>

                          <div className="pt-4 flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenAiDesigner();
                              }}
                              className="h-8.5 pl-[11px] pr-3.5 rounded-[0.5em] flex items-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[0.9167rem] font-medium transition-colors"
                            >
                              <IconSparkles />
                              <span className="[text-box:trim-both_cap_alphabetic]">Open AI Designer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenSchemaGuide();
                              }}
                              className="h-8.5 pl-3 pr-3.5 rounded-[0.5em] flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium text-[var(--text-primary)] transition-colors"
                            >
                              <IconCode />
                              <span className="[text-box:trim-both_cap_alphabetic]">View Schema Guide</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {isCategoryVisible('shortcuts') && (
                <section className="space-y-6">
                  <div>
                    <SectionHeading title="Shortcuts & Data" />
                    <div className="divide-y divide-[var(--border-hairline)]">
                      <SettingRow
                        label="Keyboard shortcuts"
                        description={`${shortcutCount} customizable tool, arrange, view, and file bindings.`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenShortcuts();
                          }}
                          className="h-8 pl-3 pr-3.5 rounded-[0.5em] flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium text-[var(--text-primary)] transition-colors shrink-0"
                        >
                          <IconKeyboard />
                          <span className="[text-box:trim-both_cap_alphabetic]">Customize</span>
                        </button>
                      </SettingRow>

                      <SettingRow
                        label="Restore default preferences"
                        description="Reset theme, grid, snapping, nudge distances, and AI options."
                      >
                        <button
                          type="button"
                          onClick={resetAllPreferences}
                          className={`h-8 ${resetPrefsDone ? 'pl-[11px] pr-3.5' : 'px-3.5'} rounded-[0.5em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium text-[var(--text-primary)] transition-colors shrink-0`}
                        >
                          {resetPrefsDone && <IconCheck className="text-[var(--accent)]" />}
                          <span className="[text-box:trim-both_cap_alphabetic]">{resetPrefsDone ? 'Restored' : 'Restore defaults'}</span>
                        </button>
                      </SettingRow>

                      <SettingRow
                        label="Reset workspace to starter"
                        description="Your project autosaves locally to IndexedDB after every edit."
                      >
                        {!confirmResetWorkspace ? (
                          <button
                            type="button"
                            onClick={() => setConfirmResetWorkspace(true)}
                            className="h-8 px-3.5 rounded-[0.5em] inline-flex items-center justify-center bg-[#DC2626]/10 border border-[#DC2626]/30 hover:bg-[#DC2626] hover:text-white text-[#DC2626] text-[0.9167rem] font-medium transition-colors shrink-0"
                          >
                            <span className="[text-box:trim-both_cap_alphabetic]">Reset workspace</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[0.5em] bg-[#DC2626]/10 border border-[#DC2626]/30 text-[0.875rem]">
                            <IconAlert className="text-[#DC2626] shrink-0" />
                            <span className="text-[#DC2626]">Replace canvas?</span>
                            <button
                              type="button"
                              onClick={() => {
                                onResetWorkspace();
                                setConfirmResetWorkspace(false);
                                onClose();
                              }}
                              className="h-6 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[#DC2626] text-white text-[0.8333rem] font-medium"
                            >
                              <span className="[text-box:trim-both_cap_alphabetic]">Confirm</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetWorkspace(false)}
                              className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] text-[0.8333rem]"
                            >
                              <span className="[text-box:trim-both_cap_alphabetic]">Cancel</span>
                            </button>
                          </div>
                        )}
                      </SettingRow>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const SectionHeading: React.FC<{ title: string }> = ({ title }) => (
  <h3 className="text-[1.1667rem] font-semibold text-[var(--text-primary)] m-0 pb-2">
    {title}
  </h3>
);

const SettingRow: React.FC<{
  label: string;
  description?: string;
  monoDescription?: boolean;
  children: React.ReactNode;
}> = ({ label, description, monoDescription, children }) => (
  <div className="py-3.5 flex items-center justify-between gap-6">
    <div className="min-w-0">
      <div className="text-[1rem] font-medium text-[var(--text-primary)]">{label}</div>
      {description && (
        <div
          className={`text-[0.9167rem] text-[var(--text-secondary)] mt-0.5 ${
            monoDescription ? 'font-mono-num' : ''
          }`}
        >
          {description}
        </div>
      )}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const ToggleSwitch: React.FC<{
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}> = ({ checked, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex items-center w-10 h-5.5 rounded-full transition-colors duration-150 cursor-pointer ${
      checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
    }`}
  >
    <span
      aria-hidden="true"
      className={`inline-block w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
        checked ? 'translate-x-[1.35rem]' : 'translate-x-[0.2rem]'
      }`}
    />
  </button>
);

const SliderField: React.FC<{
  label?: string;
  kbdHint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  ticks?: number[];
  disabled?: boolean;
  className?: string;
  onChange: (val: number) => void;
}> = ({ label, kbdHint, value, min, max, step = 1, unit, disabled, className, onChange }) => {
  const [isDragging, setIsDragging] = useState(false);
  const span = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));

  useEffect(() => {
    if (!isDragging) return;
    const stop = () => setIsDragging(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [isDragging]);

  return (
    <div className={`${label ? 'space-y-2' : 'flex items-center gap-3'} ${disabled ? 'opacity-45 pointer-events-none' : ''} ${className ?? ''}`}>
      {label ? (
        <div className="flex items-center justify-between gap-2 text-[0.9167rem]">
          <span className="text-[var(--text-secondary)] font-medium truncate">
            {label}
            {kbdHint && (
              <span className="text-[var(--text-muted)] font-normal ml-1.5">· {kbdHint}</span>
            )}
          </span>
          <span className="text-[0.9167rem] font-mono-num font-medium text-[var(--text-primary)] shrink-0">
            {value} {unit}
          </span>
        </div>
      ) : null}

      {/* Custom visual track + accessible native range input */}
      <div className={`relative h-7 flex items-center group ${label ? '' : 'flex-1 min-w-0'}`}>
        <div
          className={`relative w-full rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-hidden transition-[height] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDragging ? 'h-6' : 'h-1.5 group-active:h-6'
          }`}
        >
          <div
            style={{
              width: isDragging ? `clamp(1.5rem, ${pct}%, 100%)` : `${pct}%`,
            }}
            className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-75 ease-out"
          />
        </div>

        {/* Visual thumb */}
        <div
          aria-hidden="true"
          style={{
            left: isDragging ? `clamp(0.75rem, ${pct}%, calc(100% - 0.75rem))` : `${pct}%`,
          }}
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-xs pointer-events-none transition-[width,height,transform,box-shadow] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDragging
              ? 'w-4 h-4 ring-2 ring-black/15'
              : 'w-3.5 h-3.5 ring-2 ring-[var(--accent)] group-hover:scale-110 group-active:w-4 group-active:h-4 group-active:ring-black/15 group-focus-within:scale-115 group-focus-within:ring-[var(--accent)]'
          }`}
        />

        <input
          type="range"
          aria-label={kbdHint ? `${label} (${kbdHint})` : label}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onPointerDown={() => setIsDragging(true)}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
        />
      </div>

      {!label && (
        <span className="text-[0.9167rem] font-mono-num font-medium text-[var(--text-primary)] shrink-0 min-w-[3.5rem] text-right">
          {value} {unit}
        </span>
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

  // Visual scale so 1px steps are clearly visible inside the preview
  const scale = 2;
  const statusLabel =
    offset === 0
      ? 'At starting position'
      : `Moved ${Math.abs(offset)} px ${offset > 0 ? 'right' : 'left'}`;

  return (
    <div className="rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[0.9167rem] font-medium text-[var(--text-primary)]">
          Try It Out
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => nudgeBy(-nudgeSmall, 'small')}
            className="h-6.5 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem] text-[var(--text-primary)] transition-colors"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Step Left ({nudgeSmall} px)</span>
          </button>
          <button
            type="button"
            onClick={() => nudgeBy(nudgeSmall, 'small')}
            className="h-6.5 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem] text-[var(--text-primary)] transition-colors"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Step Right ({nudgeSmall} px)</span>
          </button>
          <button
            type="button"
            onClick={() => nudgeBy(nudgeLarge, 'large')}
            className="h-6.5 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--accent-soft)] border border-[var(--accent)]/30 hover:bg-[var(--accent)] hover:text-white text-[0.875rem] font-medium text-[var(--accent)] transition-colors"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Big Jump (+{nudgeLarge} px)</span>
          </button>
          {offset !== 0 && (
            <button
              type="button"
              onClick={() => {
                setOffset(0);
                setLastMode(null);
              }}
              className="h-6.5 px-2 rounded-[0.3333em] inline-flex items-center justify-center hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-muted)]"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive mini-canvas */}
      <div
        style={{
          backgroundImage:
            'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
        className="relative h-14 rounded-[0.4167em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-10"
      >
        {/* Starting position ghost */}
        <div
          title="Starting position"
          className="w-7 h-7 rounded-[0.3333em] border border-dashed border-[var(--border-strong)] pointer-events-none"
        />

        {/* Movable layer */}
        <div
          style={{ transform: `translateX(${offset * scale}px)` }}
          className={`absolute left-10 w-7 h-7 rounded-[0.3333em] border-2 shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            lastMode === 'large'
              ? 'bg-[var(--accent)] border-[var(--accent)]'
              : 'bg-[var(--accent-soft)] border-[var(--accent)]'
          }`}
        />

        <span className="ml-auto text-[0.875rem] text-[var(--text-secondary)] bg-[var(--bg-panel)]/95 px-2 py-0.5 rounded-[0.3333em] border border-[var(--border-hairline)]">
          {statusLabel}
        </span>
      </div>

      {/* Simple step comparison */}
      <div className="grid grid-cols-2 gap-3 pt-0.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[0.875rem]">
            <span className="text-[var(--text-secondary)]">Arrow Key</span>
            <span className="text-[var(--text-primary)] font-medium">{nudgeSmall} px</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-0.5">
            <div
              style={{ width: `${Math.min(100, Math.max(6, nudgeSmall * 4))}%` }}
              className="h-1 rounded-full bg-[var(--text-secondary)] transition-[width] duration-150"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[0.875rem]">
            <span className="text-[var(--text-secondary)]">Shift + Arrow</span>
            <span className="text-[var(--accent)] font-medium">{nudgeLarge} px</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-0.5">
            <div
              style={{ width: `${Math.min(100, Math.max(10, nudgeLarge * 4))}%` }}
              className="h-1 rounded-full bg-[var(--accent)] transition-[width] duration-150"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
