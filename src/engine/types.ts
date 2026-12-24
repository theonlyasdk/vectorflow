export type NodeType =
  | 'frame'
  | 'group'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'polygon'
  | 'star'
  | 'path'
  | 'text'
  | 'image'
  | 'raster'
  | 'component'
  | 'instance';

export function isTextCapableShape(type: NodeType): boolean {
  return type === 'rect' || type === 'ellipse' || type === 'polygon' || type === 'star';
}

export type ToolType =
  | 'select'
  | 'lasso'
  | 'frame'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'pen'
  | 'pencil'
  | 'text'
  | 'brush'
  | 'eraser'
  | 'eyedropper'
  | 'measure'
  | 'hand'
  | 'zoom'
  | 'comment';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion';

export type StrokeAlign = 'center' | 'inside' | 'outside';
export type TextAlign = 'left' | 'center' | 'right' | 'justify';
export type TextVerticalAlign = 'top' | 'middle' | 'bottom';
export type TextDecoration = 'none' | 'underline' | 'strikethrough';
export type TextCase = 'none' | 'uppercase' | 'lowercase' | 'capitalize';
export type TextAutoResize = 'auto-width' | 'auto-height' | 'fixed';
export type AutoLayoutMode = 'none' | 'horizontal' | 'vertical';
export type AutoLayoutAlign = 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly';
export type LayoutSizing = 'fixed' | 'hug' | 'fill';
export type HorizontalConstraint = 'left' | 'right' | 'left-right' | 'center' | 'scale' | 'distribute';
export type VerticalConstraint = 'top' | 'bottom' | 'top-bottom' | 'center' | 'scale' | 'distribute';
export type BooleanOp = 'union' | 'subtract' | 'intersect' | 'exclude';

export type VariableMode = 'light' | 'dark';
export type FrameThemeMode = 'auto' | 'light' | 'dark';

export interface ColorStyle {
  id: string;
  name: string;
  lightHex: string;
  darkHex: string;
}

export interface TextStyle {
  id: string;
  name: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing?: number;
}

export interface DesignVariable {
  id: string;
  name: string;
  type: 'number' | 'string' | 'boolean' | 'color';
  value: string | number | boolean;
}

export interface ComponentPropertyDef {
  id: string;
  name: string;
  type: 'text' | 'boolean' | 'variant';
  defaultValue: string | boolean;
  options?: string[];
  targetNodeId?: string;
}

export interface LayoutGrid {
  visible: boolean;
  pattern: 'columns' | 'rows' | 'grid';
  count: number;
  gutter: number;
  margin: number;
  size: number;
  color: string;
  opacity: number;
}

export interface LayoutConstraints {
  horizontal: HorizontalConstraint;
  vertical: VerticalConstraint;
}

export type PrototypeTrigger = 'click' | 'hover';
export type PrototypeActionType = 'navigate' | 'back' | 'overlay' | 'close-overlay' | 'url';
export type PrototypeTransition = 'instant' | 'dissolve' | 'slide-left' | 'slide-right' | 'slide-up' | 'smart-animate';

export interface PrototypeInteraction {
  id: string;
  trigger: PrototypeTrigger;
  action: PrototypeActionType;
  targetFrameId?: string | null;
  transition: PrototypeTransition;
  durationMs?: number;
  url?: string;
}

export interface GradientStop {
  offset: number; // 0..1
  color: string;
  opacity?: number; // 0..1
}

export interface FillStyle {
  type: 'solid' | 'linear' | 'radial' | 'conic' | 'image';
  color: string;
  opacity: number;
  visible: boolean;
  gradientAngle?: number; // degrees
  gradientStops?: GradientStop[];
  imageSrc?: string;
  imageScaleMode?: 'fill' | 'fit' | 'tile';
  colorStyleId?: string | null;
}

export interface StrokeSides {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export interface StrokeStyle {
  color: string;
  width: number;
  opacity: number;
  visible: boolean;
  align: StrokeAlign;
  dash: number[];
  cap: CanvasLineCap;
  join: CanvasLineJoin;
  sides?: StrokeSides;
  colorStyleId?: string | null;
}

export interface DropShadowEffect {
  type?: 'drop-shadow' | 'inner-shadow';
  visible: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
}

export interface NodeEffect {
  type: 'layer-blur' | 'background-blur' | 'drop-shadow';
  visible?: boolean;
  radius?: number;
  blur?: number;
  x?: number;
  y?: number;
  spread?: number;
  color?: string;
  opacity?: number;
}

export interface ImageAdjustments {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  hue: number; // -180..180
  blur: number; // 0..40
}

export interface PathPoint {
  x: number; // normalized or local px relative to node x,y
  y: number;
  inX?: number; // handle relative to point
  inY?: number;
  outX?: number;
  outY?: number;
  cornerType?: 'sharp' | 'mirror' | 'asymmetric';
}

export interface AutoLayoutConfig {
  mode: AutoLayoutMode;
  gap: number;
  counterGap?: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  primaryAlign: AutoLayoutAlign;
  counterAlign: 'start' | 'center' | 'end';
  wrap?: boolean;
}

export interface SceneNode {
  id: string;
  type: NodeType;
  name: string;
  parentId: string | null;
  children: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
  blendMode: BlendMode;
  fills: FillStyle[];
  strokes: StrokeStyle[];
  shadow?: DropShadowEffect;
  shadows?: DropShadowEffect[];
  effects?: NodeEffect[];
  blur?: number;
  backdropBlur?: number;
  cornerRadius: number;
  cornerRadii?: [number, number, number, number];
  cornerSmoothing?: number;
  clipContent?: boolean;
  isMask?: boolean;
  maskId?: string | null;
  // Shape specific
  sides?: number; // polygon / star points
  innerRadius?: number; // star ratio 0.1..0.95
  arcStart?: number; // ellipse start angle degrees (0..360)
  arcSweep?: number; // ellipse sweep angle degrees (1..360)
  donutRatio?: number; // ellipse inner cutout ratio (0..0.95)
  flipX?: boolean;
  flipY?: boolean;
  lockAspectRatio?: boolean;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  // Path specific
  points?: PathPoint[];
  closed?: boolean;
  // Text specific (and optional centered label text on shapes)
  text?: string;
  textColor?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  paragraphSpacing?: number;
  textAlign?: TextAlign;
  textVerticalAlign?: TextVerticalAlign;
  textAutoResize?: TextAutoResize;
  textDecoration?: TextDecoration;
  textCase?: TextCase;
  textTruncate?: boolean;
  textStyleId?: string | null;
  // Image / Raster specific
  imageSrc?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  adjustments?: ImageAdjustments;
  // Frame / Auto Layout / Sizing & Constraints
  autoLayout?: AutoLayoutConfig;
  layoutGrids?: LayoutGrid[];
  layoutSizingHorizontal?: LayoutSizing;
  layoutSizingVertical?: LayoutSizing;
  constraints?: LayoutConstraints;
  // Design Variable Theme Mode (for frames/components)
  themeMode?: FrameThemeMode;
  // Prototyping
  interactions?: PrototypeInteraction[];
  scrollDirection?: 'none' | 'vertical' | 'horizontal' | 'both';
  fixedWhenScrolling?: boolean;
  // Component / Instance
  componentId?: string | null;
  componentProperties?: ComponentPropertyDef[];
  variantGroup?: string;
  variantProperties?: Record<string, string>;
  propertyValues?: Record<string, string | boolean>;
  overrides?: Record<string, unknown>;
}

export interface CanvasGuide {
  id: string;
  orientation: 'h' | 'v';
  position: number;
}

export interface CanvasCommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export interface CanvasComment {
  id: string;
  x: number;
  y: number;
  nodeId?: string | null;
  author: string;
  text: string;
  createdAt: number;
  resolved?: boolean;
  replies?: CanvasCommentReply[];
}

export interface Page {
  id: string;
  name: string;
  background: string;
  rootIds: string[];
  nodes: Record<string, SceneNode>;
  camera: Camera;
  prototypeStartFrameId?: string | null;
  guides?: CanvasGuide[];
  comments?: CanvasComment[];
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface ProjectDocument {
  version: number;
  name: string;
  activePageId: string;
  pages: Page[];
  colorStyles?: ColorStyle[];
  fonts?: Array<{ family: string; dataUri: string; format?: string }>;
  textStyles?: TextStyle[];
  variables?: DesignVariable[];
  updatedAt: number;
}

export interface GuideLine {
  orientation: 'v' | 'h';
  position: number;
  start: number;
  end: number;
  distance?: number;
  label?: string;
  kind?: 'align' | 'spacing' | 'measure' | 'measure-ext';
}

export interface BrushConfig {
  size: number;
  hardness: number; // 0..1
  opacity: number; // 0..1
  color: string;
}

export interface FramePreset {
  name: string;
  category: string;
  width: number;
  height: number;
}

export interface ShortcutBinding {
  id: string;
  label: string;
  category: 'Tool' | 'Edit' | 'View' | 'Arrange' | 'File';
  keys: string; // normalized e.g. 'v', 'shift+1', 'mod+d'
  defaultKeys: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ENGINE_CONSTANTS = {
  MIN_ZOOM: 0.02,
  MAX_ZOOM: 64,
  SNAP_THRESHOLD_PX: 6,
  HANDLE_SIZE: 7,
  HANDLE_HIT_RADIUS: 8,
  ROTATE_HIT_OFFSET: 16,
  DEFAULT_SHAPE_SIZE: 120,
  DEFAULT_FRAME_WIDTH: 390,
  DEFAULT_FRAME_HEIGHT: 844,
  DEFAULT_TEXT_WIDTH: 220,
  DEFAULT_TEXT_HEIGHT: 40,
  MAX_DISPLAY_IMAGE_DIM: 1600,
  RASTER_DEFAULT_SIZE: 1024,
  HISTORY_LIMIT: 200,
  PANEL_MIN_WIDTH: 160,
  PANEL_MAX_WIDTH: 720,
  NUDGE_SMALL: 1,
  NUDGE_LARGE: 10,
} as const;

export const FRAME_PRESETS: FramePreset[] = [
  { name: 'Desktop 1440', category: 'Desktop', width: 1440, height: 900 },
  { name: 'MacBook 1280', category: 'Desktop', width: 1280, height: 800 },
  { name: 'MacBook Pro 16"', category: 'Desktop', width: 1728, height: 1117 },
  { name: 'Desktop 1920', category: 'Desktop', width: 1920, height: 1080 },
  { name: 'Ultrawide 2560', category: 'Desktop', width: 2560, height: 1080 },
  { name: 'Studio Display 5K', category: 'Desktop', width: 5120, height: 2880 },
  { name: 'Tablet 834', category: 'Tablet', width: 834, height: 1194 },
  { name: 'iPad Pro 13"', category: 'Tablet', width: 1032, height: 1376 },
  { name: 'iPad Mini', category: 'Tablet', width: 744, height: 1133 },
  { name: 'Foldable Inner', category: 'Tablet', width: 768, height: 904 },
  { name: 'Phone 412 (M3)', category: 'Mobile', width: 412, height: 915 },
  { name: 'Phone 390', category: 'Mobile', width: 390, height: 844 },
  { name: 'iPhone 16 Pro', category: 'Mobile', width: 402, height: 874 },
  { name: 'iPhone SE', category: 'Mobile', width: 375, height: 667 },
  { name: 'Flip Cover', category: 'Mobile', width: 720, height: 748 },
  { name: 'Watch 45mm', category: 'Wearable', width: 198, height: 242 },
  { name: 'Watch Ultra', category: 'Wearable', width: 205, height: 251 },
  { name: 'Wear OS Round', category: 'Wearable', width: 454, height: 454 },
  { name: 'VisionOS Window', category: 'Spatial', width: 1280, height: 820 },
  { name: 'CarPlay Display', category: 'Automotive', width: 1200, height: 720 },
  { name: 'Kindle Paperwhite', category: 'E-Reader', width: 1236, height: 1648 },
  { name: 'Playdate', category: 'Handheld', width: 400, height: 240 },
  { name: 'Switch Handheld', category: 'Handheld', width: 1280, height: 720 },
  { name: 'POS Kiosk', category: 'Terminal', width: 800, height: 1280 },
  { name: 'Square 1080', category: 'Social', width: 1080, height: 1080 },
  { name: 'IG Story / Reel', category: 'Social', width: 1080, height: 1920 },
  { name: 'X Header', category: 'Social', width: 1500, height: 500 },
  { name: 'Slide 1920', category: 'Presentation', width: 1920, height: 1080 },
  { name: '4K TV 16:9', category: 'TV', width: 3840, height: 2160 },
  { name: 'A4 Print (150dpi)', category: 'Print', width: 1240, height: 1754 },
  { name: 'Icon 512', category: 'Asset', width: 512, height: 512 },
];

export const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  blur: 0,
};

export const DEFAULT_AUTO_LAYOUT: AutoLayoutConfig = {
  mode: 'none',
  gap: 12,
  counterGap: 12,
  paddingTop: 16,
  paddingRight: 16,
  paddingBottom: 16,
  paddingLeft: 16,
  primaryAlign: 'start',
  counterAlign: 'start',
  wrap: false,
};

export const DEFAULT_CONSTRAINTS: LayoutConstraints = {
  horizontal: 'left',
  vertical: 'top',
};
