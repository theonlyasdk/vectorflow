import type { KitColorToken } from './kits/index.ts';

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
  primaryAlign: "start" | "center" | "end" | "space-between" | "space-around" | "space-evenly";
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

