import type {
  AutoLayoutConfig,
  BlendMode,
  DropShadowEffect,
  FillStyle,
  NodeEffect,
  NodeType,
  Page,
  PathPoint,
  ProjectDocument,
  SceneNode,
  StrokeStyle,
} from './types.ts';
import { parseSvgPathToPoints } from './svgPathParser.ts';
import {
  COLOR_PALETTE_PRESETS,
  type KitColorToken,
  type KitDefinition,
  type KitItemDefinition,
  type KitNodeBlueprint,
} from './kits/index.ts';

/* -------------------------------------------------------------------------- */
/* Schema Specifications for External AIs & Gemini System Prompting           */
/* -------------------------------------------------------------------------- */

export const PROJECT_SCHEMA_TS = `interface ProjectDocument {
  version: 1;
  name: string;
  activePageId: string;   // Must match one of pages[i].id
  updatedAt: number;      // Unix ms timestamp
  pages: Page[];          // At least 1 page
}

interface Page {
  id: string;
  name: string;
  background: string;     // Canvas hex background, e.g. "#E8E9EC" or "#101216"
  rootIds: string[];      // Top-level node IDs in paint order (index 0 = bottom, last = top)
  nodes: Record<string, SceneNode>; // Flat dictionary keyed by node.id
  camera: { x: number; y: number; zoom: number };
}

interface SceneNode {
  id: string;             // Unique ID matching key in page.nodes
  type: "frame" | "group" | "rect" | "ellipse" | "line" | "polygon" | "star" | "path" | "text" | "component" | "instance";
  name: string;
  parentId: string | null; // null if listed in page.rootIds; otherwise parent SceneNode.id
  children: string[];     // Ordered child IDs (index 0 = bottom, last = top)
  x: number;              // Relative to parent (or canvas world X if parentId is null)
  y: number;              // Relative to parent (or canvas world Y if parentId is null)
  width: number;          // >= 1 (0 allowed for horizontal/vertical lines)
  height: number;         // >= 1
  rotation: number;       // Degrees clockwise (default 0)
  opacity: number;        // 0..1 (default 1)
  visible: boolean;       // default true
  locked: boolean;        // default false
  blendMode: "source-over" | "multiply" | "screen" | "overlay" | "darken" | "lighten";
  fills: FillStyle[];
  strokes: StrokeStyle[];
  shadows?: DropShadowEffect[];
  cornerRadius: number;   // px (default 0)
  clipContent?: boolean;  // Clips children inside frame/component bounds
  isMask?: boolean;

  // Shape-specific:
  sides?: number;         // polygon/star point count (e.g. 3, 5, 6)
  innerRadius?: number;   // star inner radius ratio (0.1..0.95)

  // Path-specific (type === "path"):
  points?: PathPoint[];   // Coordinates local to (0,0)..(width,height) of the path node
  closed?: boolean;

  // Text-specific (type === "text"):
  text?: string;
  fontFamily?: "IBM Plex Sans" | "JetBrains Mono" | "Georgia" | "system-ui";
  fontSize?: number;      // px (e.g. 12..64)
  fontWeight?: number;    // 400 | 500 | 600 | 700
  lineHeight?: number;    // Multiplier (e.g. 1.2..1.5)
  letterSpacing?: number; // px
  textAlign?: "left" | "center" | "right";
  textVerticalAlign?: "top" | "middle" | "bottom";

  // Frame / Auto Layout:
  autoLayout?: AutoLayoutConfig;
}`;

export const KIT_SCHEMA_TS = `interface KitDefinition {
  version: 1;
  id: string;             // Unique slug e.g. "fintech-ui-kit"
  name: string;
  description: string;
  tokens: KitColorToken[]; // 7 recommended semantic palette tokens
  items: KitItemDefinition[];
}

interface KitColorToken {
  name: string;           // e.g. "Primary", "Secondary", "Surface", "Outline"
  role: string;           // Slug e.g. "primary", "surface", "outline"
  hex: string;            // "#RRGGBB"
  onHex: string;          // Contrasting foreground "#RRGGBB"
}

interface KitItemDefinition {
  id: string;             // Unique item slug
  name: string;           // Display name in Kits panel
  category: string;       // e.g. "Buttons", "Cards", "Navigation", "Inputs"
  width: number;          // Total root width in px
  height: number;         // Total root height in px
  root: KitNodeBlueprint; // Recursive component tree (x/y of root should be 0,0)
}

interface KitNodeBlueprint {
  type: "frame" | "group" | "rect" | "ellipse" | "line" | "polygon" | "star" | "path" | "text" | "component";
  name: string;
  x: number;              // 0 for item root; relative to parent for children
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
  shadows?: DropShadowEffect[];
  sides?: number;
  innerRadius?: number;
  points?: PathPoint[];
  closed?: boolean;
  text?: string;
  fontFamily?: "IBM Plex Sans" | "JetBrains Mono" | "Georgia" | "system-ui";
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: "left" | "center" | "right";
  textVerticalAlign?: "top" | "middle" | "bottom";
  autoLayout?: AutoLayoutConfig;
  children?: KitNodeBlueprint[]; // Recursive! Unlike Page.nodes, Kit items nest children directly.
}`;

export const STYLES_SCHEMA_TS = `interface FillStyle {
  type: "solid" | "linear";
  color: string;          // "#RRGGBB"
  opacity: number;        // 0..1
  visible: boolean;
  gradientAngle?: number; // Degrees (0 = top->bottom, 135 = diagonal)
  gradientStops?: { offset: number; color: string }[]; // offset 0..1
}

interface StrokeStyle {
  color: string;          // "#RRGGBB"
  width: number;          // px (>= 1)
  opacity: number;        // 0..1
  visible: boolean;
  align: "inside" | "center" | "outside";
  dash: number[];         // [] for solid, [4, 4] for dashed
  cap: "butt" | "round" | "square";
  join: "miter" | "round" | "bevel";
}

interface DropShadowEffect {
  visible: boolean;
  x: number;              // Horizontal offset px
  y: number;              // Vertical offset px
  blur: number;           // Blur radius px
  spread: number;         // Spread px (0 recommended)
  color: string;          // "#RRGGBB"
  opacity: number;        // 0..1
}

interface PathPoint {
  x: number;              // Local px within node (0..width)
  y: number;              // Local px within node (0..height)
  inX?: number;           // Cubic bezier incoming control handle offset relative to point
  inY?: number;
  outX?: number;          // Cubic bezier outgoing control handle offset relative to point
  outY?: number;
  cornerType?: "sharp" | "mirror" | "asymmetric";
}

interface AutoLayoutConfig {
  mode: "none" | "horizontal" | "vertical";
  gap: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  primaryAlign: "start" | "center" | "end" | "space-between";
  counterAlign: "start" | "center" | "end";
}`;

export const EXAMPLE_PROJECT_JSON = JSON.stringify(
  {
    version: 1,
    name: 'Minimal Landing Screen',
    activePageId: 'page_home',
    updatedAt: 1735689600000,
    pages: [
      {
        id: 'page_home',
        name: 'Home',
        background: '#E8E9EC',
        camera: { x: 100, y: 80, zoom: 1 },
        rootIds: ['frame_hero'],
        nodes: {
          frame_hero: {
            id: 'frame_hero',
            type: 'frame',
            name: 'Hero Card',
            parentId: null,
            children: ['bg_badge', 'title_main', 'cta_btn', 'cta_label'],
            x: 80,
            y: 60,
            width: 390,
            height: 280,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
            strokes: [
              {
                color: '#D5D9E2',
                width: 1,
                opacity: 1,
                visible: true,
                align: 'inside',
                dash: [],
                cap: 'round',
                join: 'round',
              },
            ],
            shadows: [
              { visible: true, x: 0, y: 10, blur: 24, spread: 0, color: '#0F172A', opacity: 0.08 },
            ],
            cornerRadius: 20,
            clipContent: true,
          },
          bg_badge: {
            id: 'bg_badge',
            type: 'rect',
            name: 'Accent Banner',
            parentId: 'frame_hero',
            children: [],
            x: 24,
            y: 24,
            width: 342,
            height: 92,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            fills: [
              {
                type: 'linear',
                color: '#0B63F6',
                opacity: 1,
                visible: true,
                gradientAngle: 135,
                gradientStops: [
                  { offset: 0, color: '#0B63F6' },
                  { offset: 1, color: '#4F8CFF' },
                ],
              },
            ],
            strokes: [],
            cornerRadius: 12,
          },
          title_main: {
            id: 'title_main',
            type: 'text',
            name: 'Headline',
            parentId: 'frame_hero',
            children: [],
            x: 24,
            y: 136,
            width: 342,
            height: 44,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            fills: [{ type: 'solid', color: '#141518', opacity: 1, visible: true }],
            strokes: [],
            cornerRadius: 0,
            text: 'Design Systems Made Fast',
            fontFamily: 'IBM Plex Sans',
            fontSize: 22,
            fontWeight: 600,
            lineHeight: 1.25,
            textAlign: 'left',
            textVerticalAlign: 'top',
          },
          cta_btn: {
            id: 'cta_btn',
            type: 'rect',
            name: 'CTA Background',
            parentId: 'frame_hero',
            children: [],
            x: 24,
            y: 208,
            width: 148,
            height: 40,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            fills: [{ type: 'solid', color: '#0B63F6', opacity: 1, visible: true }],
            strokes: [],
            cornerRadius: 20,
          },
          cta_label: {
            id: 'cta_label',
            type: 'text',
            name: 'CTA Label',
            parentId: 'frame_hero',
            children: [],
            x: 24,
            y: 208,
            width: 148,
            height: 40,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
            strokes: [],
            cornerRadius: 0,
            text: 'Get Started',
            fontFamily: 'IBM Plex Sans',
            fontSize: 13,
            fontWeight: 600,
            lineHeight: 1.2,
            textAlign: 'center',
            textVerticalAlign: 'middle',
          },
        },
      },
    ],
  },
  null,
  2
);

export const EXAMPLE_KIT_JSON = JSON.stringify(
  {
    version: 1,
    id: 'minimal-ui-kit',
    name: 'Minimal UI Kit',
    description: 'Starter buttons and metric card kit.',
    tokens: [
      { name: 'Primary', role: 'primary', hex: '#0B63F6', onHex: '#FFFFFF' },
      { name: 'Secondary', role: 'secondary', hex: '#526074', onHex: '#FFFFFF' },
      { name: 'Tertiary', role: 'tertiary', hex: '#6D5299', onHex: '#FFFFFF' },
      { name: 'Surface', role: 'surface', hex: '#F7F8FA', onHex: '#141518' },
      { name: 'Container', role: 'container', hex: '#ECEFF5', onHex: '#141518' },
      { name: 'Outline', role: 'outline', hex: '#D0D5DF', onHex: '#141518' },
      { name: 'Error', role: 'error', hex: '#DC2626', onHex: '#FFFFFF' },
    ],
    items: [
      {
        id: 'kit-pill-button',
        name: 'Primary Pill Button',
        category: 'Buttons',
        width: 136,
        height: 40,
        root: {
          type: 'frame',
          name: 'Primary Pill Button',
          x: 0,
          y: 0,
          width: 136,
          height: 40,
          cornerRadius: 20,
          clipContent: true,
          fills: [{ type: 'solid', color: '#0B63F6', opacity: 1, visible: true }],
          strokes: [],
          children: [
            {
              type: 'text',
              name: 'Label',
              x: 0,
              y: 0,
              width: 136,
              height: 40,
              fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
              text: 'Continue',
              fontFamily: 'IBM Plex Sans',
              fontSize: 13,
              fontWeight: 600,
              lineHeight: 1.2,
              textAlign: 'center',
              textVerticalAlign: 'middle',
            },
          ],
        },
      },
    ],
  },
  null,
  2
);

export const EXTERNAL_AI_SYSTEM_PROMPT = `You are generating a valid JSON file for a 2D vector & UI design studio called VectorFlow.
Return ONLY valid JSON with no markdown code fences or prose explanation.

CHOOSE ONE FORMAT AS REQUESTED:
1) Project File (.json -> ProjectDocument):
- "pages[i].nodes" MUST be a FLAT dictionary keyed by "node.id".
- Every child ID in "node.children" or "page.rootIds" MUST exist in "page.nodes".
- Child coordinates (x, y) are LOCAL to their parent's top-left corner.
- Layer Z-order: index 0 in rootIds/children is rendered at the BOTTOM; last index is on TOP.
- Button labels or centered text inside containers should match the button's width/height with "textAlign": "center" and "textVerticalAlign": "middle".
- Text color comes from "fills[0].color".

2) Component Kit File (.kit.json -> KitDefinition):
- Each "items[i].root" is a RECURSIVE tree of KitNodeBlueprint using nested "children": [...].
- Set root x=0, y=0 and provide matching width/height on KitItemDefinition.

TYPESCRIPT SCHEMA:
${PROJECT_SCHEMA_TS}

${KIT_SCHEMA_TS}

${STYLES_SCHEMA_TS}`;

/* -------------------------------------------------------------------------- */
/* Gemini Server Prompt Builders                                              */
/* -------------------------------------------------------------------------- */

export function buildGeminiSystemInstruction(
  mode: 'page' | 'project' | 'kit',
  tokens?: KitColorToken[]
): string {
  const paletteBlock =
    tokens && tokens.length > 0
      ? `\nACTIVE COLOR PALETTE TOKENS (prefer these hex colors harmoniously):\n${tokens
          .map((t) => `- ${t.name} (${t.role}): hex=${t.hex}, onHex=${t.onHex}`)
          .join('\n')}\n`
      : '';

  if (mode === 'kit') {
    return `You are a senior UI & vector systems designer generating a Component Kit JSON ("KitDefinition") for VectorFlow.
Output ONLY a single JSON object matching KitDefinition. Never output markdown or prose.
${paletteBlock}
SCHEMA:
${KIT_SCHEMA_TS}

${STYLES_SCHEMA_TS}

DESIGN RULES:
- Generate 4 to 8 cohesive, well-proportioned UI or vector components in "items".
- Include 7 color tokens in "tokens" matching the palette.
- Every item's "root" MUST be a recursive KitNodeBlueprint tree with x=0, y=0, and explicit width/height matching item.width/item.height.
- Every child node MUST use coordinates relative to its immediate parent, with crisp spacing, rounded corners, subtle 1px strokes or soft shadows, and readable typography ("IBM Plex Sans" or "JetBrains Mono").
- Center button/badge text cleanly by matching parent width/height and setting "textAlign": "center", "textVerticalAlign": "middle".`;
  }

  if (mode === 'project') {
    return `You are a senior product & vector designer generating a complete Project JSON ("ProjectDocument") for VectorFlow.
Output ONLY a single JSON object matching ProjectDocument. Never output markdown or prose.
${paletteBlock}
SCHEMA:
${PROJECT_SCHEMA_TS}

${STYLES_SCHEMA_TS}

STRICT STRUCTURAL RULES:
- "version": 1, "activePageId" MUST match pages[0].id.
- Every Page MUST have "nodes" as a FLAT Record<string, SceneNode> keyed by each node's "id".
- Every ID in "page.rootIds" and every node's "children" array MUST exist in "page.nodes" with matching "parentId".
- Child coordinates (x, y) are ALWAYS local to their parent frame/group's top-left corner.
- Craft 1 to 2 rich, realistic artboard frames (e.g. 412x880 mobile or 1280x800 desktop) containing thoughtful nested cards, headers, vector accents, charts/badges, buttons, and well-spaced typography ("IBM Plex Sans" / "JetBrains Mono").
- Ensure zero overlapping text bugs: give text boxes generous width/height and explicit "fills" for text color.`;
  }

  // mode === 'page'
  return `You are a senior product & vector designer generating a single Page JSON ("Page") for VectorFlow.
Output ONLY a single JSON object matching the Page interface. Never output markdown or prose.
${paletteBlock}
SCHEMA:
${PROJECT_SCHEMA_TS}

${STYLES_SCHEMA_TS}

STRICT STRUCTURAL RULES:
- Return a single Page object: { id, name, background, rootIds, nodes, camera: { x: 80, y: 60, zoom: 1 } }.
- "nodes" MUST be a FLAT Record<string, SceneNode> keyed by each node's "id".
- Every ID in "rootIds" and every node's "children" array MUST exist in "nodes" with matching "parentId".
- Child coordinates (x, y) are ALWAYS local to their parent frame/group's top-left corner.
- Place 1 or 2 well-composed artboard frames (e.g. mobile 412x860 or desktop 1200x760) starting around x: 80, y: 60 with rich nested layers (cards, icons/shapes, pills, navigation bars, vector illustrations, clear typographic hierarchy).
- Give text nodes explicit "fills" (e.g. #141518 or #FFFFFF), generous width/height, and use "textAlign": "center", "textVerticalAlign": "middle" for button/chip labels.`;
}

/* -------------------------------------------------------------------------- */
/* Runtime Sanitization & Normalization (for AI + External JSON Import)       */
/* -------------------------------------------------------------------------- */

const VALID_NODE_TYPES = new Set<NodeType>([
  'frame',
  'group',
  'rect',
  'ellipse',
  'line',
  'polygon',
  'star',
  'path',
  'text',
  'image',
  'raster',
  'component',
  'instance',
]);

const VALID_BLEND_MODES = new Set<BlendMode>([
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
]);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function asNum(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asStr(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() ? v : fallback;
}

function parseColorWithAlpha(v: unknown, fallback?: string): { color: string; opacity?: number } {
  if (v === undefined || v === null || v === '') {
    if (fallback !== undefined) return { color: fallback };
    throw new Error('Color value is required.');
  }
  if (typeof v !== 'string') {
    throw new Error(`Invalid color value: expected string, got ${typeof v}`);
  }
  const trimmed = v.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return { color: trimmed.toUpperCase() };
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    const rgb = trimmed.slice(0, 7).toUpperCase();
    const alpha = parseInt(trimmed.slice(7, 9), 16) / 255;
    return { color: rgb, opacity: Number(alpha.toFixed(4)) };
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return { color: `#${r}${r}${g}${g}${b}${b}`.toUpperCase() };
  }
  if (/^#[0-9a-fA-F]{4}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    const a = parseInt(trimmed[4] + trimmed[4], 16) / 255;
    return { color: `#${r}${r}${g}${g}${b}${b}`.toUpperCase(), opacity: Number(a.toFixed(4)) };
  }
  const rgbaMatch = trimmed.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgbaMatch) {
    const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
    const hex = `#${toHex(Number(rgbaMatch[1]))}${toHex(Number(rgbaMatch[2]))}${toHex(Number(rgbaMatch[3]))}`;
    const alpha = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : undefined;
    return { color: hex, opacity: alpha };
  }
  throw new Error(`Invalid color format "${trimmed}". Expected #RGB, #RGBA, #RRGGBB, #RRGGBBAA, or rgb()/rgba().`);
}

function normalizeHex(v: unknown, fallback = '#141518'): string {
  return parseColorWithAlpha(v, fallback).color;
}

const KNOWN_NODE_KEYS = new Set([
  'id', 'type', 'name', 'parentId', 'children', 'x', 'y', 'width', 'height',
  'rotation', 'opacity', 'visible', 'locked', 'blendMode', 'fills', 'strokes',
  'shadow', 'shadows', 'effects', 'blur', 'backdropBlur', 'cornerRadius',
  'cornerRadii', 'cornerSmoothing', 'clipContent', 'isMask', 'maskId',
  'sides', 'innerRadius', 'points', 'closed', 'svgPath', 'pathData', 'd',
  'text', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
  'textAlign', 'textVerticalAlign', 'textStyleId', 'imageSrc', 'naturalWidth',
  'naturalHeight', 'adjustments', 'autoLayout', 'layoutSizingHorizontal',
  'layoutSizingVertical', 'constraints', 'themeMode', 'interactions',
  'componentId', 'overrides',
]);

export function assertNoUnknownNodeKeys(raw: Record<string, unknown>, context = 'node'): void {
  const unknown = Object.keys(raw).filter((k) => !KNOWN_NODE_KEYS.has(k));
  if (unknown.length > 0) {
    throw new Error(`Unsupported/unknown field(s) on ${context}: ${unknown.join(', ')}`);
  }
}

export function normalizeFills(raw: unknown, type: NodeType): FillStyle[] {
  if (!Array.isArray(raw)) {
    if (type === 'line' || type === 'group' || type === 'raster') return [];
    return [
      {
        type: 'solid',
        color: type === 'frame' || type === 'component' ? '#FFFFFF' : type === 'text' ? '#141518' : '#D5DAE4',
        opacity: 1,
        visible: true,
      },
    ];
  }
  return raw
    .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
    .map((f) => {
      const rawFillType = f.type ?? 'solid';
      if (
        rawFillType !== 'solid' &&
        rawFillType !== 'linear' &&
        rawFillType !== 'radial' &&
        rawFillType !== 'conic' &&
        rawFillType !== 'image'
      ) {
        throw new Error(`Unsupported fill type "${String(rawFillType)}".`);
      }
      const parsedMain = parseColorWithAlpha(f.color, rawFillType === 'image' ? '#FFFFFF' : undefined);
      return {
        type: rawFillType,
        color: parsedMain.color,
        opacity: Math.max(0, Math.min(1, asNum(f.opacity, parsedMain.opacity ?? 1))),
        visible: f.visible !== false,
        gradientAngle: f.gradientAngle !== undefined ? asNum(f.gradientAngle, 135) : undefined,
        gradientStops: Array.isArray(f.gradientStops)
          ? f.gradientStops
              .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
              .map((s) => {
                const parsedStop = parseColorWithAlpha(s.color);
                return {
                  offset: Math.max(0, Math.min(1, asNum(s.offset, 0))),
                  color: parsedStop.color,
                  opacity:
                    typeof s.opacity === 'number'
                      ? Math.max(0, Math.min(1, s.opacity))
                      : parsedStop.opacity,
                };
              })
          : undefined,
        imageSrc: typeof f.imageSrc === 'string' ? f.imageSrc : undefined,
      };
    });
}

export function normalizeStrokes(raw: unknown): StrokeStyle[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s) => {
      const parsed = parseColorWithAlpha(s.color, '#141518');
      return {
        color: parsed.color,
        width: Math.max(0.5, asNum(s.width, 1)),
        opacity: Math.max(0, Math.min(1, asNum(s.opacity, parsed.opacity ?? 1))),
        visible: s.visible !== false,
        align: s.align === 'outside' || s.align === 'center' ? s.align : 'inside',
        dash: Array.isArray(s.dash) ? s.dash.filter((d): d is number => typeof d === 'number') : [],
        cap: s.cap === 'butt' || s.cap === 'square' ? s.cap : 'round',
        join: s.join === 'miter' || s.join === 'bevel' ? s.join : 'round',
      };
    });
}

function normalizeShadow(raw: unknown): DropShadowEffect | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Record<string, unknown>;
  const parsed = parseColorWithAlpha(s.color, '#000000');
  return {
    visible: s.visible !== false,
    x: asNum(s.x, 0),
    y: asNum(s.y, 4),
    blur: Math.max(0, asNum(s.blur, 12)),
    spread: asNum(s.spread, 0),
    color: parsed.color,
    opacity: Math.max(0, Math.min(1, asNum(s.opacity, parsed.opacity ?? 0.12))),
  };
}

export function normalizeShadows(raw: unknown, legacyShadow?: unknown): DropShadowEffect[] | undefined {
  if (Array.isArray(raw)) {
    const arr = raw.map(normalizeShadow).filter((s): s is DropShadowEffect => Boolean(s));
    return arr.length > 0 ? arr : undefined;
  }
  const single = normalizeShadow(legacyShadow);
  return single ? [single] : undefined;
}

export function normalizePoints(raw: unknown): PathPoint[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const pts: PathPoint[] = raw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p) => {
      const cornerType: PathPoint['cornerType'] =
        p.cornerType === 'mirror' || p.cornerType === 'asymmetric' || p.cornerType === 'sharp'
          ? p.cornerType
          : undefined;
      return {
        x: asNum(p.x, 0),
        y: asNum(p.y, 0),
        inX: typeof p.inX === 'number' ? p.inX : undefined,
        inY: typeof p.inY === 'number' ? p.inY : undefined,
        outX: typeof p.outX === 'number' ? p.outX : undefined,
        outY: typeof p.outY === 'number' ? p.outY : undefined,
        cornerType,
      };
    });
  return pts.length > 0 ? pts : undefined;
}

function normalizeAutoLayout(raw: unknown): AutoLayoutConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const a = raw as Record<string, unknown>;
  return {
    mode: a.mode === 'horizontal' || a.mode === 'vertical' ? a.mode : 'none',
    gap: Math.max(0, asNum(a.gap, 12)),
    paddingTop: Math.max(0, asNum(a.paddingTop, 16)),
    paddingRight: Math.max(0, asNum(a.paddingRight, 16)),
    paddingBottom: Math.max(0, asNum(a.paddingBottom, 16)),
    paddingLeft: Math.max(0, asNum(a.paddingLeft, 16)),
    primaryAlign:
      a.primaryAlign === 'center' || a.primaryAlign === 'end' || a.primaryAlign === 'space-between'
        ? a.primaryAlign
        : 'start',
    counterAlign: a.counterAlign === 'center' || a.counterAlign === 'end' ? a.counterAlign : 'start',
  };
}

function sanitizeSceneNode(
  raw: Record<string, unknown>,
  id: string,
  parentId: string | null,
  children: string[]
): SceneNode {
  const rawType = typeof raw.type === 'string' && VALID_NODE_TYPES.has(raw.type as NodeType)
    ? (raw.type as NodeType)
    : 'rect';
  const isLine = rawType === 'line';
  const blend =
    typeof raw.blendMode === 'string' && VALID_BLEND_MODES.has(raw.blendMode as BlendMode)
      ? (raw.blendMode as BlendMode)
      : 'source-over';
  const shadows = normalizeShadows(raw.shadows, raw.shadow);

  const svgPathInput =
    typeof raw.svgPath === 'string'
      ? raw.svgPath
      : typeof raw.pathData === 'string'
        ? raw.pathData
        : typeof raw.d === 'string'
          ? raw.d
          : undefined;
  const parsedSvgPath =
    rawType === 'path' && !Array.isArray(raw.points) && svgPathInput
      ? parseSvgPathToPoints(svgPathInput, true)
      : undefined;
  const rawCornerRadii =
    Array.isArray(raw.cornerRadii) && raw.cornerRadii.length === 4
      ? (raw.cornerRadii.map((v) => Math.max(0, asNum(v, 0))) as [number, number, number, number])
      : undefined;

  const rawEffects = Array.isArray(raw.effects)
    ? (raw.effects.filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object')) as unknown as NodeEffect[])
    : undefined;
  let blurVal = typeof raw.blur === 'number' ? Math.max(0, raw.blur) : undefined;
  let backdropBlurVal = typeof raw.backdropBlur === 'number' ? Math.max(0, raw.backdropBlur) : undefined;
  let mergedShadows = shadows;
  if (rawEffects) {
    for (const ef of rawEffects) {
      if (ef.visible === false) continue;
      if (ef.type === 'layer-blur') blurVal = Math.max(0, asNum(ef.radius ?? ef.blur, blurVal ?? 0));
      else if (ef.type === 'background-blur') backdropBlurVal = Math.max(0, asNum(ef.radius ?? ef.blur, backdropBlurVal ?? 0));
      else if (ef.type === 'drop-shadow') {
        const ds = normalizeShadow(ef);
        if (ds) mergedShadows = [...(mergedShadows ?? []), ds];
      }
    }
  }

  return {
    id,
    type: rawType,
    name: asStr(raw.name, rawType.charAt(0).toUpperCase() + rawType.slice(1)),
    parentId,
    children,
    x: asNum(raw.x, 0),
    y: asNum(raw.y, 0),
    width: Math.max(isLine ? 0 : 1, asNum(raw.width, parsedSvgPath?.width || 100)),
    height: Math.max(isLine ? 0 : 1, asNum(raw.height, isLine ? 0 : parsedSvgPath?.height || 100)),
    rotation: asNum(raw.rotation, 0),
    opacity: Math.max(0, Math.min(1, asNum(raw.opacity, 1))),
    visible: raw.visible !== false,
    locked: Boolean(raw.locked),
    blendMode: blend,
    fills: normalizeFills(raw.fills, rawType),
    strokes: normalizeStrokes(raw.strokes),
    shadow: mergedShadows?.[0],
    shadows: mergedShadows,
    effects: rawEffects,
    blur: blurVal,
    backdropBlur: backdropBlurVal,
    cornerRadius: Math.max(0, asNum(raw.cornerRadius, 0)),
    cornerRadii: rawCornerRadii,
    cornerSmoothing: typeof raw.cornerSmoothing === 'number' ? Math.max(0, Math.min(1, raw.cornerSmoothing)) : undefined,
    clipContent: typeof raw.clipContent === 'boolean' ? raw.clipContent : rawType === 'frame',
    isMask: Boolean(raw.isMask),
    sides: rawType === 'polygon' || rawType === 'star' ? Math.max(3, Math.round(asNum(raw.sides, rawType === 'star' ? 5 : 3))) : undefined,
    innerRadius: rawType === 'star' ? Math.max(0.1, Math.min(0.95, asNum(raw.innerRadius, 0.45))) : undefined,
    points: rawType === 'path' ? normalizePoints(raw.points) ?? parsedSvgPath?.points : undefined,
    closed:
      rawType === 'path'
        ? typeof raw.closed === 'boolean'
          ? raw.closed
          : parsedSvgPath
            ? parsedSvgPath.closed
            : true
        : undefined,
    imageSrc: typeof raw.imageSrc === 'string' ? raw.imageSrc : undefined,
    text: rawType === 'text' ? (typeof raw.text === 'string' ? raw.text : 'Text') : undefined,
    fontFamily: rawType === 'text' ? asStr(raw.fontFamily, 'IBM Plex Sans') : undefined,
    fontSize: rawType === 'text' ? Math.max(6, asNum(raw.fontSize, 14)) : undefined,
    fontWeight: rawType === 'text' ? Math.max(100, Math.min(900, asNum(raw.fontWeight, 400))) : undefined,
    lineHeight: rawType === 'text' ? Math.max(0.8, asNum(raw.lineHeight, 1.35)) : undefined,
    letterSpacing: rawType === 'text' && typeof raw.letterSpacing === 'number' ? raw.letterSpacing : undefined,
    textAlign:
      rawType === 'text'
        ? raw.textAlign === 'center' || raw.textAlign === 'right'
          ? raw.textAlign
          : 'left'
        : undefined,
    textVerticalAlign:
      rawType === 'text'
        ? raw.textVerticalAlign === 'middle' || raw.textVerticalAlign === 'bottom'
          ? raw.textVerticalAlign
          : 'top'
        : undefined,
    autoLayout: rawType === 'frame' || rawType === 'component' ? normalizeAutoLayout(raw.autoLayout) : undefined,
  };
}

export function normalizeGeneratedPage(rawInput: unknown, fallbackName = 'AI Page'): Page {
  const raw = rawInput && typeof rawInput === 'object' ? (rawInput as Record<string, unknown>) : {};
  const pageId = makeId('page');
  const nodes: Record<string, SceneNode> = {};
  const rootIds: string[] = [];

  // Supports both flat nodes dictionary and accidental nested children objects from LLMs
  const rawNodes =
    raw.nodes && typeof raw.nodes === 'object' && !Array.isArray(raw.nodes)
      ? (raw.nodes as Record<string, unknown>)
      : null;

  if (rawNodes && Object.keys(rawNodes).length > 0) {
    const idMap = new Map<string, string>();
    for (const key of Object.keys(rawNodes)) {
      idMap.set(key, makeId('ai'));
    }

    for (const [origId, val] of Object.entries(rawNodes)) {
      if (!val || typeof val !== 'object') continue;
      const obj = val as Record<string, unknown>;
      const newId = idMap.get(origId)!;
      const rawParent = typeof obj.parentId === 'string' ? idMap.get(obj.parentId) ?? null : null;
      const rawChildren = Array.isArray(obj.children)
        ? obj.children
            .filter((c): c is string => typeof c === 'string' && idMap.has(c))
            .map((c) => idMap.get(c)!)
        : [];
      nodes[newId] = sanitizeSceneNode(obj, newId, rawParent, rawChildren);
    }

    // Ensure every child points back to its parent
    for (const n of Object.values(nodes)) {
      n.children = n.children.filter((cid) => Boolean(nodes[cid]) && cid !== n.id);
      for (const cid of n.children) {
        nodes[cid].parentId = n.id;
      }
    }

    if (Array.isArray(raw.rootIds)) {
      for (const rid of raw.rootIds) {
        if (typeof rid === 'string') {
          const mapped = idMap.get(rid);
          if (mapped && nodes[mapped] && !rootIds.includes(mapped)) {
            nodes[mapped].parentId = null;
            rootIds.push(mapped);
          }
        }
      }
    }

    // Attach any orphan top-level nodes not yet listed in rootIds
    for (const n of Object.values(nodes)) {
      if (n.parentId === null && !rootIds.includes(n.id)) {
        rootIds.push(n.id);
      }
    }
  } else if (Array.isArray(raw.children) || Array.isArray(raw.layers)) {
    const list = (Array.isArray(raw.children) ? raw.children : raw.layers) as unknown[];
    const ingestNested = (item: unknown, parentId: string | null): string | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const newId = makeId('ai');
      const childIds: string[] = [];
      if (Array.isArray(obj.children)) {
        for (const ch of obj.children) {
          const cid = ingestNested(ch, newId);
          if (cid) childIds.push(cid);
        }
      }
      nodes[newId] = sanitizeSceneNode(obj, newId, parentId, childIds);
      return newId;
    };
    for (const item of list) {
      const rid = ingestNested(item, null);
      if (rid) rootIds.push(rid);
    }
  }

  const cam =
    raw.camera && typeof raw.camera === 'object'
      ? (raw.camera as Record<string, unknown>)
      : {};

  return {
    id: pageId,
    name: asStr(raw.name, fallbackName),
    background: normalizeHex(raw.background, '#E8E9EC'),
    rootIds,
    nodes,
    camera: {
      x: asNum(cam.x, 80),
      y: asNum(cam.y, 60),
      zoom: Math.max(0.1, Math.min(4, asNum(cam.zoom, 1))),
    },
  };
}

export function normalizeGeneratedProject(rawInput: unknown): ProjectDocument {
  const raw = rawInput && typeof rawInput === 'object' ? (rawInput as Record<string, unknown>) : {};
  const rawPages = Array.isArray(raw.pages) && raw.pages.length > 0 ? raw.pages : [raw];
  const pages = rawPages.map((pg, idx) => normalizeGeneratedPage(pg, `Page ${idx + 1}`));
  return {
    version: 1,
    name: asStr(raw.name, 'AI Generated Project'),
    activePageId: pages[0].id,
    pages,
    updatedAt: Date.now(),
  };
}

function normalizeBlueprint(rawInput: unknown, isRoot = false): KitNodeBlueprint {
  const raw = rawInput && typeof rawInput === 'object' ? (rawInput as Record<string, unknown>) : {};
  const rawType = typeof raw.type === 'string' && VALID_NODE_TYPES.has(raw.type as NodeType)
    ? (raw.type as NodeType)
    : isRoot
      ? 'frame'
      : 'rect';
  const children = Array.isArray(raw.children)
    ? raw.children.map((c) => normalizeBlueprint(c, false))
    : undefined;
  const shadows = normalizeShadows(raw.shadows, raw.shadow);

  return {
    type: rawType,
    name: asStr(raw.name, rawType.charAt(0).toUpperCase() + rawType.slice(1)),
    x: isRoot ? 0 : asNum(raw.x, 0),
    y: isRoot ? 0 : asNum(raw.y, 0),
    width: Math.max(rawType === 'line' ? 0 : 1, asNum(raw.width, 120)),
    height: Math.max(rawType === 'line' ? 0 : 1, asNum(raw.height, rawType === 'line' ? 0 : 40)),
    rotation: typeof raw.rotation === 'number' ? raw.rotation : undefined,
    opacity: typeof raw.opacity === 'number' ? Math.max(0, Math.min(1, raw.opacity)) : undefined,
    cornerRadius: typeof raw.cornerRadius === 'number' ? Math.max(0, raw.cornerRadius) : undefined,
    cornerRadii:
      Array.isArray(raw.cornerRadii) && raw.cornerRadii.length === 4
        ? (raw.cornerRadii.map((n) => Math.max(0, asNum(n, 0))) as [number, number, number, number])
        : undefined,
    clipContent: typeof raw.clipContent === 'boolean' ? raw.clipContent : undefined,
    backdropBlur: typeof raw.backdropBlur === 'number' ? Math.max(0, raw.backdropBlur) : undefined,
    fills: normalizeFills(raw.fills, rawType),
    strokes: normalizeStrokes(raw.strokes),
    shadow: shadows?.[0],
    shadows,
    sides: rawType === 'polygon' || rawType === 'star' ? Math.max(3, Math.round(asNum(raw.sides, 5))) : undefined,
    innerRadius: rawType === 'star' ? Math.max(0.1, Math.min(0.95, asNum(raw.innerRadius, 0.45))) : undefined,
    points: rawType === 'path' ? normalizePoints(raw.points) : undefined,
    closed: rawType === 'path' ? raw.closed !== false : undefined,
    text: rawType === 'text' ? (typeof raw.text === 'string' ? raw.text : 'Label') : undefined,
    fontFamily: rawType === 'text' ? asStr(raw.fontFamily, 'IBM Plex Sans') : undefined,
    fontSize: rawType === 'text' ? Math.max(6, asNum(raw.fontSize, 14)) : undefined,
    fontWeight: rawType === 'text' ? Math.max(100, Math.min(900, asNum(raw.fontWeight, 500))) : undefined,
    lineHeight: rawType === 'text' ? Math.max(0.8, asNum(raw.lineHeight, 1.3)) : undefined,
    letterSpacing: rawType === 'text' && typeof raw.letterSpacing === 'number' ? raw.letterSpacing : undefined,
    textAlign:
      rawType === 'text'
        ? raw.textAlign === 'center' || raw.textAlign === 'right'
          ? raw.textAlign
          : 'left'
        : undefined,
    textVerticalAlign:
      rawType === 'text'
        ? raw.textVerticalAlign === 'middle' || raw.textVerticalAlign === 'bottom'
          ? raw.textVerticalAlign
          : 'top'
        : undefined,
    autoLayout: rawType === 'frame' || rawType === 'component' ? normalizeAutoLayout(raw.autoLayout) : undefined,
    children: children && children.length > 0 ? children : undefined,
  };
}

export function normalizeGeneratedKit(rawInput: unknown): KitDefinition {
  const raw = rawInput && typeof rawInput === 'object' ? (rawInput as Record<string, unknown>) : {};
  const rawTokens = Array.isArray(raw.tokens) ? raw.tokens : [];
  const tokens: KitColorToken[] =
    rawTokens.length >= 3
      ? rawTokens
          .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
          .slice(0, 14)
          .map((t, idx) => ({
            name: asStr(t.name, `Token ${idx + 1}`),
            role: asStr(t.role, `token_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, ''),
            hex: normalizeHex(t.hex, '#4A6345'),
            onHex: normalizeHex(t.onHex, '#FFFFFF'),
          }))
      : COLOR_PALETTE_PRESETS[0].tokens.map((t) => ({ ...t }));

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: KitItemDefinition[] = rawItems
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((it, idx) => {
      const root = normalizeBlueprint(it.root || it, true);
      const w = Math.max(8, asNum(it.width, root.width));
      const h = Math.max(8, asNum(it.height, root.height));
      root.width = w;
      root.height = h;
      return {
        id: asStr(it.id, `kit_item_${idx + 1}`),
        name: asStr(it.name, root.name || `Component ${idx + 1}`),
        category: asStr(it.category, 'Components'),
        width: w,
        height: h,
        root,
      };
    });

  return {
    version: 1,
    id: `${asStr(raw.id, 'ai-kit')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')}-${Date.now().toString(36).slice(-4)}`,
    name: asStr(raw.name, 'AI Component Kit'),
    description: asStr(raw.description, 'Generated component kit'),
    tokens,
    items,
  };
}

/* -------------------------------------------------------------------------- */
/* Element Modification Prompt Builder & Subtree Normalizer                   */
/* -------------------------------------------------------------------------- */

export function buildGeminiModifyInstruction(tokens?: KitColorToken[]): string {
  const paletteBlock =
    tokens && tokens.length > 0
      ? `\nACTIVE COLOR PALETTE TOKENS (prefer these hex colors harmoniously when restyling):\n${tokens
          .map((t) => `- ${t.name} (${t.role}): hex=${t.hex}, onHex=${t.onHex}`)
          .join('\n')}\n`
      : '';

  return `You are a senior vector & UI designer modifying specific selected VectorFlow canvas element(s) in place.
Output ONLY a single JSON object with shape: { "rootIds": string[], "nodes": Record<string, SceneNode> }.
Never output markdown or prose.
${paletteBlock}
SCHEMA FOR SceneNode & STYLES:
${PROJECT_SCHEMA_TS}

${STYLES_SCHEMA_TS}

MODIFICATION RULES:
- You will receive the selected target root node IDs and their complete current SceneNode subtree JSON (plus optional parent container bounds).
- Keep the modified top-level node(s) anchored near the original target x/y/width/height unless the user explicitly asks to resize, convert, or reposition them.
- Preserve existing target root "id"s in "rootIds" unless converting a single shape into a richer frame/group (you may change a node's "type" e.g. "rect" -> "frame" and add nested child SceneNodes inside "nodes" & "children"!).
- Every ID referenced in "rootIds" and each node's "children" array MUST exist in "nodes" with matching "parentId".
- Child coordinates (x, y) MUST be local to their immediate parent's top-left corner.
- Preserve any untouched properties accurately, and ensure every text node has valid "fills" color and generous width/height (for centered pill/button labels set width/height equal to container and use "textAlign": "center", "textVerticalAlign": "middle").`;
}

export function normalizeModifiedNodes(
  rawInput: unknown,
  originalRootIds: string[],
  originalNodes: Record<string, SceneNode>
): { rootIds: string[]; nodes: Record<string, SceneNode> } {
  const raw = rawInput && typeof rawInput === 'object' ? (rawInput as Record<string, unknown>) : {};
  const rawNodes =
    raw.nodes && typeof raw.nodes === 'object' && !Array.isArray(raw.nodes)
      ? (raw.nodes as Record<string, unknown>)
      : null;

  const nodes: Record<string, SceneNode> = {};
  const rootIds: string[] = [];

  if (rawNodes && Object.keys(rawNodes).length > 0) {
    const idMap = new Map<string, string>();
    const origRootSet = new Set(originalRootIds);
    for (const key of Object.keys(rawNodes)) {
      // Preserve original root IDs AND explicit non-colliding client IDs (not tmp_*)
      const shouldPreserve =
        origRootSet.has(key) ||
        (!key.startsWith('tmp_') && !originalNodes[key]);
      idMap.set(key, shouldPreserve ? key : makeId('aimod'));
    }

    for (const [origKey, val] of Object.entries(rawNodes)) {
      if (!val || typeof val !== 'object') continue;
      const obj = val as Record<string, unknown>;
      const newId = idMap.get(origKey)!;
      const isOrigRoot = origRootSet.has(origKey);
      const origRoot = isOrigRoot ? originalNodes[origKey] : undefined;
      const rawParent = isOrigRoot
        ? origRoot?.parentId ?? null
        : typeof obj.parentId === 'string'
          ? idMap.get(obj.parentId) ?? null
          : null;
      const rawChildren = Array.isArray(obj.children)
        ? obj.children
            .filter((c): c is string => typeof c === 'string' && idMap.has(c))
            .map((c) => idMap.get(c)!)
        : [];
      const sanitized = sanitizeSceneNode(obj, newId, rawParent, rawChildren);
      // Preserve original parentId on root nodes
      if (isOrigRoot && origRoot) {
        sanitized.parentId = origRoot.parentId;
      }
      nodes[newId] = sanitized;
    }

    for (const n of Object.values(nodes)) {
      n.children = n.children.filter((cid) => Boolean(nodes[cid]) && cid !== n.id);
      for (const cid of n.children) {
        nodes[cid].parentId = n.id;
      }
    }

    if (Array.isArray(raw.rootIds)) {
      for (const rid of raw.rootIds) {
        if (typeof rid === 'string') {
          const mapped = idMap.get(rid);
          if (mapped && nodes[mapped] && !rootIds.includes(mapped)) {
            rootIds.push(mapped);
          }
        }
      }
    }

    if (rootIds.length === 0) {
      for (const origId of originalRootIds) {
        if (nodes[origId]) rootIds.push(origId);
      }
    }
    if (rootIds.length === 0) {
      const childSet = new Set<string>();
      for (const n of Object.values(nodes)) {
        for (const cid of n.children) childSet.add(cid);
      }
      for (const n of Object.values(nodes)) {
        if (!childSet.has(n.id)) rootIds.push(n.id);
      }
    }
  }

  return { rootIds, nodes };
}
