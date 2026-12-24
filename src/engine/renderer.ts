import {
  Camera,
  DropShadowEffect,
  isTextCapableShape,
  Page,
  Rect2D,
  SceneNode,
} from './types';
import {
  getLocalMatrix,
  getWorldBounds,
  Matrix2D,
  rectsIntersect,
} from './math';
import { hexToRgba } from './colorUtils';
import {
  buildImageFilterString,
  getCachedImage,
  getOrCreateRasterCanvas,
} from './renderer/rasterCache';
import { resolveFillStyle, traceNodeShape, traceSubPath } from './renderer/fillAndShape';
import { drawTextNode } from './renderer/textRenderer';

export {
  getOrCreateRasterCanvas,
  paintRasterStroke,
  serializeRasterCanvas,
  getCachedImage,
  buildImageFilterString,
} from './renderer/rasterCache';
export { traceSubPath, traceNodeShape, resolveFillStyle } from './renderer/fillAndShape';
export {
  applyTextCaseTransform,
  wrapTextLinesRich,
  wrapTextLines,
  getShapeTextBox,
  resolveShapeTextColor,
  type TextLineInfo,
} from './renderer/textRenderer';
export { renderOverlayCanvas, type OverlayRenderState } from './renderer/overlayRenderer';
export { hexToRgba } from './colorUtils';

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

  // Draw centered shape label text if present
  if (
    isTextCapableShape(node.type) &&
    node.text &&
    node.text.length > 0 &&
    options.editingTextId !== node.id
  ) {
    ctx.save();
    traceNodeShape(ctx, node);
    ctx.clip(node.type === 'ellipse' && (node.donutRatio ?? 0) > 0 ? 'evenodd' : 'nonzero');
    if (node.flipX || node.flipY) {
      ctx.translate(node.flipX ? node.width : 0, node.flipY ? node.height : 0);
      ctx.scale(node.flipX ? -1 : 1, node.flipY ? -1 : 1);
    }
    drawTextNode(ctx, node);
    ctx.restore();
  }

  ctx.restore();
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

