import { lerpHex } from './colorUtils';
import { applyMatrix, getLocalMatrix, identityMatrix, invertMatrix, multiplyMatrices } from './math';
import { Page, Point2D, SceneNode } from './types';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

/** Compute maximum scroll bounds for a container from its non-fixed direct children. */
export function getScrollMaxBounds(
  page: Page,
  containerId: string
): { maxX: number; maxY: number } {
  const container = page.nodes[containerId];
  if (!container) return { maxX: 0, maxY: 0 };
  let maxRight = container.width;
  let maxBottom = container.height;
  for (const cid of container.children) {
    const child = page.nodes[cid];
    if (!child || !child.visible || child.fixedWhenScrolling) continue;
    maxRight = Math.max(maxRight, child.x + child.width);
    maxBottom = Math.max(maxBottom, child.y + child.height);
  }
  return {
    maxX: Math.max(0, Math.round(maxRight - container.width)),
    maxY: Math.max(0, Math.round(maxBottom - container.height)),
  };
}

/** Return the deepest scrollable frame/component under a frame-local coordinate. */
export function findScrollableContainerAtPoint(
  page: Page,
  rootFrameId: string,
  frameLocalPt: Point2D
): string | null {
  const walk = (nodeId: string, parentMat: ReturnType<typeof identityMatrix>): string | null => {
    const node = page.nodes[nodeId];
    if (!node || !node.visible) return null;
    const mat = nodeId === rootFrameId ? identityMatrix() : multiplyMatrices(parentMat, getLocalMatrix(node));
    const localPt = applyMatrix(invertMatrix(mat), frameLocalPt);
    const inside =
      localPt.x >= 0 && localPt.y >= 0 && localPt.x <= node.width && localPt.y <= node.height;
    if (!inside && (node.clipContent || nodeId === rootFrameId)) return null;

    for (let i = node.children.length - 1; i >= 0; i--) {
      const hit = walk(node.children[i], mat);
      if (hit) return hit;
    }

    if (inside && node.scrollDirection && node.scrollDirection !== 'none') {
      const { maxX, maxY } = getScrollMaxBounds(page, node.id);
      const canV = (node.scrollDirection === 'vertical' || node.scrollDirection === 'both') && maxY > 0;
      const canH = (node.scrollDirection === 'horizontal' || node.scrollDirection === 'both') && maxX > 0;
      if (canV || canH) return node.id;
    }
    return null;
  };
  return walk(rootFrameId, identityMatrix());
}

/** Produce a cloned Page snapshot applying per-container scroll offsets while keeping fixed children pinned. */
export function buildScrolledPage(
  sourcePage: Page,
  scrollOffsets: Record<string, { x: number; y: number }>
): Page {
  const keys = Object.keys(scrollOffsets);
  if (keys.length === 0) return sourcePage;

  const nodes: Record<string, SceneNode> = {};
  for (const [id, n] of Object.entries(sourcePage.nodes)) {
    nodes[id] = { ...n, children: [...n.children] };
  }

  for (const node of Object.values(nodes)) {
    if (!node.scrollDirection || node.scrollDirection === 'none') continue;
    const offset = scrollOffsets[node.id];
    if (!offset) continue;
    const { maxX, maxY } = getScrollMaxBounds(sourcePage, node.id);
    const sx =
      node.scrollDirection === 'horizontal' || node.scrollDirection === 'both'
        ? Math.max(0, Math.min(maxX, offset.x))
        : 0;
    const sy =
      node.scrollDirection === 'vertical' || node.scrollDirection === 'both'
        ? Math.max(0, Math.min(maxY, offset.y))
        : 0;
    if (sx === 0 && sy === 0 && !node.clipContent) continue;

    node.clipContent = true;
    const scrollableKids: string[] = [];
    const fixedKids: string[] = [];
    for (const cid of node.children) {
      const ch = nodes[cid];
      if (!ch) continue;
      if (ch.fixedWhenScrolling) {
        fixedKids.push(cid);
      } else {
        ch.x -= sx;
        ch.y -= sy;
        scrollableKids.push(cid);
      }
    }
    // Keep fixed elements painted above scrolled siblings
    if (fixedKids.length > 0) {
      node.children = [...scrollableKids, ...fixedKids];
    }
  }

  return { ...sourcePage, nodes };
}

interface FlatFrameNode {
  key: string;
  node: SceneNode;
  frameX: number;
  frameY: number;
  opacity: number;
}

function flattenFrameDescendants(page: Page, rootFrameId: string): FlatFrameNode[] {
  const root = page.nodes[rootFrameId];
  if (!root) return [];
  const out: FlatFrameNode[] = [];
  const seenNames = new Map<string, number>();

  const walk = (id: string, accX: number, accY: number, accOpacity: number) => {
    const node = page.nodes[id];
    if (!node || !node.visible) return;
    const worldX = accX + node.x;
    const worldY = accY + node.y;
    const baseName = node.name.trim() || node.type;
    const count = seenNames.get(baseName) || 0;
    seenNames.set(baseName, count + 1);
    const key = count === 0 ? baseName : `${baseName}#${count}`;

    out.push({
      key,
      node: {
        ...JSON.parse(JSON.stringify(node)),
        parentId: '__smart_root__',
        children: [],
        x: worldX,
        y: worldY,
      },
      frameX: worldX,
      frameY: worldY,
      opacity: accOpacity * node.opacity,
    });

    for (const cid of node.children) {
      walk(cid, worldX, worldY, accOpacity * node.opacity);
    }
  };

  for (const cid of root.children) {
    walk(cid, 0, 0, 1);
  }
  return out;
}

/** Build a transient interpolated Page for Smart Animate transitions between two frames. */
export function buildSmartAnimatePage(
  sourcePage: Page,
  fromFrameId: string,
  toFrameId: string,
  progress: number
): { page: Page; rootId: string } | null {
  const fromRoot = sourcePage.nodes[fromFrameId];
  const toRoot = sourcePage.nodes[toFrameId];
  if (!fromRoot || !toRoot) return null;

  const t = easeOutCubic(progress);
  const fromItems = flattenFrameDescendants(sourcePage, fromFrameId);
  const toItems = flattenFrameDescendants(sourcePage, toFrameId);
  const fromMap = new Map(fromItems.map((item) => [item.key, item]));
  const toMap = new Map(toItems.map((item) => [item.key, item]));

  const nodes: Record<string, SceneNode> = {};
  const childIds: string[] = [];

  const rootId = '__smart_root__';
  const rootClone: SceneNode = JSON.parse(JSON.stringify(toRoot));
  rootClone.id = rootId;
  rootClone.parentId = null;
  rootClone.x = toRoot.x;
  rootClone.y = toRoot.y;
  rootClone.width = lerp(fromRoot.width, toRoot.width, t);
  rootClone.height = lerp(fromRoot.height, toRoot.height, t);
  rootClone.cornerRadius = lerp(fromRoot.cornerRadius, toRoot.cornerRadius, t);
  if (fromRoot.fills[0]?.color && rootClone.fills[0]?.color) {
    rootClone.fills[0] = {
      ...rootClone.fills[0],
      color: lerpHex(fromRoot.fills[0].color, rootClone.fills[0].color, t),
    };
  }
  rootClone.children = childIds;

  let seq = 0;
  // First draw unmatched departing nodes fading out
  for (const item of fromItems) {
    if (toMap.has(item.key)) continue;
    const id = `__sa_${seq++}`;
    nodes[id] = {
      ...item.node,
      id,
      opacity: Math.max(0, item.opacity * (1 - t)),
    };
    childIds.push(id);
  }

  // Draw matched (interpolated) + incoming nodes in destination z-order
  for (const dst of toItems) {
    const src = fromMap.get(dst.key);
    const id = `__sa_${seq++}`;
    if (!src) {
      nodes[id] = {
        ...dst.node,
        id,
        opacity: Math.max(0, dst.opacity * t),
      };
      childIds.push(id);
      continue;
    }

    const blended: SceneNode = {
      ...dst.node,
      id,
      x: lerp(src.frameX, dst.frameX, t),
      y: lerp(src.frameY, dst.frameY, t),
      width: Math.max(1, lerp(src.node.width, dst.node.width, t)),
      height: Math.max(1, lerp(src.node.height, dst.node.height, t)),
      rotation: lerp(src.node.rotation || 0, dst.node.rotation || 0, t),
      opacity: lerp(src.opacity, dst.opacity, t),
      cornerRadius: lerp(src.node.cornerRadius || 0, dst.node.cornerRadius || 0, t),
      fontSize:
        src.node.fontSize && dst.node.fontSize
          ? lerp(src.node.fontSize, dst.node.fontSize, t)
          : dst.node.fontSize,
    };

    if (src.node.fills[0]?.color && blended.fills[0]?.color) {
      blended.fills[0] = {
        ...blended.fills[0],
        color: lerpHex(src.node.fills[0].color, blended.fills[0].color, t),
        opacity: lerp(src.node.fills[0].opacity ?? 1, blended.fills[0].opacity ?? 1, t),
      };
    }
    if (src.node.strokes[0]?.color && blended.strokes[0]?.color) {
      blended.strokes[0] = {
        ...blended.strokes[0],
        color: lerpHex(src.node.strokes[0].color, blended.strokes[0].color, t),
        width: lerp(src.node.strokes[0].width, blended.strokes[0].width, t),
      };
    }

    nodes[id] = blended;
    childIds.push(id);
  }

  nodes[rootId] = rootClone;
  return {
    rootId,
    page: {
      ...sourcePage,
      rootIds: [rootId],
      nodes,
    },
  };
}
