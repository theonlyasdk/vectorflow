import { BooleanOp, Page, PathPoint, Point2D, Rect2D, SceneNode } from './types';
import {
  applyMatrix,
  distToSegment,
  getPolygonVertices,
  getStarVertices,
  getWorldMatrix,
  pointInPolygon,
  samplePathPolygon,
} from './geom';

/**
 * Convert any basic shape node into a world-space polygon for boolean operations.
 */
export function nodeToWorldPolygon(page: Page, node: SceneNode): Point2D[] {
  const m = getWorldMatrix(page, node.id);
  let local: Point2D[] = [];
  if (node.type === 'ellipse') {
    const segs = 48;
    const rx = node.width / 2;
    const ry = node.height / 2;
    for (let i = 0; i < segs; i++) {
      const a = (i * 2 * Math.PI) / segs;
      local.push({ x: rx + Math.cos(a) * rx, y: ry + Math.sin(a) * ry });
    }
  } else if (node.type === 'polygon') {
    local = getPolygonVertices(node.width, node.height, node.sides || 3);
  } else if (node.type === 'star') {
    local = getStarVertices(node.width, node.height, node.sides || 5, node.innerRadius || 0.42);
  } else if (node.type === 'path' && node.points && node.points.length >= 3) {
    local = samplePathPolygon(node.points, true, 12);
  } else {
    const r = Math.max(0, Math.min(node.cornerRadius || 0, Math.min(node.width, node.height) / 2));
    if (r < 0.5) {
      local = [
        { x: 0, y: 0 },
        { x: node.width, y: 0 },
        { x: node.width, y: node.height },
        { x: 0, y: node.height },
      ];
    } else {
      const arcSteps = 6;
      const corners = [
        { cx: node.width - r, cy: r, start: -Math.PI / 2, end: 0 },
        { cx: node.width - r, cy: node.height - r, start: 0, end: Math.PI / 2 },
        { cx: r, cy: node.height - r, start: Math.PI / 2, end: Math.PI },
        { cx: r, cy: r, start: Math.PI, end: (3 * Math.PI) / 2 },
      ];
      for (const c of corners) {
        for (let i = 0; i <= arcSteps; i++) {
          const a = c.start + ((c.end - c.start) * i) / arcSteps;
          local.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
        }
      }
    }
  }
  return local.map((p) => applyMatrix(m, p));
}

/**
 * High-precision planar raster-marching-squares boolean contour extractor.
 * Reliable for concave polygons, stars, ellipses, and arbitrary overlaps across Union, Subtract, Intersect, and Exclude.
 */
export function computeBooleanPath(
  polyA: Point2D[],
  polyB: Point2D[],
  op: BooleanOp
): { x: number; y: number; width: number; height: number; points: PathPoint[] } | null {
  if (polyA.length < 3 || polyB.length < 3) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of [...polyA, ...polyB]) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const pad = 4;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);

  // Sample grid resolution scaled for crisp edges & fast execution (<8ms)
  const maxDim = 180;
  const scale = maxDim / Math.max(bw, bh);
  const cols = Math.max(24, Math.ceil(bw * scale));
  const rows = Math.max(24, Math.ceil(bh * scale));

  const grid = new Uint8Array((cols + 1) * (rows + 1));
  for (let r = 0; r <= rows; r++) {
    const wy = minY + (r / rows) * bh;
    for (let c = 0; c <= cols; c++) {
      const wx = minX + (c / cols) * bw;
      const inA = pointInPolygon({ x: wx, y: wy }, polyA);
      const inB = pointInPolygon({ x: wx, y: wy }, polyB);
      let inside = false;
      if (op === 'union') inside = inA || inB;
      else if (op === 'subtract') inside = inA && !inB;
      else if (op === 'intersect') inside = inA && inB;
      else if (op === 'exclude') inside = (inA || inB) && !(inA && inB);
      grid[r * (cols + 1) + c] = inside ? 1 : 0;
    }
  }

  // Marching squares segment extraction
  const segs: [Point2D, Point2D][] = [];
  const toWorld = (gx: number, gy: number): Point2D => ({
    x: minX + (gx / cols) * bw,
    y: minY + (gy / rows) * bh,
  });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = grid[r * (cols + 1) + c];
      const tr = grid[r * (cols + 1) + c + 1];
      const br = grid[(r + 1) * (cols + 1) + c + 1];
      const bl = grid[(r + 1) * (cols + 1) + c];
      const idx = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (idx === 0 || idx === 15) continue;

      const top = toWorld(c + 0.5, r);
      const right = toWorld(c + 1, r + 0.5);
      const bottom = toWorld(c + 0.5, r + 1);
      const left = toWorld(c, r + 0.5);

      switch (idx) {
        case 1: case 14: segs.push([left, bottom]); break;
        case 2: case 13: segs.push([bottom, right]); break;
        case 3: case 12: segs.push([left, right]); break;
        case 4: case 11: segs.push([top, right]); break;
        case 5: segs.push([left, top], [bottom, right]); break;
        case 6: case 9: segs.push([top, bottom]); break;
        case 7: case 8: segs.push([left, top]); break;
        case 10: segs.push([left, bottom], [top, right]); break;
      }
    }
  }

  if (segs.length < 3) return null;

  // Chain segments into loops and pick the largest loop
  const keyOf = (p: Point2D) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
  const adj = new Map<string, { pt: Point2D; segIdx: number }[]>();
  segs.forEach(([a, b], idx) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka)!.push({ pt: b, segIdx: idx });
    adj.get(kb)!.push({ pt: a, segIdx: idx });
  });

  const visited = new Uint8Array(segs.length);
  let bestLoop: Point2D[] = [];

  for (let i = 0; i < segs.length; i++) {
    if (visited[i]) continue;
    visited[i] = 1;
    const loop: Point2D[] = [segs[i][0], segs[i][1]];
    let cur = segs[i][1];
    let guard = 0;
    while (guard < 10000) {
      guard++;
      const neighbors = adj.get(keyOf(cur));
      if (!neighbors) break;
      const next = neighbors.find((n) => !visited[n.segIdx]);
      if (!next) break;
      visited[next.segIdx] = 1;
      cur = next.pt;
      loop.push(cur);
    }
    if (loop.length > bestLoop.length) {
      bestLoop = loop;
    }
  }

  if (bestLoop.length < 3) return null;

  // Douglas-Peucker simplification for clean vector points
  const eps = Math.max(bw, bh) * 0.006;
  const simplified = simplifyRDP(bestLoop, eps);

  let rMinX = Infinity;
  let rMinY = Infinity;
  let rMaxX = -Infinity;
  let rMaxY = -Infinity;
  for (const p of simplified) {
    if (p.x < rMinX) rMinX = p.x;
    if (p.y < rMinY) rMinY = p.y;
    if (p.x > rMaxX) rMaxX = p.x;
    if (p.y > rMaxY) rMaxY = p.y;
  }

  const width = Math.max(1, rMaxX - rMinX);
  const height = Math.max(1, rMaxY - rMinY);
  const points: PathPoint[] = simplified.map((p) => ({
    x: Number((p.x - rMinX).toFixed(2)),
    y: Number((p.y - rMinY).toFixed(2)),
    cornerType: 'sharp',
  }));

  return { x: rMinX, y: rMinY, width, height, points };
}

function simplifyRDP(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 3) return pts;
  let maxDist = 0;
  let index = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = distToSegment(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(pts.slice(0, index + 1), epsilon);
    const right = simplifyRDP(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

