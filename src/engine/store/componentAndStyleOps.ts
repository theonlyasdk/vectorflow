import { ColorStyle, DesignVariable, FrameThemeMode, Page, ProjectDocument, SceneNode, TextStyle, VariableMode } from '../types';
import { deriveDarkModeHex } from '../colorUtils';
import { createUid } from './uidsAndStarter';
import { reflowAutoLayoutInPage } from './layoutEngine';

export interface StyleOpsStore {
  mutateDoc(mutator: (doc: ProjectDocument, page: Page) => void, recordHistory?: boolean): void;
}

export function addColorStyleOp(store: StyleOpsStore, name: string, lightHex: string, darkHex?: string): string {
  const id = createUid('cs');
  const derivedDark = darkHex || deriveDarkModeHex(lightHex);
  store.mutateDoc((doc) => {
    if (!doc.colorStyles) doc.colorStyles = [];
    doc.colorStyles.push({
      id,
      name: name.trim() || 'Color Style',
      lightHex: lightHex.toUpperCase(),
      darkHex: derivedDark.toUpperCase(),
    });
  });
  return id;
}

export function updateColorStyleOp(store: StyleOpsStore, styleId: string, patch: Partial<Omit<ColorStyle, 'id'>>, recordHistory = true): void {
  store.mutateDoc((doc) => {
    const cs = (doc.colorStyles || []).find((s) => s.id === styleId);
    if (!cs) return;
    if (patch.name !== undefined) cs.name = patch.name;
    if (patch.lightHex !== undefined) cs.lightHex = patch.lightHex.toUpperCase();
    if (patch.darkHex !== undefined) cs.darkHex = patch.darkHex.toUpperCase();
    syncStylesInDoc(doc);
  }, recordHistory);
}

export function deleteColorStyleOp(store: StyleOpsStore, styleId: string): void {
  store.mutateDoc((doc) => {
    doc.colorStyles = (doc.colorStyles || []).filter((s) => s.id !== styleId);
    syncStylesInDoc(doc);
  });
}

export function linkFillColorStyleOp(store: StyleOpsStore, nodeIds: string[], styleId: string | null, fillIdx = 0): void {
  if (nodeIds.length === 0) return;
  store.mutateDoc((doc, page) => {
    for (const id of nodeIds) {
      const node = page.nodes[id];
      if (!node) continue;
      if (node.fills.length === 0 && styleId) node.fills.push({ type: 'solid', color: '#000000', opacity: 1, visible: true });
      const f = node.fills[fillIdx];
      if (f) f.colorStyleId = styleId;
    }
    syncStylesInDoc(doc);
  });
}

export function linkStrokeColorStyleOp(store: StyleOpsStore, nodeIds: string[], styleId: string | null, strokeIdx = 0): void {
  if (nodeIds.length === 0) return;
  store.mutateDoc((doc, page) => {
    for (const id of nodeIds) {
      const node = page.nodes[id];
      if (node && node.strokes[strokeIdx]) node.strokes[strokeIdx].colorStyleId = styleId;
    }
    syncStylesInDoc(doc);
  });
}

export function addTextStyleOp(store: StyleOpsStore, style: Omit<TextStyle, 'id'>): string {
  const id = createUid('ts');
  store.mutateDoc((doc) => {
    if (!doc.textStyles) doc.textStyles = [];
    doc.textStyles.push({ id, ...style, name: style.name.trim() || 'Text Style' });
  });
  return id;
}

export function updateTextStyleOp(store: StyleOpsStore, styleId: string, patch: Partial<Omit<TextStyle, 'id'>>, recordHistory = true): void {
  store.mutateDoc((doc) => {
    const ts = (doc.textStyles || []).find((s) => s.id === styleId);
    if (ts) { Object.assign(ts, patch); syncStylesInDoc(doc); }
  }, recordHistory);
}

export function deleteTextStyleOp(store: StyleOpsStore, styleId: string): void {
  store.mutateDoc((doc) => {
    doc.textStyles = (doc.textStyles || []).filter((s) => s.id !== styleId);
    syncStylesInDoc(doc);
  });
}

export function applyTextStyleToNodesOp(store: StyleOpsStore, nodeIds: string[], styleId: string | null): void {
  if (nodeIds.length === 0) return;
  store.mutateDoc((doc, page) => {
    for (const id of nodeIds) {
      const node = page.nodes[id];
      if (node && node.type === 'text') node.textStyleId = styleId;
    }
    syncStylesInDoc(doc);
  });
}

export function setFrameThemeModeOp(store: StyleOpsStore, nodeIds: string[], mode: FrameThemeMode): void {
  if (nodeIds.length === 0) return;
  store.mutateDoc((doc, page) => {
    for (const id of nodeIds) {
      const node = page.nodes[id];
      if (node && (node.type === 'frame' || node.type === 'component' || node.type === 'instance')) node.themeMode = mode;
    }
    syncStylesInDoc(doc);
  });
}

export function addVariableOp(store: StyleOpsStore, variable: Omit<DesignVariable, 'id'>): string {
  const id = createUid('var');
  store.mutateDoc((doc) => {
    if (!doc.variables) doc.variables = [];
    doc.variables.push({ id, ...variable, name: variable.name.trim() || `variable-${doc.variables.length + 1}` });
  });
  return id;
}

export function updateVariableOp(store: StyleOpsStore, varId: string, patch: Partial<Omit<DesignVariable, 'id'>>, recordHistory = true): void {
  store.mutateDoc((doc) => {
    const v = (doc.variables || []).find((item) => item.id === varId);
    if (v) Object.assign(v, patch);
  }, recordHistory);
}

export function deleteVariableOp(store: StyleOpsStore, varId: string): void {
  store.mutateDoc((doc) => {
    doc.variables = (doc.variables || []).filter((item) => item.id !== varId);
  });
}

export function cloneSubtreeInPage(
  page: Page,
  sourceId: string,
  newParentId: string | null,
  offsetX: number,
  offsetY: number
): string | null {
  return cloneSubtreeWithMap(page, sourceId, newParentId, offsetX, offsetY, new Map());
}

export function cloneSubtreeWithMap(
    page: Page,
    srcId: string,
    newParentId: string | null,
    offsetX: number,
    offsetY: number,
    idMap: Map<string, string>
  ): string | null {
    const src = page.nodes[srcId];
    if (!src) return null;
    const newId = createUid(src.type.slice(0, 3));
    idMap.set(srcId, newId);
    const cloned: SceneNode = JSON.parse(JSON.stringify(src));
    cloned.id = newId;
    cloned.parentId = newParentId;
    cloned.x += offsetX;
    cloned.y += offsetY;
    cloned.children = [];
    page.nodes[newId] = cloned;
    for (const cid of src.children) {
      const childNew = cloneSubtreeWithMap(page, cid, newId, 0, 0, idMap);
      if (childNew) cloned.children.push(childNew);
    }
    return newId;
  }




export function deleteSubtreeInPage(page: Page, id: string): void {
  const node = page.nodes[id];
  if (!node) return;
  for (const cid of [...node.children]) {
    deleteSubtreeInPage(page, cid);
  }
  delete page.nodes[id];
}

export function syncComponentInstancesInPage(page: Page, componentId: string): void {
    const master = page.nodes[componentId];
    if (!master || master.type !== 'component') return;
    for (const node of Object.values(page.nodes)) {
      if (node.type === 'instance' && node.componentId === componentId) {
        node.fills = JSON.parse(JSON.stringify(master.fills));
        node.strokes = JSON.parse(JSON.stringify(master.strokes));
        node.cornerRadius = master.cornerRadius;
        node.cornerRadii = master.cornerRadii ? [...master.cornerRadii] : undefined;
        node.blur = master.blur;
        node.backdropBlur = master.backdropBlur;
        node.flipX = master.flipX;
        node.flipY = master.flipY;
        node.layoutGrids = master.layoutGrids ? JSON.parse(JSON.stringify(master.layoutGrids)) : undefined;
        node.shadow = master.shadow ? { ...master.shadow } : undefined;
        node.shadows = master.shadows ? JSON.parse(JSON.stringify(master.shadows)) : undefined;
        node.autoLayout = master.autoLayout ? { ...master.autoLayout } : undefined;
        node.componentProperties = master.componentProperties
          ? JSON.parse(JSON.stringify(master.componentProperties))
          : undefined;
        // Rebuild instance children cleanly from master
        for (const oldCid of node.children) {
          deleteSubtreeInPage(page, oldCid);
        }
        node.children = [];
        const childMap = new Map<string, string>();
        for (const mCid of master.children) {
          const clonedId = cloneSubtreeWithMap(page, mCid, node.id, 0, 0, childMap);
          if (clonedId) node.children.push(clonedId);
        }
        // Re-apply stored property overrides
        if (node.propertyValues && master.componentProperties) {
          for (const prop of master.componentProperties) {
            if (!(prop.id in node.propertyValues)) continue;
            const val = node.propertyValues[prop.id];
            const mappedTarget = prop.targetNodeId ? childMap.get(prop.targetNodeId) : undefined;
            if (prop.type === 'text' && mappedTarget && page.nodes[mappedTarget]) {
              page.nodes[mappedTarget].text = String(val);
            } else if (prop.type === 'boolean' && mappedTarget && page.nodes[mappedTarget]) {
              page.nodes[mappedTarget].visible = Boolean(val);
            }
          }
        }
        if (node.autoLayout && node.autoLayout.mode !== 'none') {
          reflowAutoLayoutInPage(page, node.id);
        }
      }
    }
  }


export function getEffectiveThemeMode(page: Page, nodeId: string): VariableMode {
    let cur: SceneNode | undefined = page.nodes[nodeId];
    let safety = 0;
    while (cur && safety < 128) {
      if (cur.themeMode === 'dark' || cur.themeMode === 'light') {
        return cur.themeMode;
      }
      cur = cur.parentId ? page.nodes[cur.parentId] : undefined;
      safety++;
    }
    return 'light';
  }
export function syncStylesInDoc(doc: ProjectDocument): void {
    const colorMap = new Map<string, ColorStyle>();
    for (const cs of doc.colorStyles || []) {
      colorMap.set(cs.id, cs);
    }
    const textMap = new Map<string, TextStyle>();
    for (const ts of doc.textStyles || []) {
      textMap.set(ts.id, ts);
    }

    for (const page of doc.pages) {
      const reflowParents = new Set<string>();
      for (const node of Object.values(page.nodes)) {
        const mode = getEffectiveThemeMode(page, node.id);

        // Sync linked fills
        for (const fill of node.fills) {
          if (fill.colorStyleId) {
            const cs = colorMap.get(fill.colorStyleId);
            if (cs) {
              const targetHex = mode === 'dark' ? cs.darkHex : cs.lightHex;
              fill.color = targetHex;
              if (fill.type === 'linear' && fill.gradientStops?.[0]) {
                fill.gradientStops[0].color = targetHex;
              }
            } else {
              fill.colorStyleId = null;
            }
          }
        }

        // Sync linked strokes
        for (const stroke of node.strokes) {
          if (stroke.colorStyleId) {
            const cs = colorMap.get(stroke.colorStyleId);
            if (cs) {
              stroke.color = mode === 'dark' ? cs.darkHex : cs.lightHex;
            } else {
              stroke.colorStyleId = null;
            }
          }
        }

        // Sync linked text styles
        if (node.type === 'text' && node.textStyleId) {
          const ts = textMap.get(node.textStyleId);
          if (ts) {
            node.fontFamily = ts.fontFamily;
            node.fontSize = ts.fontSize;
            node.fontWeight = ts.fontWeight;
            node.lineHeight = ts.lineHeight;
            if (ts.letterSpacing !== undefined) node.letterSpacing = ts.letterSpacing;
            if (node.parentId) reflowParents.add(node.parentId);
          } else {
            node.textStyleId = null;
          }
        }
      }
      reflowParents.forEach((pid) => reflowAutoLayoutInPage(page, pid));
    }
  }

