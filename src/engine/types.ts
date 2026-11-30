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
  | 'zoom';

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
export type TextAlign = 'left' | 'center' | 'right';
export type TextVerticalAlign = 'top' | 'middle' | 'bottom';
export type AutoLayoutMode = 'none' | 'horizontal' | 'vertical';
export type AutoLayoutAlign = 'start' | 'center' | 'end' | 'space-between';
export type BooleanOp = 'union' | 'subtract' | 'intersect' | 'exclude';

export interface GradientStop {
  offset: number; // 0..1
  color: string;
}

export interface FillStyle {
  type: 'solid' | 'linear';
  color: string;
  opacity: number;
  visible: boolean;
  gradientAngle?: number; // degrees
  gradientStops?: GradientStop[];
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
}

export interface DropShadowEffect {
  visible: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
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
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  primaryAlign: AutoLayoutAlign;
  counterAlign: 'start' | 'center' | 'end';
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
  blur?: number;
  cornerRadius: number;
  clipContent?: boolean;
  isMask?: boolean;
  maskId?: string | null;
  // Shape specific
  sides?: number; // polygon / star points
  innerRadius?: number; // star ratio 0.1..0.95
  // Path specific
  points?: PathPoint[];
  closed?: boolean;
  // Text specific
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: TextAlign;
  textVerticalAlign?: TextVerticalAlign;
  // Image / Raster specific
  imageSrc?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  adjustments?: ImageAdjustments;
  // Frame / Auto Layout
  autoLayout?: AutoLayoutConfig;
  // Component / Instance
  componentId?: string | null;
  overrides?: Record<string, unknown>;
}

export interface Page {
  id: string;
  name: string;
  background: string;
  rootIds: string[];
  nodes: Record<string, SceneNode>;
  camera: Camera;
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
  updatedAt: number;
}

export interface GuideLine {
  orientation: 'v' | 'h';
  position: number;
  start: number;
  end: number;
  distance?: number;
  label?: string;
  kind?: 'align' | 'spacing' | 'measure';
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
  PANEL_MIN_WIDTH: 200,
  PANEL_MAX_WIDTH: 380,
  NUDGE_SMALL: 1,
  NUDGE_LARGE: 10,
} as const;

export const FRAME_PRESETS: FramePreset[] = [
  { name: 'Desktop 1440', category: 'Desktop', width: 1440, height: 900 },
  { name: 'MacBook 1280', category: 'Desktop', width: 1280, height: 800 },
  { name: 'Tablet 834', category: 'Tablet', width: 834, height: 1194 },
  { name: 'Phone 412 (M3)', category: 'Mobile', width: 412, height: 915 },
  { name: 'Phone 390', category: 'Mobile', width: 390, height: 844 },
  { name: 'Square 1080', category: 'Social', width: 1080, height: 1080 },
  { name: 'Slide 1920', category: 'Presentation', width: 1920, height: 1080 },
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
  paddingTop: 16,
  paddingRight: 16,
  paddingBottom: 16,
  paddingLeft: 16,
  primaryAlign: 'start',
  counterAlign: 'start',
};
