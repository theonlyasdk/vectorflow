import type { FillStyle, HorizontalConstraint, LayoutConstraints, SceneNode, StrokeStyle, VerticalConstraint } from '../types.ts';
import { CUSTOM_KITS_STORAGE_KEY, CUSTOM_KIT_TOKENS_STORAGE_KEY, KitColorToken, KitDefinition, KitItemDefinition, KitNodeBlueprint, M3 } from './types';
import { MATERIAL_3_KIT } from './material3';
import { SHADCN_UI_KIT } from './shadcn';
import { APPLE_HIG_KIT } from './appleHig';
import { FLUENT_2_KIT } from './fluent2';
import { IBM_CARBON_KIT } from './ibmCarbon';
import { ANT_DESIGN_KIT } from './antDesign';
import { MATERIAL_2_KIT } from './material2';
import { WIREFRAME_KIT } from './wireframe';

export const BUILTIN_KITS: KitDefinition[] = [
  MATERIAL_3_KIT,
  SHADCN_UI_KIT,
  APPLE_HIG_KIT,
  FLUENT_2_KIT,
  IBM_CARBON_KIT,
  ANT_DESIGN_KIT,
  MATERIAL_2_KIT,
  WIREFRAME_KIT,
];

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
  const targetByRole = new Map<string, KitColorToken>();
  for (const t of tokens) {
    targetByRole.set(t.role, t);
  }

  for (let i = 0; i < base.length; i++) {
    const bTok = base[i];
    const tTok = targetByRole.get(bTok.role) ?? tokens[i];
    if (!tTok) continue;
    const bHex = bTok.hex.toUpperCase();
    const cHex = tTok.hex.toUpperCase();
    byRole.set(bTok.role, cHex);
    if (bHex !== cHex && map[bHex] === undefined) {
      map[bHex] = cHex;
    }
  }
  if (Object.keys(map).length === 0) return undefined;

  const isM3Base = base.some(
    (t) => t.role === 'primary' && t.hex.toUpperCase() === M3.primary.toUpperCase()
  );

  if (isM3Base) {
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
    const surfaceToken = targetByRole.get('surface');
    if (surfaceToken && surface && surface !== M3.surface.toUpperCase()) {
      map[M3.onSurface.toUpperCase()] = surfaceToken.onHex;
      map[M3.onSurfaceVariant.toUpperCase()] = mixHex(surfaceToken.onHex, surfaceToken.hex, 0.28);
    }
    return map;
  }

  // Generic semantic foreground remapping for all kits
  const baseSurface = base.find((t) => t.role === 'surface');
  const targetSurface = targetByRole.get('surface');
  if (
    baseSurface &&
    targetSurface &&
    baseSurface.hex.toUpperCase() !== targetSurface.hex.toUpperCase()
  ) {
    const bOn = baseSurface.onHex.toUpperCase();
    const tOn = targetSurface.onHex.toUpperCase();
    if (bOn !== tOn && map[bOn] === undefined) {
      map[bOn] = tOn;
    }
    const baseOutline = base.find((t) => t.role === 'outline');
    if (baseOutline) {
      const bMuted = baseOutline.onHex.toUpperCase();
      if (bMuted !== bOn && bMuted !== '#FFFFFF' && map[bMuted] === undefined) {
        map[bMuted] = mixHex(targetSurface.onHex, targetSurface.hex, 0.34);
      }
    }
  }
  return map;
}

function remapHex(hex: string, colorMap?: Record<string, string>): string {
  if (!colorMap) return hex;
  return colorMap[hex.toUpperCase()] || hex;
}

/**
 * Infer Figma-style resize constraints for a kit child when none are explicitly provided,
 * so resizing any dragged-out kit component adapts its inner boxes, dividers, icons, and labels.
 */
function inferKitChildConstraints(
  bp: KitNodeBlueprint,
  parentW: number,
  parentH: number,
  siblings: KitNodeBlueprint[]
): LayoutConstraints {
  const safeW = Math.max(1, parentW);
  const safeH = Math.max(1, parentH);
  const left = bp.x;
  const right = safeW - (bp.x + bp.width);
  const top = bp.y;
  const bottom = safeH - (bp.y + bp.height);
  const wRatio = bp.width / safeW;
  const hRatio = bp.height / safeH;
  const cx = bp.x + bp.width / 2;
  const cy = bp.y + bp.height / 2;
  const isHorizontalDivider = bp.height <= 3 && bp.width >= safeW * 0.4;
  const isTinyIcon = bp.width <= 32 && bp.height <= 32 && bp.type !== 'text';
  const isCircleOrSquare =
    bp.type === 'ellipse'
      ? Math.abs(bp.width - bp.height) <= 2
      : (bp.type === 'rect' || bp.type === 'polygon' || bp.type === 'star') &&
        bp.width <= 64 &&
        Math.abs(bp.width - bp.height) <= 2;

  // Compact multi-item horizontal strip (e.g. swatches / segmented pills / nav items): space evenly without stretching
  const compactBand = siblings.filter((s) => {
    if (s.width > 96 || s.width < 12) return false;
    const yOverlap = Math.min(bp.y + bp.height, s.y + s.height) - Math.max(bp.y, s.y);
    return yOverlap > 0;
  });
  const compactDistinctX = new Set(compactBand.map((s) => Math.round(s.x / 8))).size;
  const compactMinLeft = compactBand.reduce((m, s) => Math.min(m, s.x), Infinity);
  const compactMaxRight = compactBand.reduce((m, s) => Math.max(m, s.x + s.width), -Infinity);
  const inCompactStrip =
    bp.width <= 96 &&
    compactDistinctX >= 3 &&
    compactMinLeft <= 36 &&
    compactMaxRight >= safeW - 40 &&
    compactBand.some((s) => s === bp);

  let horizontal: HorizontalConstraint = 'left';
  if (inCompactStrip) {
    horizontal = 'distribute';
  } else if (bp.type === 'text' && bp.textAlign === 'center' && Math.abs(cx - safeW / 2) <= 4 && wRatio >= 0.45) {
    horizontal = 'left-right';
  } else if (isHorizontalDivider) {
    horizontal = 'left-right';
  } else if (!isTinyIcon && !isCircleOrSquare && wRatio >= 0.55 && left <= safeW * 0.35 && right <= safeW * 0.35) {
    horizontal = 'left-right';
  } else if (!isTinyIcon && !isCircleOrSquare && left <= 28 && right <= 28 && bp.width >= 36) {
    horizontal = 'left-right';
  } else {
    // Detect horizontal multi-column panels vs compact items
    const minPeerW = Math.max(36, safeW * 0.14);
    const peerBand = siblings.filter((s) => {
      if (s.width < minPeerW) return false;
      const yOverlap = Math.min(bp.y + bp.height, s.y + s.height) - Math.max(bp.y, s.y);
      return yOverlap > 0;
    });
    const minPeerLeft = peerBand.reduce((m, s) => Math.min(m, s.x), Infinity);
    const maxPeerRight = peerBand.reduce((m, s) => Math.max(m, s.x + s.width), -Infinity);
    const distinctX = new Set(peerBand.map((s) => Math.round(s.x / 8))).size;

    if (
      !isTinyIcon &&
      !isCircleOrSquare &&
      bp.type !== 'text' &&
      bp.width >= minPeerW &&
      distinctX >= 2 &&
      minPeerLeft <= 24 &&
      maxPeerRight >= safeW - 24
    ) {
      horizontal = 'scale';
    } else if (Math.abs(cx - safeW / 2) <= 3 && wRatio < 0.55) {
      horizontal = 'center';
    } else if (right <= 48 && left > right * 1.5) {
      horizontal = 'right';
    } else if (left > 36 && right > 36) {
      // Keep fixed-aspect shapes, small items, and text labels evenly spaced instead of stretching them horizontally
      horizontal =
        isCircleOrSquare || isTinyIcon || bp.type === 'text' || bp.type === 'path' || bp.width <= 72
          ? 'distribute'
          : 'scale';
    }
  }

  let vertical: VerticalConstraint = 'top';
  if (isHorizontalDivider) {
    vertical = top <= safeH / 2 ? 'top' : 'bottom';
  } else if (!isTinyIcon && !isCircleOrSquare && hRatio >= 0.65 && top <= 24 && bottom <= 24) {
    vertical = 'top-bottom';
  } else if (Math.abs(cy - safeH / 2) <= 3 && hRatio < 0.65 && safeH <= 84) {
    vertical = 'center';
  } else if (bottom <= 48 && top > bottom * 1.5 && safeH > 64) {
    vertical = 'bottom';
  } else if (!isTinyIcon && !isCircleOrSquare && top > 40 && bottom > 40 && hRatio >= 0.2) {
    vertical = bp.type === 'text' || bp.height <= 48 ? 'distribute' : 'top-bottom';
  }

  return { horizontal, vertical };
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

  const buildNode = (
    bp: KitNodeBlueprint,
    parentId: string | null,
    parentBp: KitNodeBlueprint | null,
    siblings: KitNodeBlueprint[],
    isRoot: boolean
  ): string => {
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

    const parentIsConstraintBox = Boolean(
      parentBp &&
        (parentBp.type === 'frame' || parentBp.type === 'component' || parentBp.type === 'instance') &&
        (!parentBp.autoLayout || parentBp.autoLayout.mode === 'none')
    );

    const constraints = bp.constraints
      ? { ...bp.constraints }
      : parentIsConstraintBox && parentBp
        ? inferKitChildConstraints(bp, parentBp.width, parentBp.height, siblings)
        : undefined;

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
      shadows: bp.shadows
        ? bp.shadows.map((s) => ({ ...s }))
        : bp.shadow
          ? [{ ...bp.shadow }]
          : undefined,
      cornerRadius: bp.cornerRadius ?? 0,
      ...(bp.cornerRadii ? { cornerRadii: [...bp.cornerRadii] as [number, number, number, number] } : {}),
      clipContent: bp.clipContent,
      ...(bp.backdropBlur !== undefined ? { backdropBlur: bp.backdropBlur } : {}),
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
      ...(constraints ? { constraints } : {}),
      ...(bp.layoutSizingHorizontal ? { layoutSizingHorizontal: bp.layoutSizingHorizontal } : {}),
      ...(bp.layoutSizingVertical ? { layoutSizingVertical: bp.layoutSizingVertical } : {}),
    };
    collected.push(node);
    if (bp.children && bp.children.length > 0) {
      for (const childBp of bp.children) {
        childIds.push(buildNode(childBp, id, bp, bp.children, false));
      }
    }
    return id;
  };

  const rootId = buildNode(item.root, null, null, [], true);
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
