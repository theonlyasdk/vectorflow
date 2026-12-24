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

import { PROJECT_SCHEMA_TS, STYLES_SCHEMA_TS } from './schemaExamples.ts';
export * from './schemaExamples.ts';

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
      a.primaryAlign === 'center' ||
      a.primaryAlign === 'end' ||
      a.primaryAlign === 'space-between' ||
      a.primaryAlign === 'space-around' ||
      a.primaryAlign === 'space-evenly'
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
