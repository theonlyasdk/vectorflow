import {
  AutoLayoutConfig,
  BlendMode,
  BooleanOp,
  BrushConfig,
  Camera,
  CanvasComment,
  CanvasGuide,
  ColorStyle,
  ComponentPropertyDef,
  DEFAULT_AUTO_LAYOUT,
  DEFAULT_CONSTRAINTS,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DesignVariable,
  DropShadowEffect,
  ENGINE_CONSTANTS,
  FillStyle,
  FrameThemeMode,
  GuideLine,
  LayoutConstraints,
  NodeEffect,
  NodeType,
  Page,
  PathPoint,
  Point2D,
  ProjectDocument,
  PrototypeInteraction,
  Rect2D,
  SceneNode,
  StrokeStyle,
  TextAlign,
  TextStyle,
  ToolType,
  VariableMode,
} from './types';
import {
  applyMatrix,
  getParentWorldMatrix,
  getSelectionBounds,
  getWorldMatrix,
  invertMatrix,
  Matrix2D,
} from './math';
import { KitItemDefinition, MATERIAL_3_KIT, instantiateKitItem } from './kits';
import { deriveDarkModeHex } from './colorUtils';
import { cloneDoc, createDefaultColorStyles, createDefaultTextStyles, createStarterDocument, createUid } from './store/uidsAndStarter';
import { loadProjectFromIDB, saveProjectToIDB } from './store/persistence';
import {
  applyAxisConstraint,
  applyConstraintsToChildrenInPage,
  clampNodeMinMax,
  measureTextHugSize,
  reflowAutoLayoutInPage,
} from './store/layoutEngine';
import {
  addComponentPropertyOp,
  createComponentFromSelectionOp,
  createComponentVariantOp,
  createInstanceOfComponentOp,
  detachInstanceOp,
  groupSelectionOp,
  removeComponentPropertyOp,
  resetInstanceOverridesOp,
  setInstancePropertyValueOp,
  swapInstanceOp,
  ungroupSelectionOp,
} from './store/groupAndComponentOps';
import {
  alignSelectionOp,
  applyBooleanOpOp,
  distributeSelectionOp,
  ensureRasterLayerForPaintOp,
  finishPenPathOp,
  flipSelectionOp,
  reorderZOp,
  reparentNodeOp,
  replaceSelectionColorOp,
} from './store/canvasNodeOps';
import {
  addColorStyleOp,
  addTextStyleOp,
  addVariableOp,
  applyTextStyleToNodesOp,
  cloneSubtreeInPage,
  cloneSubtreeWithMap,
  deleteColorStyleOp,
  deleteSubtreeInPage,
  deleteTextStyleOp,
  deleteVariableOp,
  getEffectiveThemeMode,
  linkFillColorStyleOp,
  linkStrokeColorStyleOp,
  setFrameThemeModeOp,
  syncComponentInstancesInPage,
  syncStylesInDoc,
  updateColorStyleOp,
  updateTextStyleOp,
  updateVariableOp,
} from './store/componentAndStyleOps';

export {
  createUid,
  cloneDoc,
  createDefaultColorStyles,
  createDefaultTextStyles,
  createStarterDocument,
  applyAxisConstraint,
  measureTextHugSize,
  deriveDarkModeHex,
  saveProjectToIDB,
  loadProjectFromIDB,
};

export interface CopiedNodeStyle {
  fills: FillStyle[];
  strokes: StrokeStyle[];
  shadows?: DropShadowEffect[];
  shadow?: DropShadowEffect;
  effects?: NodeEffect[];
  opacity: number;
  blendMode: BlendMode;
  cornerRadius: number;
  cornerRadii?: [number, number, number, number];
  blur?: number;
  backdropBlur?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: TextAlign;
  textColor?: string;
}

export interface EditorState {
  doc: ProjectDocument;
  selectedIds: string[];
  hoveredId: string | null;
  activeTool: ToolType;
  inspectorTab: 'design' | 'prototype' | 'inspect';
  prototypeDraft: { sourceId: string; currentWorld: Point2D } | null;
  editingTextId: string | null;
  editingPathId: string | null;
  selectedPathPointIdx: number | null;
  penDraft: { nodeId: string | null; points: PathPoint[] } | null;
  guides: GuideLine[];
  marquee: Rect2D | null;
  brush: BrushConfig;
  showGrid: boolean;
  clipboard: SceneNode[];
  styleClipboard: CopiedNodeStyle | null;
  canUndo: boolean;
  canRedo: boolean;
}

type Listener = () => void;

export interface FadingDeleteEntry {
  pageId: string;
  rootId: string;
  snapshotPage: Page;
  parentMatrix: Matrix2D | null;
  startTime: number;
  duration: number;
}

export class DesignStore {
  public state: EditorState;
  public defaultPageBackground = '#E8E9EC';
  public fadingDeletes: FadingDeleteEntry[] = [];
  private undoStack: ProjectDocument[] = [];
  private redoStack: ProjectDocument[] = [];
  private listeners = new Set<Listener>();
  private renderListeners = new Set<Listener>();
  private saveTimer: number | null = null;
  private batchSnapshot: ProjectDocument | null = null;

  constructor(initialDoc?: ProjectDocument) {
    const doc = initialDoc || createStarterDocument();
    if (!doc.colorStyles) doc.colorStyles = createDefaultColorStyles();
    if (!doc.textStyles) doc.textStyles = createDefaultTextStyles();
    this.state = {
      doc,
      selectedIds: [],
      hoveredId: null,
      activeTool: 'select',
      inspectorTab: 'design',
      prototypeDraft: null,
      editingTextId: null,
      editingPathId: null,
      selectedPathPointIdx: null,
      penDraft: null,
      guides: [],
      marquee: null,
      brush: {
        size: 16,
        hardness: 0.85,
        opacity: 1,
        color: '#0B63F6',
      },
      showGrid: false,
      clipboard: [],
      styleClipboard: null,
      canUndo: false,
      canRedo: false,
    };
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public subscribeRender(fn: Listener): () => void {
    this.renderListeners.add(fn);
    return () => this.renderListeners.delete(fn);
  }

  public emit(uiUpdate = true): void {
    this.renderListeners.forEach((fn) => fn());
    if (uiUpdate) {
      this.listeners.forEach((fn) => fn());
    }
  }

  public getActivePage(): Page {
    const found = this.state.doc.pages.find((p) => p.id === this.state.doc.activePageId);
    return found || this.state.doc.pages[0];
  }

  public beginBatch(): void {
    if (!this.batchSnapshot) {
      this.batchSnapshot = cloneDoc(this.state.doc);
    }
  }

  public commitBatch(): void {
    if (this.batchSnapshot) {
      this.pushUndoSnapshot(this.batchSnapshot);
      this.batchSnapshot = null;
      this.scheduleAutosave();
      this.emit(true);
    }
  }

  public cancelBatch(): void {
    if (this.batchSnapshot) {
      this.state.doc = this.batchSnapshot;
      this.batchSnapshot = null;
      this.emit(true);
    }
  }

  private pushUndoSnapshot(snapshot: ProjectDocument): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > ENGINE_CONSTANTS.HISTORY_LIMIT) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.state.canUndo = this.undoStack.length > 0;
    this.state.canRedo = false;
  }

  public mutateDoc(mutator: (doc: ProjectDocument, page: Page) => void, recordHistory = true): void {
    if (recordHistory && !this.batchSnapshot) {
      this.pushUndoSnapshot(cloneDoc(this.state.doc));
    }
    const page = this.getActivePage();
    mutator(this.state.doc, page);
    this.state.doc.updatedAt = Date.now();
    // Prune deleted ids from selection
    this.state.selectedIds = this.state.selectedIds.filter((id) => Boolean(page.nodes[id]));
    if (this.state.editingTextId && !page.nodes[this.state.editingTextId]) {
      this.state.editingTextId = null;
    }
    if (this.state.editingPathId && !page.nodes[this.state.editingPathId]) {
      this.state.editingPathId = null;
    }
    if (recordHistory && !this.batchSnapshot) {
      this.scheduleAutosave();
    }
    this.emit(true);
  }

  public undo(): void {
    if (this.undoStack.length === 0) return;
    const prev = this.undoStack.pop()!;
    this.redoStack.push(cloneDoc(this.state.doc));
    this.state.doc = prev;
    const page = this.getActivePage();
    this.state.selectedIds = this.state.selectedIds.filter((id) => Boolean(page.nodes[id]));
    this.state.editingTextId = null;
    this.state.editingPathId = null;
    this.state.canUndo = this.undoStack.length > 0;
    this.state.canRedo = this.redoStack.length > 0;
    this.scheduleAutosave();
    this.emit(true);
  }

  public redo(): void {
    if (this.redoStack.length === 0) return;
    const next = this.redoStack.pop()!;
    this.undoStack.push(cloneDoc(this.state.doc));
    this.state.doc = next;
    const page = this.getActivePage();
    this.state.selectedIds = this.state.selectedIds.filter((id) => Boolean(page.nodes[id]));
    this.state.editingTextId = null;
    this.state.editingPathId = null;
    this.state.canUndo = this.undoStack.length > 0;
    this.state.canRedo = this.redoStack.length > 0;
    this.scheduleAutosave();
    this.emit(true);
  }

  public setTool(tool: ToolType): void {
    if (this.state.activeTool === 'pen' && tool !== 'pen') {
      this.finishPenPath(false);
    }
    this.state.activeTool = tool;
    if (tool !== 'select') {
      this.state.editingTextId = null;
    }
    this.emit(true);
  }

  public setSelection(ids: string[]): void {
    const page = this.getActivePage();
    this.state.selectedIds = Array.from(new Set(ids.filter((id) => Boolean(page.nodes[id]))));
    if (this.state.editingPathId && !this.state.selectedIds.includes(this.state.editingPathId)) {
      this.state.editingPathId = null;
      this.state.selectedPathPointIdx = null;
    }
    this.emit(true);
  }

  private cameraAnimRaf: number | null = null;
  private cameraAnimTarget: Camera | null = null;

  public getTargetCamera(): Camera {
    return this.cameraAnimTarget ?? this.getActivePage().camera;
  }

  private cancelCameraAnimation(): void {
    if (this.cameraAnimRaf !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.cameraAnimRaf);
    }
    this.cameraAnimRaf = null;
    this.cameraAnimTarget = null;
  }

  public setCamera(partial: Partial<Camera>, uiUpdate = false): void {
    this.cancelCameraAnimation();
    const page = this.getActivePage();
    page.camera = {
      x: partial.x ?? page.camera.x,
      y: partial.y ?? page.camera.y,
      zoom: Math.max(
        ENGINE_CONSTANTS.MIN_ZOOM,
        Math.min(ENGINE_CONSTANTS.MAX_ZOOM, partial.zoom ?? page.camera.zoom)
      ),
    };
    this.emit(uiUpdate);
  }

  public animateCamera(partial: Partial<Camera>, durationMs = 220): void {
    const page = this.getActivePage();
    const startCam: Camera = { ...page.camera };
    const endCam: Camera = {
      x: partial.x ?? startCam.x,
      y: partial.y ?? startCam.y,
      zoom: Math.max(
        ENGINE_CONSTANTS.MIN_ZOOM,
        Math.min(ENGINE_CONSTANTS.MAX_ZOOM, partial.zoom ?? startCam.zoom)
      ),
    };

    if (typeof window === 'undefined' || durationMs <= 0) {
      this.setCamera(endCam, true);
      return;
    }

    this.cancelCameraAnimation();
    this.cameraAnimTarget = endCam;
    const startTime = performance.now();

    const step = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out
      const t = 1 - Math.pow(1 - rawT, 3);
      const curPage = this.getActivePage();
      curPage.camera = {
        x: startCam.x + (endCam.x - startCam.x) * t,
        y: startCam.y + (endCam.y - startCam.y) * t,
        zoom: startCam.zoom + (endCam.zoom - startCam.zoom) * t,
      };
      this.emit(true);
      if (rawT < 1) {
        this.cameraAnimRaf = window.requestAnimationFrame(step);
      } else {
        this.cameraAnimRaf = null;
        this.cameraAnimTarget = null;
      }
    };

    this.cameraAnimRaf = window.requestAnimationFrame(step);
  }

  public createNode(
    type: NodeType,
    x: number,
    y: number,
    width: number,
    height: number,
    extra: Partial<SceneNode> = {},
    parentId: string | null = null
  ): string {
    const id = createUid(type);
    const defaultNames: Record<NodeType, string> = {
      frame: 'Frame',
      group: 'Group',
      rect: 'Rectangle',
      ellipse: 'Ellipse',
      line: 'Line',
      polygon: 'Polygon',
      star: 'Star',
      path: 'Vector Path',
      text: 'Text',
      image: 'Image',
      raster: 'Raster Layer',
      component: 'Component',
      instance: 'Instance',
    };

    const isLine = type === 'line';
    const isFrame = type === 'frame' || type === 'component';
    const isText = type === 'text';

    const node: SceneNode = {
      id,
      type,
      name: extra.name || defaultNames[type],
      parentId,
      children: [],
      x,
      y,
      width: Math.max(isLine ? 0 : 1, width),
      height: Math.max(isLine ? 0 : 1, height),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills: isLine || type === 'raster' || type === 'group'
        ? []
        : [
            {
              type: 'solid',
              color: isFrame ? '#FFFFFF' : isText ? '#141518' : '#C9CDD6',
              opacity: 1,
              visible: true,
            },
          ],
      strokes: isLine
        ? [{ color: '#141518', width: 2, opacity: 1, visible: true, align: 'center', dash: [], cap: 'round', join: 'round' }]
        : [],
      cornerRadius: 0,
      clipContent: isFrame,
      sides: type === 'polygon' ? 3 : type === 'star' ? 5 : undefined,
      innerRadius: type === 'star' ? 0.42 : undefined,
      text: isText ? 'Type text' : undefined,
      fontFamily: isText ? 'IBM Plex Sans' : undefined,
      fontSize: isText ? 18 : undefined,
      fontWeight: isText ? 400 : undefined,
      lineHeight: isText ? 1.35 : undefined,
      letterSpacing: isText ? 0 : undefined,
      textAlign: isText ? 'left' : undefined,
      textVerticalAlign: isText ? 'top' : undefined,
      adjustments: type === 'image' ? { ...DEFAULT_IMAGE_ADJUSTMENTS } : undefined,
      autoLayout: isFrame ? { ...DEFAULT_AUTO_LAYOUT } : undefined,
      ...extra,
    };

    this.mutateDoc((_doc, page) => {
      page.nodes[id] = node;
      if (parentId && page.nodes[parentId]) {
        page.nodes[parentId].children.push(id);
        this.reflowAutoLayout(page, parentId);
      } else {
        node.parentId = null;
        page.rootIds.push(id);
      }
    });

    return id;
  }

  public insertKitItem(
    item: KitItemDefinition,
    worldX: number,
    worldY: number,
    colorMap?: Record<string, string>
  ): string {
    const built = instantiateKitItem(item, worldX, worldY, () => createUid('kit'), colorMap);
    this.mutateDoc((_doc, page) => {
      for (const n of built.nodes) {
        page.nodes[n.id] = n;
      }
      page.rootIds.push(built.rootId);
    });
    this.setSelection([built.rootId]);
    return built.rootId;
  }

  public insertM3Component(templateId: string, worldX: number, worldY: number): string | null {
    const item = MATERIAL_3_KIT.items.find((c) => c.id === templateId);
    if (!item) return null;
    return this.insertKitItem(item, worldX, worldY);
  }

  public updateNodes(ids: string[], updater: (node: SceneNode) => void, recordHistory = true): void {
    if (ids.length === 0) return;
    this.mutateDoc((_doc, page) => {
      const parentsToReflow = new Set<string>();
      const componentsModified = new Set<string>();
      for (const id of ids) {
        const node = page.nodes[id];
        if (!node) continue;
        updater(node);
        if (node.type === 'text' && (node.textAutoResize === 'auto-width' || node.textAutoResize === 'auto-height')) {
          const measured = measureTextHugSize(
            {
              ...node,
              layoutSizingHorizontal: node.textAutoResize === 'auto-width' ? 'hug' : 'fixed',
            },
            node.textAutoResize === 'auto-height' ? node.width : undefined
          );
          if (node.textAutoResize === 'auto-width') node.width = measured.width;
          node.height = measured.height;
        }
        clampNodeMinMax(node);
        if (node.parentId) parentsToReflow.add(node.parentId);
        if (node.autoLayout && node.autoLayout.mode !== 'none') {
          parentsToReflow.add(node.id);
        }
        if (node.type === 'component') {
          componentsModified.add(node.id);
        } else if (node.parentId && page.nodes[node.parentId]?.type === 'component') {
          componentsModified.add(node.parentId);
        }
      }
      parentsToReflow.forEach((pid) => this.reflowAutoLayout(page, pid));
      componentsModified.forEach((cid) => this.syncComponentInstances(page, cid));
    }, recordHistory);
  }

  public setInspectorTab(tab: 'design' | 'prototype' | 'inspect'): void {
    this.state.inspectorTab = tab;
    this.state.prototypeDraft = null;
    this.emit(true);
  }

  public reflowAutoLayout(page: Page, frameId: string, visited: Set<string> = new Set<string>()): void {
    reflowAutoLayoutInPage(page, frameId, visited);
  }
  public applyConstraintsToChildren(page: Page, parentId: string, oldW: number, oldH: number, newW: number, newH: number): void {
    applyConstraintsToChildrenInPage(page, parentId, oldW, oldH, newW, newH);
  }
  public syncComponentInstances(page: Page, componentId: string): void {
    syncComponentInstancesInPage(page, componentId);
  }
  public getEffectiveThemeMode(page: Page, nodeId: string): VariableMode {
    return getEffectiveThemeMode(page, nodeId);
  }
  public resizeNodesWithConstraints(
    ids: string[],
    nextW: number | null,
    nextH: number | null,
    recordHistory = true
  ): void {
    if (ids.length === 0) return;
    this.mutateDoc((_doc, page) => {
      const parentsToReflow = new Set<string>();
      for (const id of ids) {
        const node = page.nodes[id];
        if (!node) continue;
        const oldW = node.width;
        const oldH = node.height;
        if (nextW !== null) node.width = Math.max(1, nextW);
        if (nextH !== null) node.height = Math.max(1, nextH);
        clampNodeMinMax(node);

        if (node.autoLayout && node.autoLayout.mode !== 'none') {
          parentsToReflow.add(node.id);
        } else if ((node.type === 'frame' || node.type === 'component' || node.type === 'instance') && node.children.length > 0) {
          this.applyConstraintsToChildren(page, node.id, oldW, oldH, node.width, node.height);
        } else if (node.type === 'group' && node.children.length > 0 && oldW > 0 && oldH > 0) {
          const sx = node.width / oldW;
          const sy = node.height / oldH;
          for (const cid of node.children) {
            const ch = page.nodes[cid];
            if (!ch) continue;
            ch.x = Math.round(ch.x * sx);
            ch.y = Math.round(ch.y * sy);
            ch.width = Math.max(1, Math.round(ch.width * sx));
            ch.height = Math.max(1, Math.round(ch.height * sy));
          }
        }
        if (node.parentId) parentsToReflow.add(node.parentId);
      }
      parentsToReflow.forEach((pid) => this.reflowAutoLayout(page, pid));
    }, recordHistory);
  }

  public deleteNodes(ids: string[]): void {
    if (ids.length === 0) return;
    const currentPage = this.getActivePage();
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (const id of ids) {
      const node = currentPage.nodes[id];
      if (!node || !node.visible) continue;
      const subNodes: Record<string, SceneNode> = {};
      const collect = (nid: string) => {
        const cur = currentPage.nodes[nid];
        if (!cur) return;
        subNodes[nid] = { ...cur, children: [...cur.children] };
        for (const cid of cur.children) collect(cid);
      };
      collect(id);
      const parentMatrix = node.parentId ? getParentWorldMatrix(currentPage, node) : null;
      this.fadingDeletes.push({
        pageId: currentPage.id,
        rootId: id,
        snapshotPage: { ...currentPage, nodes: subNodes },
        parentMatrix,
        startTime: now,
        duration: 200,
      });
    }

    this.mutateDoc((_doc, page) => {
      const toDelete = new Set(ids);
      const parents = new Set<string>();
      for (const id of ids) {
        const node = page.nodes[id];
        if (!node) continue;
        if (node.parentId) {
          parents.add(node.parentId);
          const parent = page.nodes[node.parentId];
          if (parent) {
            parent.children = parent.children.filter((cid) => !toDelete.has(cid));
          }
        } else {
          page.rootIds = page.rootIds.filter((rid) => !toDelete.has(rid));
        }
        deleteSubtreeInPage(page, id);
      }
      parents.forEach((pid) => {
        if (page.nodes[pid]) this.reflowAutoLayout(page, pid);
      });
    });
    this.setSelection([]);
  }

  public duplicateSelection(offsetX = 16, offsetY = 16): string[] {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length === 0) return [];
    const created: string[] = [];
    this.mutateDoc((_doc, page) => {
      for (const id of ids) {
        const src = page.nodes[id];
        if (!src) continue;
        const newId = cloneSubtreeInPage(page, id, src.parentId, offsetX, offsetY);
        if (!newId) continue;
        page.nodes[newId].name = `${src.name} Copy`;
        if (src.parentId && page.nodes[src.parentId]) {
          const p = page.nodes[src.parentId];
          const idx = p.children.indexOf(id);
          p.children.splice(idx >= 0 ? idx + 1 : p.children.length, 0, newId);
          this.reflowAutoLayout(page, src.parentId);
        } else {
          const idx = page.rootIds.indexOf(id);
          page.rootIds.splice(idx >= 0 ? idx + 1 : page.rootIds.length, 0, newId);
        }
        created.push(newId);
      }
    });
    this.setSelection(created);
    return created;
  }

  public filterTopMostSelection(ids: string[]): string[] {
    const page = this.getActivePage();
    const set = new Set(ids);
    return ids.filter((id) => {
      let cur = page.nodes[id]?.parentId ?? null;
      while (cur) {
        if (set.has(cur)) return false;
        cur = page.nodes[cur]?.parentId ?? null;
      }
      return Boolean(page.nodes[id]);
    });
  }

  public groupSelection(): void { groupSelectionOp(this); }
  public ungroupSelection(): void { ungroupSelectionOp(this); }
  public createComponentFromSelection(): void { createComponentFromSelectionOp(this); }
  public createInstanceOfComponent(componentId: string): void { createInstanceOfComponentOp(this, componentId); }
  public detachInstance(instanceId: string): void { detachInstanceOp(this, instanceId); }
  public swapInstance(instanceId: string, newComponentId: string): void { swapInstanceOp(this, instanceId, newComponentId); }
  public resetInstanceOverrides(instanceId: string): void { resetInstanceOverridesOp(this, instanceId); }
  public addComponentProperty(componentId: string, prop: Omit<ComponentPropertyDef, 'id'>): string { return addComponentPropertyOp(this, componentId, prop); }
  public removeComponentProperty(componentId: string, propId: string): void { removeComponentPropertyOp(this, componentId, propId); }
  public setInstancePropertyValue(instanceId: string, propId: string, value: string | boolean): void { setInstancePropertyValueOp(this, instanceId, propId, value); }
  public createComponentVariant(componentId: string): string | null { return createComponentVariantOp(this, componentId); }
  public reparentNode(sourceId: string, targetId: string | null, position: 'inside' | 'before' | 'after'): void { reparentNodeOp(this, sourceId, targetId, position); }
  public reorderZ(direction: 'front' | 'back' | 'forward' | 'backward'): void { reorderZOp(this, direction); }
  public alignSelection(mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'): void { alignSelectionOp(this, mode); }
  public distributeSelection(axis: 'horizontal' | 'vertical'): void { distributeSelectionOp(this, axis); }
  public applyBooleanOp(op: BooleanOp): void { applyBooleanOpOp(this, op); }
  public toggleAutoLayoutOnSelection(): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length === 0) return;
    const page = this.getActivePage();
    if (ids.length === 1 && (page.nodes[ids[0]]?.type === 'frame' || page.nodes[ids[0]]?.type === 'component')) {
      this.updateNodes(ids, (n) => {
        const cur = n.autoLayout || { ...DEFAULT_AUTO_LAYOUT };
        n.autoLayout = {
          ...cur,
          mode: cur.mode === 'none' ? 'horizontal' : 'none',
        };
      });
      return;
    }
    // Wrap selection in an Auto Layout frame
    this.groupSelection();
    const gid = this.state.selectedIds[0];
    if (gid) {
      this.updateNodes([gid], (n) => {
        n.type = 'frame';
        n.name = 'Auto Layout';
        n.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }];
        n.autoLayout = { ...DEFAULT_AUTO_LAYOUT, mode: 'horizontal', gap: 12 };
      });
    }
  }

  public flipSelection(axis: 'h' | 'v'): void { flipSelectionOp(this, axis); }
  public replaceSelectionColor(rootIds: string[], oldHex: string, newHex: string): void { replaceSelectionColorOp(this, rootIds, oldHex, newHex); }
  public finishPenPath(closed: boolean): void { finishPenPathOp(this, closed); }
  public ensureRasterLayerForPaint(worldX: number, worldY: number): string { return ensureRasterLayerForPaintOp(this, worldX, worldY); }
  public copySelection(): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length === 0) return;
    const page = this.getActivePage();
    const collected: SceneNode[] = [];
    const walk = (id: string) => {
      const n = page.nodes[id];
      if (!n) return;
      collected.push(JSON.parse(JSON.stringify(n)));
      n.children.forEach(walk);
    };
    ids.forEach(walk);
    this.state.clipboard = collected;
  }

  public pasteClipboard(worldOffset?: { x: number; y: number }): void {
    if (this.state.clipboard.length === 0) return;
    const idMap = new Map<string, string>();
    for (const n of this.state.clipboard) {
      idMap.set(n.id, createUid(n.type));
    }
    const topNodes = this.state.clipboard.filter((n) => !n.parentId || !idMap.has(n.parentId));
    const createdTop: string[] = [];

    this.mutateDoc((_doc, page) => {
      for (const n of this.state.clipboard) {
        const clone: SceneNode = JSON.parse(JSON.stringify(n));
        const newId = idMap.get(n.id)!;
        clone.id = newId;
        clone.children = n.children.map((cid) => idMap.get(cid)).filter(Boolean) as string[];
        if (n.parentId && idMap.has(n.parentId)) {
          clone.parentId = idMap.get(n.parentId)!;
        } else {
          clone.parentId = null;
          clone.x = Math.round(clone.x + (worldOffset ? worldOffset.x : 20));
          clone.y = Math.round(clone.y + (worldOffset ? worldOffset.y : 20));
          page.rootIds.push(newId);
          createdTop.push(newId);
        }
        page.nodes[newId] = clone;
      }
    });
    if (topNodes.length > 0) {
      this.setSelection(createdTop);
    }
  }

  public copyStyle(): boolean {
    const firstId = this.state.selectedIds[0];
    if (!firstId) return false;
    const node = this.getActivePage().nodes[firstId];
    if (!node) return false;
    this.state.styleClipboard = JSON.parse(
      JSON.stringify({
        fills: node.fills,
        strokes: node.strokes,
        shadows: node.shadows,
        shadow: node.shadow,
        effects: node.effects,
        opacity: node.opacity,
        blendMode: node.blendMode,
        cornerRadius: node.cornerRadius,
        cornerRadii: node.cornerRadii,
        blur: node.blur,
        backdropBlur: node.backdropBlur,
        fontFamily: node.fontFamily,
        fontSize: node.fontSize,
        fontWeight: node.fontWeight,
        lineHeight: node.lineHeight,
        letterSpacing: node.letterSpacing,
        textAlign: node.textAlign,
        textColor: node.textColor,
      })
    ) as CopiedNodeStyle;
    this.emit(true);
    return true;
  }

  public pasteStyle(): void {
    const s = this.state.styleClipboard;
    if (!s || this.state.selectedIds.length === 0) return;
    const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
    this.updateNodes(this.state.selectedIds, (n) => {
      n.fills = clone(s.fills);
      n.strokes = clone(s.strokes);
      n.shadows = s.shadows ? clone(s.shadows) : undefined;
      n.shadow = s.shadow ? clone(s.shadow) : undefined;
      n.effects = s.effects ? clone(s.effects) : undefined;
      n.opacity = s.opacity;
      n.blendMode = s.blendMode;
      n.cornerRadius = s.cornerRadius;
      n.cornerRadii = s.cornerRadii ? [...s.cornerRadii] : undefined;
      n.blur = s.blur;
      n.backdropBlur = s.backdropBlur;
      if (s.fontFamily) n.fontFamily = s.fontFamily;
      if (s.fontSize !== undefined) n.fontSize = s.fontSize;
      if (s.fontWeight !== undefined) n.fontWeight = s.fontWeight;
      if (s.lineHeight !== undefined) n.lineHeight = s.lineHeight;
      if (s.letterSpacing !== undefined) n.letterSpacing = s.letterSpacing;
      if (s.textAlign !== undefined) n.textAlign = s.textAlign;
      if (s.textColor !== undefined) n.textColor = s.textColor;
    });
  }

  // Persistent Ruler Guides
  public addPageGuide(orientation: 'h' | 'v', position: number): string {
    const id = createUid('guide');
    const rounded = Math.round(position);
    this.mutateDoc((_doc, page) => {
      if (!page.guides) page.guides = [];
      page.guides.push({ id, orientation, position: rounded });
    });
    return id;
  }

  public updatePageGuide(id: string, position: number, recordHistory = false): void {
    const rounded = Math.round(position);
    this.mutateDoc((_doc, page) => {
      const g = page.guides?.find((item) => item.id === id);
      if (g) g.position = rounded;
    }, recordHistory);
  }

  public removePageGuide(id: string): void {
    this.mutateDoc((_doc, page) => {
      if (!page.guides) return;
      page.guides = page.guides.filter((g) => g.id !== id);
    });
  }

  public clearPageGuides(): void {
    this.mutateDoc((_doc, page) => {
      page.guides = [];
    });
  }

  // On-Canvas Annotations / Comments
  public addComment(x: number, y: number, text: string, nodeId?: string | null, author = 'You'): string {
    const id = createUid('cmt');
    const comment: CanvasComment = {
      id,
      x: Math.round(x),
      y: Math.round(y),
      nodeId: nodeId || null,
      author,
      text: text.trim() || 'Comment',
      createdAt: Date.now(),
      resolved: false,
      replies: [],
    };
    this.mutateDoc((_doc, page) => {
      if (!page.comments) page.comments = [];
      page.comments.push(comment);
    });
    return id;
  }

  public replyToComment(commentId: string, text: string, author = 'You'): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.mutateDoc((_doc, page) => {
      const c = page.comments?.find((item) => item.id === commentId);
      if (!c) return;
      if (!c.replies) c.replies = [];
      c.replies.push({ id: createUid('rep'), author, text: trimmed, createdAt: Date.now() });
    });
  }

  public toggleCommentResolved(commentId: string): void {
    this.mutateDoc((_doc, page) => {
      const c = page.comments?.find((item) => item.id === commentId);
      if (c) c.resolved = !c.resolved;
    });
  }

  public moveComment(commentId: string, x: number, y: number, recordHistory = true): void {
    this.mutateDoc((_doc, page) => {
      const c = page.comments?.find((item) => item.id === commentId);
      if (c) {
        c.x = Math.round(x);
        c.y = Math.round(y);
      }
    }, recordHistory);
  }

  public deleteComment(commentId: string): void {
    this.mutateDoc((_doc, page) => {
      if (!page.comments) return;
      page.comments = page.comments.filter((c) => c.id !== commentId);
    });
  }

  // Pages
  public addPage(background?: string): void {
    const id = createUid('page');
    const bg = background || this.defaultPageBackground || '#E8E9EC';
    this.mutateDoc((doc) => {
      const pageNum = doc.pages.length + 1;
      doc.pages.push({
        id,
        name: `Page ${pageNum}`,
        background: bg,
        rootIds: [],
        nodes: {},
        camera: { x: 100, y: 100, zoom: 1 },
      });
      doc.activePageId = id;
    });
    this.setSelection([]);
  }

  public switchPage(pageId: string): void {
    if (!this.state.doc.pages.some((p) => p.id === pageId)) return;
    this.state.doc.activePageId = pageId;
    this.state.selectedIds = [];
    this.state.editingTextId = null;
    this.state.editingPathId = null;
    this.emit(true);
  }

  public renamePage(pageId: string, name: string): void {
    this.mutateDoc((doc) => {
      const p = doc.pages.find((pg) => pg.id === pageId);
      if (p && name.trim()) p.name = name.trim();
    });
  }

  public duplicatePage(pageId: string): void {
    const src = this.state.doc.pages.find((p) => p.id === pageId);
    if (!src) return;
    const newPage: Page = JSON.parse(JSON.stringify(src));
    newPage.id = createUid('page');
    newPage.name = `${src.name} Copy`;
    this.mutateDoc((doc) => {
      const idx = doc.pages.findIndex((p) => p.id === pageId);
      doc.pages.splice(idx >= 0 ? idx + 1 : doc.pages.length, 0, newPage);
      doc.activePageId = newPage.id;
    });
    this.setSelection([]);
  }

  public deletePage(pageId: string): void {
    if (this.state.doc.pages.length <= 1) return;
    this.mutateDoc((doc) => {
      doc.pages = doc.pages.filter((p) => p.id !== pageId);
      if (doc.activePageId === pageId) {
        doc.activePageId = doc.pages[0].id;
      }
    });
    this.setSelection([]);
  }

  // ------------------------------------------------------------------------
  // Design Variables & Reusable Styles (Color / Text Styles & Frame Modes)
  // ------------------------------------------------------------------------
  public addColorStyle(name: string, lightHex: string, darkHex?: string): string { return addColorStyleOp(this, name, lightHex, darkHex); }
  public updateColorStyle(styleId: string, patch: Partial<Omit<ColorStyle, 'id'>>, recordHistory = true): void { updateColorStyleOp(this, styleId, patch, recordHistory); }
  public deleteColorStyle(styleId: string): void { deleteColorStyleOp(this, styleId); }
  public linkFillColorStyle(nodeIds: string[], styleId: string | null, fillIdx = 0): void { linkFillColorStyleOp(this, nodeIds, styleId, fillIdx); }
  public linkStrokeColorStyle(nodeIds: string[], styleId: string | null, strokeIdx = 0): void { linkStrokeColorStyleOp(this, nodeIds, styleId, strokeIdx); }
  public addTextStyle(style: Omit<TextStyle, 'id'>): string { return addTextStyleOp(this, style); }
  public updateTextStyle(styleId: string, patch: Partial<Omit<TextStyle, 'id'>>, recordHistory = true): void { updateTextStyleOp(this, styleId, patch, recordHistory); }
  public deleteTextStyle(styleId: string): void { deleteTextStyleOp(this, styleId); }
  public applyTextStyleToNodes(nodeIds: string[], styleId: string | null): void { applyTextStyleToNodesOp(this, nodeIds, styleId); }
  public setFrameThemeMode(nodeIds: string[], mode: FrameThemeMode): void { setFrameThemeModeOp(this, nodeIds, mode); }
  public addVariable(variable: Omit<DesignVariable, 'id'>): string { return addVariableOp(this, variable); }
  public updateVariable(varId: string, patch: Partial<Omit<DesignVariable, 'id'>>, recordHistory = true): void { updateVariableOp(this, varId, patch, recordHistory); }
  public deleteVariable(varId: string): void { deleteVariableOp(this, varId); }

  // ------------------------------------------------------------------------
  // Interactive Prototyping
  // ------------------------------------------------------------------------
  public setPrototypeStartFrame(frameId: string | null): void {
    this.mutateDoc((_doc, page) => {
      page.prototypeStartFrameId = frameId;
    });
  }

  public addInteraction(nodeId: string, interaction: Omit<PrototypeInteraction, 'id'>): string {
    const id = createUid('int');
    this.mutateDoc((_doc, page) => {
      const node = page.nodes[nodeId];
      if (!node) return;
      if (!node.interactions) node.interactions = [];
      node.interactions.push({ id, ...interaction });
    });
    return id;
  }

  public updateInteraction(
    nodeId: string,
    interactionId: string,
    patch: Partial<Omit<PrototypeInteraction, 'id'>>
  ): void {
    this.mutateDoc((_doc, page) => {
      const node = page.nodes[nodeId];
      if (!node || !node.interactions) return;
      const item = node.interactions.find((i) => i.id === interactionId);
      if (item) Object.assign(item, patch);
    });
  }

  public removeInteraction(nodeId: string, interactionId: string): void {
    this.mutateDoc((_doc, page) => {
      const node = page.nodes[nodeId];
      if (!node || !node.interactions) return;
      node.interactions = node.interactions.filter((i) => i.id !== interactionId);
    });
  }

  public loadProject(doc: ProjectDocument): void {
    this.undoStack = [];
    this.redoStack = [];
    if (!doc.colorStyles) doc.colorStyles = createDefaultColorStyles();
    if (!doc.textStyles) doc.textStyles = createDefaultTextStyles();
    this.state.doc = doc;
    this.state.selectedIds = [];
    this.state.editingTextId = null;
    this.state.editingPathId = null;
    this.state.prototypeDraft = null;
    this.state.canUndo = false;
    this.state.canRedo = false;
    this.scheduleAutosave();
    this.emit(true);
  }

  public resetDocument(): void {
    this.loadProject(createStarterDocument());
  }

  public zoomToBounds(bounds: Rect2D | null, viewportW: number, viewportH: number): void {
    if (!bounds || viewportW <= 0 || viewportH <= 0) {
      this.animateCamera({ x: viewportW / 2 - 200, y: viewportH / 2 - 200, zoom: 1 });
      return;
    }
    const pad = 72;
    const availW = Math.max(40, viewportW - pad * 2);
    const availH = Math.max(40, viewportH - pad * 2);
    const zoom = Math.max(
      ENGINE_CONSTANTS.MIN_ZOOM,
      Math.min(4, Math.min(availW / Math.max(1, bounds.width), availH / Math.max(1, bounds.height)))
    );
    const cx = bounds.x + bounds.width / 2;
    const cy = bounds.y + bounds.height / 2;
    this.animateCamera({
      zoom,
      x: viewportW / 2 - cx * zoom,
      y: viewportH / 2 - cy * zoom,
    });
  }

  // IndexedDB Autosave
  private scheduleAutosave(): void {
    if (typeof window === 'undefined') return;
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void saveProjectToIDB(this.state.doc);
    }, 450);
  }
}
