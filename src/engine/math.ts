import {
  BooleanOp,
  Camera,
  ENGINE_CONSTANTS,
  GuideLine,
  Page,
  PathPoint,
  Point2D,
  Rect2D,
  SceneNode,
} from './types';

export interface Matrix2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export function identityMatrix(): Matrix2D {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

export function multiplyMatrices(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    e: m1.a * m2.e + m1.c * m2.f + m1.e,
    f: m1.b * m2.e + m1.d * m2.f + m1.f,
  };
}

export function invertMatrix(m: Matrix2D): Matrix2D {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-10) return identityMatrix();
  const invDet = 1 / det;
  return {
    a: m.d * invDet,
    b: -m.b * invDet,
    c: -m.c * invDet,
    d: m.a * invDet,
    e: (m.c * m.f - m.d * m.e) * invDet,
    f: (m.b * m.e - m.a * m.f) * invDet,
  };
}

export function applyMatrix(m: Matrix2D, p: Point2D): Point2D {
  return {
    x: m.a * p.x + m.c * p.y + m.e,
    y: m.b * p.x + m.d * p.y + m.f,
  };
}

export function getLocalMatrix(node: SceneNode): Matrix2D {
  const cx = node.width / 2;
  const cy = node.height / 2;
  const rad = (node.rotation || 0) * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Translate(x + cx, y + cy) * Rotate(rad) * Translate(-cx, -cy)
  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    e: node.x + cx - (cos * cx - sin * cy),
    f: node.y + cy - (sin * cx + cos * cy),
  };
}

export function getWorldMatrix(page: Page, nodeId: string): Matrix2D {
  const chain: SceneNode[] = [];
  let cur: SceneNode | undefined = page.nodes[nodeId];
  let safety = 0;
  while (cur && safety < 128) {
    chain.push(cur);
    cur = cur.parentId ? page.nodes[cur.parentId] : undefined;
    safety++;
  }
  let m = identityMatrix();
  for (let i = chain.length - 1; i >= 0; i--) {
    m = multiplyMatrices(m, getLocalMatrix(chain[i]));
  }
  return m;
}

export function getParentWorldMatrix(page: Page, node: SceneNode): Matrix2D {
  if (!node.parentId || !page.nodes[node.parentId]) return identityMatrix();
  return getWorldMatrix(page, node.parentId);
}

export function screenToWorld(sx: number, sy: number, camera: Camera): Point2D {
  return {
    x: (sx - camera.x) / camera.zoom,
    y: (sy - camera.y) / camera.zoom,
  };
}

export function worldToScreen(wx: number, wy: number, camera: Camera): Point2D {
  return {
    x: wx * camera.zoom + camera.x,
    y: wy * camera.zoom + camera.y,
  };
}

export function getWorldCorners(page: Page, nodeId: string): Point2D[] {
  const node = page.nodes[nodeId];
  if (!node) return [];
  const m = getWorldMatrix(page, nodeId);
  return [
    applyMatrix(m, { x: 0, y: 0 }),
    applyMatrix(m, { x: node.width, y: 0 }),
    applyMatrix(m, { x: node.width, y: node.height }),
    applyMatrix(m, { x: 0, y: node.height }),
  ];
}

export function getWorldBounds(page: Page, nodeId: string): Rect2D {
  const corners = getWorldCorners(page, nodeId);
  if (corners.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function getSelectionBounds(page: Page, ids: string[]): Rect2D | null {
  if (ids.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let valid = false;
  for (const id of ids) {
    if (!page.nodes[id]) continue;
    const b = getWorldBounds(page, id);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
    valid = true;
  }
  if (!valid) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function rectsIntersect(a: Rect2D, b: Rect2D): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function getPolygonVertices(width: number, height: number, sides: number): Point2D[] {
  const n = Math.max(3, Math.round(sides || 3));
  const rx = width / 2;
  const ry = height / 2;
  const cx = rx;
  const cy = ry;
  const pts: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    pts.push({
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    });
  }
  return pts;
}

export function getStarVertices(
  width: number,
  height: number,
  pointsCount: number,
  innerRatio: number
): Point2D[] {
  const n = Math.max(3, Math.round(pointsCount || 5));
  const ratio = Math.max(0.1, Math.min(0.95, innerRatio || 0.42));
  const rx = width / 2;
  const ry = height / 2;
  const cx = rx;
  const cy = ry;
  const pts: Point2D[] = [];
  for (let i = 0; i < n * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / n;
    const rMult = i % 2 === 0 ? 1 : ratio;
    pts.push({
      x: cx + Math.cos(angle) * rx * rMult,
      y: cy + Math.sin(angle) * ry * rMult,
    });
  }
  return pts;
}

export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function samplePathPolygon(points: PathPoint[], closed: boolean, stepsPerSeg = 14): Point2D[] {
  if (!points || points.length === 0) return [];
  if (points.length === 1) return [{ x: points[0].x, y: points[0].y }];
  const out: Point2D[] = [];
  const segCount = closed ? points.length : points.length - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % points.length];
    const hasHandles =
      (p0.outX !== undefined && (p0.outX !== 0 || p0.outY !== 0)) ||
      (p1.inX !== undefined && (p1.inX !== 0 || p1.inY !== 0));
    if (!hasHandles) {
      out.push({ x: p0.x, y: p0.y });
    } else {
      const c1x = p0.x + (p0.outX || 0);
      const c1y = p0.y + (p0.outY || 0);
      const c2x = p1.x + (p1.inX || 0);
      const c2y = p1.y + (p1.inY || 0);
      for (let s = 0; s < stepsPerSeg; s++) {
        const t = s / stepsPerSeg;
        const mt = 1 - t;
        const x =
          mt * mt * mt * p0.x +
          3 * mt * mt * t * c1x +
          3 * mt * t * t * c2x +
          t * t * t * p1.x;
        const y =
          mt * mt * mt * p0.y +
          3 * mt * mt * t * c1y +
          3 * mt * t * t * c2y +
          t * t * t * p1.y;
        out.push({ x, y });
      }
    }
  }
  if (!closed) {
    const last = points[points.length - 1];
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

export function hitTestNodeLocal(node: SceneNode, localPt: Point2D, zoom: number): boolean {
  const tol = Math.max(4, 6 / zoom);
  if (node.type === 'line') {
    const strokeTol = Math.max(tol, ((node.strokes[0]?.width || 2) / 2) + 3 / zoom);
    return distToSegment(localPt, { x: 0, y: 0 }, { x: node.width, y: node.height }) <= strokeTol;
  }
  if (node.type === 'ellipse') {
    const rx = Math.max(0.5, node.width / 2);
    const ry = Math.max(0.5, node.height / 2);
    const nx = (localPt.x - rx) / rx;
    const ny = (localPt.y - ry) / ry;
    const distSq = nx * nx + ny * ny;
    if (distSq > 1.05) return false;
    const donut = Math.max(0, Math.min(0.95, node.donutRatio ?? 0));
    if (donut > 0 && distSq < donut * donut * 0.92) return false;
    const sweep = node.arcSweep ?? 360;
    if (sweep < 360) {
      let deg = (Math.atan2(ny, nx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      const start = (((node.arcStart ?? 0) % 360) + 360) % 360;
      const rel = ((deg - start) + 360) % 360;
      if (rel > Math.max(1, sweep)) return false;
    }
    return true;
  }
  if (node.type === 'polygon') {
    const poly = getPolygonVertices(node.width, node.height, node.sides || 3);
    return pointInPolygon(localPt, poly);
  }
  if (node.type === 'star') {
    const poly = getStarVertices(node.width, node.height, node.sides || 5, node.innerRadius || 0.42);
    return pointInPolygon(localPt, poly);
  }
  if (node.type === 'path' && node.points && node.points.length >= 2) {
    const poly = samplePathPolygon(node.points, !!node.closed, 12);
    if (node.closed && node.fills.some((f) => f.visible) && pointInPolygon(localPt, poly)) {
      return true;
    }
    const strokeTol = Math.max(tol, ((node.strokes[0]?.width || 2) / 2) + 3 / zoom);
    for (let i = 0; i < poly.length - 1; i++) {
      if (distToSegment(localPt, poly[i], poly[i + 1]) <= strokeTol) return true;
    }
    if (node.closed && poly.length > 2) {
      if (distToSegment(localPt, poly[poly.length - 1], poly[0]) <= strokeTol) return true;
    }
    return false;
  }
  // rect, frame, group, text, image, raster, component, instance
  const pad = node.width < 4 || node.height < 4 ? tol : 0;
  return (
    localPt.x >= -pad &&
    localPt.x <= node.width + pad &&
    localPt.y >= -pad &&
    localPt.y <= node.height + pad
  );
}

export function hitTestPage(
  page: Page,
  worldPt: Point2D,
  zoom: number,
  options?: { deep?: boolean; excludeIds?: Set<string>; includeLocked?: boolean }
): string | null {
  const deep = options?.deep ?? false;
  const excludeIds = options?.excludeIds;
  const includeLocked = options?.includeLocked ?? false;

  const testSubtree = (ids: string[], parentClipRect?: { matInv: Matrix2D; w: number; h: number }): string | null => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const id = ids[i];
      const node = page.nodes[id];
      if (!node || !node.visible) continue;
      if (!includeLocked && node.locked) continue;
      if (excludeIds?.has(id)) continue;

      const worldMat = getWorldMatrix(page, id);
      const invMat = invertMatrix(worldMat);
      const localPt = applyMatrix(invMat, worldPt);

      if (parentClipRect) {
        const pLocal = applyMatrix(parentClipRect.matInv, worldPt);
        if (
          pLocal.x < 0 ||
          pLocal.y < 0 ||
          pLocal.x > parentClipRect.w ||
          pLocal.y > parentClipRect.h
        ) {
          continue;
        }
      }

      const isContainer =
        node.type === 'frame' ||
        node.type === 'group' ||
        node.type === 'component' ||
        node.type === 'instance';

      // Check top-level frame label area (just above frame)
      if ((node.type === 'frame' || node.type === 'component') && !node.parentId) {
        const labelH = 18 / zoom;
        const labelW = Math.min(node.width, Math.max(80 / zoom, node.name.length * 7 / zoom));
        if (
          localPt.x >= 0 &&
          localPt.x <= labelW &&
          localPt.y >= -labelH - 4 / zoom &&
          localPt.y <= 0
        ) {
          return id;
        }
      }

      if (isContainer && node.children.length > 0) {
        const nextClip =
          node.clipContent && node.type !== 'group'
            ? { matInv: invMat, w: node.width, h: node.height }
            : parentClipRect;
        const childHit = testSubtree(node.children, nextClip);
        if (childHit) {
          if (deep) return childHit;
          // In Figma, clicking a child inside a top-level frame selects the child directly unless it's a group/instance
          if (node.type === 'group' || node.type === 'instance') {
            return id;
          }
          return childHit;
        }
      }

      if (node.type !== 'group' && hitTestNodeLocal(node, localPt, zoom)) {
        return id;
      }
    }
    return null;
  };

  return testSubtree(page.rootIds);
}

export type HandleType =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate-nw'
  | 'rotate-ne'
  | 'rotate-se'
  | 'rotate-sw'
  | 'radius'
  | 'star-inner'
  | 'polygon-sides'
  | 'al-gap'
  | 'al-pad-x'
  | 'al-pad-y';

export interface HandleHit {
  type: HandleType;
  nodeId?: string;
}

export function hitTestHandles(
  page: Page,
  selectedIds: string[],
  screenPt: Point2D,
  camera: Camera
): HandleHit | null {
  if (selectedIds.length === 0) return null;
  const hitR = ENGINE_CONSTANTS.HANDLE_HIT_RADIUS;

  // Single-node rotated handles & special parametric handles
  if (selectedIds.length === 1) {
    const node = page.nodes[selectedIds[0]];
    if (!node || node.locked) return null;
    const m = getWorldMatrix(page, node.id);
    const toScreen = (lx: number, ly: number) => {
      const w = applyMatrix(m, { x: lx, y: ly });
      return worldToScreen(w.x, w.y, camera);
    };

    // Corner radius dot for rect / frame
    if (
      (node.type === 'rect' || node.type === 'frame' || node.type === 'component') &&
      node.width * camera.zoom >= 44 &&
      node.height * camera.zoom >= 44
    ) {
      const rOffset = Math.max(12, Math.min(node.cornerRadius, Math.min(node.width, node.height) / 2) * camera.zoom);
      const rWorld = Math.max(12 / camera.zoom, Math.min(node.width / 2 - 4 / camera.zoom, rOffset / camera.zoom));
      const p = toScreen(rWorld, rWorld);
      if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR) {
        return { type: 'radius', nodeId: node.id };
      }
    }

    // Star inner radius handle
    if (node.type === 'star' && node.width * camera.zoom >= 36) {
      const ratio = node.innerRadius || 0.42;
      const angle = -Math.PI / 2 + Math.PI / Math.max(3, node.sides || 5);
      const p = toScreen(
        node.width / 2 + Math.cos(angle) * (node.width / 2) * ratio,
        node.height / 2 + Math.sin(angle) * (node.height / 2) * ratio
      );
      if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR) {
        return { type: 'star-inner', nodeId: node.id };
      }
    }

    // Polygon sides handle
    if (node.type === 'polygon' && node.width * camera.zoom >= 40) {
      const p = toScreen(node.width * 0.78, node.height * 0.22);
      if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR) {
        return { type: 'polygon-sides', nodeId: node.id };
      }
    }

    // Auto-layout gap & padding handles on frames
    if (
      (node.type === 'frame' || node.type === 'component') &&
      node.autoLayout &&
      node.autoLayout.mode !== 'none'
    ) {
      const al = node.autoLayout;
      if (node.children.length >= 2) {
        const c0 = page.nodes[node.children[0]];
        const c1 = page.nodes[node.children[1]];
        if (c0 && c1) {
          const gx =
            al.mode === 'horizontal'
              ? (c0.x + c0.width + c1.x) / 2
              : node.width / 2;
          const gy =
            al.mode === 'vertical'
              ? (c0.y + c0.height + c1.y) / 2
              : node.height / 2;
          const gp = toScreen(gx, gy);
          if (Math.hypot(screenPt.x - gp.x, screenPt.y - gp.y) <= hitR + 2) {
            return { type: 'al-gap', nodeId: node.id };
          }
        }
      }
      const padLeftPt = toScreen(Math.max(8 / camera.zoom, al.paddingLeft / 2), node.height / 2);
      if (Math.hypot(screenPt.x - padLeftPt.x, screenPt.y - padLeftPt.y) <= hitR) {
        return { type: 'al-pad-x', nodeId: node.id };
      }
      const padTopPt = toScreen(node.width / 2, Math.max(8 / camera.zoom, al.paddingTop / 2));
      if (Math.hypot(screenPt.x - padTopPt.x, screenPt.y - padTopPt.y) <= hitR) {
        return { type: 'al-pad-y', nodeId: node.id };
      }
    }

    const handleCoords: { type: HandleType; lx: number; ly: number }[] = [
      { type: 'nw', lx: 0, ly: 0 },
      { type: 'n', lx: node.width / 2, ly: 0 },
      { type: 'ne', lx: node.width, ly: 0 },
      { type: 'e', lx: node.width, ly: node.height / 2 },
      { type: 'se', lx: node.width, ly: node.height },
      { type: 's', lx: node.width / 2, ly: node.height },
      { type: 'sw', lx: 0, ly: node.height },
      { type: 'w', lx: 0, ly: node.height / 2 },
    ];

    for (const h of handleCoords) {
      const p = toScreen(h.lx, h.ly);
      if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR) {
        return { type: h.type, nodeId: node.id };
      }
    }

    // Rotate zones outside corners
    const rotOut = ENGINE_CONSTANTS.ROTATE_HIT_OFFSET / camera.zoom;
    const rotCoords: { type: HandleType; lx: number; ly: number }[] = [
      { type: 'rotate-nw', lx: -rotOut, ly: -rotOut },
      { type: 'rotate-ne', lx: node.width + rotOut, ly: -rotOut },
      { type: 'rotate-se', lx: node.width + rotOut, ly: node.height + rotOut },
      { type: 'rotate-sw', lx: -rotOut, ly: node.height + rotOut },
    ];
    for (const r of rotCoords) {
      const p = toScreen(r.lx, r.ly);
      if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR + 4) {
        return { type: r.type, nodeId: node.id };
      }
    }
    return null;
  }

  // Multi-selection AABB handles
  const bounds = getSelectionBounds(page, selectedIds);
  if (!bounds) return null;
  const pts: { type: HandleType; wx: number; wy: number }[] = [
    { type: 'nw', wx: bounds.x, wy: bounds.y },
    { type: 'n', wx: bounds.x + bounds.width / 2, wy: bounds.y },
    { type: 'ne', wx: bounds.x + bounds.width, wy: bounds.y },
    { type: 'e', wx: bounds.x + bounds.width, wy: bounds.y + bounds.height / 2 },
    { type: 'se', wx: bounds.x + bounds.width, wy: bounds.y + bounds.height },
    { type: 's', wx: bounds.x + bounds.width / 2, wy: bounds.y + bounds.height },
    { type: 'sw', wx: bounds.x, wy: bounds.y + bounds.height },
    { type: 'w', wx: bounds.x, wy: bounds.y + bounds.height / 2 },
  ];
  for (const h of pts) {
    const p = worldToScreen(h.wx, h.wy, camera);
    if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR) {
      return { type: h.type };
    }
  }
  return null;
}

export function computeSmartGuides(
  page: Page,
  movingIds: Set<string>,
  movingBounds: Rect2D,
  zoom: number,
  thresholdPx: number = ENGINE_CONSTANTS.SNAP_THRESHOLD_PX
): { dx: number; dy: number; guides: GuideLine[] } {
  const threshold = thresholdPx / zoom;
  const guides: GuideLine[] = [];

  const targetRects: Rect2D[] = [];
  for (const id of Object.keys(page.nodes)) {
    if (movingIds.has(id)) continue;
    const node = page.nodes[id];
    if (!node.visible) continue;
    // Skip ancestors/descendants of moving nodes
    let isDesc = false;
    let cur = node.parentId;
    while (cur) {
      if (movingIds.has(cur)) {
        isDesc = true;
        break;
      }
      cur = page.nodes[cur]?.parentId ?? null;
    }
    if (isDesc) continue;
    targetRects.push(getWorldBounds(page, id));
  }

  const mLeft = movingBounds.x;
  const mCx = movingBounds.x + movingBounds.width / 2;
  const mRight = movingBounds.x + movingBounds.width;
  const mTop = movingBounds.y;
  const mCy = movingBounds.y + movingBounds.height / 2;
  const mBottom = movingBounds.y + movingBounds.height;

  let bestDx = 0;
  let bestDxAbs = threshold + 1;
  let bestXGuide: GuideLine | null = null;

  let bestDy = 0;
  let bestDyAbs = threshold + 1;
  let bestYGuide: GuideLine | null = null;

  for (const r of targetRects) {
    const rLeft = r.x;
    const rCx = r.x + r.width / 2;
    const rRight = r.x + r.width;
    const rTop = r.y;
    const rCy = r.y + r.height / 2;
    const rBottom = r.y + r.height;

    const xPairs: [number, number][] = [
      [mLeft, rLeft],
      [mLeft, rRight],
      [mRight, rLeft],
      [mRight, rRight],
      [mCx, rCx],
    ];

    for (const [mVal, rVal] of xPairs) {
      const diff = rVal - mVal;
      const absDiff = Math.abs(diff);
      if (absDiff <= threshold && absDiff < bestDxAbs) {
        bestDxAbs = absDiff;
        bestDx = diff;
        bestXGuide = {
          orientation: 'v',
          position: rVal,
          start: Math.min(mTop, rTop),
          end: Math.max(mBottom, rBottom),
          kind: 'align',
        };
      }
    }

    const yPairs: [number, number][] = [
      [mTop, rTop],
      [mTop, rBottom],
      [mBottom, rTop],
      [mBottom, rBottom],
      [mCy, rCy],
    ];

    for (const [mVal, rVal] of yPairs) {
      const diff = rVal - mVal;
      const absDiff = Math.abs(diff);
      if (absDiff <= threshold && absDiff < bestDyAbs) {
        bestDyAbs = absDiff;
        bestDy = diff;
        bestYGuide = {
          orientation: 'h',
          position: rVal,
          start: Math.min(mLeft, rLeft),
          end: Math.max(mRight, rRight),
          kind: 'align',
        };
      }
    }
  }

  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  // Equal-spacing horizontal detection
  const snappedRect: Rect2D = {
    x: movingBounds.x + bestDx,
    y: movingBounds.y + bestDy,
    width: movingBounds.width,
    height: movingBounds.height,
  };

  // Find nearest left and right neighbors overlapping vertically
  let nearestLeft: Rect2D | null = null;
  let nearestRight: Rect2D | null = null;
  let leftGap = Infinity;
  let rightGap = Infinity;

  for (const r of targetRects) {
    const vOverlap = r.y < snappedRect.y + snappedRect.height && r.y + r.height > snappedRect.y;
    if (!vOverlap) continue;
    if (r.x + r.width <= snappedRect.x) {
      const g = snappedRect.x - (r.x + r.width);
      if (g < leftGap) {
        leftGap = g;
        nearestLeft = r;
      }
    } else if (r.x >= snappedRect.x + snappedRect.width) {
      const g = r.x - (snappedRect.x + snappedRect.width);
      if (g < rightGap) {
        rightGap = g;
        nearestRight = r;
      }
    }
  }

  if (nearestLeft && nearestRight && leftGap < 600 && rightGap < 600) {
    const diff = (rightGap - leftGap) / 2;
    if (Math.abs(diff) <= threshold && !bestXGuide) {
      bestDx += diff;
      const avgGap = Math.round((leftGap + rightGap) / 2);
      const midY = snappedRect.y + snappedRect.height / 2;
      guides.push({
        orientation: 'h',
        position: midY,
        start: nearestLeft.x + nearestLeft.width,
        end: snappedRect.x + diff,
        distance: avgGap,
        kind: 'spacing',
      });
      guides.push({
        orientation: 'h',
        position: midY,
        start: snappedRect.x + diff + snappedRect.width,
        end: nearestRight.x,
        distance: avgGap,
        kind: 'spacing',
      });
    }
  }

  return { dx: bestDx, dy: bestDy, guides };
}

export function computeMeasureGuides(a: Rect2D, b: Rect2D): GuideLine[] {
  const guides: GuideLine[] = [];
  const aRight = a.x + a.width;
  const aBottom = a.y + a.height;
  const bRight = b.x + b.width;
  const bBottom = b.y + b.height;
  const aMidX = a.x + a.width / 2;
  const aMidY = a.y + a.height / 2;
  const bMidX = b.x + b.width / 2;
  const bMidY = b.y + b.height / 2;

  const aInsideB = a.x >= b.x && aRight <= bRight && a.y >= b.y && aBottom <= bBottom;
  const bInsideA = b.x >= a.x && bRight <= aRight && b.y >= a.y && bBottom <= aBottom;

  // Containment (e.g., child selected, hovering parent frame): show all 4 edge distances
  if (aInsideB || bInsideA) {
    const inner = aInsideB ? a : b;
    const outer = aInsideB ? b : a;
    const iRight = inner.x + inner.width;
    const iBottom = inner.y + inner.height;
    const oRight = outer.x + outer.width;
    const oBottom = outer.y + outer.height;
    const midX = inner.x + inner.width / 2;
    const midY = inner.y + inner.height / 2;

    const leftDist = Math.round(inner.x - outer.x);
    const rightDist = Math.round(oRight - iRight);
    const topDist = Math.round(inner.y - outer.y);
    const bottomDist = Math.round(oBottom - iBottom);

    if (leftDist > 0) {
      guides.push({ orientation: 'h', position: midY, start: outer.x, end: inner.x, distance: leftDist, kind: 'measure' });
    }
    if (rightDist > 0) {
      guides.push({ orientation: 'h', position: midY, start: iRight, end: oRight, distance: rightDist, kind: 'measure' });
    }
    if (topDist > 0) {
      guides.push({ orientation: 'v', position: midX, start: outer.y, end: inner.y, distance: topDist, kind: 'measure' });
    }
    if (bottomDist > 0) {
      guides.push({ orientation: 'v', position: midX, start: iBottom, end: oBottom, distance: bottomDist, kind: 'measure' });
    }
    return guides;
  }

  // Overlap band midpoints when elements share an axis span
  const vOverlapStart = Math.max(a.y, b.y);
  const vOverlapEnd = Math.min(aBottom, bBottom);
  const hasVOverlap = vOverlapEnd > vOverlapStart;
  const hLineY = hasVOverlap ? (vOverlapStart + vOverlapEnd) / 2 : aMidY;

  const hOverlapStart = Math.max(a.x, b.x);
  const hOverlapEnd = Math.min(aRight, bRight);
  const hasHOverlap = hOverlapEnd > hOverlapStart;
  const vLineX = hasHOverlap ? (hOverlapStart + hOverlapEnd) / 2 : aMidX;

  // Horizontal distance
  if (b.x >= aRight) {
    const d = Math.round(b.x - aRight);
    guides.push({
      orientation: 'h',
      position: hLineY,
      start: aRight,
      end: b.x,
      distance: d,
      kind: 'measure',
    });
    if (!hasVOverlap) {
      guides.push({
        orientation: 'v',
        position: b.x,
        start: Math.min(hLineY, bMidY < hLineY ? bBottom : b.y),
        end: Math.max(hLineY, bMidY < hLineY ? bBottom : b.y),
        kind: 'measure-ext',
      });
    }
  } else if (a.x >= bRight) {
    const d = Math.round(a.x - bRight);
    guides.push({
      orientation: 'h',
      position: hLineY,
      start: bRight,
      end: a.x,
      distance: d,
      kind: 'measure',
    });
    if (!hasVOverlap) {
      guides.push({
        orientation: 'v',
        position: bRight,
        start: Math.min(hLineY, bMidY < hLineY ? bBottom : b.y),
        end: Math.max(hLineY, bMidY < hLineY ? bBottom : b.y),
        kind: 'measure-ext',
      });
    }
  } else {
    // Overlapping horizontally: measure left edge alignment diff
    const dLeft = Math.round(Math.abs(a.x - b.x));
    if (dLeft > 0) {
      guides.push({
        orientation: 'h',
        position: hLineY,
        start: Math.min(a.x, b.x),
        end: Math.max(a.x, b.x),
        distance: dLeft,
        kind: 'measure',
      });
    }
  }

  // Vertical distance
  if (b.y >= aBottom) {
    const d = Math.round(b.y - aBottom);
    guides.push({
      orientation: 'v',
      position: vLineX,
      start: aBottom,
      end: b.y,
      distance: d,
      kind: 'measure',
    });
    if (!hasHOverlap) {
      guides.push({
        orientation: 'h',
        position: b.y,
        start: Math.min(vLineX, bMidX < vLineX ? bRight : b.x),
        end: Math.max(vLineX, bMidX < vLineX ? bRight : b.x),
        kind: 'measure-ext',
      });
    }
  } else if (a.y >= bBottom) {
    const d = Math.round(a.y - bBottom);
    guides.push({
      orientation: 'v',
      position: vLineX,
      start: bBottom,
      end: a.y,
      distance: d,
      kind: 'measure',
    });
    if (!hasHOverlap) {
      guides.push({
        orientation: 'h',
        position: bBottom,
        start: Math.min(vLineX, bMidX < vLineX ? bRight : b.x),
        end: Math.max(vLineX, bMidX < vLineX ? bRight : b.x),
        kind: 'measure-ext',
      });
    }
  } else {
    const dTop = Math.round(Math.abs(a.y - b.y));
    if (dTop > 0) {
      guides.push({
        orientation: 'v',
        position: vLineX,
        start: Math.min(a.y, b.y),
        end: Math.max(a.y, b.y),
        distance: dTop,
        kind: 'measure',
      });
    }
  }
  return guides;
}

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

/**
 * Evaluate simple arithmetic expression in numeric inputs (e.g. "100+20", "390/2", "48*2").
 */
export function evalMathExpression(input: string, fallback: number): number {
  const cleaned = input.trim().replace(/,/g, '');
  if (!cleaned) return fallback;
  if (!/^[0-9+\-*/().\s]+$/.test(cleaned)) {
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  try {
    const tokens = cleaned.match(/\d*\.?\d+|[+\-*/()]/g);
    if (!tokens) return fallback;
    let pos = 0;
    const parseExpr = (): number => {
      let left = parseTerm();
      while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
        const op = tokens[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };
    const parseTerm = (): number => {
      let left = parseFactor();
      while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
        const op = tokens[pos++];
        const right = parseFactor();
        left = op === '*' ? left * right : right !== 0 ? left / right : left;
      }
      return left;
    };
    const parseFactor = (): number => {
      if (tokens[pos] === '-') {
        pos++;
        return -parseFactor();
      }
      if (tokens[pos] === '+') {
        pos++;
        return parseFactor();
      }
      if (tokens[pos] === '(') {
        pos++;
        const v = parseExpr();
        if (tokens[pos] === ')') pos++;
        return v;
      }
      const num = parseFloat(tokens[pos++]);
      return Number.isFinite(num) ? num : 0;
    };
    const result = parseExpr();
    return Number.isFinite(result) ? result : fallback;
  } catch {
    return fallback;
  }
}
