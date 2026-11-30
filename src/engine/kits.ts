import type {
  AutoLayoutConfig,
  DropShadowEffect,
  FillStyle,
  NodeType,
  PathPoint,
  SceneNode,
  StrokeStyle,
  TextAlign,
  TextVerticalAlign,
} from './types.ts';

/**
 * Pure JSON-serializable Kit schema so every Kit and every item inside it
 * can be exported, shared, and imported cleanly as `.kit.json`.
 */
export interface KitColorToken {
  name: string;
  role: string;
  hex: string;
  onHex: string;
}

export interface ColorPalettePreset {
  id: string;
  name: string;
  tokens: KitColorToken[];
}

export interface KitNodeBlueprint {
  type: NodeType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  cornerRadius?: number;
  clipContent?: boolean;
  fills?: FillStyle[];
  strokes?: StrokeStyle[];
  shadow?: DropShadowEffect;
  sides?: number;
  innerRadius?: number;
  points?: PathPoint[];
  closed?: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: TextAlign;
  textVerticalAlign?: TextVerticalAlign;
  autoLayout?: AutoLayoutConfig;
  children?: KitNodeBlueprint[];
}

export interface KitItemDefinition {
  id: string;
  name: string;
  category: string;
  width: number;
  height: number;
  root: KitNodeBlueprint;
}

export interface KitDefinition {
  version: number;
  id: string;
  name: string;
  description: string;
  tokens: KitColorToken[];
  items: KitItemDefinition[];
}

const CUSTOM_KITS_STORAGE_KEY = 'vecta_custom_kits_v1';
const CUSTOM_KIT_TOKENS_STORAGE_KEY = 'vecta_kit_tokens_v1';

/* -------------------------------------------------------------------------- */
/* Sage Botanical Material 3 Palette Tokens (matching reference sheet)        */
/* -------------------------------------------------------------------------- */
const M3 = {
  primary: '#4A6345',
  primarySoft: '#A8C7A0',
  secondary: '#6B7E65',
  secondaryContainer: '#DCE5D5',
  tertiary: '#7C6A8B',
  error: '#C44343',
  errorDark: '#992626',
  errorContainer: '#F3DCDC',
  surface: '#F7F9F4',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F2F5EE',
  surfaceContainer: '#ECEFE7',
  surfaceHigh: '#E4E9DD',
  surfaceHighest: '#DBE2D2',
  mediaNeutral: '#C8CCC3',
  mediaMoss: '#5B7355',
  outline: '#73796E',
  outlineVariant: '#C3C8BC',
  onSurface: '#191C18',
  onSurfaceVariant: '#43483F',
  onPrimary: '#FFFFFF',
  tooltipBg: '#3E453B',
  snackbarAction: '#CFE8C8',
} as const;

const solid = (color: string, opacity = 1): FillStyle[] => [
  { type: 'solid', color, opacity, visible: true },
];

const stroke = (
  color: string,
  width = 1,
  align: StrokeStyle['align'] = 'inside'
): StrokeStyle[] => [
  { color, width, opacity: 1, visible: true, align, dash: [], cap: 'round', join: 'round' },
];

const shadowSm: DropShadowEffect = {
  visible: true,
  x: 0,
  y: 2,
  blur: 6,
  spread: 0,
  color: '#191C18',
  opacity: 0.12,
};

const shadowMd: DropShadowEffect = {
  visible: true,
  x: 0,
  y: 5,
  blur: 14,
  spread: 0,
  color: '#191C18',
  opacity: 0.15,
};

const txt = (
  name: string,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: {
    size?: number;
    weight?: number;
    color?: string;
    align?: TextAlign;
    vAlign?: TextVerticalAlign;
    lh?: number;
  } = {}
): KitNodeBlueprint => ({
  type: 'text',
  name,
  x,
  y,
  width,
  height,
  text,
  fontFamily: 'IBM Plex Sans',
  fontSize: opts.size ?? 13,
  fontWeight: opts.weight ?? 500,
  lineHeight: opts.lh ?? 1.35,
  textAlign: opts.align ?? 'left',
  textVerticalAlign: opts.vAlign ?? 'middle',
  fills: solid(opts.color ?? M3.onSurface),
});

const rectNode = (
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: {
    fill?: string;
    strokeColor?: string;
    strokeWidth?: number;
    r?: number;
    opacity?: number;
  } = {}
): KitNodeBlueprint => ({
  type: 'rect',
  name,
  x,
  y,
  width,
  height,
  cornerRadius: opts.r ?? 0,
  opacity: opts.opacity ?? 1,
  fills: opts.fill ? solid(opts.fill) : [],
  strokes: opts.strokeColor ? stroke(opts.strokeColor, opts.strokeWidth ?? 1) : [],
});

const circleNode = (
  name: string,
  x: number,
  y: number,
  size: number,
  opts: {
    fill?: string;
    strokeColor?: string;
    strokeWidth?: number;
    opacity?: number;
  } = {}
): KitNodeBlueprint => ({
  type: 'ellipse',
  name,
  x,
  y,
  width: size,
  height: size,
  opacity: opts.opacity ?? 1,
  fills: opts.fill ? solid(opts.fill) : [],
  strokes: opts.strokeColor ? stroke(opts.strokeColor, opts.strokeWidth ?? 1) : [],
});

const pathNode = (
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  points: PathPoint[],
  opts: {
    strokeColor?: string;
    strokeWidth?: number;
    fill?: string;
    closed?: boolean;
  } = {}
): KitNodeBlueprint => ({
  type: 'path',
  name,
  x,
  y,
  width,
  height,
  points,
  closed: opts.closed ?? false,
  fills: opts.fill ? solid(opts.fill) : [],
  strokes: opts.strokeColor ? stroke(opts.strokeColor, opts.strokeWidth ?? 1.75, 'center') : [],
});

/**
 * Material 3 Design System Kit — rebuilt to match the botanical sage Material 3
 * component sheet across Buttons, Chips, Cards, Lists, Text Fields, Selection Controls,
 * Navigation, Overlays, Progress/Badges, and Foundations.
 */
export const MATERIAL_3_KIT: KitDefinition = {
  version: 2,
  id: 'material-3',
  name: 'Material 3',
  description: 'Material 3 Design System components & botanical tonal tokens',
  tokens: [
    { name: 'Primary', role: 'primary', hex: M3.primary, onHex: M3.onPrimary },
    { name: 'Primary Soft', role: 'primary-soft', hex: M3.primarySoft, onHex: M3.onSurface },
    { name: 'Secondary', role: 'secondary', hex: M3.secondary, onHex: M3.onPrimary },
    { name: 'Secondary Container', role: 'secondary-container', hex: M3.secondaryContainer, onHex: M3.onSurface },
    { name: 'Tertiary', role: 'tertiary', hex: M3.tertiary, onHex: M3.onPrimary },
    { name: 'Error', role: 'error', hex: M3.error, onHex: M3.onPrimary },
    { name: 'Error Container', role: 'error-container', hex: M3.errorContainer, onHex: M3.errorDark },
    { name: 'Surface', role: 'surface', hex: M3.surface, onHex: M3.onSurface },
    { name: 'Surface Lowest', role: 'surface-lowest', hex: M3.surfaceLowest, onHex: M3.onSurface },
    { name: 'Surface Low', role: 'surface-low', hex: M3.surfaceLow, onHex: M3.onSurface },
    { name: 'Surface Container', role: 'surface-container', hex: M3.surfaceContainer, onHex: M3.onSurface },
    { name: 'Surface High', role: 'surface-high', hex: M3.surfaceHigh, onHex: M3.onSurface },
    { name: 'Surface Highest', role: 'surface-highest', hex: M3.surfaceHighest, onHex: M3.onSurface },
    { name: 'Outline', role: 'outline', hex: M3.outline, onHex: M3.onPrimary },
  ],
  items: [
    /* ============================== BUTTONS =============================== */
    {
      id: 'm3-btn-filled',
      name: 'Filled Button',
      category: 'Buttons',
      width: 104,
      height: 40,
      root: {
        type: 'component',
        name: 'M3 / Filled Button',
        x: 0,
        y: 0,
        width: 104,
        height: 40,
        cornerRadius: 20,
        clipContent: true,
        fills: solid(M3.primarySoft),
        children: [txt('Label', 'Filled', 0, 0, 104, 40, { size: 13, weight: 500, align: 'center', vAlign: 'middle' })],
      },
    },
    {
      id: 'm3-btn-tonal',
      name: 'Tonal Button',
      category: 'Buttons',
      width: 104,
      height: 40,
      root: {
        type: 'component',
        name: 'M3 / Tonal Button',
        x: 0,
        y: 0,
        width: 104,
        height: 40,
        cornerRadius: 20,
        clipContent: true,
        fills: solid(M3.secondaryContainer),
        children: [txt('Label', 'Tonal', 0, 0, 104, 40, { size: 13, weight: 500, align: 'center', vAlign: 'middle' })],
      },
    },
    {
      id: 'm3-btn-elevated',
      name: 'Elevated Button',
      category: 'Buttons',
      width: 114,
      height: 40,
      root: {
        type: 'component',
        name: 'M3 / Elevated Button',
        x: 0,
        y: 0,
        width: 114,
        height: 40,
        cornerRadius: 20,
        fills: solid(M3.surfaceLow),
        strokes: stroke(M3.outlineVariant, 1),
        shadow: shadowSm,
        children: [txt('Label', 'Elevated', 0, 0, 114, 40, { size: 13, weight: 500, align: 'center', vAlign: 'middle' })],
      },
    },
    {
      id: 'm3-btn-outlined',
      name: 'Outlined Button',
      category: 'Buttons',
      width: 112,
      height: 40,
      root: {
        type: 'component',
        name: 'M3 / Outlined Button',
        x: 0,
        y: 0,
        width: 112,
        height: 40,
        cornerRadius: 20,
        fills: solid(M3.surface),
        strokes: stroke(M3.outline, 1),
        children: [txt('Label', 'Outlined', 0, 0, 112, 40, { size: 13, weight: 500, align: 'center', vAlign: 'middle' })],
      },
    },
    {
      id: 'm3-icon-buttons',
      name: 'Icon Buttons',
      category: 'Buttons',
      width: 152,
      height: 40,
      root: {
        type: 'component',
        name: 'M3 / Icon Buttons',
        x: 0,
        y: 0,
        width: 152,
        height: 40,
        fills: [],
        children: [
          // Filled
          circleNode('Filled Circle', 0, 0, 40, { fill: M3.primary }),
          rectNode('Icon Plus V', 19, 13, 2, 14, { fill: M3.onPrimary, r: 1 }),
          rectNode('Icon Plus H', 13, 19, 14, 2, { fill: M3.onPrimary, r: 1 }),
          // Tonal
          circleNode('Tonal Circle', 56, 0, 40, { fill: M3.secondaryContainer }),
          pathNode('Star Icon', 69, 13, 14, 14, [
            { x: 7, y: 1 },
            { x: 9, y: 5 },
            { x: 13, y: 5.5 },
            { x: 10, y: 8.5 },
            { x: 10.8, y: 13 },
            { x: 7, y: 10.8 },
            { x: 3.2, y: 13 },
            { x: 4, y: 8.5 },
            { x: 1, y: 5.5 },
            { x: 5, y: 5 },
          ], { strokeColor: M3.onSurface, strokeWidth: 1.4, closed: true }),
          // Outlined
          circleNode('Outlined Circle', 112, 0, 40, { fill: M3.surface, strokeColor: M3.outline, strokeWidth: 1 }),
          circleNode('User Head', 129, 13, 6, { strokeColor: M3.onSurface, strokeWidth: 1.4 }),
          pathNode('User Arc', 126, 21, 12, 6, [
            { x: 0, y: 5 },
            { x: 3, y: 1 },
            { x: 9, y: 1 },
            { x: 12, y: 5 },
          ], { strokeColor: M3.onSurface, strokeWidth: 1.4 }),
        ],
      },
    },
    {
      id: 'm3-fab',
      name: 'FAB',
      category: 'Buttons',
      width: 56,
      height: 56,
      root: {
        type: 'component',
        name: 'M3 / FAB',
        x: 0,
        y: 0,
        width: 56,
        height: 56,
        cornerRadius: 16,
        fills: solid(M3.primarySoft),
        shadow: shadowMd,
        children: [
          rectNode('Plus V', 27, 19, 2, 18, { fill: M3.onSurface, r: 1 }),
          rectNode('Plus H', 19, 27, 18, 2, { fill: M3.onSurface, r: 1 }),
        ],
      },
    },
    {
      id: 'm3-fab-extended',
      name: 'Extended FAB',
      category: 'Buttons',
      width: 168,
      height: 52,
      root: {
        type: 'component',
        name: 'M3 / Extended FAB',
        x: 0,
        y: 0,
        width: 168,
        height: 52,
        cornerRadius: 26,
        fills: solid(M3.primarySoft),
        shadow: shadowMd,
        children: [
          txt('Label', 'Extended FAB', 0, 0, 168, 52, { size: 14, weight: 500, align: 'center', vAlign: 'middle' }),
        ],
      },
    },
    {
      id: 'm3-split-btn',
      name: 'Split Button',
      category: 'Buttons',
      width: 136,
      height: 44,
      root: {
        type: 'component',
        name: 'M3 / Split Button',
        x: 0,
        y: 0,
        width: 136,
        height: 44,
        cornerRadius: 22,
        clipContent: true,
        fills: solid(M3.primarySoft),
        children: [
          txt('Label', 'Split', 0, 0, 94, 44, { size: 13, weight: 500, align: 'center', vAlign: 'middle' }),
          rectNode('Divider', 94, 0, 1.5, 44, { fill: M3.surface }),
          pathNode('Chevron', 110, 19, 10, 6, [
            { x: 0, y: 0 },
            { x: 5, y: 5 },
            { x: 10, y: 0 },
          ], { strokeColor: M3.onSurface, strokeWidth: 1.6 }),
        ],
      },
    },
    {
      id: 'm3-btn-group',
      name: 'Button Group',
      category: 'Buttons',
      width: 252,
      height: 36,
      root: {
        type: 'component',
        name: 'M3 / Button Group',
        x: 0,
        y: 0,
        width: 252,
        height: 36,
        cornerRadius: 18,
        clipContent: true,
        fills: solid(M3.secondaryContainer),
        children: [
          rectNode('Active Pill', 0, 0, 86, 36, { fill: M3.primarySoft, r: 18 }),
          txt('Option 1', 'Option 1', 0, 0, 86, 36, { size: 12, weight: 500, align: 'center' }),
          txt('Option 2', 'Option 2', 86, 0, 83, 36, { size: 12, weight: 400, align: 'center', color: M3.onSurfaceVariant }),
          txt('Option 3', 'Option 3', 169, 0, 83, 36, { size: 12, weight: 400, align: 'center', color: M3.onSurfaceVariant }),
        ],
      },
    },
    {
      id: 'm3-segmented-btn',
      name: 'Segmented Button',
      category: 'Buttons',
      width: 240,
      height: 38,
      root: {
        type: 'component',
        name: 'M3 / Segmented Button',
        x: 0,
        y: 0,
        width: 240,
        height: 38,
        cornerRadius: 19,
        clipContent: true,
        fills: solid(M3.surface),
        strokes: stroke(M3.outline, 1),
        children: [
          rectNode('Active Middle', 80, 0, 80, 38, { fill: M3.primarySoft }),
          rectNode('Divider 1', 80, 0, 1, 38, { fill: M3.outline }),
          rectNode('Divider 2', 160, 0, 1, 38, { fill: M3.outline }),
          txt('One', 'One', 0, 0, 80, 38, { size: 12, weight: 400, align: 'center' }),
          txt('Two', 'Two', 80, 0, 80, 38, { size: 12, weight: 500, align: 'center' }),
          txt('Three', 'Three', 160, 0, 80, 38, { size: 12, weight: 400, align: 'center' }),
        ],
      },
    },
    {
      id: 'm3-toggle-btn',
      name: 'Toggle Button',
      category: 'Buttons',
      width: 112,
      height: 36,
      root: {
        type: 'component',
        name: 'M3 / Toggle Button',
        x: 0,
        y: 0,
        width: 112,
        height: 36,
        cornerRadius: 18,
        fills: solid(M3.secondaryContainer),
        children: [
          circleNode('Check Circle', 6, 6, 24, { fill: M3.primarySoft }),
          pathNode('Check', 13, 14, 10, 8, [
            { x: 0, y: 4 },
            { x: 3.5, y: 7.5 },
            { x: 10, y: 0.5 },
          ], { strokeColor: M3.onSurface, strokeWidth: 1.6 }),
          txt('Label', 'Toggle', 36, 0, 68, 36, { size: 13, weight: 500 }),
        ],
      },
    },

    /* =============================== CHIPS ================================ */
    {
      id: 'm3-chip',
      name: 'Filter Chip (Selected)',
      category: 'Chips',
      width: 138,
      height: 32,
      root: {
        type: 'component',
        name: 'M3 / Filter Chip',
        x: 0,
        y: 0,
        width: 138,
        height: 32,
        cornerRadius: 16,
        fills: solid(M3.primary),
        children: [
          pathNode('Check', 12, 12, 10, 8, [
            { x: 0, y: 4 },
            { x: 3.5, y: 7.5 },
            { x: 10, y: 0.5 },
          ], { strokeColor: M3.onPrimary, strokeWidth: 1.7 }),
          txt('Label', 'Filter Selected', 28, 0, 102, 32, { size: 12, weight: 500, color: M3.onPrimary }),
        ],
      },
    },
    {
      id: 'm3-chip-assist',
      name: 'Assist Chip',
      category: 'Chips',
      width: 96,
      height: 32,
      root: {
        type: 'component',
        name: 'M3 / Assist Chip',
        x: 0,
        y: 0,
        width: 96,
        height: 32,
        cornerRadius: 16,
        fills: solid(M3.secondaryContainer),
        children: [
          circleNode('Info Ring', 10, 9, 14, { strokeColor: M3.onSurface, strokeWidth: 1.3 }),
          rectNode('Info Stem', 16.3, 14.5, 1.4, 5, { fill: M3.onSurface, r: 0.7 }),
          circleNode('Info Dot', 16.2, 12, 1.6, { fill: M3.onSurface }),
          txt('Label', 'Assist', 30, 0, 58, 32, { size: 12, weight: 500 }),
        ],
      },
    },
    {
      id: 'm3-chip-input',
      name: 'Input Chip',
      category: 'Chips',
      width: 112,
      height: 32,
      root: {
        type: 'component',
        name: 'M3 / Input Chip',
        x: 0,
        y: 0,
        width: 112,
        height: 32,
        cornerRadius: 8,
        fills: solid(M3.surfaceHigh),
        children: [
          circleNode('Avatar', 6, 6, 20, { fill: M3.primarySoft }),
          txt('Initial', 'A', 6, 6, 20, 20, { size: 10, weight: 500, align: 'center', color: M3.primary }),
          txt('Label', 'Input', 32, 0, 52, 32, { size: 12, weight: 400 }),
          pathNode('Close 1', 92, 12, 8, 8, [{ x: 0, y: 0 }, { x: 8, y: 8 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.4 }),
          pathNode('Close 2', 92, 12, 8, 8, [{ x: 8, y: 0 }, { x: 0, y: 8 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.4 }),
        ],
      },
    },
    {
      id: 'm3-chip-suggestion',
      name: 'Suggestion Chip',
      category: 'Chips',
      width: 104,
      height: 32,
      root: {
        type: 'component',
        name: 'M3 / Suggestion Chip',
        x: 0,
        y: 0,
        width: 104,
        height: 32,
        cornerRadius: 8,
        fills: solid(M3.secondaryContainer),
        children: [txt('Label', 'Suggestion', 0, 0, 104, 32, { size: 12, weight: 500, align: 'center' })],
      },
    },

    /* =============================== CARDS ================================ */
    {
      id: 'm3-card-elevated',
      name: 'Elevated Card',
      category: 'Cards',
      width: 216,
      height: 276,
      root: {
        type: 'component',
        name: 'M3 / Elevated Card',
        x: 0,
        y: 0,
        width: 216,
        height: 276,
        cornerRadius: 16,
        clipContent: true,
        fills: solid(M3.surface),
        strokes: stroke(M3.outlineVariant, 1),
        shadow: shadowMd,
        children: [
          rectNode('Media Area', 0, 0, 216, 108, { fill: M3.mediaNeutral }),
          rectNode('Media Icon Box', 94, 42, 28, 24, { fill: M3.onSurfaceVariant, r: 4 }),
          pathNode('Mountain', 98, 52, 20, 10, [
            { x: 0, y: 10 },
            { x: 6, y: 3 },
            { x: 11, y: 7 },
            { x: 15, y: 1 },
            { x: 20, y: 10 },
          ], { fill: M3.mediaNeutral, closed: true }),
          txt('Title', 'Elevated Card', 16, 122, 184, 24, { size: 16, weight: 500, vAlign: 'top' }),
          txt('Body', 'Supporting text with a media area.', 16, 148, 184, 36, {
            size: 12,
            weight: 400,
            color: M3.onSurfaceVariant,
            vAlign: 'top',
          }),
          txt('Action 1', 'Action 1', 16, 204, 100, 20, { size: 12, weight: 500, vAlign: 'middle' }),
          txt('Action 2', 'Action 2', 16, 236, 100, 20, { size: 12, weight: 500, vAlign: 'middle' }),
        ],
      },
    },
    {
      id: 'm3-card-filled',
      name: 'Filled Card',
      category: 'Cards',
      width: 216,
      height: 276,
      root: {
        type: 'component',
        name: 'M3 / Filled Card',
        x: 0,
        y: 0,
        width: 216,
        height: 276,
        cornerRadius: 16,
        clipContent: true,
        fills: solid(M3.primarySoft),
        children: [
          rectNode('Moss Header', 0, 0, 216, 108, { fill: M3.mediaMoss }),
          txt('Title', 'Filled Card', 16, 122, 184, 24, { size: 16, weight: 500, vAlign: 'top' }),
          txt('Body', 'Supporting text with a subtitle and actions.', 16, 148, 184, 48, {
            size: 12,
            weight: 400,
            color: M3.onSurfaceVariant,
            vAlign: 'top',
          }),
          // Bottom icon actions row
          circleNode('Icon 1', 20, 238, 18, { fill: M3.primary, opacity: 0.2 }),
          pathNode('Chat Icon', 64, 240, 16, 14, [
            { x: 0, y: 0 },
            { x: 16, y: 0 },
            { x: 16, y: 10 },
            { x: 5, y: 10 },
            { x: 0, y: 14 },
          ], { strokeColor: M3.onSurface, strokeWidth: 1.4, closed: true }),
          circleNode('Dot 1', 190, 240, 3, { fill: M3.onSurface }),
          circleNode('Dot 2', 190, 246, 3, { fill: M3.onSurface }),
          circleNode('Dot 3', 190, 252, 3, { fill: M3.onSurface }),
        ],
      },
    },
    {
      id: 'm3-card-outlined',
      name: 'Outlined Card',
      category: 'Cards',
      width: 216,
      height: 276,
      root: {
        type: 'component',
        name: 'M3 / Outlined Card',
        x: 0,
        y: 0,
        width: 216,
        height: 276,
        cornerRadius: 16,
        clipContent: true,
        fills: solid(M3.surface),
        strokes: stroke(M3.outline, 1),
        children: [
          rectNode('Media Divider', 0, 108, 216, 1, { fill: M3.outlineVariant }),
          txt('Title', 'Outlined Card', 16, 122, 184, 24, { size: 16, weight: 500, vAlign: 'top' }),
          txt('Body', 'Supporting text with a subtitle and actions.', 16, 148, 184, 48, {
            size: 12,
            weight: 400,
            color: M3.onSurfaceVariant,
            vAlign: 'top',
          }),
          rectNode('Action Pill', 16, 224, 96, 34, { fill: M3.surface, strokeColor: M3.outline, r: 17 }),
          txt('Action Label', 'Action 1', 16, 224, 96, 34, { size: 12, weight: 500, align: 'center' }),
        ],
      },
    },

    /* =============================== LISTS ================================ */
    {
      id: 'm3-list-one',
      name: 'One-Line List Item',
      category: 'Lists',
      width: 280,
      height: 52,
      root: {
        type: 'component',
        name: 'M3 / One-Line List',
        x: 0,
        y: 0,
        width: 280,
        height: 52,
        cornerRadius: 8,
        fills: solid(M3.surface),
        children: [
          rectNode('List Line 1', 16, 20, 14, 2, { fill: M3.onSurfaceVariant, r: 1 }),
          rectNode('List Line 2', 16, 25, 14, 2, { fill: M3.onSurfaceVariant, r: 1 }),
          rectNode('List Line 3', 16, 30, 10, 2, { fill: M3.onSurfaceVariant, r: 1 }),
          txt('Headline', 'One-line list item', 44, 0, 220, 52, { size: 14, weight: 500 }),
          rectNode('Hairline', 0, 51, 280, 1, { fill: M3.outlineVariant }),
        ],
      },
    },
    {
      id: 'm3-list-two',
      name: 'Two-Line List Item',
      category: 'Lists',
      width: 280,
      height: 68,
      root: {
        type: 'component',
        name: 'M3 / Two-Line List',
        x: 0,
        y: 0,
        width: 280,
        height: 68,
        cornerRadius: 8,
        fills: solid(M3.surface),
        children: [
          circleNode('Avatar', 16, 16, 36, { fill: M3.primarySoft }),
          txt('Avatar Initial', 'M', 16, 16, 36, 36, { size: 14, weight: 500, align: 'center', color: M3.primary }),
          txt('Headline', 'Two-line list item', 64, 15, 200, 20, { size: 14, weight: 500, vAlign: 'top' }),
          txt('Support', 'Supporting text item', 64, 36, 200, 18, { size: 12, weight: 400, color: M3.onSurfaceVariant, vAlign: 'top' }),
          rectNode('Hairline', 0, 67, 280, 1, { fill: M3.outlineVariant }),
        ],
      },
    },
    {
      id: 'm3-list-three',
      name: 'Three-Line List Item',
      category: 'Lists',
      width: 320,
      height: 84,
      root: {
        type: 'component',
        name: 'M3 / Three-Line List',
        x: 0,
        y: 0,
        width: 320,
        height: 84,
        cornerRadius: 8,
        fills: solid(M3.surface),
        children: [
          rectNode('Media Thumb', 16, 16, 52, 52, { fill: M3.mediaNeutral, r: 8 }),
          pathNode('Thumb Peak', 24, 42, 36, 18, [
            { x: 0, y: 18 },
            { x: 12, y: 4 },
            { x: 20, y: 11 },
            { x: 27, y: 2 },
            { x: 36, y: 18 },
          ], { fill: M3.onSurfaceVariant, closed: true }),
          txt('Headline', 'Three-line list item', 82, 14, 192, 20, { size: 14, weight: 500, vAlign: 'top' }),
          txt('Support', 'Supporting text item\n• Trailing control', 82, 36, 192, 36, {
            size: 12,
            weight: 400,
            color: M3.onSurfaceVariant,
            vAlign: 'top',
          }),
          rectNode('Check Box', 286, 33, 18, 18, { fill: M3.primary, r: 3 }),
          pathNode('Check Mark', 290, 38, 10, 8, [
            { x: 0, y: 4 },
            { x: 3.5, y: 7.5 },
            { x: 10, y: 0.5 },
          ], { strokeColor: M3.onPrimary, strokeWidth: 1.7 }),
          rectNode('Hairline', 0, 83, 320, 1, { fill: M3.outlineVariant }),
        ],
      },
    },

    /* ============================ TEXT FIELDS ============================= */
    {
      id: 'm3-textfield-filled',
      name: 'Filled Text Field',
      category: 'Text Fields',
      width: 240,
      height: 68,
      root: {
        type: 'component',
        name: 'M3 / Filled Text Field',
        x: 0,
        y: 0,
        width: 240,
        height: 68,
        fills: [],
        children: [
          rectNode('Container', 0, 0, 240, 48, { fill: M3.surfaceHigh, r: 6 }),
          rectNode('Indicator', 0, 46, 240, 2, { fill: M3.outline }),
          txt('Input', 'Input', 14, 0, 212, 46, { size: 13, weight: 400, color: M3.onSurfaceVariant }),
          txt('Supporting', 'Supporting text', 14, 52, 212, 16, { size: 11, weight: 400, color: M3.onSurfaceVariant }),
        ],
      },
    },
    {
      id: 'm3-textfield-outlined',
      name: 'Outlined Text Field',
      category: 'Text Fields',
      width: 240,
      height: 74,
      root: {
        type: 'component',
        name: 'M3 / Outlined Text Field',
        x: 0,
        y: 0,
        width: 240,
        height: 74,
        fills: [],
        children: [
          rectNode('Field Box', 0, 8, 240, 46, { fill: M3.surface, strokeColor: M3.primary, strokeWidth: 1.5, r: 6 }),
          rectNode('Label Notch', 10, 0, 40, 16, { fill: M3.surface }),
          txt('Label', 'Input', 14, 0, 34, 16, { size: 11, weight: 500, color: M3.primary }),
          txt('Value', 'Input...', 14, 8, 200, 46, { size: 13, weight: 400, color: M3.onSurface }),
          rectNode('Caret', 58, 22, 1.5, 18, { fill: M3.primary }),
          txt('Supporting', 'Supporting text', 14, 58, 212, 16, { size: 11, weight: 400, color: M3.onSurfaceVariant }),
        ],
      },
    },
    {
      id: 'm3-textfield-error',
      name: 'Error Text Field',
      category: 'Text Fields',
      width: 240,
      height: 68,
      root: {
        type: 'component',
        name: 'M3 / Error Text Field',
        x: 0,
        y: 0,
        width: 240,
        height: 68,
        fills: [],
        children: [
          rectNode('Container', 0, 0, 240, 48, { fill: M3.errorContainer, r: 6 }),
          rectNode('Error Bar', 0, 46, 240, 2, { fill: M3.error }),
          txt('Value', 'Error input', 14, 0, 186, 46, { size: 13, weight: 500, color: M3.errorDark }),
          circleNode('Error Badge', 208, 15, 18, { fill: M3.error }),
          txt('Bang', '!', 208, 15, 18, 18, { size: 12, weight: 600, align: 'center', color: M3.onPrimary }),
          txt('Message', 'Error message', 14, 52, 212, 16, { size: 11, weight: 500, color: M3.error }),
        ],
      },
    },

    /* ========================= SELECTION CONTROLS ========================= */
    {
      id: 'm3-checkbox',
      name: 'Checkbox Set',
      category: 'Selection',
      width: 212,
      height: 28,
      root: {
        type: 'component',
        name: 'M3 / Checkbox Set',
        x: 0,
        y: 0,
        width: 212,
        height: 28,
        fills: [],
        children: [
          rectNode('Checked', 0, 5, 18, 18, { fill: M3.primary, r: 3 }),
          pathNode('Check 1', 4, 10, 10, 8, [
            { x: 0, y: 4 },
            { x: 3.5, y: 7.5 },
            { x: 10, y: 0.5 },
          ], { strokeColor: M3.onPrimary, strokeWidth: 1.7 }),
          rectNode('Unchecked', 34, 5, 18, 18, { fill: M3.surfaceLowest, strokeColor: M3.outline, strokeWidth: 1.5, r: 3 }),
          rectNode('Indeterminate Box', 68, 5, 18, 18, { fill: M3.primary, r: 3 }),
          rectNode('Dash', 72, 13, 10, 2, { fill: M3.onPrimary, r: 1 }),
          txt('Label', 'Indeterminate', 94, 0, 118, 28, { size: 12, weight: 400 }),
        ],
      },
    },
    {
      id: 'm3-radio',
      name: 'Radio Group',
      category: 'Selection',
      width: 224,
      height: 28,
      root: {
        type: 'component',
        name: 'M3 / Radio Group',
        x: 0,
        y: 0,
        width: 224,
        height: 28,
        fills: [],
        children: [
          circleNode('Selected Ring', 0, 5, 18, { strokeColor: M3.primary, strokeWidth: 2 }),
          circleNode('Selected Dot', 5, 10, 8, { fill: M3.primary }),
          txt('Selected Label', 'Selected', 26, 0, 74, 28, { size: 12, weight: 500 }),
          circleNode('Unselected Ring', 112, 5, 18, { strokeColor: M3.outline, strokeWidth: 1.6 }),
          txt('Unselected Label', 'Unselected', 138, 0, 86, 28, { size: 12, weight: 400 }),
        ],
      },
    },
    {
      id: 'm3-switch',
      name: 'Switch (On / Off)',
      category: 'Selection',
      width: 176,
      height: 32,
      root: {
        type: 'component',
        name: 'M3 / Switch',
        x: 0,
        y: 0,
        width: 176,
        height: 32,
        fills: [],
        children: [
          // ON
          rectNode('On Track', 0, 2, 52, 28, { fill: M3.primary, r: 14 }),
          circleNode('On Thumb', 26, 5, 22, { fill: M3.onPrimary }),
          pathNode('On Check', 33, 12, 8, 7, [
            { x: 0, y: 3.5 },
            { x: 3, y: 6.5 },
            { x: 8, y: 0.5 },
          ], { strokeColor: M3.primary, strokeWidth: 1.6 }),
          txt('On Label', 'On', 60, 0, 28, 32, { size: 12, weight: 500 }),
          // OFF
          rectNode('Off Track', 94, 2, 52, 28, { fill: M3.secondaryContainer, strokeColor: M3.outline, strokeWidth: 1.5, r: 14 }),
          circleNode('Off Thumb', 100, 7, 18, { fill: M3.outline }),
          txt('Off Label', 'Off', 152, 0, 24, 32, { size: 12, weight: 400 }),
        ],
      },
    },
    {
      id: 'm3-slider',
      name: 'Continuous Slider',
      category: 'Selection',
      width: 240,
      height: 28,
      root: {
        type: 'component',
        name: 'M3 / Continuous Slider',
        x: 0,
        y: 0,
        width: 240,
        height: 28,
        fills: [],
        children: [
          rectNode('Track', 0, 12, 240, 4, { fill: M3.secondaryContainer, r: 2 }),
          rectNode('Active Track', 0, 12, 132, 4, { fill: M3.primary, r: 2 }),
          circleNode('Thumb', 124, 6, 16, { fill: M3.primary }),
        ],
      },
    },
    {
      id: 'm3-slider-range',
      name: 'Range Slider',
      category: 'Selection',
      width: 240,
      height: 28,
      root: {
        type: 'component',
        name: 'M3 / Range Slider',
        x: 0,
        y: 0,
        width: 240,
        height: 28,
        fills: [],
        children: [
          rectNode('Track', 0, 12, 240, 4, { fill: M3.secondaryContainer, r: 2 }),
          rectNode('Active Range', 64, 12, 112, 4, { fill: M3.primary, r: 2 }),
          circleNode('Thumb Start', 56, 6, 16, { fill: M3.primary }),
          circleNode('Thumb End', 168, 6, 16, { fill: M3.primary }),
        ],
      },
    },
    {
      id: 'm3-slider-discrete',
      name: 'Discrete Slider',
      category: 'Selection',
      width: 240,
      height: 44,
      root: {
        type: 'component',
        name: 'M3 / Discrete Slider',
        x: 0,
        y: 0,
        width: 240,
        height: 44,
        fills: [],
        children: [
          rectNode('Track', 4, 11, 232, 3, { fill: M3.outlineVariant, r: 1.5 }),
          ...[0, 29, 58, 87, 116, 145, 174, 203, 232].map((tx, idx) =>
            rectNode(`Tick ${idx + 1}`, 4 + tx, 7, 1.5, 11, { fill: M3.outline })
          ),
          circleNode('Thumb', 112, 4, 16, { fill: M3.primary }),
          txt('Min', '0', 0, 26, 30, 18, { size: 11, weight: 400, color: M3.onSurfaceVariant }),
          txt('Label', 'Value', 80, 26, 80, 18, { size: 11, weight: 500, align: 'center' }),
          txt('Max', '100', 200, 26, 40, 18, { size: 11, weight: 400, align: 'right', color: M3.onSurfaceVariant }),
        ],
      },
    },

    /* ============================= NAVIGATION ============================= */
    {
      id: 'm3-top-app-bar',
      name: 'Top App Bar',
      category: 'Navigation',
      width: 360,
      height: 56,
      root: {
        type: 'component',
        name: 'M3 / Top App Bar',
        x: 0,
        y: 0,
        width: 360,
        height: 56,
        cornerRadius: 14,
        fills: solid(M3.surfaceContainer),
        children: [
          pathNode('Back Arrow', 18, 22, 14, 12, [
            { x: 6, y: 0 },
            { x: 0, y: 6 },
            { x: 6, y: 12 },
          ], { strokeColor: M3.onSurface, strokeWidth: 1.8 }),
          rectNode('Arrow Stem', 19, 27, 13, 2, { fill: M3.onSurface, r: 1 }),
          txt('Title', 'Top App Bar', 48, 0, 260, 56, { size: 16, weight: 500 }),
          circleNode('More 1', 334, 20, 3.5, { fill: M3.onSurface }),
          circleNode('More 2', 334, 26.5, 3.5, { fill: M3.onSurface }),
          circleNode('More 3', 334, 33, 3.5, { fill: M3.onSurface }),
        ],
      },
    },
    {
      id: 'm3-nav-bar',
      name: 'Navigation Bar',
      category: 'Navigation',
      width: 320,
      height: 72,
      root: {
        type: 'component',
        name: 'M3 / Navigation Bar',
        x: 0,
        y: 0,
        width: 320,
        height: 72,
        cornerRadius: 14,
        fills: solid(M3.surfaceContainer),
        children: [
          rectNode('Active Pill', 24, 12, 60, 28, { fill: M3.secondaryContainer, r: 14 }),
          pathNode('Home Icon', 46, 19, 16, 14, [
            { x: 0, y: 7 },
            { x: 8, y: 0 },
            { x: 16, y: 7 },
            { x: 13, y: 7 },
            { x: 13, y: 14 },
            { x: 3, y: 14 },
            { x: 3, y: 7 },
          ], { fill: M3.onSurface, closed: true }),
          txt('Home', 'Home', 10, 44, 88, 18, { size: 11, weight: 500, align: 'center' }),
          circleNode('Search Lens', 153, 18, 12, { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.7 }),
          pathNode('Search Handle', 163, 28, 5, 5, [{ x: 0, y: 0 }, { x: 4.5, y: 4.5 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.7 }),
          txt('Search', 'Search', 116, 44, 88, 18, { size: 11, weight: 400, align: 'center', color: M3.onSurfaceVariant }),
          circleNode('Profile Head', 262, 18, 7, { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.6 }),
          pathNode('Profile Arc', 258, 27, 15, 6, [{ x: 0, y: 5 }, { x: 4, y: 1 }, { x: 11, y: 1 }, { x: 15, y: 5 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.6 }),
          circleNode('Badge', 271, 15, 7, { fill: M3.primary }),
          txt('Profile', 'Profile', 222, 44, 88, 18, { size: 11, weight: 400, align: 'center', color: M3.onSurfaceVariant }),
        ],
      },
    },
    {
      id: 'm3-nav-rail',
      name: 'Navigation Rail',
      category: 'Navigation',
      width: 148,
      height: 196,
      root: {
        type: 'component',
        name: 'M3 / Navigation Rail',
        x: 0,
        y: 0,
        width: 148,
        height: 196,
        cornerRadius: 14,
        fills: solid(M3.surfaceContainer),
        children: [
          rectNode('Active Home Pill', 10, 14, 128, 36, { fill: M3.primarySoft, r: 18 }),
          pathNode('Home Icon', 22, 25, 14, 13, [
            { x: 0, y: 6 },
            { x: 7, y: 0 },
            { x: 14, y: 6 },
            { x: 11.5, y: 6 },
            { x: 11.5, y: 13 },
            { x: 2.5, y: 13 },
            { x: 2.5, y: 6 },
          ], { fill: M3.onSurface, closed: true }),
          txt('Home', 'Home', 46, 14, 84, 36, { size: 13, weight: 500 }),
          circleNode('Search Lens', 23, 72, 11, { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.6 }),
          pathNode('Search Handle', 32, 81, 4, 4, [{ x: 0, y: 0 }, { x: 4, y: 4 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.6 }),
          txt('Search', 'Search', 46, 62, 84, 36, { size: 13, weight: 400, color: M3.onSurfaceVariant }),
          circleNode('Profile Head', 25, 118, 6, { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.5 }),
          pathNode('Profile Arc', 22, 126, 12, 5, [{ x: 0, y: 4 }, { x: 3, y: 1 }, { x: 9, y: 1 }, { x: 12, y: 4 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.5 }),
          txt('Profile', 'Profile', 46, 108, 84, 36, { size: 13, weight: 400, color: M3.onSurfaceVariant }),
        ],
      },
    },
    {
      id: 'm3-tabs',
      name: 'Primary Tabs',
      category: 'Navigation',
      width: 288,
      height: 44,
      root: {
        type: 'component',
        name: 'M3 / Primary Tabs',
        x: 0,
        y: 0,
        width: 288,
        height: 44,
        fills: solid(M3.surface),
        children: [
          txt('Tab 1', 'Tab 1', 0, 0, 96, 40, { size: 13, weight: 500, align: 'center' }),
          rectNode('Active Bar', 16, 40, 64, 3, { fill: M3.primary, r: 1.5 }),
          txt('Tab 2', 'Tab 2', 96, 0, 96, 40, { size: 13, weight: 400, align: 'center', color: M3.onSurfaceVariant }),
          txt('Tab 3', 'Tab 3', 192, 0, 96, 40, { size: 13, weight: 400, align: 'center', color: M3.onSurfaceVariant }),
          rectNode('Divider', 0, 43, 288, 1, { fill: M3.outlineVariant }),
        ],
      },
    },
    {
      id: 'm3-search-bar',
      name: 'Search Bar',
      category: 'Navigation',
      width: 288,
      height: 48,
      root: {
        type: 'component',
        name: 'M3 / Search Bar',
        x: 0,
        y: 0,
        width: 288,
        height: 48,
        cornerRadius: 24,
        fills: solid(M3.surfaceHigh),
        children: [
          circleNode('Lens', 18, 16, 12, { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.7 }),
          pathNode('Handle', 28, 26, 5, 5, [{ x: 0, y: 0 }, { x: 4.5, y: 4.5 }], { strokeColor: M3.onSurfaceVariant, strokeWidth: 1.7 }),
          txt('Placeholder', 'Search', 44, 0, 224, 48, { size: 14, weight: 400, color: M3.onSurfaceVariant }),
        ],
      },
    },

    /* ============================== OVERLAYS ============================== */
    {
      id: 'm3-dialog',
      name: 'Dialog',
      category: 'Overlays',
      width: 268,
      height: 164,
      root: {
        type: 'component',
        name: 'M3 / Dialog',
        x: 0,
        y: 0,
        width: 268,
        height: 164,
        cornerRadius: 24,
        fills: solid(M3.surfaceLow),
        strokes: stroke(M3.outlineVariant, 1),
        shadow: shadowMd,
        children: [
          txt('Title', 'Dialog title', 22, 22, 224, 24, { size: 18, weight: 500, vAlign: 'top' }),
          txt('Supporting', 'Supporting text', 22, 54, 224, 36, { size: 13, weight: 400, color: M3.onSurfaceVariant, vAlign: 'top' }),
          txt('Cancel', 'Cancel', 120, 112, 62, 34, { size: 13, weight: 500, align: 'center', color: M3.onSurfaceVariant }),
          rectNode('OK Pill', 188, 112, 58, 34, { fill: M3.primary, r: 17 }),
          txt('OK', 'OK', 188, 112, 58, 34, { size: 13, weight: 500, align: 'center', color: M3.onPrimary }),
        ],
      },
    },
    {
      id: 'm3-bottom-sheet',
      name: 'Modal Bottom Sheet',
      category: 'Overlays',
      width: 240,
      height: 196,
      root: {
        type: 'component',
        name: 'M3 / Modal Bottom Sheet',
        x: 0,
        y: 0,
        width: 240,
        height: 196,
        cornerRadius: 20,
        clipContent: true,
        fills: solid(M3.surface),
        strokes: stroke(M3.outlineVariant, 1),
        shadow: shadowMd,
        children: [
          rectNode('Header Bg', 0, 0, 240, 56, { fill: M3.surfaceHigh }),
          rectNode('Drag Handle', 102, 8, 36, 4, { fill: M3.outline, r: 2, opacity: 0.45 }),
          txt('Title', 'Title', 20, 20, 170, 28, { size: 15, weight: 500 }),
          circleNode('Dot 1', 216, 26, 3, { fill: M3.onSurface }),
          circleNode('Dot 2', 216, 32, 3, { fill: M3.onSurface }),
          circleNode('Dot 3', 216, 38, 3, { fill: M3.onSurface }),
          txt('Row 1', 'List item 1', 20, 68, 200, 36, { size: 13, weight: 400 }),
          txt('Row 2', 'List item 2', 20, 108, 200, 36, { size: 13, weight: 400 }),
          txt('Row 3', 'List item 3', 20, 148, 200, 36, { size: 13, weight: 400 }),
        ],
      },
    },
    {
      id: 'm3-menu',
      name: 'Menu',
      category: 'Overlays',
      width: 168,
      height: 124,
      root: {
        type: 'component',
        name: 'M3 / Menu',
        x: 0,
        y: 0,
        width: 168,
        height: 124,
        cornerRadius: 10,
        clipContent: true,
        fills: solid(M3.surface),
        strokes: stroke(M3.outlineVariant, 1),
        shadow: shadowMd,
        children: [
          rectNode('Active Item', 6, 8, 156, 34, { fill: M3.secondaryContainer, r: 6 }),
          txt('Item 1', 'Item 1', 16, 8, 136, 34, { size: 13, weight: 500 }),
          txt('Item 2', 'Item 2', 16, 45, 136, 34, { size: 13, weight: 400 }),
          txt('Item 3', 'Item 3', 16, 82, 136, 34, { size: 13, weight: 400 }),
        ],
      },
    },
    {
      id: 'm3-snackbar',
      name: 'Snackbar',
      category: 'Overlays',
      width: 276,
      height: 64,
      root: {
        type: 'component',
        name: 'M3 / Snackbar',
        x: 0,
        y: 0,
        width: 276,
        height: 64,
        cornerRadius: 10,
        fills: solid(M3.primary),
        shadow: shadowMd,
        children: [
          txt('Message', 'Message and action.', 16, 12, 240, 22, { size: 13, weight: 400, color: M3.onPrimary, vAlign: 'top' }),
          txt('Action', 'Action', 204, 34, 56, 22, { size: 13, weight: 500, align: 'right', color: M3.snackbarAction }),
        ],
      },
    },
    {
      id: 'm3-tooltip',
      name: 'Tooltip',
      category: 'Overlays',
      width: 184,
      height: 32,
      root: {
        type: 'component',
        name: 'M3 / Tooltip',
        x: 0,
        y: 0,
        width: 184,
        height: 32,
        cornerRadius: 6,
        fills: solid(M3.tooltipBg),
        shadow: shadowSm,
        children: [
          txt('Label', 'Tooltip over a button', 0, 0, 184, 32, { size: 12, weight: 400, align: 'center', color: M3.onPrimary }),
        ],
      },
    },
    {
      id: 'm3-date-picker',
      name: 'Date Picker',
      category: 'Overlays',
      width: 204,
      height: 188,
      root: {
        type: 'component',
        name: 'M3 / Date Picker',
        x: 0,
        y: 0,
        width: 204,
        height: 188,
        cornerRadius: 16,
        fills: solid(M3.surfaceHigh),
        strokes: stroke(M3.outlineVariant, 1),
        children: [
          txt('Month Nav', '<   November   >', 14, 12, 176, 24, { size: 12, weight: 500, align: 'center' }),
          txt('Weekdays', 'S   M   T   W   T   F   S', 14, 42, 176, 18, { size: 10, weight: 500, align: 'center', color: M3.onSurfaceVariant }),
          circleNode('Selected Day', 90, 114, 24, { fill: M3.primarySoft }),
          txt('Row 1', '1    2    3    4    5    6    7', 14, 68, 176, 20, { size: 11, weight: 400, align: 'center' }),
          txt('Row 2', '8    9   10   11   12   13   14', 14, 92, 176, 20, { size: 11, weight: 400, align: 'center' }),
          txt('Row 3', '15  16   17   18   19   20   21', 14, 116, 176, 20, { size: 11, weight: 500, align: 'center' }),
          txt('Row 4', '22  23   24   25   26   27   28', 14, 140, 176, 20, { size: 11, weight: 400, align: 'center' }),
          txt('Row 5', '29  30', 22, 162, 60, 18, { size: 11, weight: 400 }),
        ],
      },
    },
    {
      id: 'm3-time-picker',
      name: 'Time Picker',
      category: 'Overlays',
      width: 168,
      height: 188,
      root: {
        type: 'component',
        name: 'M3 / Time Picker',
        x: 0,
        y: 0,
        width: 168,
        height: 188,
        cornerRadius: 16,
        fills: solid(M3.surfaceHigh),
        strokes: stroke(M3.outlineVariant, 1),
        children: [
          circleNode('Clock Dial', 16, 26, 136, { fill: M3.primarySoft }),
          txt('12', '12', 64, 34, 40, 18, { size: 12, weight: 500, align: 'center' }),
          txt('3', '3', 124, 85, 22, 18, { size: 12, weight: 500, align: 'center' }),
          txt('6', '6', 64, 138, 40, 18, { size: 12, weight: 500, align: 'center' }),
          txt('9', '9', 22, 85, 22, 18, { size: 12, weight: 500, align: 'center' }),
          pathNode('Clock Hand', 84, 58, 30, 36, [
            { x: 0, y: 0 },
            { x: 0, y: 36 },
            { x: 24, y: 42 },
          ], { strokeColor: M3.primary, strokeWidth: 2 }),
          circleNode('Pivot', 80, 90, 8, { fill: M3.primary }),
        ],
      },
    },

    /* ========================= PROGRESS & BADGES ========================== */
    {
      id: 'm3-progress-linear',
      name: 'Linear Progress',
      category: 'Progress',
      width: 220,
      height: 16,
      root: {
        type: 'component',
        name: 'M3 / Linear Progress',
        x: 0,
        y: 0,
        width: 220,
        height: 16,
        fills: [],
        children: [
          rectNode('Track', 0, 6, 220, 4, { fill: M3.secondaryContainer, r: 2 }),
          rectNode('Indicator', 0, 6, 138, 4, { fill: M3.primary, r: 2 }),
        ],
      },
    },
    {
      id: 'm3-progress-circular',
      name: 'Circular Progress',
      category: 'Progress',
      width: 64,
      height: 64,
      root: {
        type: 'component',
        name: 'M3 / Circular Progress',
        x: 0,
        y: 0,
        width: 64,
        height: 64,
        fills: [],
        children: [
          {
            type: 'ellipse',
            name: 'Track Ring',
            x: 6,
            y: 6,
            width: 52,
            height: 52,
            fills: [],
            strokes: stroke(M3.secondaryContainer, 5, 'center'),
          },
          pathNode('Arc', 6, 6, 52, 52, [
            { x: 26, y: 0, outX: 15, outY: 0 },
            { x: 52, y: 26, inX: 0, inY: -15, outX: 0, outY: 15 },
            { x: 26, y: 52, inX: 15, inY: 0, outX: -15, outY: 0 },
            { x: 2, y: 34, inX: 3, inY: 11 },
          ], { strokeColor: M3.primary, strokeWidth: 5 }),
        ],
      },
    },
    {
      id: 'm3-progress-wavy',
      name: 'Wavy Progress',
      category: 'Progress',
      width: 204,
      height: 28,
      root: {
        type: 'component',
        name: 'M3 / Wavy Progress',
        x: 0,
        y: 0,
        width: 204,
        height: 28,
        fills: [],
        children: [
          pathNode('Wave Active', 4, 4, 128, 20, [
            { x: 0, y: 10, outX: 10, outY: -12 },
            { x: 32, y: 10, inX: -10, inY: -12, outX: 10, outY: 12 },
            { x: 64, y: 10, inX: -10, inY: 12, outX: 10, outY: -12 },
            { x: 96, y: 10, inX: -10, inY: -12, outX: 10, outY: 12 },
            { x: 128, y: 10, inX: -10, inY: 12 },
          ], { strokeColor: M3.primary, strokeWidth: 4 }),
          pathNode('Wave Inactive', 132, 4, 68, 20, [
            { x: 0, y: 10, outX: 12, outY: -12 },
            { x: 34, y: 10, inX: -12, inY: -12, outX: 12, outY: 12 },
            { x: 68, y: 10, inX: -12, inY: 12 },
          ], { strokeColor: M3.outlineVariant, strokeWidth: 4 }),
        ],
      },
    },
    {
      id: 'm3-badge-carousel',
      name: 'Badge & Carousel',
      category: 'Progress',
      width: 140,
      height: 76,
      root: {
        type: 'component',
        name: 'M3 / Badge & Carousel',
        x: 0,
        y: 0,
        width: 140,
        height: 76,
        cornerRadius: 12,
        fills: solid(M3.surface),
        strokes: stroke(M3.outlineVariant, 1),
        children: [
          rectNode('Badge Pill', 46, 14, 48, 22, { fill: M3.primary, r: 11 }),
          txt('Count', '+99', 46, 14, 48, 22, { size: 11, weight: 600, align: 'center', color: M3.onPrimary }),
          circleNode('Dot 1', 38, 52, 7, { fill: M3.primary }),
          circleNode('Dot 2', 52, 52, 7, { fill: M3.outlineVariant }),
          circleNode('Dot 3', 66, 52, 7, { fill: M3.outlineVariant }),
          circleNode('Dot 4', 80, 52, 7, { fill: M3.outlineVariant }),
          circleNode('Dot 5', 94, 52, 7, { fill: M3.outlineVariant }),
        ],
      },
    },

    /* ============================ FOUNDATIONS ============================= */
    {
      id: 'm3-foundations',
      name: 'Color Foundations',
      category: 'Foundations',
      width: 540,
      height: 104,
      root: {
        type: 'frame',
        name: 'M3 / Color Foundations',
        x: 0,
        y: 0,
        width: 540,
        height: 104,
        cornerRadius: 12,
        fills: solid(M3.surface),
        strokes: stroke(M3.outlineVariant, 1),
        children: [
          txt('Heading', 'Foundations', 16, 10, 120, 20, { size: 13, weight: 500, vAlign: 'top' }),
          ...[
            { label: 'Primary', hex: M3.primarySoft },
            { label: 'Secondary', hex: M3.secondary },
            { label: 'Tertiary', hex: M3.tertiary },
            { label: 'Error', hex: M3.error },
            { label: 'Surface', hex: M3.surfaceContainer },
            { label: 'Lowest', hex: M3.surfaceLowest, outline: M3.outlineVariant },
            { label: 'Low', hex: M3.surfaceLow },
            { label: 'High', hex: M3.surfaceHigh },
            { label: 'Highest', hex: M3.primary },
            { label: 'Outline', hex: M3.surface, outline: M3.outline },
          ].flatMap((sw, i) => [
            circleNode(sw.label, 16 + i * 51, 36, 38, {
              fill: sw.hex,
              strokeColor: sw.outline,
              strokeWidth: sw.outline ? 1.2 : 0,
            }),
            txt(`${sw.label} Label`, sw.label, 10 + i * 51, 78, 50, 16, {
              size: 9,
              weight: 500,
              align: 'center',
              color: M3.onSurfaceVariant,
            }),
          ]),
        ],
      },
    },
    {
      id: 'm3-type-scale',
      name: 'Type Scale',
      category: 'Foundations',
      width: 300,
      height: 132,
      root: {
        type: 'frame',
        name: 'M3 / Type Scale',
        x: 0,
        y: 0,
        width: 300,
        height: 132,
        cornerRadius: 12,
        fills: solid(M3.surface),
        strokes: stroke(M3.outlineVariant, 1),
        children: [
          txt('Heading', 'Type scale', 16, 12, 120, 18, { size: 12, weight: 500, color: M3.onSurfaceVariant, vAlign: 'top' }),
          txt('Display', 'Display', 16, 36, 124, 34, { size: 28, weight: 500, vAlign: 'top' }),
          txt('Headline', 'Headline Large', 148, 44, 140, 26, { size: 19, weight: 500, vAlign: 'top' }),
          txt('Title 1', 'Title Large', 16, 78, 124, 22, { size: 15, weight: 500, vAlign: 'top' }),
          txt('Title 2', 'Title Medium', 148, 78, 140, 22, { size: 14, weight: 500, vAlign: 'top' }),
          txt('Body', 'Body Large', 16, 104, 124, 18, { size: 12, weight: 400, color: M3.onSurfaceVariant, vAlign: 'top' }),
          txt('Label', 'Label Large', 148, 104, 140, 18, { size: 11, weight: 500, color: M3.onSurfaceVariant, vAlign: 'top' }),
        ],
      },
    },
  ],
};

/**
 * Second built-in JSON kit demonstrating the general multi-kit architecture.
 */
export const WIREFRAME_KIT: KitDefinition = {
  version: 1,
  id: 'wireframe-basics',
  name: 'Wireframe Basics',
  description: 'Neutral low-fidelity wireframe primitives for rapid layout sketching',
  tokens: [
    { name: 'Ink 900', role: 'ink-900', hex: '#18181B', onHex: '#FFFFFF' },
    { name: 'Ink 600', role: 'ink-600', hex: '#52525B', onHex: '#FFFFFF' },
    { name: 'Wire 300', role: 'wire-300', hex: '#D4D4D8', onHex: '#18181B' },
    { name: 'Wire 200', role: 'wire-200', hex: '#E4E4E7', onHex: '#18181B' },
    { name: 'Wire 100', role: 'wire-100', hex: '#F4F4F5', onHex: '#18181B' },
    { name: 'Paper', role: 'paper', hex: '#FFFFFF', onHex: '#18181B' },
    { name: 'Accent', role: 'accent', hex: '#0B63F6', onHex: '#FFFFFF' },
  ],
  items: [
    {
      id: 'wf-browser',
      name: 'Desktop Window',
      category: 'Frames',
      width: 480,
      height: 300,
      root: {
        type: 'frame',
        name: 'Wireframe / Window',
        x: 0,
        y: 0,
        width: 480,
        height: 300,
        cornerRadius: 6,
        clipContent: true,
        fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
        strokes: [{ color: '#D4D4D8', width: 1, opacity: 1, visible: true, align: 'inside', dash: [], cap: 'round', join: 'round' }],
        children: [
          {
            type: 'rect',
            name: 'Top Chrome',
            x: 0,
            y: 0,
            width: 480,
            height: 32,
            fills: [{ type: 'solid', color: '#F4F4F5', opacity: 1, visible: true }],
          },
          {
            type: 'ellipse',
            name: 'Dot 1',
            x: 12,
            y: 11,
            width: 10,
            height: 10,
            fills: [{ type: 'solid', color: '#D4D4D8', opacity: 1, visible: true }],
          },
          {
            type: 'ellipse',
            name: 'Dot 2',
            x: 28,
            y: 11,
            width: 10,
            height: 10,
            fills: [{ type: 'solid', color: '#D4D4D8', opacity: 1, visible: true }],
          },
          {
            type: 'ellipse',
            name: 'Dot 3',
            x: 44,
            y: 11,
            width: 10,
            height: 10,
            fills: [{ type: 'solid', color: '#D4D4D8', opacity: 1, visible: true }],
          },
        ],
      },
    },
    {
      id: 'wf-hero-block',
      name: 'Hero Split Block',
      category: 'Sections',
      width: 440,
      height: 180,
      root: {
        type: 'frame',
        name: 'Wireframe / Hero',
        x: 0,
        y: 0,
        width: 440,
        height: 180,
        cornerRadius: 4,
        fills: [{ type: 'solid', color: '#F4F4F5', opacity: 1, visible: true }],
        strokes: [{ color: '#D4D4D8', width: 1, opacity: 1, visible: true, align: 'inside', dash: [], cap: 'round', join: 'round' }],
        children: [
          {
            type: 'rect',
            name: 'Heading Bar',
            x: 20,
            y: 28,
            width: 168,
            height: 20,
            cornerRadius: 2,
            fills: [{ type: 'solid', color: '#52525B', opacity: 1, visible: true }],
          },
          {
            type: 'rect',
            name: 'Subcopy 1',
            x: 20,
            y: 60,
            width: 188,
            height: 10,
            cornerRadius: 2,
            fills: [{ type: 'solid', color: '#A1A1AA', opacity: 1, visible: true }],
          },
          {
            type: 'rect',
            name: 'Subcopy 2',
            x: 20,
            y: 78,
            width: 152,
            height: 10,
            cornerRadius: 2,
            fills: [{ type: 'solid', color: '#A1A1AA', opacity: 1, visible: true }],
          },
          {
            type: 'rect',
            name: 'Primary CTA',
            x: 20,
            y: 112,
            width: 96,
            height: 32,
            cornerRadius: 4,
            fills: [{ type: 'solid', color: '#18181B', opacity: 1, visible: true }],
          },
          {
            type: 'rect',
            name: 'Media Slot',
            x: 232,
            y: 20,
            width: 188,
            height: 140,
            cornerRadius: 4,
            fills: [{ type: 'solid', color: '#E4E4E7', opacity: 1, visible: true }],
          },
        ],
      },
    },
    {
      id: 'wf-input-row',
      name: 'Form Input',
      category: 'Inputs',
      width: 240,
      height: 58,
      root: {
        type: 'frame',
        name: 'Wireframe / Input',
        x: 0,
        y: 0,
        width: 240,
        height: 58,
        fills: [],
        children: [
          {
            type: 'text',
            name: 'Label',
            x: 0,
            y: 0,
            width: 120,
            height: 18,
            text: 'Field Label',
            fontFamily: 'IBM Plex Sans',
            fontSize: 12,
            fontWeight: 500,
            textAlign: 'left',
            textVerticalAlign: 'top',
            fills: [{ type: 'solid', color: '#18181B', opacity: 1, visible: true }],
          },
          {
            type: 'rect',
            name: 'Input Box',
            x: 0,
            y: 22,
            width: 240,
            height: 36,
            cornerRadius: 4,
            fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
            strokes: [{ color: '#A1A1AA', width: 1, opacity: 1, visible: true, align: 'inside', dash: [], cap: 'round', join: 'round' }],
          },
        ],
      },
    },
  ],
};

export const COLOR_PALETTE_PRESETS: ColorPalettePreset[] = [
  {
    id: 'botanical-sage',
    name: 'Botanical Sage',
    tokens: MATERIAL_3_KIT.tokens.map((t) => ({ ...t })),
  },
  {
    id: 'm3-baseline',
    name: 'M3 Baseline',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#6750A4', onHex: '#FFFFFF' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#EADDFF', onHex: '#21005D' },
      { name: 'Secondary', role: 'secondary', hex: '#625B71', onHex: '#FFFFFF' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#E8DEF8', onHex: '#1D192B' },
      { name: 'Tertiary', role: 'tertiary', hex: '#7D5260', onHex: '#FFFFFF' },
      { name: 'Error', role: 'error', hex: '#B3261E', onHex: '#FFFFFF' },
      { name: 'Error Container', role: 'error-container', hex: '#F9DEDC', onHex: '#410E0B' },
      { name: 'Surface', role: 'surface', hex: '#FEF7FF', onHex: '#1D1B20' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#FFFFFF', onHex: '#1D1B20' },
      { name: 'Surface Low', role: 'surface-low', hex: '#F7F2FA', onHex: '#1D1B20' },
      { name: 'Surface Container', role: 'surface-container', hex: '#F3EDF7', onHex: '#1D1B20' },
      { name: 'Surface High', role: 'surface-high', hex: '#ECE6F0', onHex: '#1D1B20' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#E6E0E9', onHex: '#1D1B20' },
      { name: 'Outline', role: 'outline', hex: '#79747E', onHex: '#FFFFFF' },
    ],
  },
  {
    id: 'ocean-cobalt',
    name: 'Ocean Cobalt',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#0B57D0', onHex: '#FFFFFF' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#D3E3FD', onHex: '#041E49' },
      { name: 'Secondary', role: 'secondary', hex: '#4F607A', onHex: '#FFFFFF' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#D6E3F7', onHex: '#131C2B' },
      { name: 'Tertiary', role: 'tertiary', hex: '#006874', onHex: '#FFFFFF' },
      { name: 'Error', role: 'error', hex: '#BA1A1A', onHex: '#FFFFFF' },
      { name: 'Error Container', role: 'error-container', hex: '#FFDAD6', onHex: '#410002' },
      { name: 'Surface', role: 'surface', hex: '#F8F9FD', onHex: '#191C20' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#FFFFFF', onHex: '#191C20' },
      { name: 'Surface Low', role: 'surface-low', hex: '#F2F4FA', onHex: '#191C20' },
      { name: 'Surface Container', role: 'surface-container', hex: '#ECEFF7', onHex: '#191C20' },
      { name: 'Surface High', role: 'surface-high', hex: '#E4E8F2', onHex: '#191C20' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#DCE1EC', onHex: '#191C20' },
      { name: 'Outline', role: 'outline', hex: '#74777F', onHex: '#FFFFFF' },
    ],
  },
  {
    id: 'terracotta-clay',
    name: 'Terracotta Clay',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#9A4522', onHex: '#FFFFFF' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#FFDBD0', onHex: '#390C00' },
      { name: 'Secondary', role: 'secondary', hex: '#77574C', onHex: '#FFFFFF' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#FBDCD2', onHex: '#2C150E' },
      { name: 'Tertiary', role: 'tertiary', hex: '#695E2F', onHex: '#FFFFFF' },
      { name: 'Error', role: 'error', hex: '#BA1A1A', onHex: '#FFFFFF' },
      { name: 'Error Container', role: 'error-container', hex: '#FFDAD6', onHex: '#410002' },
      { name: 'Surface', role: 'surface', hex: '#FFF8F6', onHex: '#231917' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#FFFFFF', onHex: '#231917' },
      { name: 'Surface Low', role: 'surface-low', hex: '#FAF1EE', onHex: '#231917' },
      { name: 'Surface Container', role: 'surface-container', hex: '#F4EAE6', onHex: '#231917' },
      { name: 'Surface High', role: 'surface-high', hex: '#EDE1DD', onHex: '#231917' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#E6D9D5', onHex: '#231917' },
      { name: 'Outline', role: 'outline', hex: '#85736E', onHex: '#FFFFFF' },
    ],
  },
  {
    id: 'monochrome-slate',
    name: 'Monochrome Slate',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#18181B', onHex: '#FFFFFF' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#E4E4E7', onHex: '#18181B' },
      { name: 'Secondary', role: 'secondary', hex: '#52525B', onHex: '#FFFFFF' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#F4F4F5', onHex: '#18181B' },
      { name: 'Tertiary', role: 'tertiary', hex: '#3F3F46', onHex: '#FFFFFF' },
      { name: 'Error', role: 'error', hex: '#DC2626', onHex: '#FFFFFF' },
      { name: 'Error Container', role: 'error-container', hex: '#FEE2E2', onHex: '#7F1D1D' },
      { name: 'Surface', role: 'surface', hex: '#FAFAFA', onHex: '#18181B' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#FFFFFF', onHex: '#18181B' },
      { name: 'Surface Low', role: 'surface-low', hex: '#F4F4F5', onHex: '#18181B' },
      { name: 'Surface Container', role: 'surface-container', hex: '#E4E4E7', onHex: '#18181B' },
      { name: 'Surface High', role: 'surface-high', hex: '#D4D4D8', onHex: '#18181B' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#A1A1AA', onHex: '#18181B' },
      { name: 'Outline', role: 'outline', hex: '#71717A', onHex: '#FFFFFF' },
    ],
  },
  {
    id: 'nord',
    name: 'Nord',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#88C0D0', onHex: '#2E3440' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#5E81AC', onHex: '#ECEFF4' },
      { name: 'Secondary', role: 'secondary', hex: '#81A1C1', onHex: '#2E3440' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#434C5E', onHex: '#ECEFF4' },
      { name: 'Tertiary', role: 'tertiary', hex: '#B48EAD', onHex: '#2E3440' },
      { name: 'Error', role: 'error', hex: '#BF616A', onHex: '#ECEFF4' },
      { name: 'Error Container', role: 'error-container', hex: '#4C2D33', onHex: '#F3D9DC' },
      { name: 'Surface', role: 'surface', hex: '#2E3440', onHex: '#ECEFF4' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#242933', onHex: '#ECEFF4' },
      { name: 'Surface Low', role: 'surface-low', hex: '#353C4A', onHex: '#ECEFF4' },
      { name: 'Surface Container', role: 'surface-container', hex: '#3B4252', onHex: '#ECEFF4' },
      { name: 'Surface High', role: 'surface-high', hex: '#434C5E', onHex: '#ECEFF4' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#4C566A', onHex: '#ECEFF4' },
      { name: 'Outline', role: 'outline', hex: '#616E88', onHex: '#ECEFF4' },
    ],
  },
  {
    id: 'darcula',
    name: 'Darcula',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#589DF6', onHex: '#1E1F22' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#365880', onHex: '#EBECEF' },
      { name: 'Secondary', role: 'secondary', hex: '#CC7832', onHex: '#1E1F22' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#3C3F41', onHex: '#A9B7C6' },
      { name: 'Tertiary', role: 'tertiary', hex: '#9876AA', onHex: '#1E1F22' },
      { name: 'Error', role: 'error', hex: '#CF5B56', onHex: '#FFFFFF' },
      { name: 'Error Container', role: 'error-container', hex: '#4A2B2B', onHex: '#F2B8B5' },
      { name: 'Surface', role: 'surface', hex: '#2B2B2B', onHex: '#A9B7C6' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#212121', onHex: '#A9B7C6' },
      { name: 'Surface Low', role: 'surface-low', hex: '#313335', onHex: '#A9B7C6' },
      { name: 'Surface Container', role: 'surface-container', hex: '#383A3C', onHex: '#BBBBBB' },
      { name: 'Surface High', role: 'surface-high', hex: '#3C3F41', onHex: '#CCCCCC' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#4B5054', onHex: '#E0E0E0' },
      { name: 'Outline', role: 'outline', hex: '#5E6163', onHex: '#EBECEF' },
    ],
  },
  {
    id: 'gruvbox',
    name: 'Gruvbox',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#FE8019', onHex: '#282828' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#D65D0E', onHex: '#FBF1C7' },
      { name: 'Secondary', role: 'secondary', hex: '#FABD2F', onHex: '#282828' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#504945', onHex: '#EBDBB2' },
      { name: 'Tertiary', role: 'tertiary', hex: '#83A598', onHex: '#282828' },
      { name: 'Error', role: 'error', hex: '#FB4934', onHex: '#282828' },
      { name: 'Error Container', role: 'error-container', hex: '#5C2420', onHex: '#FBD3CD' },
      { name: 'Surface', role: 'surface', hex: '#282828', onHex: '#EBDBB2' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#1D2021', onHex: '#EBDBB2' },
      { name: 'Surface Low', role: 'surface-low', hex: '#32302F', onHex: '#EBDBB2' },
      { name: 'Surface Container', role: 'surface-container', hex: '#3C3836', onHex: '#EBDBB2' },
      { name: 'Surface High', role: 'surface-high', hex: '#504945', onHex: '#FBF1C7' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#665C54', onHex: '#FBF1C7' },
      { name: 'Outline', role: 'outline', hex: '#7C6F64', onHex: '#FBF1C7' },
    ],
  },
  {
    id: 'dracula',
    name: 'Dracula',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#BD93F9', onHex: '#282A36' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#6272A4', onHex: '#F8F8F2' },
      { name: 'Secondary', role: 'secondary', hex: '#FF79C6', onHex: '#282A36' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#44475A', onHex: '#F8F8F2' },
      { name: 'Tertiary', role: 'tertiary', hex: '#8BE9FD', onHex: '#282A36' },
      { name: 'Error', role: 'error', hex: '#FF5555', onHex: '#282A36' },
      { name: 'Error Container', role: 'error-container', hex: '#572732', onHex: '#FFD6D6' },
      { name: 'Surface', role: 'surface', hex: '#282A36', onHex: '#F8F8F2' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#21222C', onHex: '#F8F8F2' },
      { name: 'Surface Low', role: 'surface-low', hex: '#2F313F', onHex: '#F8F8F2' },
      { name: 'Surface Container', role: 'surface-container', hex: '#343746', onHex: '#F8F8F2' },
      { name: 'Surface High', role: 'surface-high', hex: '#44475A', onHex: '#F8F8F2' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#52566C', onHex: '#F8F8F2' },
      { name: 'Outline', role: 'outline', hex: '#6272A4', onHex: '#F8F8F2' },
    ],
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#7AA2F7', onHex: '#1A1B26' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#3D59A1', onHex: '#C0CAF5' },
      { name: 'Secondary', role: 'secondary', hex: '#BB9AF7', onHex: '#1A1B26' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#292E42', onHex: '#C0CAF5' },
      { name: 'Tertiary', role: 'tertiary', hex: '#7DCFFF', onHex: '#1A1B26' },
      { name: 'Error', role: 'error', hex: '#F7768E', onHex: '#1A1B26' },
      { name: 'Error Container', role: 'error-container', hex: '#4B2635', onHex: '#FCD5DD' },
      { name: 'Surface', role: 'surface', hex: '#1A1B26', onHex: '#C0CAF5' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#16161E', onHex: '#C0CAF5' },
      { name: 'Surface Low', role: 'surface-low', hex: '#1F2335', onHex: '#C0CAF5' },
      { name: 'Surface Container', role: 'surface-container', hex: '#24283B', onHex: '#C0CAF5' },
      { name: 'Surface High', role: 'surface-high', hex: '#292E42', onHex: '#C0CAF5' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#3B4261', onHex: '#C0CAF5' },
      { name: 'Outline', role: 'outline', hex: '#565F89', onHex: '#C0CAF5' },
    ],
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#2AA198', onHex: '#002B36' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#268BD2', onHex: '#FDF6E3' },
      { name: 'Secondary', role: 'secondary', hex: '#B58900', onHex: '#002B36' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#073642', onHex: '#93A1A1' },
      { name: 'Tertiary', role: 'tertiary', hex: '#6C71C4', onHex: '#FDF6E3' },
      { name: 'Error', role: 'error', hex: '#DC322F', onHex: '#FDF6E3' },
      { name: 'Error Container', role: 'error-container', hex: '#4A1D24', onHex: '#FAD4D2' },
      { name: 'Surface', role: 'surface', hex: '#002B36', onHex: '#EEE8D5' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#00212B', onHex: '#EEE8D5' },
      { name: 'Surface Low', role: 'surface-low', hex: '#04313C', onHex: '#EEE8D5' },
      { name: 'Surface Container', role: 'surface-container', hex: '#073642', onHex: '#EEE8D5' },
      { name: 'Surface High', role: 'surface-high', hex: '#0D4352', onHex: '#FDF6E3' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#185060', onHex: '#FDF6E3' },
      { name: 'Outline', role: 'outline', hex: '#586E75', onHex: '#FDF6E3' },
    ],
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#268BD2', onHex: '#FDF6E3' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#D3E7F2', onHex: '#073642' },
      { name: 'Secondary', role: 'secondary', hex: '#2AA198', onHex: '#FDF6E3' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#E1ECE5', onHex: '#073642' },
      { name: 'Tertiary', role: 'tertiary', hex: '#D33682', onHex: '#FDF6E3' },
      { name: 'Error', role: 'error', hex: '#DC322F', onHex: '#FDF6E3' },
      { name: 'Error Container', role: 'error-container', hex: '#F8DCD8', onHex: '#581514' },
      { name: 'Surface', role: 'surface', hex: '#FDF6E3', onHex: '#073642' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#FFFDF7', onHex: '#073642' },
      { name: 'Surface Low', role: 'surface-low', hex: '#F6EFDC', onHex: '#073642' },
      { name: 'Surface Container', role: 'surface-container', hex: '#EEE8D5', onHex: '#073642' },
      { name: 'Surface High', role: 'surface-high', hex: '#E5DEC9', onHex: '#073642' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#DBD3BD', onHex: '#073642' },
      { name: 'Outline', role: 'outline', hex: '#93A1A1', onHex: '#002B36' },
    ],
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#CBA6F7', onHex: '#1E1E2E' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#89B4FA', onHex: '#1E1E2E' },
      { name: 'Secondary', role: 'secondary', hex: '#F5C2E7', onHex: '#1E1E2E' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#313244', onHex: '#CDD6F4' },
      { name: 'Tertiary', role: 'tertiary', hex: '#94E2D5', onHex: '#1E1E2E' },
      { name: 'Error', role: 'error', hex: '#F38BA8', onHex: '#1E1E2E' },
      { name: 'Error Container', role: 'error-container', hex: '#4D2B3B', onHex: '#FADDE6' },
      { name: 'Surface', role: 'surface', hex: '#1E1E2E', onHex: '#CDD6F4' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#181825', onHex: '#CDD6F4' },
      { name: 'Surface Low', role: 'surface-low', hex: '#242436', onHex: '#CDD6F4' },
      { name: 'Surface Container', role: 'surface-container', hex: '#313244', onHex: '#CDD6F4' },
      { name: 'Surface High', role: 'surface-high', hex: '#45475A', onHex: '#CDD6F4' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#585B70', onHex: '#CDD6F4' },
      { name: 'Outline', role: 'outline', hex: '#6C7086', onHex: '#CDD6F4' },
    ],
  },
  {
    id: 'catppuccin-latte',
    name: 'Catppuccin Latte',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#8839EF', onHex: '#FFFFFF' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#E3D4FA', onHex: '#4C4F69' },
      { name: 'Secondary', role: 'secondary', hex: '#1E66F5', onHex: '#FFFFFF' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#D9E4FC', onHex: '#4C4F69' },
      { name: 'Tertiary', role: 'tertiary', hex: '#179299', onHex: '#FFFFFF' },
      { name: 'Error', role: 'error', hex: '#D20F39', onHex: '#FFFFFF' },
      { name: 'Error Container', role: 'error-container', hex: '#F9D6DC', onHex: '#59071A' },
      { name: 'Surface', role: 'surface', hex: '#EFF1F5', onHex: '#4C4F69' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#FFFFFF', onHex: '#4C4F69' },
      { name: 'Surface Low', role: 'surface-low', hex: '#E6E9EF', onHex: '#4C4F69' },
      { name: 'Surface Container', role: 'surface-container', hex: '#DCE0E8', onHex: '#4C4F69' },
      { name: 'Surface High', role: 'surface-high', hex: '#CCD0DA', onHex: '#4C4F69' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#BCC0CC', onHex: '#4C4F69' },
      { name: 'Outline', role: 'outline', hex: '#8C8FA1', onHex: '#FFFFFF' },
    ],
  },
  {
    id: 'one-dark',
    name: 'One Dark',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#61AFEF', onHex: '#21252B' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#3A5473', onHex: '#ABB2BF' },
      { name: 'Secondary', role: 'secondary', hex: '#C678DD', onHex: '#21252B' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#323842', onHex: '#ABB2BF' },
      { name: 'Tertiary', role: 'tertiary', hex: '#98C379', onHex: '#21252B' },
      { name: 'Error', role: 'error', hex: '#E06C75', onHex: '#21252B' },
      { name: 'Error Container', role: 'error-container', hex: '#4F2A30', onHex: '#F7D4D7' },
      { name: 'Surface', role: 'surface', hex: '#282C34', onHex: '#ABB2BF' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#21252B', onHex: '#ABB2BF' },
      { name: 'Surface Low', role: 'surface-low', hex: '#2C313A', onHex: '#ABB2BF' },
      { name: 'Surface Container', role: 'surface-container', hex: '#323842', onHex: '#D7DAE0' },
      { name: 'Surface High', role: 'surface-high', hex: '#3E4451', onHex: '#D7DAE0' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#4B5263', onHex: '#E6E9EF' },
      { name: 'Outline', role: 'outline', hex: '#5C6370', onHex: '#D7DAE0' },
    ],
  },
  {
    id: 'monokai-pro',
    name: 'Monokai Pro',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#FFD866', onHex: '#2D2A2E' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#78DCE8', onHex: '#2D2A2E' },
      { name: 'Secondary', role: 'secondary', hex: '#FF6188', onHex: '#2D2A2E' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#403E41', onHex: '#FCFCFA' },
      { name: 'Tertiary', role: 'tertiary', hex: '#A9DC76', onHex: '#2D2A2E' },
      { name: 'Error', role: 'error', hex: '#FF6188', onHex: '#2D2A2E' },
      { name: 'Error Container', role: 'error-container', hex: '#572836', onHex: '#FFD6E0' },
      { name: 'Surface', role: 'surface', hex: '#2D2A2E', onHex: '#FCFCFA' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#221F22', onHex: '#FCFCFA' },
      { name: 'Surface Low', role: 'surface-low', hex: '#353236', onHex: '#FCFCFA' },
      { name: 'Surface Container', role: 'surface-container', hex: '#403E41', onHex: '#FCFCFA' },
      { name: 'Surface High', role: 'surface-high', hex: '#4E4B4F', onHex: '#FCFCFA' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#5B595C', onHex: '#FCFCFA' },
      { name: 'Outline', role: 'outline', hex: '#727072', onHex: '#FCFCFA' },
    ],
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#C4A7E7', onHex: '#191724' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#EBBCBA', onHex: '#191724' },
      { name: 'Secondary', role: 'secondary', hex: '#9CCFD8', onHex: '#191724' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#26233A', onHex: '#E0DEF4' },
      { name: 'Tertiary', role: 'tertiary', hex: '#F6C177', onHex: '#191724' },
      { name: 'Error', role: 'error', hex: '#EB6F92', onHex: '#191724' },
      { name: 'Error Container', role: 'error-container', hex: '#4C2435', onHex: '#FCD8E2' },
      { name: 'Surface', role: 'surface', hex: '#191724', onHex: '#E0DEF4' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#14121D', onHex: '#E0DEF4' },
      { name: 'Surface Low', role: 'surface-low', hex: '#1F1D2E', onHex: '#E0DEF4' },
      { name: 'Surface Container', role: 'surface-container', hex: '#26233A', onHex: '#E0DEF4' },
      { name: 'Surface High', role: 'surface-high', hex: '#332F4C', onHex: '#E0DEF4' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#403D52', onHex: '#E0DEF4' },
      { name: 'Outline', role: 'outline', hex: '#6E6A86', onHex: '#E0DEF4' },
    ],
  },
  {
    id: 'everforest',
    name: 'Everforest',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#A7C080', onHex: '#232A2E' },
      { name: 'Primary Soft', role: 'primary-soft', hex: '#83C092', onHex: '#232A2E' },
      { name: 'Secondary', role: 'secondary', hex: '#7FBBB3', onHex: '#232A2E' },
      { name: 'Secondary Container', role: 'secondary-container', hex: '#343F44', onHex: '#D3C6AA' },
      { name: 'Tertiary', role: 'tertiary', hex: '#DBBC7F', onHex: '#232A2E' },
      { name: 'Error', role: 'error', hex: '#E67E80', onHex: '#232A2E' },
      { name: 'Error Container', role: 'error-container', hex: '#4E2F32', onHex: '#F9D9DA' },
      { name: 'Surface', role: 'surface', hex: '#2D353B', onHex: '#D3C6AA' },
      { name: 'Surface Lowest', role: 'surface-lowest', hex: '#232A2E', onHex: '#D3C6AA' },
      { name: 'Surface Low', role: 'surface-low', hex: '#343F44', onHex: '#D3C6AA' },
      { name: 'Surface Container', role: 'surface-container', hex: '#3D484D', onHex: '#D3C6AA' },
      { name: 'Surface High', role: 'surface-high', hex: '#475258', onHex: '#D3C6AA' },
      { name: 'Surface Highest', role: 'surface-highest', hex: '#56635F', onHex: '#E6DFCE' },
      { name: 'Outline', role: 'outline', hex: '#7A8478', onHex: '#E6DFCE' },
    ],
  },
];

export const BUILTIN_KITS: KitDefinition[] = [MATERIAL_3_KIT, WIREFRAME_KIT];

function loadTokenOverrides(): Record<string, KitColorToken[]> {
  try {
    const raw = localStorage.getItem(CUSTOM_KIT_TOKENS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, KitColorToken[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function applyTokenOverrides(kits: KitDefinition[]): KitDefinition[] {
  const overrides = loadTokenOverrides();
  return kits.map((k) =>
    Array.isArray(overrides[k.id]) ? { ...k, tokens: overrides[k.id] } : { ...k }
  );
}

export function loadAllKits(): KitDefinition[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KITS_STORAGE_KEY);
    if (!raw) return applyTokenOverrides(BUILTIN_KITS);
    const custom = JSON.parse(raw) as KitDefinition[];
    if (!Array.isArray(custom)) return applyTokenOverrides(BUILTIN_KITS);
    return applyTokenOverrides([...BUILTIN_KITS, ...custom]);
  } catch {
    return applyTokenOverrides(BUILTIN_KITS);
  }
}

export function saveCustomKit(kit: KitDefinition): KitDefinition[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KITS_STORAGE_KEY);
    const existing: KitDefinition[] = raw ? (JSON.parse(raw) as KitDefinition[]) : [];
    const filtered = existing.filter((k) => k.id !== kit.id);
    const updated = [...filtered, kit];
    localStorage.setItem(CUSTOM_KITS_STORAGE_KEY, JSON.stringify(updated));
    return applyTokenOverrides([...BUILTIN_KITS, ...updated]);
  } catch {
    return applyTokenOverrides(BUILTIN_KITS);
  }
}

export function saveKitTokens(kitId: string, tokens: KitColorToken[]): KitDefinition[] {
  try {
    const overrides = loadTokenOverrides();
    overrides[kitId] = tokens.map((t) => ({ ...t }));
    localStorage.setItem(CUSTOM_KIT_TOKENS_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage quota errors
  }
  return loadAllKits();
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const parse = (h: string) => {
    const clean = h.replace('#', '');
    return [
      parseInt(clean.slice(0, 2) || '00', 16),
      parseInt(clean.slice(2, 4) || '00', 16),
      parseInt(clean.slice(4, 6) || '00', 16),
    ];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`;
}

/**
 * Build a hex-to-hex remap dictionary from a Kit's baseline tokens to its live customized tokens
 * so theme palette updates immediately reflect inside kit previews and dropped components.
 */
export function buildKitColorRemap(
  tokens?: KitColorToken[],
  baseTokens?: KitColorToken[]
): Record<string, string> | undefined {
  if (!tokens || tokens.length === 0) return undefined;
  const base = baseTokens && baseTokens.length > 0 ? baseTokens : MATERIAL_3_KIT.tokens;
  const map: Record<string, string> = {};
  const byRole = new Map<string, string>();
  for (let i = 0; i < Math.min(base.length, tokens.length); i++) {
    const bHex = base[i].hex.toUpperCase();
    const cHex = tokens[i].hex.toUpperCase();
    byRole.set(base[i].role, cHex);
    if (bHex !== cHex) {
      map[bHex] = cHex;
    }
  }
  if (Object.keys(map).length === 0) return undefined;

  // Derived Botanical Sage shades -> dynamically track live palette roles
  const primary = byRole.get('primary');
  const primarySoft = byRole.get('primary-soft');
  const surface = byRole.get('surface');
  const outline = byRole.get('outline');
  const error = byRole.get('error');

  if (primary && primary !== M3.primary.toUpperCase()) {
    map[M3.mediaMoss.toUpperCase()] = mixHex(primary, '#FFFFFF', 0.14);
    map[M3.tooltipBg.toUpperCase()] = mixHex(primary, '#191C18', 0.55);
  }
  if (primarySoft && primarySoft !== M3.primarySoft.toUpperCase()) {
    map[M3.snackbarAction.toUpperCase()] = mixHex(primarySoft, '#FFFFFF', 0.25);
  }
  if (error && error !== M3.error.toUpperCase()) {
    map[M3.errorDark.toUpperCase()] = mixHex(error, '#000000', 0.28);
  }
  if ((surface && surface !== M3.surface.toUpperCase()) || (outline && outline !== M3.outline.toUpperCase())) {
    map[M3.outlineVariant.toUpperCase()] = mixHex(
      surface || M3.surface,
      outline || M3.outline,
      0.38
    );
  }
  const surfaceToken = tokens.find((t) => t.role === 'surface');
  if (surfaceToken && surface && surface !== M3.surface.toUpperCase()) {
    map[M3.onSurface.toUpperCase()] = surfaceToken.onHex;
    map[M3.onSurfaceVariant.toUpperCase()] = mixHex(surfaceToken.onHex, surfaceToken.hex, 0.28);
  }
  return map;
}

function remapHex(hex: string, colorMap?: Record<string, string>): string {
  if (!colorMap) return hex;
  return colorMap[hex.toUpperCase()] || hex;
}

/**
 * Instantiate a pure JSON KitItemDefinition into real SceneNodes ready to insert into any Page.
 */
export function instantiateKitItem(
  item: KitItemDefinition,
  worldX: number,
  worldY: number,
  makeId: () => string,
  colorMap?: Record<string, string>
): { rootId: string; nodes: SceneNode[] } {
  const collected: SceneNode[] = [];

  const buildNode = (bp: KitNodeBlueprint, parentId: string | null, isRoot: boolean): string => {
    const id = makeId();
    const childIds: string[] = [];
    const fills: FillStyle[] = bp.fills
      ? (JSON.parse(JSON.stringify(bp.fills)) as FillStyle[]).map((f) => ({
          ...f,
          color: remapHex(f.color, colorMap),
          gradientStops: f.gradientStops?.map((gs) => ({
            ...gs,
            color: remapHex(gs.color, colorMap),
          })),
        }))
      : [];
    const strokes: StrokeStyle[] = bp.strokes
      ? (JSON.parse(JSON.stringify(bp.strokes)) as StrokeStyle[]).map((s) => ({
          ...s,
          color: remapHex(s.color, colorMap),
        }))
      : [];

    const node: SceneNode = {
      id,
      type: bp.type,
      name: bp.name,
      parentId,
      children: childIds,
      x: isRoot ? Math.round(worldX - item.width / 2) : bp.x,
      y: isRoot ? Math.round(worldY - item.height / 2) : bp.y,
      width: bp.width,
      height: bp.height,
      rotation: bp.rotation ?? 0,
      opacity: bp.opacity ?? 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills,
      strokes,
      shadows: bp.shadow ? [{ ...bp.shadow }] : undefined,
      cornerRadius: bp.cornerRadius ?? 0,
      clipContent: bp.clipContent,
      sides: bp.sides,
      innerRadius: bp.innerRadius,
      points: bp.points ? JSON.parse(JSON.stringify(bp.points)) : undefined,
      closed: bp.closed,
      text: bp.text,
      fontFamily: bp.fontFamily,
      fontSize: bp.fontSize,
      fontWeight: bp.fontWeight,
      lineHeight: bp.lineHeight,
      letterSpacing: bp.letterSpacing,
      textAlign: bp.textAlign,
      textVerticalAlign: bp.textVerticalAlign,
      autoLayout: bp.autoLayout ? { ...bp.autoLayout } : undefined,
    };
    collected.push(node);
    if (bp.children && bp.children.length > 0) {
      for (const childBp of bp.children) {
        childIds.push(buildNode(childBp, id, false));
      }
    }
    return id;
  };

  const rootId = buildNode(item.root, null, true);
  return { rootId, nodes: collected };
}

export function exportKitAsJson(kit: KitDefinition): void {
  const blob = new Blob([JSON.stringify(kit, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${kit.id}.kit.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
