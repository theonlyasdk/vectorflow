import { FillStyle, SceneNode } from '../types';
import { DEG_TO_RAD, getPolygonVertices, getStarVertices } from '../math';
import { hexToRgba } from '../colorUtils';
import { getCachedImage } from './rasterCache';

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

