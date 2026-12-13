export const PREFS_STORAGE_KEY = 'vecta_panel_prefs_v1';
const PREFS_SCHEMA_VERSION = 2;

export type AiProviderId =
  | 'builtin'
  | 'nvidia-nim'
  | 'openrouter'
  | 'openai-compatible'
  | 'gemini-custom';

export interface AiProviderConfig {
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  apiKey: string;
}

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  keyPlaceholder: string;
  suggestedModels: { id: string; label: string }[];
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'builtin',
    label: 'Built-in AI',
    description: 'Uses the app server key automatically with no setup required.',
    defaultBaseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
    requiresKey: false,
    keyPlaceholder: '',
    suggestedModels: [
      { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Fast)' },
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite (Lite)' },
      { id: 'gemini-4-neon', label: 'gemini-4-neon (Pro)' },
    ],
  },
  {
    id: 'nvidia-nim',
    label: 'NVIDIA NIM',
    description: 'Connect using your NVIDIA NIM API key (nvapi-...).',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    requiresKey: true,
    keyPlaceholder: 'nvapi-...',
    suggestedModels: [
      { id: 'meta/llama-3.3-70b-instruct', label: 'meta/llama-3.3-70b-instruct' },
      { id: 'deepseek-ai/deepseek-v3.2', label: 'deepseek-ai/deepseek-v3.2' },
      { id: 'qwen/qwen2.5-coder-32b-instruct', label: 'qwen/qwen2.5-coder-32b-instruct' },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'nvidia/llama-3.1-nemotron-70b-instruct' },
      { id: 'mistralai/mistral-large-2-instruct', label: 'mistralai/mistral-large-2-instruct' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    description: 'Access multiple providers through a single OpenRouter key.',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    requiresKey: true,
    keyPlaceholder: 'sk-or-v1-...',
    suggestedModels: [
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
      { id: 'anthropic/claude-sonnet-4', label: 'anthropic/claude-sonnet-4' },
      { id: 'deepseek/deepseek-chat-v3-0324', label: 'deepseek/deepseek-chat-v3-0324' },
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash' },
    ],
  },
  {
    id: 'openai-compatible',
    label: 'OpenAI / Custom URL',
    description: 'OpenAI, Groq, Together, Ollama, or any /v1/chat/completions API.',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: false,
    keyPlaceholder: 'sk-... (optional for localhost)',
    suggestedModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile (Groq)' },
      { id: 'qwen2.5:14b', label: 'qwen2.5:14b (Ollama)' },
    ],
  },
  {
    id: 'gemini-custom',
    label: 'Custom Gemini Key',
    description: 'Use your own Google AI Studio API key directly.',
    defaultBaseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
    requiresKey: true,
    keyPlaceholder: 'AIza...',
    suggestedModels: [
      { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen' },
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite' },
      { id: 'gemini-4-neon', label: 'gemini-4-neon' },
    ],
  },
];

export function getAiProviderPreset(id: AiProviderId): AiProviderPreset {
  return AI_PROVIDER_PRESETS.find((p) => p.id === id) || AI_PROVIDER_PRESETS[0];
}

export interface AppPreferences {
  leftWidth: number;
  rightWidth: number;
  theme: 'system' | 'light' | 'dark';
  accentColor: string;
  uiContrast: number;
  uiScale: number;
  showGridDefault: boolean;
  snapToGuides: boolean;
  smoothScroll: boolean;
  smoothZoom: boolean;
  snapThresholdPx: number;
  nudgeSmall: number;
  nudgeLarge: number;
  defaultPageBg: string;
  aiEnabled: boolean;
  aiMatchPalette: boolean;
  aiAutoFitCamera: boolean;
  aiProvider: AiProviderId;
  aiModel: string;
  aiBaseUrl: string;
  aiApiKey: string;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  leftWidth: 296,
  rightWidth: 300,
  theme: 'system',
  accentColor: '#0B63F6',
  uiContrast: 0,
  uiScale: 100,
  showGridDefault: false,
  snapToGuides: true,
  smoothScroll: true,
  smoothZoom: true,
  snapThresholdPx: 6,
  nudgeSmall: 1,
  nudgeLarge: 10,
  defaultPageBg: '#E8E9EC',
  aiEnabled: false,
  aiMatchPalette: true,
  aiAutoFitCamera: true,
  aiProvider: 'builtin',
  aiModel: 'gemini-4-hydrogen',
  aiBaseUrl: '',
  aiApiKey: '',
};

export const ACCENT_PRESETS: { name: string; light: string; dark: string }[] = [
  { name: 'VectorFlow Blue', light: '#0B63F6', dark: '#2979FF' },
  { name: 'Botanical Sage', light: '#4A6345', dark: '#7AA371' },
  { name: 'Royal Violet', light: '#6750A4', dark: '#9B82E8' },
  { name: 'Cobalt Teal', light: '#0F766E', dark: '#2DD4BF' },
  { name: 'Amber Ochre', light: '#D97706', dark: '#F59E0B' },
  { name: 'Crimson Rose', light: '#DC2626', dark: '#F87171' },
];

export const PAGE_BG_PRESETS = ['#E8E9EC', '#F4F5F7', '#FFFFFF', '#18191D', '#101216'];

const VALID_PROVIDERS = new Set<AiProviderId>([
  'builtin',
  'nvidia-nim',
  'openrouter',
  'openai-compatible',
  'gemini-custom',
]);

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AppPreferences> & { prefsVersion?: number };
      const provider: AiProviderId =
        typeof p.aiProvider === 'string' && VALID_PROVIDERS.has(p.aiProvider as AiProviderId)
          ? (p.aiProvider as AiProviderId)
          : DEFAULT_PREFERENCES.aiProvider;
      const preset = getAiProviderPreset(provider);
      const isCurrentSchema = p.prefsVersion === PREFS_SCHEMA_VERSION;
      return {
        leftWidth: clampNum(p.leftWidth, 160, 720, DEFAULT_PREFERENCES.leftWidth),
        rightWidth: clampNum(p.rightWidth, 200, 720, DEFAULT_PREFERENCES.rightWidth),
        theme: p.theme === 'light' || p.theme === 'dark' ? p.theme : 'system',
        accentColor:
          typeof p.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.accentColor)
            ? p.accentColor.toUpperCase()
            : DEFAULT_PREFERENCES.accentColor,
        uiContrast: clampNum(p.uiContrast, -50, 50, DEFAULT_PREFERENCES.uiContrast),
        uiScale: clampNum(p.uiScale, 90, 125, DEFAULT_PREFERENCES.uiScale),
        showGridDefault: typeof p.showGridDefault === 'boolean' ? p.showGridDefault : DEFAULT_PREFERENCES.showGridDefault,
        snapToGuides: typeof p.snapToGuides === 'boolean' ? p.snapToGuides : DEFAULT_PREFERENCES.snapToGuides,
        smoothScroll: typeof p.smoothScroll === 'boolean' ? p.smoothScroll : DEFAULT_PREFERENCES.smoothScroll,
        smoothZoom: typeof p.smoothZoom === 'boolean' ? p.smoothZoom : DEFAULT_PREFERENCES.smoothZoom,
        snapThresholdPx: clampNum(p.snapThresholdPx, 2, 16, DEFAULT_PREFERENCES.snapThresholdPx),
        nudgeSmall: clampNum(p.nudgeSmall, 1, 5, DEFAULT_PREFERENCES.nudgeSmall),
        nudgeLarge: clampNum(p.nudgeLarge, 4, 25, DEFAULT_PREFERENCES.nudgeLarge),
        defaultPageBg:
          typeof p.defaultPageBg === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.defaultPageBg)
            ? p.defaultPageBg.toUpperCase()
            : DEFAULT_PREFERENCES.defaultPageBg,
        aiEnabled:
          isCurrentSchema && typeof p.aiEnabled === 'boolean'
            ? p.aiEnabled
            : DEFAULT_PREFERENCES.aiEnabled,
        aiMatchPalette: typeof p.aiMatchPalette === 'boolean' ? p.aiMatchPalette : DEFAULT_PREFERENCES.aiMatchPalette,
        aiAutoFitCamera: typeof p.aiAutoFitCamera === 'boolean' ? p.aiAutoFitCamera : DEFAULT_PREFERENCES.aiAutoFitCamera,
        aiProvider: provider,
        aiModel:
          typeof p.aiModel === 'string' && p.aiModel.trim()
            ? p.aiModel.trim()
            : preset.defaultModel,
        aiBaseUrl:
          typeof p.aiBaseUrl === 'string'
            ? p.aiBaseUrl.trim()
            : preset.defaultBaseUrl,
        aiApiKey: typeof p.aiApiKey === 'string' ? p.aiApiKey : '',
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_PREFERENCES };
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify({ ...prefs, prefsVersion: PREFS_SCHEMA_VERSION })
    );
  } catch {
    // ignore
  }
}

export function applyAccentCssVariables(accentHex: string, isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const preset = ACCENT_PRESETS.find((p) => p.light.toUpperCase() === accentHex.toUpperCase());
  const effective = preset ? (isDark ? preset.dark : preset.light) : accentHex;
  const { r, g, b } = hexToRgb(effective);
  const hover = isDark ? shiftHex(effective, 18) : shiftHex(effective, -22);
  const softAlpha = isDark ? 0.18 : 0.11;

  const root = document.documentElement;
  root.style.setProperty('--accent', effective);
  root.style.setProperty('--accent-hover', hover);
  root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${softAlpha})`);
}

const CONTRAST_VARS = [
  '--bg-app',
  '--bg-canvas',
  '--bg-panel',
  '--bg-surface',
  '--bg-hover',
  '--bg-active',
  '--bg-input',
  '--border-hairline',
  '--border-strong',
  '--text-secondary',
  '--text-muted',
] as const;

type ContrastVar = (typeof CONTRAST_VARS)[number];

const LIGHT_CONTRAST_BASE: Record<ContrastVar, string> = {
  '--bg-app': '#f3f4f6',
  '--bg-canvas': '#e8e9ec',
  '--bg-panel': '#ffffff',
  '--bg-surface': '#f6f7f9',
  '--bg-hover': '#eceef2',
  '--bg-active': '#e1e4ea',
  '--bg-input': '#f2f3f6',
  '--border-hairline': '#dcdde3',
  '--border-strong': '#c4c7d0',
  '--text-secondary': '#5c606c',
  '--text-muted': '#888d9b',
};

const LIGHT_CONTRAST_HIGH: Record<ContrastVar, string> = {
  '--bg-app': '#e1e4ea',
  '--bg-canvas': '#d6d9e0',
  '--bg-panel': '#ffffff',
  '--bg-surface': '#ebedf2',
  '--bg-hover': '#dfe2ea',
  '--bg-active': '#cfd4df',
  '--bg-input': '#e4e7ee',
  '--border-hairline': '#b0b5c3',
  '--border-strong': '#868d9e',
  '--text-secondary': '#3b3f4a',
  '--text-muted': '#646a78',
};

const LIGHT_CONTRAST_LOW: Record<ContrastVar, string> = {
  '--bg-app': '#f8f9fa',
  '--bg-canvas': '#f0f1f4',
  '--bg-panel': '#ffffff',
  '--bg-surface': '#fbfbfc',
  '--bg-hover': '#f3f4f6',
  '--bg-active': '#eaecf0',
  '--bg-input': '#f7f8fa',
  '--border-hairline': '#eceef2',
  '--border-strong': '#dadce3',
  '--text-secondary': '#757985',
  '--text-muted': '#a1a6b3',
};

const DARK_CONTRAST_BASE: Record<ContrastVar, string> = {
  '--bg-app': '#121316',
  '--bg-canvas': '#18191d',
  '--bg-panel': '#1f2024',
  '--bg-surface': '#26282e',
  '--bg-hover': '#2e3139',
  '--bg-active': '#373b45',
  '--bg-input': '#17181c',
  '--border-hairline': '#2f323b',
  '--border-strong': '#444856',
  '--text-secondary': '#a2a7b5',
  '--text-muted': '#6f7585',
};

const DARK_CONTRAST_HIGH: Record<ContrastVar, string> = {
  '--bg-app': '#08090b',
  '--bg-canvas': '#0f1013',
  '--bg-panel': '#17181c',
  '--bg-surface': '#2a2d36',
  '--bg-hover': '#363a46',
  '--bg-active': '#434857',
  '--bg-input': '#0c0d10',
  '--border-hairline': '#484d5c',
  '--border-strong': '#687084',
  '--text-secondary': '#c5cad6',
  '--text-muted': '#9097ab',
};

const DARK_CONTRAST_LOW: Record<ContrastVar, string> = {
  '--bg-app': '#1a1b1f',
  '--bg-canvas': '#1d1e22',
  '--bg-panel': '#222328',
  '--bg-surface': '#25272c',
  '--bg-hover': '#2a2c33',
  '--bg-active': '#31343c',
  '--bg-input': '#1d1e23',
  '--border-hairline': '#282a31',
  '--border-strong': '#363944',
  '--text-secondary': '#8c919e',
  '--text-muted': '#5c616f',
};

/**
 * Applies Adobe-style UI contrast adjustments (-50 to +50) to surface, border, and text CSS variables.
 */
export function applyUiContrastCssVariables(uiContrast: number, isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const clamped = Math.max(-50, Math.min(50, uiContrast));
  if (clamped === 0) {
    for (const key of CONTRAST_VARS) {
      root.style.removeProperty(key);
    }
    return;
  }

  const base = isDark ? DARK_CONTRAST_BASE : LIGHT_CONTRAST_BASE;
  const target =
    clamped > 0
      ? isDark
        ? DARK_CONTRAST_HIGH
        : LIGHT_CONTRAST_HIGH
      : isDark
        ? DARK_CONTRAST_LOW
        : LIGHT_CONTRAST_LOW;
  const t = Math.abs(clamped) / 50;

  for (const key of CONTRAST_VARS) {
    root.style.setProperty(key, lerpHex(base[key], target[key], t));
  }
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const mix = (x: number, y: number) =>
    Math.max(0, Math.min(255, Math.round(x + (y - x) * t)))
      .toString(16)
      .padStart(2, '0');
  return `#${mix(a.r, b.r)}${mix(a.g, b.g)}${mix(a.b, b.b)}`;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2) || '0b', 16),
    g: parseInt(clean.slice(2, 4) || '63', 16),
    b: parseInt(clean.slice(4, 6) || 'f6', 16),
  };
}

function shiftHex(hex: string, delta: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${clamp(r + delta)}${clamp(g + delta)}${clamp(b + delta)}`;
}
