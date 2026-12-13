import {
  BrushConfig,
  Camera,
  DropShadowEffect,
  ENGINE_CONSTANTS,
  FillStyle,
  GuideLine,
  ImageAdjustments,
  Page,
  PathPoint,
  Point2D,
  Rect2D,
  SceneNode,
  ToolType,
} from './types';
import {
  applyMatrix,
  DEG_TO_RAD,
  getLocalMatrix,
  getPolygonVertices,
  Matrix2D,
  getSelectionBounds,
  getStarVertices,
  getWorldBounds,
  getWorldCorners,
  getWorldMatrix,
  rectsIntersect,
  worldToScreen,
} from './math';

interface CachedImage {
  full: HTMLImageElement;
  display: HTMLCanvasElement | HTMLImageElement;
  loaded: boolean;
}

const imageCache = new Map<string, CachedImage>();
const rasterCanvasCache = new Map<string, HTMLCanvasElement>();

export function getOrCreateRasterCanvas(
  node: SceneNode,
  onReady?: () => void
): HTMLCanvasElement {
  let canvas = rasterCanvasCache.get(node.id);
  const targetW = Math.max(1, Math.round(node.width));
  const targetH = Math.max(1, Math.round(node.height));
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    rasterCanvasCache.set(node.id, canvas);
    if (node.imageSrc) {
      const img = new Image();
      img.onload = () => {
        const ctx = canvas!.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas!.width, canvas!.height);
          ctx.drawImage(img, 0, 0, canvas!.width, canvas!.height);
          onReady?.();
        }
      };
      img.src = node.imageSrc;
    }
  }
  return canvas;
}

export function paintRasterStroke(
  node: SceneNode,
  fromLocal: Point2D,
  toLocal: Point2D,
  brush: BrushConfig,
  isEraser: boolean
): void {
  const canvas = getOrCreateRasterCanvas(node);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
  ctx.globalAlpha = brush.opacity;

  const dist = Math.hypot(toLocal.x - fromLocal.x, toLocal.y - fromLocal.y);
  const radius = Math.max(0.5, brush.size / 2);

  if (brush.hardness >= 0.92) {
    // Crisp, continuous anti-aliased stroke for hard brushes
    const color = isEraser ? '#000000' : brush.color;
    if (dist < 0.25) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(toLocal.x, toLocal.y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = brush.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(fromLocal.x, fromLocal.y);
      ctx.lineTo(toLocal.x, toLocal.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Soft airbrush: use matching RGB at alpha 0 so there is never a dark outline
  const rgb = isEraser ? { r: 0, g: 0, b: 0 } : hexToRgb(brush.color);
  const step = Math.max(0.5, brush.size * 0.08);
  const steps = Math.max(1, Math.ceil(dist / step));
  const innerR = radius * Math.max(0.05, brush.hardness);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = fromLocal.x + (toLocal.x - fromLocal.x) * t;
    const y = fromLocal.y + (toLocal.y - fromLocal.y) * t;
    const grad = ctx.createRadialGradient(x, y, innerR, x, y, radius);
    grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1)`);
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

export function serializeRasterCanvas(nodeId: string): string | undefined {
  const canvas = rasterCanvasCache.get(nodeId);
  if (!canvas) return undefined;
  return canvas.toDataURL('image/png');
}

export function getCachedImage(src: string, onLoad: () => void): CachedImage {
  const existing = imageCache.get(src);
  if (existing) return existing;

  const img = new Image();
  const entry: CachedImage = { full: img, display: img, loaded: false };
  imageCache.set(src, entry);

  img.onload = () => {
    entry.loaded = true;
    const maxDim = ENGINE_CONSTANTS.MAX_DISPLAY_IMAGE_DIM;
    if (img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
      const scale = maxDim / Math.max(img.naturalWidth, img.naturalHeight);
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(img.naturalWidth * scale));
      off.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(img, 0, 0, off.width, off.height);
        entry.display = off;
      }
    }
    onLoad();
  };
  img.src = src;
  return entry;
}

export function buildImageFilterString(adj?: ImageAdjustments): string {
  if (!adj) return 'none';
  const parts: string[] = [];
  if (adj.brightness !== 0) parts.push(`brightness(${100 + adj.brightness}%)`);
  if (adj.contrast !== 0) parts.push(`contrast(${100 + adj.contrast}%)`);
  if (adj.saturation !== 0) parts.push(`saturate(${100 + adj.saturation}%)`);
  if (adj.hue !== 0) parts.push(`hue-rotate(${adj.hue}deg)`);
  if (adj.blur > 0) parts.push(`blur(${adj.blur}px)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function traceSubPath(ctx: CanvasRenderingContext2D, node: SceneNode): void {
  const w = node.width;
  const h = node.height;

  if (node.type === 'ellipse') {
    const rx = Math.max(0.5, w / 2);
    const ry = Math.max(0.5, h / 2);
    const cx = w / 2;
    const cy = h / 2;
    const sweepDeg = Math.max(1, Math.min(360, node.arcSweep ?? 360));
    const donut = Math.max(0, Math.min(0.95, node.donutRatio ?? 0));
    const startRad = ((node.arcStart ?? 0) - 90) * DEG_TO_RAD;
    const endRad = startRad + sweepDeg * DEG_TO_RAD;

    if (sweepDeg >= 359.99 && donut <= 0.001) {
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    } else if (sweepDeg >= 359.99 && donut > 0.001) {
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.moveTo(cx + rx * donut, cy);
      ctx.ellipse(cx, cy, rx * donut, ry * donut, 0, 0, Math.PI * 2, true);
    } else if (donut > 0.001) {
      ctx.ellipse(cx, cy, rx, ry, 0, startRad, endRad, false);
      ctx.ellipse(cx, cy, rx * donut, ry * donut, 0, endRad, startRad, true);
      ctx.closePath();
    } else {
      ctx.moveTo(cx, cy);
      ctx.ellipse(cx, cy, rx, ry, 0, startRad, endRad, false);
      ctx.closePath();
    }
  } else if (node.type === 'line') {
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
  } else if (node.type === 'polygon') {
    const pts = getPolygonVertices(w, h, node.sides || 3);
    if (pts.length > 0) {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    }
  } else if (node.type === 'star') {
    const pts = getStarVertices(w, h, node.sides || 5, node.innerRadius || 0.42);
    if (pts.length > 0) {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    }
  } else if (node.type === 'path' && node.points && node.points.length > 0) {
    const pts = node.points;
    ctx.moveTo(pts[0].x, pts[0].y);
    const segCount = node.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      const hasHandles =
        (p0.outX !== undefined && (p0.outX !== 0 || p0.outY !== 0)) ||
        (p1.inX !== undefined && (p1.inX !== 0 || p1.inY !== 0));
      if (!hasHandles) {
        ctx.lineTo(p1.x, p1.y);
      } else {
        ctx.bezierCurveTo(
          p0.x + (p0.outX || 0),
          p0.y + (p0.outY || 0),
          p1.x + (p1.inX || 0),
          p1.y + (p1.inY || 0),
          p1.x,
          p1.y
        );
      }
    }
    if (node.closed) ctx.closePath();
  } else if (node.cornerRadii && node.cornerRadii.some((r) => r > 0)) {
    const maxR = Math.min(w, h) / 2;
    const radii = node.cornerRadii.map((r) => Math.max(0, Math.min(r, maxR)));
    ctx.roundRect(0, 0, w, h, radii);
  } else {
    const r = Math.max(0, Math.min(node.cornerRadius || 0, Math.min(w, h) / 2));
    if (r > 0) {
      ctx.roundRect(0, 0, w, h, r);
    } else {
      ctx.rect(0, 0, w, h);
    }
  }
}

export function traceNodeShape(ctx: CanvasRenderingContext2D, node: SceneNode): void {
  ctx.beginPath();
  traceSubPath(ctx, node);
}

export function resolveFillStyle(
  ctx: CanvasRenderingContext2D,
  fill: FillStyle,
  w: number,
  h: number,
  onAssetLoad?: () => void
): string | CanvasGradient | CanvasPattern {
  if (fill.type === 'linear' && fill.gradientStops && fill.gradientStops.length >= 2) {
    const angle = ((fill.gradientAngle ?? 135) - 90) * DEG_TO_RAD;
    const cx = w / 2;
    const cy = h / 2;
    const diag = Math.hypot(w, h) / 2;
    const dx = Math.cos(angle) * diag;
    const dy = Math.sin(angle) * diag;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    for (const stop of fill.gradientStops) {
      const col = stop.opacity !== undefined && stop.opacity < 1 ? hexToRgba(stop.color, stop.opacity) : stop.color;
      grad.addColorStop(Math.max(0, Math.min(1, stop.offset)), col);
    }
    return grad;
  }
  if (fill.type === 'radial' && fill.gradientStops && fill.gradientStops.length >= 2) {
    const r = Math.max(1, Math.max(w, h) / 2);
    const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
    for (const stop of fill.gradientStops) {
      const col = stop.opacity !== undefined && stop.opacity < 1 ? hexToRgba(stop.color, stop.opacity) : stop.color;
      grad.addColorStop(Math.max(0, Math.min(1, stop.offset)), col);
    }
    return grad;
  }
  if (fill.type === 'conic' && fill.gradientStops && fill.gradientStops.length >= 2 && typeof ctx.createConicGradient === 'function') {
    const startAngle = ((fill.gradientAngle ?? 0) - 90) * DEG_TO_RAD;
    const grad = ctx.createConicGradient(startAngle, w / 2, h / 2);
    for (const stop of fill.gradientStops) {
      const col = stop.opacity !== undefined && stop.opacity < 1 ? hexToRgba(stop.color, stop.opacity) : stop.color;
      grad.addColorStop(Math.max(0, Math.min(1, stop.offset)), col);
    }
    return grad;
  }
  if (fill.type === 'image' && fill.imageSrc) {
    const cached = getCachedImage(fill.imageSrc, () => onAssetLoad?.());
    if (cached.loaded && cached.full.naturalWidth > 0 && cached.full.naturalHeight > 0) {
      const mode = fill.imageScaleMode || 'fill';
      const pat = ctx.createPattern(cached.full, mode === 'tile' ? 'repeat' : 'no-repeat');
      if (pat) {
        if (typeof DOMMatrix !== 'undefined' && typeof pat.setTransform === 'function') {
          const nw = cached.full.naturalWidth;
          const nh = cached.full.naturalHeight;
          if (mode === 'tile') {
            pat.setTransform(new DOMMatrix());
          } else if (mode === 'fit') {
            const s = Math.min(w / nw, h / nh);
            const tx = (w - nw * s) / 2;
            const ty = (h - nh * s) / 2;
            pat.setTransform(new DOMMatrix().translate(tx, ty).scale(s, s));
          } else {
            const s = Math.max(w / nw, h / nh);
            const tx = (w - nw * s) / 2;
            const ty = (h - nh * s) / 2;
            pat.setTransform(new DOMMatrix().translate(tx, ty).scale(s, s));
          }
        }
        return pat;
      }
    }
  }
  return fill.color;
}

export function applyTextCaseTransform(text: string, textCase?: SceneNode['textCase']): string {
  if (!textCase || textCase === 'none') return text;
  if (textCase === 'uppercase') return text.toUpperCase();
  if (textCase === 'lowercase') return text.toLowerCase();
  if (textCase === 'capitalize') {
    return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return text;
}

export interface TextLineInfo {
  text: string;
  isParaEnd: boolean;
}

export function wrapTextLinesRich(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  noWrap = false
): TextLineInfo[] {
  const paragraphs = (text || '').split('\n');
  const lines: TextLineInfo[] = [];
  const safeMaxW = Math.max(10, maxWidth);

  for (const para of paragraphs) {
    if (para === '') {
      lines.push({ text: '', isParaEnd: true });
      continue;
    }
    if (noWrap) {
      lines.push({ text: para, isParaEnd: true });
      continue;
    }
    const words = para.split(' ');
    let curLine = '';
    for (const word of words) {
      const test = curLine ? `${curLine} ${word}` : word;
      if (ctx.measureText(test).width <= safeMaxW || !curLine) {
        curLine = test;
      } else {
        lines.push({ text: curLine, isParaEnd: false });
        curLine = word;
      }
    }
    if (curLine) lines.push({ text: curLine, isParaEnd: true });
  }
  return lines.length > 0 ? lines : [{ text: '', isParaEnd: true }];
}

export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  return wrapTextLinesRich(ctx, text, maxWidth, false).map((l) => l.text);
}

function drawLayoutGrids(ctx: CanvasRenderingContext2D, node: SceneNode): void {
  if (!node.layoutGrids || node.layoutGrids.length === 0) return;
  const w = node.width;
  const h = node.height;
  for (const g of node.layoutGrids) {
    if (!g.visible) continue;
    ctx.save();
    ctx.fillStyle = hexToRgba(g.color || '#FF3B30', Math.max(0.02, Math.min(1, g.opacity ?? 0.12)));
    ctx.strokeStyle = hexToRgba(g.color || '#FF3B30', Math.max(0.05, Math.min(1, (g.opacity ?? 0.12) * 1.5)));
    ctx.lineWidth = 1;
    if (g.pattern === 'grid') {
      const step = Math.max(2, g.size || 8);
      ctx.beginPath();
      for (let x = step; x < w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = step; y < h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    } else if (g.pattern === 'columns') {
      const count = Math.max(1, Math.round(g.count || 12));
      const margin = Math.max(0, g.margin || 0);
      const gutter = Math.max(0, g.gutter || 16);
      const availW = Math.max(1, w - margin * 2 - gutter * Math.max(0, count - 1));
      const colW = availW / count;
      for (let i = 0; i < count; i++) {
        ctx.fillRect(margin + i * (colW + gutter), 0, colW, h);
      }
    } else if (g.pattern === 'rows') {
      const count = Math.max(1, Math.round(g.count || 6));
      const margin = Math.max(0, g.margin || 0);
      const gutter = Math.max(0, g.gutter || 16);
      const availH = Math.max(1, h - margin * 2 - gutter * Math.max(0, count - 1));
      const rowH = availH / count;
      for (let i = 0; i < count; i++) {
        ctx.fillRect(0, margin + i * (rowH + gutter), w, rowH);
      }
    }
    ctx.restore();
  }
}

export function renderNodeTree(
  ctx: CanvasRenderingContext2D,
  page: Page,
  nodeId: string,
  viewportWorld: Rect2D | null,
  options: {
    editingTextId?: string | null;
    forExport?: boolean;
    onAssetLoad?: () => void;
  } = {}
): void {
  const node = page.nodes[nodeId];
  if (!node || !node.visible) return;

  // Frustum culling for top-level / non-export rendering
  if (viewportWorld && !options.forExport && !node.parentId) {
    const wb = getWorldBounds(page, nodeId);
    const pad = 60;
    const expanded: Rect2D = {
      x: wb.x - pad,
      y: wb.y - pad,
      width: wb.width + pad * 2,
      height: wb.height + pad * 2,
    };
    if (!rectsIntersect(expanded, viewportWorld)) {
      return;
    }
  }

  ctx.save();
  const m = getLocalMatrix(node);
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  if (node.flipX || node.flipY) {
    ctx.translate(node.flipX ? node.width : 0, node.flipY ? node.height : 0);
    ctx.scale(node.flipX ? -1 : 1, node.flipY ? -1 : 1);
  }
  ctx.globalAlpha *= node.opacity;
  if (node.blendMode && node.blendMode !== 'source-over') {
    ctx.globalCompositeOperation = node.blendMode;
  }

  // Collect all visible drop & inner shadows (supporting both shadows[] and legacy shadow)
  const rawShadows: DropShadowEffect[] =
    node.shadows !== undefined
      ? node.shadows
      : node.shadow
        ? [node.shadow]
        : [];
  const visibleDropShadows = rawShadows.filter(
    (s) => s.visible && (s.type ?? 'drop-shadow') === 'drop-shadow'
  );
  const visibleInnerShadows = rawShadows.filter(
    (s) => s.visible && s.type === 'inner-shadow'
  );

  if (node.blur && node.blur > 0) {
    ctx.filter = `blur(${node.blur}px)`;
  }

  // Backdrop blur (glassmorphism) behind non-group nodes when running in browser Canvas2D
  if (
    node.backdropBlur &&
    node.backdropBlur > 0 &&
    node.type !== 'group' &&
    typeof document !== 'undefined' &&
    ctx.canvas &&
    ctx.canvas.width > 0 &&
    ctx.canvas.height > 0
  ) {
    try {
      const dpr = window.devicePixelRatio || 1;
      const mat = ctx.getTransform();
      const tl = mat.transformPoint(new DOMPoint(0, 0));
      const br = mat.transformPoint(new DOMPoint(node.width, node.height));
      const sx = Math.max(0, Math.floor(Math.min(tl.x, br.x)));
      const sy = Math.max(0, Math.floor(Math.min(tl.y, br.y)));
      const sw = Math.min(ctx.canvas.width - sx, Math.ceil(Math.abs(br.x - tl.x)));
      const sh = Math.min(ctx.canvas.height - sy, Math.ceil(Math.abs(br.y - tl.y)));
      if (sw > 1 && sh > 1) {
        const off = document.createElement('canvas');
        off.width = sw;
        off.height = sh;
        const octx = off.getContext('2d');
        if (octx) {
          octx.filter = `blur(${node.backdropBlur * dpr}px)`;
          octx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
          ctx.save();
          traceNodeShape(ctx, node);
          ctx.clip();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(off, sx, sy);
          ctx.restore();
        }
      }
    } catch {
      // Ignore tainted-canvas or headless errors
    }
  }

  const isContainer =
    node.type === 'frame' ||
    node.type === 'group' ||
    node.type === 'component' ||
    node.type === 'instance';

  const applyShadow = (sh?: DropShadowEffect) => {
    if (sh) {
      ctx.shadowColor = hexToRgba(sh.color, sh.opacity);
      ctx.shadowBlur = sh.blur;
      ctx.shadowOffsetX = sh.x;
      ctx.shadowOffsetY = sh.y;
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }
  };

  // Draw extra shadows behind the primary fill pass when multiple shadows exist
  if (
    visibleDropShadows.length > 1 &&
    node.type !== 'group' &&
    node.type !== 'text' &&
    node.type !== 'image' &&
    node.type !== 'raster'
  ) {
    const firstOpaqueFill = node.fills.find((f) => f.visible && f.opacity >= 0.99);
    if (firstOpaqueFill) {
      for (let si = visibleDropShadows.length - 1; si >= 1; si--) {
        ctx.save();
        applyShadow(visibleDropShadows[si]);
        traceNodeShape(ctx, node);
        ctx.fillStyle = resolveFillStyle(ctx, firstOpaqueFill, node.width, node.height, options.onAssetLoad);
        ctx.fill(node.type === 'ellipse' && (node.donutRatio ?? 0) > 0 ? 'evenodd' : 'nonzero');
        ctx.restore();
      }
    }
  }

  applyShadow(visibleDropShadows[0]);

  // Draw own fills
  if (node.type === 'text') {
    if (options.editingTextId !== node.id) {
      drawTextNode(ctx, node);
    }
  } else if (node.type === 'image') {
    drawImageNode(ctx, node, options.forExport ?? false, options.onAssetLoad);
  } else if (node.type === 'raster') {
    const rCanvas = getOrCreateRasterCanvas(node, options.onAssetLoad);
    ctx.drawImage(rCanvas, 0, 0, node.width, node.height);
  } else if (node.type !== 'group') {
    const fillRule: CanvasFillRule =
      node.type === 'ellipse' && (node.donutRatio ?? 0) > 0 ? 'evenodd' : 'nonzero';
    traceNodeShape(ctx, node);
    for (const fill of node.fills) {
      if (!fill.visible) continue;
      ctx.save();
      ctx.globalAlpha *= fill.opacity;
      ctx.fillStyle = resolveFillStyle(ctx, fill, node.width, node.height, options.onAssetLoad);
      ctx.fill(fillRule);
      ctx.restore();
    }

    // Inner Shadows clipped inside shape
    if (visibleInnerShadows.length > 0) {
      const pad = Math.max(node.width, node.height, 200) + 500;
      for (const ish of visibleInnerShadows) {
        ctx.save();
        traceNodeShape(ctx, node);
        ctx.clip(fillRule);
        ctx.beginPath();
        ctx.rect(-pad, -pad, node.width + pad * 2, node.height + pad * 2);
        traceSubPath(ctx, node);
        ctx.fillStyle = '#000000';
        ctx.shadowColor = hexToRgba(ish.color, ish.opacity);
        ctx.shadowBlur = ish.blur;
        ctx.shadowOffsetX = ish.x;
        ctx.shadowOffsetY = ish.y;
        ctx.fill('evenodd');
        ctx.restore();
      }
    }
  }

  // Reset shadow & blur before children and strokes
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.filter = 'none';

  // Draw children (with optional clip or mask)
  if (isContainer && node.children.length > 0) {
    ctx.save();
    if (node.clipContent && node.type !== 'group') {
      traceNodeShape(ctx, node);
      ctx.clip();
    }

    // Check if first child is a mask
    const firstChild = page.nodes[node.children[0]];
    if (firstChild && firstChild.isMask && firstChild.visible) {
      ctx.save();
      const mm = getLocalMatrix(firstChild);
      ctx.transform(mm.a, mm.b, mm.c, mm.d, mm.e, mm.f);
      traceNodeShape(ctx, firstChild);
      ctx.restore();
      ctx.clip();
      for (let i = 1; i < node.children.length; i++) {
        renderNodeTree(ctx, page, node.children[i], viewportWorld, options);
      }
    } else {
      for (const cid of node.children) {
        renderNodeTree(ctx, page, cid, viewportWorld, options);
      }
    }
    ctx.restore();
  }

  // Layout grid overlay for frames & components (canvas only)
  if (
    !options.forExport &&
    (node.type === 'frame' || node.type === 'component' || node.type === 'instance') &&
    node.layoutGrids &&
    node.layoutGrids.length > 0
  ) {
    drawLayoutGrids(ctx, node);
  }

  // Draw strokes on top (supports per-side strokes on box nodes, cap/join/dash, center/inside/outside)
  if (node.type !== 'group' && node.type !== 'text' && node.strokes.length > 0) {
    const isBox =
      node.type === 'rect' ||
      node.type === 'frame' ||
      node.type === 'component' ||
      node.type === 'instance';
    for (const stroke of node.strokes) {
      if (!stroke.visible || stroke.width <= 0) continue;
      ctx.save();
      ctx.globalAlpha *= stroke.opacity;
      ctx.strokeStyle = stroke.color;
      ctx.lineCap = stroke.cap || 'round';
      ctx.lineJoin = stroke.join || 'round';
      if (stroke.dash && stroke.dash.length > 0) {
        ctx.setLineDash(stroke.dash);
      }

      const sides = stroke.sides;
      const customSides =
        isBox && sides && (!sides.top || !sides.right || !sides.bottom || !sides.left);

      if (customSides && sides) {
        const half = stroke.align === 'inside' ? stroke.width / 2 : stroke.align === 'outside' ? -stroke.width / 2 : 0;
        const w = node.width;
        const h = node.height;
        ctx.lineWidth = stroke.width;
        ctx.beginPath();
        if (sides.top) {
          ctx.moveTo(0, half);
          ctx.lineTo(w, half);
        }
        if (sides.right) {
          ctx.moveTo(w - half, 0);
          ctx.lineTo(w - half, h);
        }
        if (sides.bottom) {
          ctx.moveTo(w, h - half);
          ctx.lineTo(0, h - half);
        }
        if (sides.left) {
          ctx.moveTo(half, h);
          ctx.lineTo(half, 0);
        }
        ctx.stroke();
      } else if (stroke.align === 'inside') {
        traceNodeShape(ctx, node);
        ctx.clip(node.type === 'ellipse' && (node.donutRatio ?? 0) > 0 ? 'evenodd' : 'nonzero');
        traceNodeShape(ctx, node);
        ctx.lineWidth = stroke.width * 2;
        ctx.stroke();
      } else if (stroke.align === 'outside') {
        const pad = stroke.width * 2 + 20;
        ctx.beginPath();
        ctx.rect(-pad, -pad, node.width + pad * 2, node.height + pad * 2);
        traceSubPath(ctx, node);
        ctx.clip('evenodd');
        traceNodeShape(ctx, node);
        ctx.lineWidth = stroke.width * 2;
        ctx.stroke();
      } else {
        traceNodeShape(ctx, node);
        ctx.lineWidth = stroke.width;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawTextNode(ctx: CanvasRenderingContext2D, node: SceneNode): void {
  const fontSize = node.fontSize || 16;
  const fontWeight = node.fontWeight || 400;
  const fontFamily = node.fontFamily || 'IBM Plex Sans';
  const lineHeightPx = fontSize * (node.lineHeight || 1.35);
  const paraSpacing = node.paragraphSpacing || 0;
  const letterSpacing = node.letterSpacing || 0;

  ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", system-ui, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  const ctxWithSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in ctx) {
    ctxWithSpacing.letterSpacing = `${letterSpacing}px`;
  }

  const rawText = applyTextCaseTransform(node.text || '', node.textCase);
  const noWrap = node.textAutoResize === 'auto-width';
  let lines = wrapTextLinesRich(ctx, rawText, node.width, noWrap);

  // Measure font metrics for cross-browser vertical alignment
  const mFull = ctx.measureText('Hg');
  const fontAscent =
    typeof mFull.fontBoundingBoxAscent === 'number' && mFull.fontBoundingBoxAscent > 0
      ? mFull.fontBoundingBoxAscent
      : fontSize * 0.82;
  const fontDescent =
    typeof mFull.fontBoundingBoxDescent === 'number' && mFull.fontBoundingBoxDescent > 0
      ? mFull.fontBoundingBoxDescent
      : fontSize * 0.22;
  const mCap = ctx.measureText('H');
  const capHeight =
    typeof mCap.actualBoundingBoxAscent === 'number' && mCap.actualBoundingBoxAscent > 0
      ? mCap.actualBoundingBoxAscent
      : fontSize * 0.72;

  // Truncate overflowing lines with ellipsis when enabled
  if (node.textTruncate && node.height > 0) {
    const maxVisibleLines = Math.max(1, Math.floor((node.height + lineHeightPx * 0.15) / lineHeightPx));
    if (lines.length > maxVisibleLines) {
      lines = lines.slice(0, maxVisibleLines);
      const last = lines[lines.length - 1];
      let trimmed = last.text;
      while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > Math.max(8, node.width)) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[lines.length - 1] = { text: `${trimmed}…`, isParaEnd: true };
    }
  }

  // Compute y-offsets per line factoring paragraphSpacing
  const yOffsets: number[] = [];
  let accY = 0;
  for (let i = 0; i < lines.length; i++) {
    yOffsets.push(accY);
    accY += lineHeightPx + (lines[i].isParaEnd && i < lines.length - 1 ? paraSpacing : 0);
  }
  const multiLineSpan = yOffsets.length > 0 ? yOffsets[yOffsets.length - 1] : 0;
  const vAlign = node.textVerticalAlign || 'top';

  let firstBaselineY: number;
  if (vAlign === 'middle') {
    firstBaselineY = (node.height - multiLineSpan + capHeight) / 2;
  } else if (vAlign === 'bottom') {
    firstBaselineY = node.height - fontDescent - multiLineSpan;
  } else {
    firstBaselineY = fontAscent;
  }

  const hAlign = node.textAlign || 'left';
  ctx.textAlign = hAlign === 'justify' ? 'left' : hAlign;
  const alignX =
    hAlign === 'center' ? node.width / 2 : hAlign === 'right' ? node.width : 0;

  const visibleFills = node.fills.filter((f) => f.visible);
  const visibleStrokes = node.strokes.filter((s) => s.visible && s.width > 0);
  const fillsToDraw =
    visibleFills.length > 0
      ? visibleFills
      : [{ type: 'solid' as const, color: '#141518', opacity: 1, visible: true }];

  const renderLine = (
    lineInfo: TextLineInfo,
    y: number,
    drawWord: (str: string, x: number, baselineY: number) => void
  ) => {
    if (hAlign === 'justify' && !lineInfo.isParaEnd) {
      const words = lineInfo.text.trim().split(/\s+/);
      if (words.length > 1) {
        const wordWidths = words.map((w) => ctx.measureText(w).width);
        const totalWordsW = wordWidths.reduce((s, v) => s + v, 0);
        const spaceW = Math.max(2, (node.width - totalWordsW) / (words.length - 1));
        let curX = 0;
        for (let wi = 0; wi < words.length; wi++) {
          drawWord(words[wi], curX, y);
          curX += wordWidths[wi] + spaceW;
        }
        return;
      }
    }
    drawWord(lineInfo.text, alignX, y);
  };

  for (const fill of fillsToDraw) {
    ctx.save();
    ctx.globalAlpha *= fill.opacity;
    ctx.fillStyle = resolveFillStyle(ctx, fill, node.width, node.height);
    for (let i = 0; i < lines.length; i++) {
      const baselineY = firstBaselineY + yOffsets[i];
      renderLine(lines[i], baselineY, (s, x, y) => ctx.fillText(s, x, y));

      if (node.textDecoration && node.textDecoration !== 'none' && lines[i].text.length > 0) {
        const lw = ctx.measureText(lines[i].text).width;
        const lineStartX =
          hAlign === 'center'
            ? node.width / 2 - lw / 2
            : hAlign === 'right'
              ? node.width - lw
              : 0;
        const decW = hAlign === 'justify' && !lines[i].isParaEnd ? node.width : lw;
        const decY =
          node.textDecoration === 'underline'
            ? baselineY + Math.max(1.5, fontSize * 0.1)
            : baselineY - capHeight * 0.42;
        ctx.fillRect(lineStartX, decY, decW, Math.max(1, fontSize * 0.07));
      }
    }
    ctx.restore();
  }

  for (const st of visibleStrokes) {
    ctx.save();
    ctx.globalAlpha *= st.opacity;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = st.width;
    ctx.lineCap = st.cap || 'round';
    ctx.lineJoin = st.join || 'round';
    if (st.dash && st.dash.length > 0) ctx.setLineDash(st.dash);
    for (let i = 0; i < lines.length; i++) {
      const baselineY = firstBaselineY + yOffsets[i];
      renderLine(lines[i], baselineY, (s, x, y) => ctx.strokeText(s, x, y));
    }
    ctx.restore();
  }

  if ('letterSpacing' in ctx) {
    ctxWithSpacing.letterSpacing = '0px';
  }
}

function drawImageNode(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  forExport: boolean,
  onAssetLoad?: () => void
): void {
  if (!node.imageSrc) {
    ctx.fillStyle = '#D4D6DC';
    ctx.fillRect(0, 0, node.width, node.height);
    return;
  }
  const cached = getCachedImage(node.imageSrc, () => onAssetLoad?.());
  ctx.save();
  if (node.cornerRadius > 0) {
    traceNodeShape(ctx, node);
    ctx.clip();
  }
  const filterStr = buildImageFilterString(node.adjustments);
  if (filterStr !== 'none') {
    ctx.filter = filterStr;
  }
  if (cached.loaded) {
    const source = forExport ? cached.full : cached.display;
    ctx.drawImage(source, 0, 0, node.width, node.height);
  } else {
    ctx.fillStyle = '#D8DAE0';
    ctx.fillRect(0, 0, node.width, node.height);
  }
  ctx.restore();
}

export function renderMainCanvas(
  canvas: HTMLCanvasElement,
  page: Page,
  options: {
    showGrid: boolean;
    editingTextId: string | null;
    onAssetLoad: () => void;
    fadingDeletes?: {
      pageId: string;
      rootId: string;
      snapshotPage: Page;
      parentMatrix: Matrix2D | null;
      startTime: number;
      duration: number;
    }[];
  }
): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.width / dpr;
  const cssH = canvas.height / dpr;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Canvas background
  ctx.fillStyle = page.background || '#E8E9EC';
  ctx.fillRect(0, 0, cssW, cssH);

  // Subtle pixel/dot grid when enabled or zoomed in closely
  if (options.showGrid || page.camera.zoom >= 8) {
    drawGrid(ctx, page.camera, cssW, cssH, page.camera.zoom >= 8 ? 1 : 16);
  }

  // World transform
  ctx.translate(page.camera.x, page.camera.y);
  ctx.scale(page.camera.zoom, page.camera.zoom);

  const viewportWorld: Rect2D = {
    x: -page.camera.x / page.camera.zoom,
    y: -page.camera.y / page.camera.zoom,
    width: cssW / page.camera.zoom,
    height: cssH / page.camera.zoom,
  };

  for (const rootId of page.rootIds) {
    renderNodeTree(ctx, page, rootId, viewportWorld, {
      editingTextId: options.editingTextId,
      onAssetLoad: options.onAssetLoad,
    });
  }

  if (options.fadingDeletes && options.fadingDeletes.length > 0) {
    const now = performance.now();
    for (const entry of options.fadingDeletes) {
      if (entry.pageId !== page.id) continue;
      const t = Math.max(0, Math.min(1, (now - entry.startTime) / entry.duration));
      if (t >= 1) continue;
      const alpha = 1 - t * (2 - t);
      ctx.save();
      ctx.globalAlpha *= alpha;
      if (entry.parentMatrix) {
        const pm = entry.parentMatrix;
        ctx.transform(pm.a, pm.b, pm.c, pm.d, pm.e, pm.f);
      }
      renderNodeTree(ctx, entry.snapshotPage, entry.rootId, viewportWorld, {
        editingTextId: null,
        onAssetLoad: options.onAssetLoad,
      });
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  cssW: number,
  cssH: number,
  stepWorld: number
): void {
  const stepScreen = stepWorld * camera.zoom;
  if (stepScreen < 6) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(128, 134, 148, 0.16)';
  ctx.lineWidth = 1;
  const startX = ((camera.x % stepScreen) + stepScreen) % stepScreen;
  const startY = ((camera.y % stepScreen) + stepScreen) % stepScreen;
  ctx.beginPath();
  for (let x = startX; x < cssW; x += stepScreen) {
    const px = Math.round(x) + 0.5;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, cssH);
  }
  for (let y = startY; y < cssH; y += stepScreen) {
    const py = Math.round(y) + 0.5;
    ctx.moveTo(0, py);
    ctx.lineTo(cssW, py);
  }
  ctx.stroke();
  ctx.restore();
}

export interface OverlayRenderState {
  page: Page;
  selectedIds: string[];
  hoveredId: string | null;
  guides: GuideLine[];
  marquee: Rect2D | null;
  lassoPoints?: Point2D[] | null;
  pencilPoints?: Point2D[] | null;
  rulerLine?: { start: Point2D; end: Point2D } | null;
  activeTool: ToolType;
  editingPathId: string | null;
  selectedPathPointIdx: number | null;
  penDraft: { points: PathPoint[] } | null;
  pointerScreen: Point2D | null;
  brushSize: number;
  accentColor: string;
  inspectorTab?: 'design' | 'prototype' | 'inspect';
  prototypeDraft?: { sourceId: string; currentWorld: Point2D } | null;
}

export function renderOverlayCanvas(
  canvas: HTMLCanvasElement,
  ov: OverlayRenderState
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.width / dpr;
  const cssH = canvas.height / dpr;
  const { page, camera } = { page: ov.page, camera: ov.page.camera };
  const accent = ov.accentColor || '#0B63F6';

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // Draw top-level frame / component labels (and Flow start badge in Prototype mode)
  ctx.font = '500 11px "IBM Plex Sans", system-ui, sans-serif';
  for (const rid of page.rootIds) {
    const n = page.nodes[rid];
    if (!n || !n.visible) continue;
    if (n.type !== 'frame' && n.type !== 'component') continue;
    const isSel = ov.selectedIds.includes(rid);
    const pt = worldToScreen(n.x, n.y, camera);
    if (pt.x > cssW + 200 || pt.y > cssH + 200 || pt.x + n.width * camera.zoom < -200) continue;
    if (ov.inspectorTab === 'prototype' && page.prototypeStartFrameId === rid) {
      drawDimensionTag(ctx, Math.round(pt.x) + 26, Math.round(pt.y) - 12, '▶ Flow', accent);
      ctx.fillStyle = isSel ? accent : '#6E7382';
      ctx.fillText(n.name, Math.round(pt.x) + 58, Math.round(pt.y) - 8);
    } else {
      ctx.fillStyle = isSel ? accent : n.type === 'component' ? '#7B4CE2' : '#6E7382';
      ctx.fillText(n.name, Math.round(pt.x), Math.round(pt.y) - 6);
    }
  }

  // Hover highlight
  if (ov.hoveredId && !ov.selectedIds.includes(ov.hoveredId)) {
    const hNode = page.nodes[ov.hoveredId];
    if (hNode && hNode.visible) {
      const corners = getWorldCorners(page, ov.hoveredId).map((c) =>
        worldToScreen(c.x, c.y, camera)
      );
      if (corners.length === 4) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  // Selection outline + handles
  if (ov.selectedIds.length === 1) {
    const node = page.nodes[ov.selectedIds[0]];
    if (node && node.visible) {
      const m = getWorldMatrix(page, node.id);
      const toScreen = (lx: number, ly: number) => {
        const w = applyMatrix(m, { x: lx, y: ly });
        return worldToScreen(w.x, w.y, camera);
      };

      const isComponent = node.type === 'component' || node.type === 'instance';
      const selColor = isComponent ? '#7B4CE2' : accent;

      const c0 = toScreen(0, 0);
      const c1 = toScreen(node.width, 0);
      const c2 = toScreen(node.width, node.height);
      const c3 = toScreen(0, node.height);

      ctx.strokeStyle = selColor;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(c0.x, c0.y);
      ctx.lineTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.closePath();
      ctx.stroke();

      // Dimension badge below selected object
      const bBottom = Math.max(c0.y, c1.y, c2.y, c3.y);
      const bCenterX = (Math.min(c0.x, c1.x, c2.x, c3.x) + Math.max(c0.x, c1.x, c2.x, c3.x)) / 2;
      drawDimensionTag(
        ctx,
        bCenterX,
        bBottom + 16,
        `${Math.round(node.width)} × ${Math.round(node.height)}`,
        selColor
      );

      if (!node.locked && ov.editingPathId !== node.id) {
        // 8 square handles (sharp corners)
        const hs = ENGINE_CONSTANTS.HANDLE_SIZE;
        const pts = [
          c0,
          toScreen(node.width / 2, 0),
          c1,
          toScreen(node.width, node.height / 2),
          c2,
          toScreen(node.width / 2, node.height),
          c3,
          toScreen(0, node.height / 2),
        ];
        for (const p of pts) {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1.25;
          ctx.fillRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
          ctx.strokeRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
        }

        // Corner radius handle
        if (
          (node.type === 'rect' || node.type === 'frame' || node.type === 'component') &&
          node.width * camera.zoom >= 44 &&
          node.height * camera.zoom >= 44
        ) {
          const rOffset = Math.max(
            12,
            Math.min(node.cornerRadius, Math.min(node.width, node.height) / 2) * camera.zoom
          );
          const rWorld = Math.max(
            12 / camera.zoom,
            Math.min(node.width / 2 - 4 / camera.zoom, rOffset / camera.zoom)
          );
          const rp = toScreen(rWorld, rWorld);
          drawRoundHandle(ctx, rp.x, rp.y, selColor);
        }

        // Star inner radius handle
        if (node.type === 'star' && node.width * camera.zoom >= 36) {
          const ratio = node.innerRadius || 0.42;
          const angle = -Math.PI / 2 + Math.PI / Math.max(3, node.sides || 5);
          const sp = toScreen(
            node.width / 2 + Math.cos(angle) * (node.width / 2) * ratio,
            node.height / 2 + Math.sin(angle) * (node.height / 2) * ratio
          );
          drawRoundHandle(ctx, sp.x, sp.y, selColor);
        }

        // Polygon sides handle
        if (node.type === 'polygon' && node.width * camera.zoom >= 40) {
          const pp = toScreen(node.width * 0.78, node.height * 0.22);
          drawRoundHandle(ctx, pp.x, pp.y, selColor);
        }

        // Auto Layout on-canvas gap & padding handles
        if (
          (node.type === 'frame' || node.type === 'component') &&
          node.autoLayout &&
          node.autoLayout.mode !== 'none'
        ) {
          const al = node.autoLayout;
          ctx.strokeStyle = '#E53973';
          ctx.lineWidth = 1.5;
          if (node.children.length >= 2) {
            const ch0 = page.nodes[node.children[0]];
            const ch1 = page.nodes[node.children[1]];
            if (ch0 && ch1) {
              const gx =
                al.mode === 'horizontal' ? (ch0.x + ch0.width + ch1.x) / 2 : node.width / 2;
              const gy =
                al.mode === 'vertical' ? (ch0.y + ch0.height + ch1.y) / 2 : node.height / 2;
              const gp = toScreen(gx, gy);
              ctx.beginPath();
              if (al.mode === 'horizontal') {
                ctx.moveTo(gp.x, gp.y - 7);
                ctx.lineTo(gp.x, gp.y + 7);
              } else {
                ctx.moveTo(gp.x - 7, gp.y);
                ctx.lineTo(gp.x + 7, gp.y);
              }
              ctx.stroke();
            }
          }
          const padL = toScreen(Math.max(8 / camera.zoom, al.paddingLeft / 2), node.height / 2);
          ctx.beginPath();
          ctx.moveTo(padL.x, padL.y - 6);
          ctx.lineTo(padL.x, padL.y + 6);
          ctx.stroke();

          const padT = toScreen(node.width / 2, Math.max(8 / camera.zoom, al.paddingTop / 2));
          ctx.beginPath();
          ctx.moveTo(padT.x - 6, padT.y);
          ctx.lineTo(padT.x + 6, padT.y);
          ctx.stroke();
        }

        // Frame Constraint pin guides (when inside a non-Auto-Layout frame/component)
        if (ov.inspectorTab !== 'prototype' && node.parentId) {
          const parent = page.nodes[node.parentId];
          if (
            parent &&
            (parent.type === 'frame' || parent.type === 'component') &&
            (!parent.autoLayout || parent.autoLayout.mode === 'none')
          ) {
            const c = node.constraints || { horizontal: 'left', vertical: 'top' };
            const pm = getWorldMatrix(page, parent.id);
            const pToScreen = (lx: number, ly: number) => {
              const w = applyMatrix(pm, { x: lx, y: ly });
              return worldToScreen(w.x, w.y, camera);
            };
            ctx.save();
            ctx.strokeStyle = selColor;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            const midY = node.y + node.height / 2;
            const midX = node.x + node.width / 2;
            if (c.horizontal === 'left' || c.horizontal === 'left-right') {
              const a = pToScreen(0, midY);
              const b = pToScreen(node.x, midY);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            if (c.horizontal === 'right' || c.horizontal === 'left-right') {
              const a = pToScreen(node.x + node.width, midY);
              const b = pToScreen(parent.width, midY);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            if (c.vertical === 'top' || c.vertical === 'top-bottom') {
              const a = pToScreen(midX, 0);
              const b = pToScreen(midX, node.y);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            if (c.vertical === 'bottom' || c.vertical === 'top-bottom') {
              const a = pToScreen(midX, node.y + node.height);
              const b = pToScreen(midX, parent.height);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Prototype Noodle Handle (+) on right edge when Prototype tab is active
        if (ov.inspectorTab === 'prototype') {
          const handlePt = toScreen(node.width, node.height / 2);
          ctx.save();
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.arc(handlePt.x + 10, handlePt.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(handlePt.x + 6.5, handlePt.y);
          ctx.lineTo(handlePt.x + 13.5, handlePt.y);
          ctx.moveTo(handlePt.x + 10, handlePt.y - 3.5);
          ctx.lineTo(handlePt.x + 10, handlePt.y + 3.5);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  } else if (ov.selectedIds.length > 1) {
    // Multi-selection individual outlines + combined AABB handles
    for (const id of ov.selectedIds) {
      const corners = getWorldCorners(page, id).map((c) => worldToScreen(c.x, c.y, camera));
      if (corners.length === 4) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
        ctx.closePath();
        ctx.stroke();
      }
    }
    const bounds = getSelectionBounds(page, ov.selectedIds);
    if (bounds) {
      const tl = worldToScreen(bounds.x, bounds.y, camera);
      const br = worldToScreen(bounds.x + bounds.width, bounds.y + bounds.height, camera);
      const w = br.x - tl.x;
      const h = br.y - tl.y;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(tl.x, tl.y, w, h);

      const hs = ENGINE_CONSTANTS.HANDLE_SIZE;
      const pts = [
        { x: tl.x, y: tl.y },
        { x: tl.x + w / 2, y: tl.y },
        { x: br.x, y: tl.y },
        { x: br.x, y: tl.y + h / 2 },
        { x: br.x, y: br.y },
        { x: tl.x + w / 2, y: br.y },
        { x: tl.x, y: br.y },
        { x: tl.x, y: tl.y + h / 2 },
      ];
      for (const p of pts) {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = accent;
        ctx.fillRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
        ctx.strokeRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
      }
      drawDimensionTag(
        ctx,
        tl.x + w / 2,
        br.y + 16,
        `${Math.round(bounds.width)} × ${Math.round(bounds.height)}`,
        accent
      );
    }
  }

  // Vector Path Point Editing overlay
  if (ov.editingPathId) {
    const pNode = page.nodes[ov.editingPathId];
    if (pNode && pNode.type === 'path' && pNode.points) {
      const m = getWorldMatrix(page, pNode.id);
      const toScreen = (lx: number, ly: number) => {
        const w = applyMatrix(m, { x: lx, y: ly });
        return worldToScreen(w.x, w.y, camera);
      };
      pNode.points.forEach((pt, idx) => {
        const sp = toScreen(pt.x, pt.y);
        const isSelPt = ov.selectedPathPointIdx === idx;
        // Draw bezier handles
        if (pt.inX || pt.inY) {
          const hp = toScreen(pt.x + (pt.inX || 0), pt.y + (pt.inY || 0));
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(hp.x, hp.y);
          ctx.stroke();
          drawRoundHandle(ctx, hp.x, hp.y, accent);
        }
        if (pt.outX || pt.outY) {
          const hp = toScreen(pt.x + (pt.outX || 0), pt.y + (pt.outY || 0));
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(hp.x, hp.y);
          ctx.stroke();
          drawRoundHandle(ctx, hp.x, hp.y, accent);
        }
        ctx.fillStyle = isSelPt ? accent : '#FFFFFF';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.fillRect(sp.x - 4, sp.y - 4, 8, 8);
        ctx.strokeRect(sp.x - 4, sp.y - 4, 8, 8);
      });
    }
  }

  // Pen tool active draft path
  if (ov.penDraft && ov.penDraft.points.length > 0) {
    const pts = ov.penDraft.points;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const s0 = worldToScreen(pts[0].x, pts[0].y, camera);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const c1 = worldToScreen(p0.x + (p0.outX || 0), p0.y + (p0.outY || 0), camera);
      const c2 = worldToScreen(p1.x + (p1.inX || 0), p1.y + (p1.inY || 0), camera);
      const sp1 = worldToScreen(p1.x, p1.y, camera);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, sp1.x, sp1.y);
    }
    if (ov.pointerScreen) {
      ctx.lineTo(ov.pointerScreen.x, ov.pointerScreen.y);
    }
    ctx.stroke();

    for (const pt of pts) {
      const sp = worldToScreen(pt.x, pt.y, camera);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.fillRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
      ctx.strokeRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
    }
  }

  // Prototype Flow Noodles (when Prototype tab is active)
  if (ov.inspectorTab === 'prototype') {
    const drawNoodle = (
      sx: number,
      sy: number,
      tx: number,
      ty: number,
      highlighted: boolean,
      dashed = false
    ) => {
      ctx.save();
      ctx.strokeStyle = highlighted ? accent : 'rgba(11, 99, 246, 0.55)';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = highlighted ? 2 : 1.5;
      if (dashed) ctx.setLineDash([4, 4]);
      const dx = Math.max(40, Math.abs(tx - sx) * 0.45);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + dx, sy, tx - dx, ty, tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      // Start circle
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Arrowhead at target
      const angle = Math.atan2(ty - sy, tx - (tx - dx));
      const headLen = 8;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - Math.cos(angle - 0.45) * headLen, ty - Math.sin(angle - 0.45) * headLen);
      ctx.lineTo(tx - Math.cos(angle + 0.45) * headLen, ty - Math.sin(angle + 0.45) * headLen);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    for (const srcNode of Object.values(page.nodes)) {
      if (!srcNode.visible || !srcNode.interactions || srcNode.interactions.length === 0) continue;
      const sb = getWorldBounds(page, srcNode.id);
      const startPt = worldToScreen(sb.x + sb.width, sb.y + sb.height / 2, camera);
      const isHighlighted = ov.selectedIds.includes(srcNode.id);
      for (const inter of srcNode.interactions) {
        if (!inter.targetFrameId) continue;
        const tgt = page.nodes[inter.targetFrameId];
        if (!tgt || !tgt.visible) continue;
        const tb = getWorldBounds(page, tgt.id);
        const endPt = worldToScreen(tb.x, tb.y + tb.height / 2, camera);
        drawNoodle(startPt.x, startPt.y, endPt.x, endPt.y, isHighlighted);
      }
    }

    if (ov.prototypeDraft && page.nodes[ov.prototypeDraft.sourceId]) {
      const sb = getWorldBounds(page, ov.prototypeDraft.sourceId);
      const startPt = worldToScreen(sb.x + sb.width, sb.y + sb.height / 2, camera);
      const endPt = worldToScreen(
        ov.prototypeDraft.currentWorld.x,
        ov.prototypeDraft.currentWorld.y,
        camera
      );
      drawNoodle(startPt.x, startPt.y, endPt.x, endPt.y, true, true);
    }
  }

  // Smart Guides & Distance Measurements (Redlines)
  if (ov.guides.length > 0) {
    for (const g of ov.guides) {
      const isExt = g.kind === 'measure-ext';
      const isMeasure = g.kind === 'measure' || isExt;
      ctx.save();
      ctx.strokeStyle = isExt ? 'rgba(229, 57, 115, 0.5)' : isMeasure ? '#E53973' : '#F24822';
      ctx.lineWidth = 1;
      if (isExt) ctx.setLineDash([3, 3]);
      ctx.beginPath();
      if (g.orientation === 'v') {
        const p1 = worldToScreen(g.position, g.start, camera);
        const p2 = worldToScreen(g.position, g.end, camera);
        const x = Math.round(p1.x) + 0.5;
        ctx.moveTo(x, p1.y);
        ctx.lineTo(x, p2.y);
        if (isMeasure && !isExt) {
          ctx.moveTo(x - 3.5, Math.round(p1.y) + 0.5);
          ctx.lineTo(x + 3.5, Math.round(p1.y) + 0.5);
          ctx.moveTo(x - 3.5, Math.round(p2.y) + 0.5);
          ctx.lineTo(x + 3.5, Math.round(p2.y) + 0.5);
        }
        ctx.stroke();
        if (g.distance !== undefined) {
          drawDimensionTag(ctx, x + 20, (p1.y + p2.y) / 2, `${g.distance}px`, '#E53973');
        }
      } else {
        const p1 = worldToScreen(g.start, g.position, camera);
        const p2 = worldToScreen(g.end, g.position, camera);
        const y = Math.round(p1.y) + 0.5;
        ctx.moveTo(p1.x, y);
        ctx.lineTo(p2.x, y);
        if (isMeasure && !isExt) {
          ctx.moveTo(Math.round(p1.x) + 0.5, y - 3.5);
          ctx.lineTo(Math.round(p1.x) + 0.5, y + 3.5);
          ctx.moveTo(Math.round(p2.x) + 0.5, y - 3.5);
          ctx.lineTo(Math.round(p2.x) + 0.5, y + 3.5);
        }
        ctx.stroke();
        if (g.distance !== undefined) {
          drawDimensionTag(ctx, (p1.x + p2.x) / 2, y - 12, `${g.distance}px`, '#E53973');
        }
      }
      ctx.restore();
    }
  }

  // Marquee selection box
  if (ov.marquee) {
    const tl = worldToScreen(ov.marquee.x, ov.marquee.y, camera);
    const br = worldToScreen(
      ov.marquee.x + ov.marquee.width,
      ov.marquee.y + ov.marquee.height,
      camera
    );
    ctx.fillStyle = 'rgba(11, 99, 246, 0.1)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }

  // Freehand Lasso selection polygon
  if (ov.lassoPoints && ov.lassoPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.fillStyle = 'rgba(11, 99, 246, 0.08)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    const s0 = worldToScreen(ov.lassoPoints[0].x, ov.lassoPoints[0].y, camera);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 1; i < ov.lassoPoints.length; i++) {
      const sp = worldToScreen(ov.lassoPoints[i].x, ov.lassoPoints[i].y, camera);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Freehand Vector Pencil live stroke preview
  if (ov.pencilPoints && ov.pencilPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const s0 = worldToScreen(ov.pencilPoints[0].x, ov.pencilPoints[0].y, camera);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 1; i < ov.pencilPoints.length; i++) {
      const sp = worldToScreen(ov.pencilPoints[i].x, ov.pencilPoints[i].y, camera);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Interactive Measure Ruler overlay
  if (ov.rulerLine) {
    const a = worldToScreen(ov.rulerLine.start.x, ov.rulerLine.start.y, camera);
    const b = worldToScreen(ov.rulerLine.end.x, ov.rulerLine.end.y, camera);
    const dx = ov.rulerLine.end.x - ov.rulerLine.start.x;
    const dy = ov.rulerLine.end.y - ov.rulerLine.start.y;
    const dist = Math.round(Math.hypot(dx, dy));
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

    ctx.save();
    // Subtle orthogonal projection legs
    ctx.strokeStyle = 'rgba(229, 57, 115, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Primary measurement vector
    ctx.setLineDash([]);
    ctx.strokeStyle = '#E53973';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    for (const pt of [a, b]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E53973';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawDimensionTag(
      ctx,
      (a.x + b.x) / 2,
      (a.y + b.y) / 2 - 14,
      `${dist}px · ${deg}° (${Math.round(Math.abs(dx))}×${Math.round(Math.abs(dy))})`,
      '#E53973'
    );
    ctx.restore();
  }

  // Brush / Eraser cursor ring
  if ((ov.activeTool === 'brush' || ov.activeTool === 'eraser') && ov.pointerScreen) {
    const r = Math.max(2, (ov.brushSize * camera.zoom) / 2);
    ctx.strokeStyle = ov.activeTool === 'eraser' ? '#E53973' : accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(ov.pointerScreen.x, ov.pointerScreen.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRoundHandle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawDimensionTag(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  bg: string
): void {
  ctx.save();
  ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
  const tw = ctx.measureText(text).width;
  const padX = 5;
  const h = 16;
  const w = tw + padX * 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), h, 3);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, Math.round(cx), Math.round(cy + 0.5));
  ctx.restore();
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return hex;
}

export function sampleCanvasHex(
  canvas: HTMLCanvasElement,
  screenX: number,
  screenY: number
): string | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const dpr = window.devicePixelRatio || 1;
  const px = Math.max(0, Math.min(canvas.width - 1, Math.round(screenX * dpr)));
  const py = Math.max(0, Math.min(canvas.height - 1, Math.round(screenY * dpr)));
  const data = ctx.getImageData(px, py, 1, 1).data;
  const toHex = (v: number) => v.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(data[0])}${toHex(data[1])}${toHex(data[2])}`;
}
