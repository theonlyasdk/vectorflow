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

/** Hit-test only top-level frame/component name labels just above their top-left corner. */
export function hitTestFrameLabel(page: Page, worldPt: Point2D, zoom: number): string | null {
  for (let i = page.rootIds.length - 1; i >= 0; i--) {
    const id = page.rootIds[i];
    const node = page.nodes[id];
    if (!node || !node.visible || node.locked) continue;
    if ((node.type !== 'frame' && node.type !== 'component') || node.parentId) continue;
    const invMat = invertMatrix(getLocalMatrix(node));
    const localPt = applyMatrix(invMat, worldPt);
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
  return null;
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
  | 'radius-nw'
  | 'radius-ne'
  | 'radius-se'
  | 'radius-sw'
  | 'star-inner'
  | 'polygon-sides'
  | 'ellipse-arc-start'
  | 'ellipse-arc-sweep'
  | 'ellipse-donut'
  | 'al-gap'
  | 'al-pad-x'
  | 'al-pad-y';

export interface HandleHit {
  type: HandleType;
  nodeId?: string;
}

export type CornerRadiusHandleType = 'radius-nw' | 'radius-ne' | 'radius-se' | 'radius-sw';

export function getCornerRadiusHandles(
  node: SceneNode,
  zoom: number
): Array<{ type: CornerRadiusHandleType; index: 0 | 1 | 2 | 3; x: number; y: number }> {
  const maxHalf = Math.min(node.width, node.height) / 2;
  const radii: [number, number, number, number] = node.cornerRadii
    ? node.cornerRadii
    : [node.cornerRadius || 0, node.cornerRadius || 0, node.cornerRadius || 0, node.cornerRadius || 0];

  const offsetFor = (r: number) => {
    const rOffset = Math.max(12, Math.min(r, maxHalf) * zoom);
    return Math.max(12 / zoom, Math.min(maxHalf - 4 / zoom, rOffset / zoom));
  };

  const rNW = offsetFor(radii[0]);
  const rNE = offsetFor(radii[1]);
  const rSE = offsetFor(radii[2]);
  const rSW = offsetFor(radii[3]);

  return [
    { type: 'radius-nw', index: 0, x: rNW, y: rNW },
    { type: 'radius-ne', index: 1, x: node.width - rNE, y: rNE },
    { type: 'radius-se', index: 2, x: node.width - rSE, y: node.height - rSE },
    { type: 'radius-sw', index: 3, x: rSW, y: node.height - rSW },
  ];
}

export function getEllipseArcHandles(
  node: SceneNode
): Array<{ type: 'ellipse-arc-start' | 'ellipse-arc-sweep' | 'ellipse-donut'; x: number; y: number }> {
  const cx = node.width / 2;
  const cy = node.height / 2;
  const rx = cx;
  const ry = cy;
  const startDeg = node.arcStart ?? 0;
  const sweepDeg = node.arcSweep ?? 360;
  const donut = node.donutRatio ?? 0;
  const out: Array<{ type: 'ellipse-arc-start' | 'ellipse-arc-sweep' | 'ellipse-donut'; x: number; y: number }> = [];

  if (sweepDeg < 359.5) {
    const startRad = (startDeg * Math.PI) / 180;
    out.push({
      type: 'ellipse-arc-start',
      x: cx + Math.cos(startRad) * rx * 0.75,
      y: cy + Math.sin(startRad) * ry * 0.75,
    });
  }

  const sweepRad = ((startDeg + (sweepDeg >= 360 ? 0 : sweepDeg)) * Math.PI) / 180;
  out.push({
    type: 'ellipse-arc-sweep',
    x: cx + Math.cos(sweepRad) * rx * 0.75,
    y: cy + Math.sin(sweepRad) * ry * 0.75,
  });

  const midRad = ((startDeg + sweepDeg / 2) * Math.PI) / 180;
  const donutMult = Math.max(0.06, Math.min(0.95, donut));
  out.push({
    type: 'ellipse-donut',
    x: cx + Math.cos(midRad) * rx * donutMult,
    y: cy + Math.sin(midRad) * ry * donutMult,
  });

  return out;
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

    // Corner radius dots for rect / frame
    if (
      (node.type === 'rect' || node.type === 'frame' || node.type === 'component') &&
      node.width * camera.zoom >= 44 &&
      node.height * camera.zoom >= 44
    ) {
      for (const ch of getCornerRadiusHandles(node, camera.zoom)) {
        const p = toScreen(ch.x, ch.y);
        if (Math.hypot(screenPt.x - p.x, screenPt.y - p.y) <= hitR) {
          return { type: ch.type, nodeId: node.id };
        }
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

    // Ellipse arc / sweep / donut inner-ratio handles
    if (node.type === 'ellipse' && node.width * camera.zoom >= 40 && node.height * camera.zoom >= 40) {
      for (const eh of getEllipseArcHandles(node)) {
        const ep = toScreen(eh.x, eh.y);
        if (Math.hypot(screenPt.x - ep.x, screenPt.y - ep.y) <= hitR) {
          return { type: eh.type, nodeId: node.id };
        }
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

