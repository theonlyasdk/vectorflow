import { AiProviderConfig, DEFAULT_PREFERENCES } from '../../engine/preferences';

export type AiTargetMode = 'page' | 'project' | 'kit' | 'modify';
export interface ModifyElementsPayload {
  rootIds: string[];
  nodes: Record<string, import('../../engine/types').SceneNode>;
  parentBounds?: { width: number; height: number } | null;
  summaryLabel: string;
}
export interface AiErrorState { message: string; code?: string; retryable?: boolean; }

export const LOADING_PHASES: Record<AiTargetMode, string[]> = {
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

export const OPTIMISTIC_LAYERS: Record<AiTargetMode, string[]> = {
  page: ['Artboard Frame', 'Header & Navigation', 'Primary Content Cards', 'Vector & Typography'],
  project: ['Project Metadata', 'Screen 1 Layout', 'Screen 2 Layout', 'Shared Styles & Tokens'],
  kit: ['Color Token Palette', 'Button & Badge Variants', 'Card & Input Blueprints', 'Component Bounds'],
  modify: ['Target Bounds & Anchor', 'Fill & Stroke Pass', 'Typography & Contrast', 'Subtree Validation'],
};

export const PROMPT_PRESETS: Record<AiTargetMode, { label: string; prompt: string }[]> = {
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

export const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: DEFAULT_PREFERENCES.aiProvider,
  model: DEFAULT_PREFERENCES.aiModel,
  baseUrl: DEFAULT_PREFERENCES.aiBaseUrl,
  apiKey: DEFAULT_PREFERENCES.aiApiKey,
};
