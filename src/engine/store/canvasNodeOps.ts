import { BooleanOp, BrushConfig, ENGINE_CONSTANTS, NodeType, Page, PathPoint, ProjectDocument, SceneNode, ToolType } from '../types';
import { createUid } from './uidsAndStarter';
import { reflowAutoLayoutInPage } from './layoutEngine';
import { applyMatrix, computeBooleanPath, getParentWorldMatrix, getSelectionBounds, getWorldBounds, getWorldMatrix, invertMatrix, nodeToWorldPolygon } from '../math';

export interface CanvasOpsContext {
  state: { doc: ProjectDocument; selectedIds: string[]; penDraft: { points: PathPoint[] } | null; activeTool: ToolType; brush: BrushConfig };
  getActivePage(): Page;
  filterTopMostSelection(ids: string[]): string[];
  mutateDoc(mutator: (doc: ProjectDocument, page: Page) => void, recordHistory?: boolean): void;
  setSelection(ids: string[]): void;
  updateNodes(ids: string[], updater: (node: SceneNode) => void, recordHistory?: boolean): void;
  emit(uiUpdate?: boolean): void;
  setTool(tool: ToolType): void;
  createNode(
    type: NodeType,
    x: number,
    y: number,
    width: number,
    height: number,
    extra?: Partial<SceneNode>,
    parentId?: string | null
  ): string;
}

export function reparentNodeOp(store: CanvasOpsContext, 
    sourceId: string,
    targetId: string | null,
    position: 'inside' | 'before' | 'after'
  ): void {
    if (sourceId === targetId) return;
    const page = store.getActivePage();
    const src = page.nodes[sourceId];
    if (!src) return;
    // Prevent dropping into own descendant
    let check = targetId;
    while (check) {
      if (check === sourceId) return;
      check = page.nodes[check]?.parentId ?? null;
    }

    store.mutateDoc((_doc, p) => {
      const node = p.nodes[sourceId];
      const worldOrigin = applyMatrix(getWorldMatrix(p, sourceId), { x: 0, y: 0 });
      const oldParentId = node.parentId;

      // Remove from old list
      if (oldParentId && p.nodes[oldParentId]) {
        p.nodes[oldParentId].children = p.nodes[oldParentId].children.filter((c) => c !== sourceId);
      } else {
        p.rootIds = p.rootIds.filter((r) => r !== sourceId);
      }

      let newParentId: string | null = null;
      if (position === 'inside' && targetId && p.nodes[targetId]) {
        const target = p.nodes[targetId];
        // Dropping onto a shape creates a layer mask!
        const isContainer =
          target.type === 'frame' ||
          target.type === 'group' ||
          target.type === 'component' ||
          target.type === 'instance';
        if (!isContainer) {
          // Create mask group containing shape (mask) + dropped node
          const maskGroupId = createUid('group');
          const tb = getWorldBounds(p, targetId);
          const tParent = target.parentId;
          const tList = tParent && p.nodes[tParent] ? p.nodes[tParent].children : p.rootIds;
          const tIdx = tList.indexOf(targetId);
          const tParentInv = tParent ? invertMatrix(getWorldMatrix(p, tParent)) : null;
          const gLocal = tParentInv ? applyMatrix(tParentInv, { x: tb.x, y: tb.y }) : { x: tb.x, y: tb.y };

          p.nodes[maskGroupId] = {
            id: maskGroupId,
            type: 'group',
            name: 'Mask Group',
            parentId: tParent,
            children: [targetId, sourceId],
            x: Math.round(gLocal.x),
            y: Math.round(gLocal.y),
            width: Math.max(1, Math.round(tb.width)),
            height: Math.max(1, Math.round(tb.height)),
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            fills: [],
            strokes: [],
            cornerRadius: 0,
          };
          target.isMask = true;
          target.parentId = maskGroupId;
          target.x = 0;
          target.y = 0;
          node.parentId = maskGroupId;
          node.x = Math.round(worldOrigin.x - tb.x);
          node.y = Math.round(worldOrigin.y - tb.y);
          tList.splice(tIdx >= 0 ? tIdx : tList.length, 1, maskGroupId);
          return;
        }
        newParentId = targetId;
        target.children.push(sourceId);
      } else if (targetId && p.nodes[targetId]) {
        const target = p.nodes[targetId];
        newParentId = target.parentId;
        const list = newParentId && p.nodes[newParentId] ? p.nodes[newParentId].children : p.rootIds;
        const idx = list.indexOf(targetId);
        const insertAt = position === 'after' ? idx + 1 : Math.max(0, idx);
        list.splice(insertAt, 0, sourceId);
      } else {
        newParentId = null;
        p.rootIds.push(sourceId);
      }

      node.parentId = newParentId;
      const newParentInv = newParentId ? invertMatrix(getWorldMatrix(p, newParentId)) : null;
      const newLocal = newParentInv ? applyMatrix(newParentInv, worldOrigin) : worldOrigin;
      node.x = Math.round(newLocal.x);
      node.y = Math.round(newLocal.y);

      if (oldParentId && p.nodes[oldParentId]) reflowAutoLayoutInPage(p, oldParentId);
      if (newParentId && p.nodes[newParentId]) reflowAutoLayoutInPage(p, newParentId);
    });
  }

export function reorderZOp(store: CanvasOpsContext, direction: 'front' | 'back' | 'forward' | 'backward'): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length === 0) return;
    store.mutateDoc((_doc, page) => {
      for (const id of ids) {
        const node = page.nodes[id];
        if (!node) continue;
        const list = node.parentId && page.nodes[node.parentId] ? page.nodes[node.parentId].children : page.rootIds;
        const idx = list.indexOf(id);
        if (idx < 0) continue;
        list.splice(idx, 1);
        if (direction === 'front') list.push(id);
        else if (direction === 'back') list.unshift(id);
        else if (direction === 'forward') list.splice(Math.min(list.length, idx + 1), 0, id);
        else list.splice(Math.max(0, idx - 1), 0, id);
      }
    });
  }

export function alignSelectionOp(store: CanvasOpsContext, 
    mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'
  ): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length === 0) return;
    const page = store.getActivePage();

    // Single selection inside a parent container aligns to the parent's bounds
    if (ids.length === 1) {
      const single = page.nodes[ids[0]];
      if (!single || single.locked || !single.parentId || !page.nodes[single.parentId]) return;
      const parent = page.nodes[single.parentId];
      store.mutateDoc((_doc, p) => {
        const node = p.nodes[single.id];
        if (!node) return;
        if (mode === 'left') node.x = 0;
        else if (mode === 'centerX') node.x = Math.round((parent.width - node.width) / 2);
        else if (mode === 'right') node.x = Math.round(parent.width - node.width);
        else if (mode === 'top') node.y = 0;
        else if (mode === 'centerY') node.y = Math.round((parent.height - node.height) / 2);
        else if (mode === 'bottom') node.y = Math.round(parent.height - node.height);
      });
      return;
    }

    const bounds = getSelectionBounds(page, ids);
    if (!bounds) return;

    store.mutateDoc((_doc, p) => {
      for (const id of ids) {
        const node = p.nodes[id];
        if (!node || node.locked) continue;
        const nb = getWorldBounds(p, id);
        let dx = 0;
        let dy = 0;
        if (mode === 'left') dx = bounds.x - nb.x;
        else if (mode === 'centerX') dx = bounds.x + bounds.width / 2 - (nb.x + nb.width / 2);
        else if (mode === 'right') dx = bounds.x + bounds.width - (nb.x + nb.width);
        else if (mode === 'top') dy = bounds.y - nb.y;
        else if (mode === 'centerY') dy = bounds.y + bounds.height / 2 - (nb.y + nb.height / 2);
        else if (mode === 'bottom') dy = bounds.y + bounds.height - (nb.y + nb.height);
        node.x = Math.round(node.x + dx);
        node.y = Math.round(node.y + dy);
      }
    });
  }

export function distributeSelectionOp(store: CanvasOpsContext, axis: 'horizontal' | 'vertical'): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length < 3) return;
    const page = store.getActivePage();
    const items = ids
      .map((id) => ({ id, bounds: getWorldBounds(page, id) }))
      .sort((a, b) => (axis === 'horizontal' ? a.bounds.x - b.bounds.x : a.bounds.y - b.bounds.y));

    const first = items[0];
    const last = items[items.length - 1];
    const totalSize = items.reduce(
      (sum, it) => sum + (axis === 'horizontal' ? it.bounds.width : it.bounds.height),
      0
    );
    const span =
      axis === 'horizontal'
        ? last.bounds.x + last.bounds.width - first.bounds.x
        : last.bounds.y + last.bounds.height - first.bounds.y;
    const gap = (span - totalSize) / (items.length - 1);

    store.mutateDoc((_doc, p) => {
      let cursor =
        axis === 'horizontal'
          ? first.bounds.x + first.bounds.width + gap
          : first.bounds.y + first.bounds.height + gap;
      for (let i = 1; i < items.length - 1; i++) {
        const it = items[i];
        const node = p.nodes[it.id];
        if (!node) continue;
        if (axis === 'horizontal') {
          node.x = Math.round(node.x + (cursor - it.bounds.x));
          cursor += it.bounds.width + gap;
        } else {
          node.y = Math.round(node.y + (cursor - it.bounds.y));
          cursor += it.bounds.height + gap;
        }
      }
    });
  }

export function applyBooleanOpOp(store: CanvasOpsContext, op: BooleanOp): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length < 2) return;
    const page = store.getActivePage();
    const nodeA = page.nodes[ids[0]];
    const nodeB = page.nodes[ids[1]];
    if (!nodeA || !nodeB) return;

    const polyA = nodeToWorldPolygon(page, nodeA);
    const polyB = nodeToWorldPolygon(page, nodeB);
    const res = computeBooleanPath(polyA, polyB, op);
    if (!res) return;

    const newId = createUid('path');
    store.mutateDoc((_doc, p) => {
      const parentId = nodeA.parentId;
      const parentInv = parentId ? invertMatrix(getParentWorldMatrix(p, nodeA)) : null;
      const localOrigin = parentInv
        ? applyMatrix(parentInv, { x: res.x, y: res.y })
        : { x: res.x, y: res.y };

      const opLabels: Record<BooleanOp, string> = {
        union: 'Union',
        subtract: 'Subtract',
        intersect: 'Intersect',
        exclude: 'Exclude',
      };

      const newNode: SceneNode = {
        id: newId,
        type: 'path',
        name: opLabels[op],
        parentId,
        children: [],
        x: Math.round(localOrigin.x),
        y: Math.round(localOrigin.y),
        width: Math.round(res.width),
        height: Math.round(res.height),
        rotation: 0,
        opacity: nodeA.opacity,
        visible: true,
        locked: false,
        blendMode: 'source-over',
        fills: JSON.parse(JSON.stringify(nodeA.fills.length ? nodeA.fills : [{ type: 'solid', color: '#0B63F6', opacity: 1, visible: true }])),
        strokes: JSON.parse(JSON.stringify(nodeA.strokes)),
        cornerRadius: 0,
        points: res.points,
        closed: true,
      };

      p.nodes[newId] = newNode;

      // Remove consumed shapes
      for (const consumedId of [ids[0], ids[1]]) {
        const cn = p.nodes[consumedId];
        if (!cn) continue;
        if (cn.parentId && p.nodes[cn.parentId]) {
          p.nodes[cn.parentId].children = p.nodes[cn.parentId].children.filter((c) => c !== consumedId);
        } else {
          p.rootIds = p.rootIds.filter((r) => r !== consumedId);
        }
        delete p.nodes[consumedId];
      }

      if (parentId && p.nodes[parentId]) {
        p.nodes[parentId].children.push(newId);
      } else {
        p.rootIds.push(newId);
      }
    });
    store.setSelection([newId]);
  }

export function flipSelectionOp(store: CanvasOpsContext, axis: 'h' | 'v'): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length === 0) return;
    store.updateNodes(ids, (node) => {
      if (axis === 'h') node.flipX = !node.flipX;
      else node.flipY = !node.flipY;
    });
  }

export function replaceSelectionColorOp(store: CanvasOpsContext, rootIds: string[], oldHex: string, newHex: string): void {
    const target = oldHex.toUpperCase();
    const next = newHex.toUpperCase();
    if (target === next || rootIds.length === 0) return;
    store.mutateDoc((_doc, page) => {
      const visited = new Set<string>();
      const walk = (id: string) => {
        if (visited.has(id)) return;
        visited.add(id);
        const node = page.nodes[id];
        if (!node) return;
        for (const f of node.fills) {
          if (f.color.toUpperCase() === target) {
            f.color = next;
            f.colorStyleId = null;
          }
          if (f.gradientStops) {
            for (const st of f.gradientStops) {
              if (st.color.toUpperCase() === target) st.color = next;
            }
          }
        }
        for (const s of node.strokes) {
          if (s.color.toUpperCase() === target) {
            s.color = next;
            s.colorStyleId = null;
          }
        }
        for (const cid of node.children) walk(cid);
      };
      for (const rid of rootIds) walk(rid);
    });
  }

export function finishPenPathOp(store: CanvasOpsContext, closed: boolean): void {
    const draft = store.state.penDraft;
    if (!draft) return;
    store.state.penDraft = null;
    if (draft.points.length < 2) {
      store.emit(true);
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of draft.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const localPts: PathPoint[] = draft.points.map((p) => ({
      ...p,
      x: Number((p.x - minX).toFixed(2)),
      y: Number((p.y - minY).toFixed(2)),
    }));

    const id = store.createNode('path', Math.round(minX), Math.round(minY), Math.round(width), Math.round(height), {
      name: 'Vector Path',
      points: localPts,
      closed,
      fills: closed
        ? [{ type: 'solid', color: '#D3E3FD', opacity: 1, visible: true }]
        : [],
      strokes: [
        {
          color: '#141518',
          width: 2,
          opacity: 1,
          visible: true,
          align: 'center',
          dash: [],
          cap: 'round',
          join: 'round',
        },
      ],
    });
    store.setSelection([id]);
  }

export function ensureRasterLayerForPaintOp(store: CanvasOpsContext, worldX: number, worldY: number): string {
    const page = store.getActivePage();
    // If a raster layer is selected, paint on it
    const selectedRaster = store.state.selectedIds.find((id) => page.nodes[id]?.type === 'raster');
    if (selectedRaster) return selectedRaster;
    // Otherwise check top-most visible unlocked raster layer
    for (let i = page.rootIds.length - 1; i >= 0; i--) {
      const n = page.nodes[page.rootIds[i]];
      if (n && n.type === 'raster' && n.visible && !n.locked) {
        return n.id;
      }
    }
    // Auto-create a raster layer centered near the cursor
    const size = ENGINE_CONSTANTS.RASTER_DEFAULT_SIZE;
    const id = store.createNode(
      'raster',
      Math.round(worldX - size / 2),
      Math.round(worldY - size / 2),
      size,
      size,
      { name: 'Raster Layer' }
    );
    store.setSelection([id]);
    return id;
  }

