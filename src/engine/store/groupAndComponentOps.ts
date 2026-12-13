import type { ComponentPropertyDef, Page, ProjectDocument, SceneNode } from '../types';
import { createUid } from './uidsAndStarter';
import { cloneSubtreeInPage, syncComponentInstancesInPage } from './componentAndStyleOps';
import { reflowAutoLayoutInPage } from './layoutEngine';
import { getParentWorldMatrix, getSelectionBounds, getWorldBounds, getWorldMatrix, applyMatrix, invertMatrix } from '../math';

export interface StoreContext {
  state: { doc: ProjectDocument; selectedIds: string[] };
  getActivePage(): Page;
  filterTopMostSelection(ids: string[]): string[];
  mutateDoc(mutator: (doc: ProjectDocument, page: Page) => void, recordHistory?: boolean): void;
  setSelection(ids: string[]): void;
  updateNodes(ids: string[], updater: (node: SceneNode) => void, recordHistory?: boolean): void;
  groupSelection(): void;
}

export function groupSelectionOp(store: StoreContext): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length < 1) return;
    const page = store.getActivePage();
    const bounds = getSelectionBounds(page, ids);
    if (!bounds) return;

    const firstNode = page.nodes[ids[0]];
    const commonParent = ids.every((id) => page.nodes[id]?.parentId === firstNode.parentId)
      ? firstNode.parentId
      : null;

    const groupId = createUid('group');
    store.mutateDoc((_doc, p) => {
      const parentWorldMat = commonParent ? getWorldMatrix(p, commonParent) : null;
      const parentInv = parentWorldMat ? invertMatrix(parentWorldMat) : null;
      const localOrigin = parentInv
        ? applyMatrix(parentInv, { x: bounds.x, y: bounds.y })
        : { x: bounds.x, y: bounds.y };

      const groupNode: SceneNode = {
        id: groupId,
        type: 'group',
        name: 'Group',
        parentId: commonParent,
        children: [...ids],
        x: Math.round(localOrigin.x),
        y: Math.round(localOrigin.y),
        width: Math.max(1, Math.round(bounds.width)),
        height: Math.max(1, Math.round(bounds.height)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        blendMode: 'source-over',
        fills: [],
        strokes: [],
        cornerRadius: 0,
      };
      p.nodes[groupId] = groupNode;

      // Remove ids from their old containers and adjust coordinates relative to group
      const idSet = new Set(ids);
      let insertIdx = -1;
      const targetList = commonParent && p.nodes[commonParent] ? p.nodes[commonParent].children : p.rootIds;
      insertIdx = Math.max(
        0,
        targetList.findIndex((cid) => idSet.has(cid))
      );

      for (const id of ids) {
        const n = p.nodes[id];
        const wb = getWorldBounds(p, id);
        if (n.parentId && p.nodes[n.parentId]) {
          p.nodes[n.parentId].children = p.nodes[n.parentId].children.filter((c) => c !== id);
        } else {
          p.rootIds = p.rootIds.filter((r) => r !== id);
        }
        n.parentId = groupId;
        n.x = Math.round(wb.x - bounds.x);
        n.y = Math.round(wb.y - bounds.y);
      }

      const nextTargetList =
        commonParent && p.nodes[commonParent] ? p.nodes[commonParent].children : p.rootIds;
      nextTargetList.splice(Math.min(insertIdx, nextTargetList.length), 0, groupId);
    });
    store.setSelection([groupId]);
  }

export function ungroupSelectionOp(store: StoreContext): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    const page = store.getActivePage();
    const groups = ids.filter((id) => {
      const t = page.nodes[id]?.type;
      return t === 'group' || t === 'frame';
    });
    if (groups.length === 0) return;

    const newSelection: string[] = [];
    store.mutateDoc((_doc, p) => {
      for (const gid of groups) {
        const g = p.nodes[gid];
        if (!g || g.children.length === 0) continue;
        const parentId = g.parentId;
        const targetList = parentId && p.nodes[parentId] ? p.nodes[parentId].children : p.rootIds;
        const idx = targetList.indexOf(gid);
        const parentInv = parentId ? invertMatrix(getWorldMatrix(p, parentId)) : null;

        const movedChildren: string[] = [];
        for (const cid of g.children) {
          const child = p.nodes[cid];
          if (!child) continue;
          const worldMat = getWorldMatrix(p, cid);
          const worldOrigin = applyMatrix(worldMat, { x: 0, y: 0 });
          const localOrigin = parentInv ? applyMatrix(parentInv, worldOrigin) : worldOrigin;
          child.parentId = parentId;
          child.x = Math.round(localOrigin.x);
          child.y = Math.round(localOrigin.y);
          child.rotation = (child.rotation + g.rotation) % 360;
          movedChildren.push(cid);
          newSelection.push(cid);
        }

        targetList.splice(idx >= 0 ? idx : targetList.length, 1, ...movedChildren);
        delete p.nodes[gid];
      }
    });
    store.setSelection(newSelection);
  }

export function createComponentFromSelectionOp(store: StoreContext): void {
    const ids = store.filterTopMostSelection(store.state.selectedIds);
    if (ids.length === 0) return;
    const page = store.getActivePage();
    if (ids.length === 1 && page.nodes[ids[0]]?.type === 'frame') {
      store.updateNodes(ids, (n) => {
        n.type = 'component';
        if (!n.name.startsWith('Component')) n.name = `Component / ${n.name}`;
      });
      return;
    }
    store.groupSelection();
    const createdId = store.state.selectedIds[0];
    if (createdId) {
      store.updateNodes([createdId], (n) => {
        n.type = 'component';
        n.name = 'Component';
        n.clipContent = false;
      });
    }
  }

export function createInstanceOfComponentOp(store: StoreContext, componentId: string): void {
    const page = store.getActivePage();
    const master = page.nodes[componentId];
    if (!master || master.type !== 'component') return;
    const instId = createUid('inst');
    store.mutateDoc((_doc, p) => {
      const m = p.nodes[componentId];
      const inst: SceneNode = JSON.parse(JSON.stringify(m));
      inst.id = instId;
      inst.type = 'instance';
      inst.componentId = componentId;
      inst.name = `${m.name} Instance`;
      inst.x = m.x + m.width + 32;
      inst.y = m.y;
      inst.parentId = m.parentId;
      inst.children = [];
      p.nodes[instId] = inst;
      for (const cid of m.children) {
        const cloned = cloneSubtreeInPage(p, cid, instId, 0, 0);
        if (cloned) inst.children.push(cloned);
      }
      if (inst.parentId && p.nodes[inst.parentId]) {
        p.nodes[inst.parentId].children.push(instId);
      } else {
        p.rootIds.push(instId);
      }
    });
    store.setSelection([instId]);
  }

export function detachInstanceOp(store: StoreContext, instanceId: string): void {
    store.updateNodes([instanceId], (n) => {
      if (n.type === 'instance') {
        n.type = 'frame';
        n.componentId = null;
        n.overrides = undefined;
        n.propertyValues = undefined;
      }
    });
  }

export function swapInstanceOp(store: StoreContext, instanceId: string, newComponentId: string): void {
    store.mutateDoc((_doc, page) => {
      const inst = page.nodes[instanceId];
      const master = page.nodes[newComponentId];
      if (!inst || inst.type !== 'instance' || !master || master.type !== 'component') return;
      inst.componentId = newComponentId;
      inst.width = master.width;
      inst.height = master.height;
      inst.variantProperties = master.variantProperties ? { ...master.variantProperties } : undefined;
      inst.overrides = undefined;
      inst.propertyValues = undefined;
      syncComponentInstancesInPage(page, newComponentId);
      if (inst.parentId) reflowAutoLayoutInPage(page, inst.parentId);
    });
  }

export function resetInstanceOverridesOp(store: StoreContext, instanceId: string): void {
    store.mutateDoc((_doc, page) => {
      const inst = page.nodes[instanceId];
      if (!inst || inst.type !== 'instance' || !inst.componentId) return;
      const master = page.nodes[inst.componentId];
      if (!master) return;
      inst.overrides = undefined;
      inst.propertyValues = undefined;
      inst.width = master.width;
      inst.height = master.height;
      inst.opacity = master.opacity;
      inst.blendMode = master.blendMode;
      syncComponentInstancesInPage(page, master.id);
      if (inst.parentId) reflowAutoLayoutInPage(page, inst.parentId);
    });
  }

export function addComponentPropertyOp(store: StoreContext, componentId: string, prop: Omit<ComponentPropertyDef, 'id'>): string {
    const id = createUid('prop');
    store.mutateDoc((_doc, page) => {
      const comp = page.nodes[componentId];
      if (!comp || comp.type !== 'component') return;
      if (!comp.componentProperties) comp.componentProperties = [];
      comp.componentProperties.push({ id, ...prop });
      syncComponentInstancesInPage(page, componentId);
    });
    return id;
  }

export function removeComponentPropertyOp(store: StoreContext, componentId: string, propId: string): void {
    store.mutateDoc((_doc, page) => {
      const comp = page.nodes[componentId];
      if (!comp || comp.type !== 'component') return;
      comp.componentProperties = (comp.componentProperties || []).filter((p) => p.id !== propId);
      syncComponentInstancesInPage(page, componentId);
    });
  }

export function setInstancePropertyValueOp(store: StoreContext, instanceId: string, propId: string, value: string | boolean): void {
    store.mutateDoc((_doc, page) => {
      const inst = page.nodes[instanceId];
      if (!inst || inst.type !== 'instance' || !inst.componentId) return;
      if (!inst.propertyValues) inst.propertyValues = {};
      inst.propertyValues[propId] = value;
      inst.overrides = { ...(inst.overrides || {}), [propId]: value };
      syncComponentInstancesInPage(page, inst.componentId);
      if (inst.parentId) reflowAutoLayoutInPage(page, inst.parentId);
    });
  }

export function createComponentVariantOp(store: StoreContext, componentId: string): string | null {
    const page = store.getActivePage();
    const master = page.nodes[componentId];
    if (!master || master.type !== 'component') return null;
    const newId = createUid('cmp');
    store.mutateDoc((_doc, p) => {
      const m = p.nodes[componentId];
      if (!m) return;
      const groupId = m.variantGroup || createUid('vg');
      m.variantGroup = groupId;
      if (!m.variantProperties) m.variantProperties = { Variant: 'Default' };
      const existingCount = Object.values(p.nodes).filter(
        (n) => n.type === 'component' && n.variantGroup === groupId
      ).length;
      const cloned: SceneNode = JSON.parse(JSON.stringify(m));
      cloned.id = newId;
      cloned.name = `${m.name.split('/')[0].trim()} / Variant ${existingCount + 1}`;
      cloned.x = m.x + m.width + 24;
      cloned.y = m.y;
      cloned.variantGroup = groupId;
      cloned.variantProperties = { Variant: `Variant ${existingCount + 1}` };
      cloned.children = [];
      p.nodes[newId] = cloned;
      for (const cid of m.children) {
        const ch = cloneSubtreeInPage(p, cid, newId, 0, 0);
        if (ch) cloned.children.push(ch);
      }
      if (m.parentId && p.nodes[m.parentId]) {
        p.nodes[m.parentId].children.push(newId);
      } else {
        p.rootIds.push(newId);
      }
    });
    store.setSelection([newId]);
    return newId;
  }

