import type {
  AutoLayoutConfig,
  DropShadowEffect,
  FillStyle,
  LayoutConstraints,
  LayoutSizing,
  NodeType,
  PathPoint,
  SceneNode,
  StrokeStyle,
  TextAlign,
  TextVerticalAlign,
} from '../types.ts';

export const ALL_KITS_ID = '__all_kits__';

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
  cornerRadii?: [number, number, number, number];
  clipContent?: boolean;
  backdropBlur?: number;
  fills?: FillStyle[];
  strokes?: StrokeStyle[];
  shadow?: DropShadowEffect;
  shadows?: DropShadowEffect[];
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
  constraints?: LayoutConstraints;
  layoutSizingHorizontal?: LayoutSizing;
  layoutSizingVertical?: LayoutSizing;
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

export const CUSTOM_KITS_STORAGE_KEY = 'vecta_custom_kits_v1';
export const CUSTOM_KIT_TOKENS_STORAGE_KEY = 'vecta_kit_tokens_v1';

/* -------------------------------------------------------------------------- */
/* Sage Botanical Material 3 Palette Tokens (matching reference sheet)        */
/* -------------------------------------------------------------------------- */
export const M3 = {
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

export const solid = (color: string, opacity = 1): FillStyle[] => [
  { type: 'solid', color, opacity, visible: true },
];

export const stroke = (
  color: string,
  width = 1,
  align: StrokeStyle['align'] = 'inside',
  dash: number[] = []
): StrokeStyle[] => [
  { color, width, opacity: 1, visible: true, align, dash, cap: 'round', join: 'round' },
];

export const shadowSm: DropShadowEffect = {
  visible: true,
  x: 0,
  y: 2,
  blur: 6,
  spread: 0,
  color: '#191C18',
  opacity: 0.12,
};

export const shadowMd: DropShadowEffect = {
  visible: true,
  x: 0,
  y: 5,
  blur: 14,
  spread: 0,
  color: '#191C18',
  opacity: 0.15,
};

export const txt = (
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
    ls?: number;
    family?: string;
  } = {}
): KitNodeBlueprint => ({
  type: 'text',
  name,
  x,
  y,
  width,
  height,
  text,
  fontFamily: opts.family ?? 'IBM Plex Sans',
  fontSize: opts.size ?? 13,
  fontWeight: opts.weight ?? 500,
  lineHeight: opts.lh ?? 1.35,
  ...(opts.ls !== undefined ? { letterSpacing: opts.ls } : {}),
  textAlign: opts.align ?? 'left',
  textVerticalAlign: opts.vAlign ?? 'middle',
  fills: solid(opts.color ?? M3.onSurface),
});

export const rectNode = (
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: {
    fill?: string;
    fillOpacity?: number;
    strokeColor?: string;
    strokeWidth?: number;
    strokeAlign?: StrokeStyle['align'];
    dash?: number[];
    r?: number;
    cornerRadii?: [number, number, number, number];
    opacity?: number;
    shadow?: DropShadowEffect;
    shadows?: DropShadowEffect[];
    backdropBlur?: number;
    clipContent?: boolean;
  } = {}
): KitNodeBlueprint => ({
  type: 'rect',
  name,
  x,
  y,
  width,
  height,
  cornerRadius: opts.r ?? 0,
  ...(opts.cornerRadii ? { cornerRadii: opts.cornerRadii } : {}),
  ...(opts.clipContent !== undefined ? { clipContent: opts.clipContent } : {}),
  ...(opts.backdropBlur !== undefined ? { backdropBlur: opts.backdropBlur } : {}),
  ...(opts.shadow ? { shadow: opts.shadow } : {}),
  ...(opts.shadows ? { shadows: opts.shadows } : {}),
  opacity: opts.opacity ?? 1,
  fills: opts.fill ? solid(opts.fill, opts.fillOpacity ?? 1) : [],
  strokes: opts.strokeColor
    ? stroke(opts.strokeColor, opts.strokeWidth ?? 1, opts.strokeAlign ?? 'inside', opts.dash ?? [])
    : [],
});

export const circleNode = (
  name: string,
  x: number,
  y: number,
  size: number,
  opts: {
    fill?: string;
    strokeColor?: string;
    strokeWidth?: number;
    opacity?: number;
    shadow?: DropShadowEffect;
    shadows?: DropShadowEffect[];
  } = {}
): KitNodeBlueprint => ({
  type: 'ellipse',
  name,
  x,
  y,
  width: size,
  height: size,
  opacity: opts.opacity ?? 1,
  ...(opts.shadow ? { shadow: opts.shadow } : {}),
  ...(opts.shadows ? { shadows: opts.shadows } : {}),
  fills: opts.fill ? solid(opts.fill) : [],
  strokes: opts.strokeColor ? stroke(opts.strokeColor, opts.strokeWidth ?? 1) : [],
});

export const pathNode = (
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
 * Generates PathPoints for an open rounded rectangle with a top-edge gap
 * (`gapStart` to `gapEnd`) for a transparent-background Outlined Text Field label.
 */
export const notchedBoxPoints = (
  w: number,
  h: number,
  r: number,
  gapStart: number,
  gapEnd: number
): PathPoint[] => {
  const k = Number((0.55228475 * r).toFixed(2));
  return [
    { x: gapEnd, y: 0 },
    { x: w - r, y: 0, outX: k, outY: 0 },
    { x: w, y: r, inX: 0, inY: -k },
    { x: w, y: h - r, outX: 0, outY: k },
    { x: w - r, y: h, inX: k, inY: 0 },
    { x: r, y: h, outX: -k, outY: 0 },
    { x: 0, y: h - r, inX: 0, inY: k },
    { x: 0, y: r, outX: 0, outY: -k },
    { x: r, y: 0, inX: -k, inY: 0 },
    { x: gapStart, y: 0 },
  ];
};

/**
 * Material 3 Design System Kit — rebuilt to match the botanical sage Material 3
 * component sheet across Buttons, Chips, Cards, Lists, Text Fields, Selection Controls,
 * Navigation, Overlays, Progress/Badges, and Foundations.
 */
