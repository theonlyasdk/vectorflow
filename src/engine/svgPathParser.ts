import type { FillStyle, PathPoint, SceneNode, StrokeStyle } from './types.ts';

export interface ParsedSvgPath {
  points: PathPoint[];
  closed: boolean;
  minX: number;
  minY: number;
  width: number;
  height: number;
}

const CMD_RE = /([a-zA-Z])|([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/g;

function tokenizePath(d: string): (string | number)[] {
  const tokens: (string | number)[] = [];
  let match: RegExpExecArray | null;
  CMD_RE.lastIndex = 0;
  while ((match = CMD_RE.exec(d)) !== null) {
    if (match[1]) tokens.push(match[1]);
    else if (match[2]) tokens.push(Number(match[2]));
  }
  return tokens;
}

/**
 * Convert an SVG elliptical arc (x1, y1 -> x2, y2) into cubic Bezier segments.
 * Implements the W3C SVG F.6.5/F.6.6 parameterization.
 */
function arcToCubicSegments(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number
): Array<[number, number, number, number, number, number]> {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]];

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  let rxSq = rx * rx;
  let rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
    rxSq = rx * rx;
    rySq = ry * ry;
  }

  const sign = largeArc === sweep ? -1 : 1;
  const num = Math.max(0, rxSq * rySq - rxSq * y1pSq - rySq * x1pSq);
  const den = rxSq * y1pSq + rySq * x1pSq;
  const coef = den === 0 ? 0 : sign * Math.sqrt(num / den);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const cos = len === 0 ? 1 : Math.max(-1, Math.min(1, dot / len));
    const ang = Math.acos(cos);
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );
  if (sweep === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep === 1 && dTheta < 0) dTheta += 2 * Math.PI;

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segs;
  const t = (4 / 3) * Math.tan(delta / 4);

  const out: Array<[number, number, number, number, number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const a1 = theta1 + i * delta;
    const a2 = theta1 + (i + 1) * delta;
    const cos1 = Math.cos(a1);
    const sin1 = Math.sin(a1);
    const cos2 = Math.cos(a2);
    const sin2 = Math.sin(a2);

    const p1x = cos1 - t * sin1;
    const p1y = sin1 + t * cos1;
    const p2x = cos2 + t * sin2;
    const p2y = sin2 - t * cos2;

    const mapPt = (px: number, py: number): [number, number] => [
      cx + cosPhi * rx * px - sinPhi * ry * py,
      cy + sinPhi * rx * px + cosPhi * ry * py,
    ];

    const [c1x, c1y] = mapPt(p1x, p1y);
    const [c2x, c2y] = mapPt(p2x, p2y);
    const [ex, ey] = mapPt(cos2, sin2);
    out.push([c1x, c1y, c2x, c2y, ex, ey]);
  }
  return out;
}

/**
 * Parse an SVG path `d` string into VectorFlow `PathPoint[]`, normalized to (0,0)
 * if `normalizeToOrigin` is true (default true for PathNode local coords).
 */
export function parseSvgPathToPoints(
  d: string,
  normalizeToOrigin = true
): ParsedSvgPath {
  const tokens = tokenizePath(d);
  const points: PathPoint[] = [];
  let closed = false;

  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCpX: number | null = null;
  let lastCpY: number | null = null;
  let lastCmd = '';

  const num = (): number => {
    const v = tokens[i++];
    return typeof v === 'number' ? v : 0;
  };
  const hasNum = (): boolean => i < tokens.length && typeof tokens[i] === 'number';

  const pushSegment = (
    c1x: number | undefined,
    c1y: number | undefined,
    c2x: number | undefined,
    c2y: number | undefined,
    nx: number,
    ny: number
  ) => {
    if (points.length === 0) {
      points.push({ x: cx, y: cy, cornerType: 'sharp' });
    }
    const prev = points[points.length - 1];
    if (c1x !== undefined && c1y !== undefined) {
      prev.outX = c1x - prev.x;
      prev.outY = c1y - prev.y;
      prev.cornerType = 'asymmetric';
    }
    const nextPt: PathPoint = {
      x: nx,
      y: ny,
      cornerType: c2x !== undefined && c2y !== undefined ? 'asymmetric' : 'sharp',
    };
    if (c2x !== undefined && c2y !== undefined) {
      nextPt.inX = c2x - nx;
      nextPt.inY = c2y - ny;
    }
    points.push(nextPt);
    cx = nx;
    cy = ny;
  };

  while (i < tokens.length) {
    if (typeof tokens[i] === 'string') {
      cmd = tokens[i++] as string;
    } else if (!cmd) {
      i++;
      continue;
    }

    const isRel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'Z') {
      closed = true;
      cx = sx;
      cy = sy;
      lastCpX = null;
      lastCpY = null;
      lastCmd = upper;
      continue;
    }

    if (!hasNum()) {
      cmd = '';
      continue;
    }

    switch (upper) {
      case 'M': {
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        cx = nx;
        cy = ny;
        sx = nx;
        sy = ny;
        if (points.length === 0) {
          points.push({ x: nx, y: ny, cornerType: 'sharp' });
        } else {
          points.push({ x: nx, y: ny, cornerType: 'sharp' });
        }
        lastCpX = null;
        lastCpY = null;
        cmd = isRel ? 'l' : 'L';
        break;
      }
      case 'L': {
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        pushSegment(undefined, undefined, undefined, undefined, nx, ny);
        lastCpX = null;
        lastCpY = null;
        break;
      }
      case 'H': {
        const nx = (isRel ? cx : 0) + num();
        pushSegment(undefined, undefined, undefined, undefined, nx, cy);
        lastCpX = null;
        lastCpY = null;
        break;
      }
      case 'V': {
        const ny = (isRel ? cy : 0) + num();
        pushSegment(undefined, undefined, undefined, undefined, cx, ny);
        lastCpX = null;
        lastCpY = null;
        break;
      }
      case 'C': {
        const c1x = (isRel ? cx : 0) + num();
        const c1y = (isRel ? cy : 0) + num();
        const c2x = (isRel ? cx : 0) + num();
        const c2y = (isRel ? cy : 0) + num();
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        pushSegment(c1x, c1y, c2x, c2y, nx, ny);
        lastCpX = c2x;
        lastCpY = c2y;
        break;
      }
      case 'S': {
        const c1x =
          (lastCmd === 'C' || lastCmd === 'S') && lastCpX !== null
            ? 2 * cx - lastCpX
            : cx;
        const c1y =
          (lastCmd === 'C' || lastCmd === 'S') && lastCpY !== null
            ? 2 * cy - lastCpY
            : cy;
        const c2x = (isRel ? cx : 0) + num();
        const c2y = (isRel ? cy : 0) + num();
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        pushSegment(c1x, c1y, c2x, c2y, nx, ny);
        lastCpX = c2x;
        lastCpY = c2y;
        break;
      }
      case 'Q': {
        const qx = (isRel ? cx : 0) + num();
        const qy = (isRel ? cy : 0) + num();
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        const c1x = cx + (2 / 3) * (qx - cx);
        const c1y = cy + (2 / 3) * (qy - cy);
        const c2x = nx + (2 / 3) * (qx - nx);
        const c2y = ny + (2 / 3) * (qy - ny);
        pushSegment(c1x, c1y, c2x, c2y, nx, ny);
        lastCpX = qx;
        lastCpY = qy;
        break;
      }
      case 'T': {
        const qx: number =
          (lastCmd === 'Q' || lastCmd === 'T') && lastCpX !== null
            ? 2 * cx - lastCpX
            : cx;
        const qy: number =
          (lastCmd === 'Q' || lastCmd === 'T') && lastCpY !== null
            ? 2 * cy - lastCpY
            : cy;
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        const c1x = cx + (2 / 3) * (qx - cx);
        const c1y = cy + (2 / 3) * (qy - cy);
        const c2x = nx + (2 / 3) * (qx - nx);
        const c2y = ny + (2 / 3) * (qy - ny);
        pushSegment(c1x, c1y, c2x, c2y, nx, ny);
        lastCpX = qx;
        lastCpY = qy;
        break;
      }
      case 'A': {
        const rx = num();
        const ry = num();
        const rot = num();
        const largeArc = num();
        const sweep = num();
        const nx = (isRel ? cx : 0) + num();
        const ny = (isRel ? cy : 0) + num();
        const segs = arcToCubicSegments(cx, cy, rx, ry, rot, largeArc, sweep, nx, ny);
        for (const [c1x, c1y, c2x, c2y, ex, ey] of segs) {
          pushSegment(c1x, c1y, c2x, c2y, ex, ey);
        }
        lastCpX = null;
        lastCpY = null;
        break;
      }
      default:
        i++;
        break;
    }
    lastCmd = upper;
  }

  if (points.length === 0) {
    return { points: [], closed: false, minX: 0, minY: 0, width: 0, height: 0 };
  }

  // If closed and last point equals first point, merge its incoming handle into points[0]
  if (closed && points.length > 1) {
    const first = points[0];
    const last = points[points.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 0.01) {
      if (last.inX !== undefined && last.inY !== undefined) {
        first.inX = last.inX;
        first.inY = last.inY;
        first.cornerType = 'asymmetric';
      }
      points.pop();
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);

  if (normalizeToOrigin) {
    for (const p of points) {
      p.x -= minX;
      p.y -= minY;
    }
  }

  return { points, closed, minX, minY, width, height };
}

function parseAttrs(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1]] = m[2] ?? m[3] ?? '';
  }
  return attrs;
}

function normalizeColor(c: string | undefined): string | null {
  if (!c || c === 'none' || c === 'transparent') return null;
  if (/^#[0-9a-fA-F]{3}$/.test(c)) {
    return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(c)) return c.toUpperCase();
  if (/^#[0-9a-fA-F]{8}$/.test(c)) return c.slice(0, 7).toUpperCase();
  if (c.toLowerCase() === 'currentcolor' || c.toLowerCase() === 'black') return '#141518';
  if (c.toLowerCase() === 'white') return '#FFFFFF';
  return c;
}

function buildFillsAndStrokes(attrs: Record<string, string>): {
  fills: FillStyle[];
  strokes: StrokeStyle[];
} {
  const fillCol = normalizeColor(attrs.fill);
  const fillOp = attrs['fill-opacity'] !== undefined ? Number(attrs['fill-opacity']) : 1;
  const fills: FillStyle[] =
    attrs.fill === 'none'
      ? []
      : [
          {
            type: 'solid',
            color: fillCol ?? '#141518',
            opacity: Number.isFinite(fillOp) ? Math.max(0, Math.min(1, fillOp)) : 1,
            visible: true,
          },
        ];

  const strokeCol = normalizeColor(attrs.stroke);
  const strokeW = attrs['stroke-width'] !== undefined ? Number(attrs['stroke-width']) : 1.5;
  const strokeOp = attrs['stroke-opacity'] !== undefined ? Number(attrs['stroke-opacity']) : 1;
  const strokes: StrokeStyle[] =
    strokeCol && attrs.stroke !== 'none'
      ? [
          {
            color: strokeCol,
            width: Number.isFinite(strokeW) ? Math.max(0.5, strokeW) : 1.5,
            opacity: Number.isFinite(strokeOp) ? Math.max(0, Math.min(1, strokeOp)) : 1,
            visible: true,
            align: 'center',
            dash: [],
            cap: attrs['stroke-linecap'] === 'butt' || attrs['stroke-linecap'] === 'square' ? attrs['stroke-linecap'] : 'round',
            join: attrs['stroke-linejoin'] === 'miter' || attrs['stroke-linejoin'] === 'bevel' ? attrs['stroke-linejoin'] : 'round',
          },
        ]
      : [];
  return { fills, strokes };
}

/**
 * Parse an SVG markup string into a list of partial SceneNode descriptors (flat children inside a frame).
 */
export function parseSvgToNodes(
  svgMarkup: string,
  targetX = 0,
  targetY = 0,
  name = 'Imported SVG'
): {
  frame: Partial<SceneNode> & { type: 'frame'; x: number; y: number; width: number; height: number };
  children: Array<Partial<SceneNode> & { type: SceneNode['type']; x: number; y: number; width: number; height: number }>;
} {
  const svgTagMatch = svgMarkup.match(/<svg\b([^>]*)>/i);
  const svgAttrs = svgTagMatch ? parseAttrs(svgTagMatch[1]) : {};
  let vbW = Number(svgAttrs.width) || 24;
  let vbH = Number(svgAttrs.height) || 24;
  let vbX = 0;
  let vbY = 0;
  if (svgAttrs.viewBox) {
    const parts = svgAttrs.viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  }
  const rootFills = buildFillsAndStrokes(svgAttrs);

  const children: Array<
    Partial<SceneNode> & { type: SceneNode['type']; x: number; y: number; width: number; height: number }
  > = [];

  const elemRe = /<(path|rect|circle|ellipse|line|polygon|polyline)\b([^>]*)\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = elemRe.exec(svgMarkup)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttrs(m[2]);
    const mergedAttrs = {
      fill: attrs.fill ?? svgAttrs.fill,
      'fill-opacity': attrs['fill-opacity'] ?? svgAttrs['fill-opacity'],
      stroke: attrs.stroke ?? svgAttrs.stroke,
      'stroke-width': attrs['stroke-width'] ?? svgAttrs['stroke-width'],
      'stroke-opacity': attrs['stroke-opacity'] ?? svgAttrs['stroke-opacity'],
      'stroke-linecap': attrs['stroke-linecap'] ?? svgAttrs['stroke-linecap'],
      'stroke-linejoin': attrs['stroke-linejoin'] ?? svgAttrs['stroke-linejoin'],
    };
    const { fills, strokes } =
      attrs.fill !== undefined || attrs.stroke !== undefined
        ? buildFillsAndStrokes(mergedAttrs)
        : rootFills;

    if (tag === 'path' && attrs.d) {
      const parsed = parseSvgPathToPoints(attrs.d, true);
      if (parsed.points.length > 0) {
        children.push({
          type: 'path',
          name: attrs.id || 'Path',
          x: parsed.minX - vbX,
          y: parsed.minY - vbY,
          width: parsed.width,
          height: parsed.height,
          points: parsed.points,
          closed: parsed.closed,
          fills,
          strokes,
        });
      }
    } else if (tag === 'rect') {
      const x = (Number(attrs.x) || 0) - vbX;
      const y = (Number(attrs.y) || 0) - vbY;
      const w = Math.max(1, Number(attrs.width) || 1);
      const h = Math.max(1, Number(attrs.height) || 1);
      const rx = Number(attrs.rx) || Number(attrs.ry) || 0;
      children.push({
        type: 'rect',
        name: attrs.id || 'Rect',
        x,
        y,
        width: w,
        height: h,
        cornerRadius: Math.max(0, rx),
        fills,
        strokes,
      });
    } else if (tag === 'circle') {
      const cx = (Number(attrs.cx) || 0) - vbX;
      const cy = (Number(attrs.cy) || 0) - vbY;
      const r = Math.max(1, Number(attrs.r) || 1);
      children.push({
        type: 'ellipse',
        name: attrs.id || 'Circle',
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        fills,
        strokes,
      });
    } else if (tag === 'ellipse') {
      const cx = (Number(attrs.cx) || 0) - vbX;
      const cy = (Number(attrs.cy) || 0) - vbY;
      const rx = Math.max(1, Number(attrs.rx) || 1);
      const ry = Math.max(1, Number(attrs.ry) || 1);
      children.push({
        type: 'ellipse',
        name: attrs.id || 'Ellipse',
        x: cx - rx,
        y: cy - ry,
        width: rx * 2,
        height: ry * 2,
        fills,
        strokes,
      });
    } else if (tag === 'line') {
      const x1 = (Number(attrs.x1) || 0) - vbX;
      const y1 = (Number(attrs.y1) || 0) - vbY;
      const x2 = (Number(attrs.x2) || 0) - vbX;
      const y2 = (Number(attrs.y2) || 0) - vbY;
      const minX = Math.min(x1, x2);
      const minY = Math.min(y1, y2);
      children.push({
        type: 'path',
        name: attrs.id || 'Line',
        x: minX,
        y: minY,
        width: Math.max(1, Math.abs(x2 - x1)),
        height: Math.max(1, Math.abs(y2 - y1)),
        points: [
          { x: x1 - minX, y: y1 - minY, cornerType: 'sharp' },
          { x: x2 - minX, y: y2 - minY, cornerType: 'sharp' },
        ],
        closed: false,
        fills: [],
        strokes: strokes.length > 0 ? strokes : [{ color: '#141518', width: 1.5, opacity: 1, visible: true, align: 'center', dash: [], cap: 'round', join: 'round' }],
      });
    } else if ((tag === 'polygon' || tag === 'polyline') && attrs.points) {
      const coords = attrs.points.trim().split(/[\s,]+/).map(Number);
      const pts: PathPoint[] = [];
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let idx = 0; idx + 1 < coords.length; idx += 2) {
        const px = coords[idx] - vbX;
        const py = coords[idx + 1] - vbY;
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
        pts.push({ x: px, y: py, cornerType: 'sharp' });
      }
      if (pts.length > 0) {
        for (const p of pts) {
          p.x -= minX;
          p.y -= minY;
        }
        children.push({
          type: 'path',
          name: attrs.id || tag,
          x: minX,
          y: minY,
          width: Math.max(1, maxX - minX),
          height: Math.max(1, maxY - minY),
          points: pts,
          closed: tag === 'polygon',
          fills: tag === 'polyline' ? [] : fills,
          strokes,
        });
      }
    }
  }

  return {
    frame: {
      type: 'frame',
      name,
      x: targetX,
      y: targetY,
      width: Math.max(1, vbW),
      height: Math.max(1, vbH),
      fills: [],
      clipContent: true,
    },
    children,
  };
}
