import {
  AutoLayoutConfig,
  BooleanOp,
  BrushConfig,
  Camera,
  DEFAULT_AUTO_LAYOUT,
  DEFAULT_IMAGE_ADJUSTMENTS,
  ENGINE_CONSTANTS,
  GuideLine,
  NodeType,
  Page,
  PathPoint,
  ProjectDocument,
  Rect2D,
  SceneNode,
  ToolType,
} from './types';
import {
  applyMatrix,
  computeBooleanPath,
  getParentWorldMatrix,
  getSelectionBounds,
  getWorldBounds,
  getWorldMatrix,
  invertMatrix,
  nodeToWorldPolygon,
} from './math';
import { KitItemDefinition, MATERIAL_3_KIT, instantiateKitItem } from './kits';

const IDB_NAME = 'vecta_studio_db';
const IDB_STORE = 'projects';
const IDB_KEY = 'autosave_v1';

let uidCounter = 1;
export function createUid(prefix = 'n'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function cloneDoc(doc: ProjectDocument): ProjectDocument {
  return JSON.parse(JSON.stringify(doc)) as ProjectDocument;
}

export function createStarterDocument(): ProjectDocument {
  const pageId = createUid('page');
  const nodes: Record<string, SceneNode> = {};
  const rootIds: string[] = [];

  // Create a crisp Material 3 starter artboard so the canvas immediately showcases vector & M3 precision
  const frameId = createUid('frame');
  const heroRectId = createUid('rect');
  const accentCircleId = createUid('ellipse');
  const starId = createUid('star');
  const titleId = createUid('text');
  const subId = createUid('text');

  const btnItem = MATERIAL_3_KIT.items.find((c) => c.id === 'm3-btn-filled') || MATERIAL_3_KIT.items[0];
  const btnBuilt = instantiateKitItem(btnItem, 36 + btnItem.width / 2, 316 + btnItem.height / 2, () => createUid('n'));
  const chipItem = MATERIAL_3_KIT.items.find((c) => c.id === 'm3-chip') || MATERIAL_3_KIT.items[1];
  const chipBuilt = instantiateKitItem(chipItem, 160 + chipItem.width / 2, 320 + chipItem.height / 2, () => createUid('n'));

  const frameChildren = [
    heroRectId,
    accentCircleId,
    starId,
    titleId,
    subId,
    btnBuilt.rootId,
    chipBuilt.rootId,
  ];

  nodes[frameId] = {
    id: frameId,
    type: 'frame',
    name: 'M3 Mobile Showcase',
    parentId: null,
    children: frameChildren,
    x: 120,
    y: 80,
    width: 412,
    height: 412,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#F7F9F4', opacity: 1, visible: true }],
    strokes: [{ color: '#C3C8BC', width: 1, opacity: 1, visible: true, align: 'inside', dash: [], cap: 'round', join: 'round' }],
    cornerRadius: 16,
    clipContent: true,
    autoLayout: { ...DEFAULT_AUTO_LAYOUT },
  };

  nodes[heroRectId] = {
    id: heroRectId,
    type: 'rect',
    name: 'Header Banner',
    parentId: frameId,
    children: [],
    x: 24,
    y: 24,
    width: 364,
    height: 156,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [
      {
        type: 'linear',
        color: '#4A6345',
        opacity: 1,
        visible: true,
        gradientAngle: 135,
        gradientStops: [
          { offset: 0, color: '#4A6345' },
          { offset: 1, color: '#789671' },
        ],
      },
    ],
    strokes: [],
    cornerRadius: 14,
  };

  nodes[accentCircleId] = {
    id: accentCircleId,
    type: 'ellipse',
    name: 'Geometric Accent',
    parentId: frameId,
    children: [],
    x: 280,
    y: 44,
    width: 84,
    height: 84,
    rotation: 0,
    opacity: 0.22,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
    strokes: [],
    cornerRadius: 0,
  };

  nodes[starId] = {
    id: starId,
    type: 'star',
    name: 'Vector Emblem',
    parentId: frameId,
    children: [],
    x: 48,
    y: 48,
    width: 44,
    height: 44,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#DCE5D5', opacity: 1, visible: true }],
    strokes: [],
    cornerRadius: 0,
    sides: 5,
    innerRadius: 0.45,
  };

  nodes[titleId] = {
    id: titleId,
    type: 'text',
    name: 'Headline',
    parentId: frameId,
    children: [],
    x: 36,
    y: 204,
    width: 340,
    height: 36,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#141518', opacity: 1, visible: true }],
    strokes: [],
    cornerRadius: 0,
    text: 'Precision Vector Studio',
    fontFamily: 'IBM Plex Sans',
    fontSize: 24,
    fontWeight: 500,
    lineHeight: 1.25,
    letterSpacing: -0.3,
    textAlign: 'left',
  };

  nodes[subId] = {
    id: subId,
    type: 'text',
    name: 'Subcopy',
    parentId: frameId,
    children: [],
    x: 36,
    y: 246,
    width: 340,
    height: 46,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#5C606C', opacity: 1, visible: true }],
    strokes: [],
    cornerRadius: 0,
    text: 'Double-click any text, drag Material 3 components from the left kit, or press P to draw vector paths.',
    fontFamily: 'IBM Plex Sans',
    fontSize: 13,
    fontWeight: 400,
    lineHeight: 1.45,
    textAlign: 'left',
  };

  for (const n of [...btnBuilt.nodes, ...chipBuilt.nodes]) {
    if (n.id === btnBuilt.rootId || n.id === chipBuilt.rootId) {
      n.parentId = frameId;
    }
    nodes[n.id] = n;
  }

  rootIds.push(frameId);

  // Add a second Material 3 elevated card right next to it
  const cardItem = MATERIAL_3_KIT.items.find((c) => c.id === 'm3-card-elevated') || MATERIAL_3_KIT.items[0];
  const cardBuilt = instantiateKitItem(cardItem, 580 + cardItem.width / 2, 120 + cardItem.height / 2, () => createUid('n'));
  for (const n of cardBuilt.nodes) {
    nodes[n.id] = n;
  }
  rootIds.push(cardBuilt.rootId);

  const page: Page = {
    id: pageId,
    name: 'Page 1',
    background: '#E8E9EC',
    rootIds,
    nodes,
    camera: { x: 80, y: 60, zoom: 1 },
  };

  return {
    version: 1,
    name: 'Untitled Design',
    activePageId: pageId,
    pages: [page],
    updatedAt: Date.now(),
  };
}

export interface EditorState {
  doc: ProjectDocument;
  selectedIds: string[];
  hoveredId: string | null;
  activeTool: ToolType;
  editingTextId: string | null;
  editingPathId: string | null;
  selectedPathPointIdx: number | null;
  penDraft: { nodeId: string | null; points: PathPoint[] } | null;
  guides: GuideLine[];
  marquee: Rect2D | null;
  brush: BrushConfig;
  showGrid: boolean;
  clipboard: SceneNode[];
  canUndo: boolean;
  canRedo: boolean;
}

type Listener = () => void;

export interface FadingDeleteEntry {
  pageId: string;
  rootId: string;
  snapshotPage: Page;
  parentMatrix: [number, number, number, number, number, number] | null;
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
    this.state = {
      doc,
      selectedIds: [],
      hoveredId: null,
      activeTool: 'select',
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

  public setCamera(partial: Partial<Camera>, uiUpdate = false): void {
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

  public reflowAutoLayout(page: Page, frameId: string): void {
    const frame = page.nodes[frameId];
    if (!frame || !frame.autoLayout || frame.autoLayout.mode === 'none') return;
    const al: AutoLayoutConfig = frame.autoLayout;
    const visibleChildren = frame.children
      .map((cid) => page.nodes[cid])
      .filter((n): n is SceneNode => Boolean(n && n.visible));
    if (visibleChildren.length === 0) return;

    const isRow = al.mode === 'horizontal';
    const contentW = Math.max(0, frame.width - al.paddingLeft - al.paddingRight);
    const contentH = Math.max(0, frame.height - al.paddingTop - al.paddingBottom);

    let totalMain = 0;
    for (const c of visibleChildren) {
      totalMain += isRow ? c.width : c.height;
    }

    let gap = al.gap;
    if (al.primaryAlign === 'space-between' && visibleChildren.length > 1) {
      const avail = isRow ? contentW : contentH;
      gap = Math.max(0, (avail - totalMain) / (visibleChildren.length - 1));
    }

    const totalWithGaps = totalMain + gap * Math.max(0, visibleChildren.length - 1);
    let cursor = isRow ? al.paddingLeft : al.paddingTop;
    if (al.primaryAlign === 'center') {
      cursor += ((isRow ? contentW : contentH) - totalWithGaps) / 2;
    } else if (al.primaryAlign === 'end') {
      cursor += (isRow ? contentW : contentH) - totalWithGaps;
    }

    for (const c of visibleChildren) {
      if (isRow) {
        c.x = Math.round(cursor);
        if (al.counterAlign === 'center') {
          c.y = Math.round(al.paddingTop + (contentH - c.height) / 2);
        } else if (al.counterAlign === 'end') {
          c.y = Math.round(frame.height - al.paddingBottom - c.height);
        } else {
          c.y = Math.round(al.paddingTop);
        }
        cursor += c.width + gap;
      } else {
        c.y = Math.round(cursor);
        if (al.counterAlign === 'center') {
          c.x = Math.round(al.paddingLeft + (contentW - c.width) / 2);
        } else if (al.counterAlign === 'end') {
          c.x = Math.round(frame.width - al.paddingRight - c.width);
        } else {
          c.x = Math.round(al.paddingLeft);
        }
        cursor += c.height + gap;
      }
    }
  }

  public syncComponentInstances(page: Page, componentId: string): void {
    const master = page.nodes[componentId];
    if (!master || master.type !== 'component') return;
    for (const node of Object.values(page.nodes)) {
      if (node.type === 'instance' && node.componentId === componentId) {
        node.fills = JSON.parse(JSON.stringify(master.fills));
        node.strokes = JSON.parse(JSON.stringify(master.strokes));
        node.cornerRadius = master.cornerRadius;
        node.shadow = master.shadow ? { ...master.shadow } : undefined;
        node.shadows = master.shadows ? JSON.parse(JSON.stringify(master.shadows)) : undefined;
        node.autoLayout = master.autoLayout ? { ...master.autoLayout } : undefined;
        // Rebuild instance children cleanly from master
        for (const oldCid of node.children) {
          this.deleteSubtreeInPage(page, oldCid);
        }
        node.children = [];
        for (const mCid of master.children) {
          const clonedId = this.cloneSubtreeInPage(page, mCid, node.id, 0, 0);
          if (clonedId) node.children.push(clonedId);
        }
      }
    }
  }

  private deleteSubtreeInPage(page: Page, id: string): void {
    const node = page.nodes[id];
    if (!node) return;
    for (const cid of [...node.children]) {
      this.deleteSubtreeInPage(page, cid);
    }
    delete page.nodes[id];
  }

  private cloneSubtreeInPage(
    page: Page,
    sourceId: string,
    newParentId: string | null,
    offsetX: number,
    offsetY: number
  ): string | null {
    const src = page.nodes[sourceId];
    if (!src) return null;
    const newId = createUid(src.type);
    const clone: SceneNode = JSON.parse(JSON.stringify(src));
    clone.id = newId;
    clone.parentId = newParentId;
    clone.x = src.x + offsetX;
    clone.y = src.y + offsetY;
    clone.children = [];
    page.nodes[newId] = clone;
    for (const cid of src.children) {
      const newCid = this.cloneSubtreeInPage(page, cid, newId, 0, 0);
      if (newCid) clone.children.push(newCid);
    }
    return newId;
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
      const parentMatrix = node.parentId ? getParentWorldMatrix(currentPage, id) : null;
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
        this.deleteSubtreeInPage(page, id);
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
        const newId = this.cloneSubtreeInPage(page, id, src.parentId, offsetX, offsetY);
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

  public groupSelection(): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length < 1) return;
    const page = this.getActivePage();
    const bounds = getSelectionBounds(page, ids);
    if (!bounds) return;

    const firstNode = page.nodes[ids[0]];
    const commonParent = ids.every((id) => page.nodes[id]?.parentId === firstNode.parentId)
      ? firstNode.parentId
      : null;

    const groupId = createUid('group');
    this.mutateDoc((_doc, p) => {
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

      targetList.splice(insertIdx, 0, groupId);
    });
    this.setSelection([groupId]);
  }

  public ungroupSelection(): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    const page = this.getActivePage();
    const groups = ids.filter((id) => {
      const t = page.nodes[id]?.type;
      return t === 'group' || t === 'frame';
    });
    if (groups.length === 0) return;

    const newSelection: string[] = [];
    this.mutateDoc((_doc, p) => {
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
    this.setSelection(newSelection);
  }

  public createComponentFromSelection(): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length === 0) return;
    const page = this.getActivePage();
    if (ids.length === 1 && page.nodes[ids[0]]?.type === 'frame') {
      this.updateNodes(ids, (n) => {
        n.type = 'component';
        if (!n.name.startsWith('Component')) n.name = `Component / ${n.name}`;
      });
      return;
    }
    this.groupSelection();
    const createdId = this.state.selectedIds[0];
    if (createdId) {
      this.updateNodes([createdId], (n) => {
        n.type = 'component';
        n.name = 'Component';
        n.clipContent = false;
      });
    }
  }

  public createInstanceOfComponent(componentId: string): void {
    const page = this.getActivePage();
    const master = page.nodes[componentId];
    if (!master || master.type !== 'component') return;
    const instId = createUid('inst');
    this.mutateDoc((_doc, p) => {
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
        const cloned = this.cloneSubtreeInPage(p, cid, instId, 0, 0);
        if (cloned) inst.children.push(cloned);
      }
      if (inst.parentId && p.nodes[inst.parentId]) {
        p.nodes[inst.parentId].children.push(instId);
      } else {
        p.rootIds.push(instId);
      }
    });
    this.setSelection([instId]);
  }

  public detachInstance(instanceId: string): void {
    this.updateNodes([instanceId], (n) => {
      if (n.type === 'instance') {
        n.type = 'frame';
        n.componentId = null;
      }
    });
  }

  public reparentNode(
    sourceId: string,
    targetId: string | null,
    position: 'inside' | 'before' | 'after'
  ): void {
    if (sourceId === targetId) return;
    const page = this.getActivePage();
    const src = page.nodes[sourceId];
    if (!src) return;
    // Prevent dropping into own descendant
    let check = targetId;
    while (check) {
      if (check === sourceId) return;
      check = page.nodes[check]?.parentId ?? null;
    }

    this.mutateDoc((_doc, p) => {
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

      if (oldParentId && p.nodes[oldParentId]) this.reflowAutoLayout(p, oldParentId);
      if (newParentId && p.nodes[newParentId]) this.reflowAutoLayout(p, newParentId);
    });
  }

  public reorderZ(direction: 'front' | 'back' | 'forward' | 'backward'): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length === 0) return;
    this.mutateDoc((_doc, page) => {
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

  public alignSelection(
    mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'
  ): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length < 2) return;
    const page = this.getActivePage();
    const bounds = getSelectionBounds(page, ids);
    if (!bounds) return;

    this.mutateDoc((_doc, p) => {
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

  public distributeSelection(axis: 'horizontal' | 'vertical'): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length < 3) return;
    const page = this.getActivePage();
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

    this.mutateDoc((_doc, p) => {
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

  public applyBooleanOp(op: BooleanOp): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length < 2) return;
    const page = this.getActivePage();
    const nodeA = page.nodes[ids[0]];
    const nodeB = page.nodes[ids[1]];
    if (!nodeA || !nodeB) return;

    const polyA = nodeToWorldPolygon(page, nodeA);
    const polyB = nodeToWorldPolygon(page, nodeB);
    const res = computeBooleanPath(polyA, polyB, op);
    if (!res) return;

    const newId = createUid('path');
    this.mutateDoc((_doc, p) => {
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
    this.setSelection([newId]);
  }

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

  public flipSelection(axis: 'h' | 'v'): void {
    const ids = this.filterTopMostSelection(this.state.selectedIds);
    if (ids.length === 0) return;
    this.updateNodes(ids, (node) => {
      if (node.type === 'path' && node.points) {
        node.points = node.points.map((pt) => ({
          ...pt,
          x: axis === 'h' ? node.width - pt.x : pt.x,
          y: axis === 'v' ? node.height - pt.y : pt.y,
          inX: axis === 'h' && pt.inX !== undefined ? -pt.inX : pt.inX,
          outX: axis === 'h' && pt.outX !== undefined ? -pt.outX : pt.outX,
          inY: axis === 'v' && pt.inY !== undefined ? -pt.inY : pt.inY,
          outY: axis === 'v' && pt.outY !== undefined ? -pt.outY : pt.outY,
        }));
      } else {
        node.rotation = (360 - node.rotation) % 360;
      }
    });
  }

  public finishPenPath(closed: boolean): void {
    const draft = this.state.penDraft;
    if (!draft) return;
    this.state.penDraft = null;
    if (draft.points.length < 2) {
      this.emit(true);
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

    const id = this.createNode('path', Math.round(minX), Math.round(minY), Math.round(width), Math.round(height), {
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
    this.setSelection([id]);
  }

  public ensureRasterLayerForPaint(worldX: number, worldY: number): string {
    const page = this.getActivePage();
    // If a raster layer is selected, paint on it
    const selectedRaster = this.state.selectedIds.find((id) => page.nodes[id]?.type === 'raster');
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
    const id = this.createNode(
      'raster',
      Math.round(worldX - size / 2),
      Math.round(worldY - size / 2),
      size,
      size,
      { name: 'Raster Layer' }
    );
    this.setSelection([id]);
    return id;
  }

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

  public loadProject(doc: ProjectDocument): void {
    this.undoStack = [];
    this.redoStack = [];
    this.state.doc = doc;
    this.state.selectedIds = [];
    this.state.editingTextId = null;
    this.state.editingPathId = null;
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
      this.setCamera({ x: viewportW / 2 - 200, y: viewportH / 2 - 200, zoom: 1 }, true);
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
    this.setCamera(
      {
        zoom,
        x: viewportW / 2 - cx * zoom,
        y: viewportH / 2 - cy * zoom,
      },
      true
    );
  }

  // IndexedDB Autosave
  private scheduleAutosave(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void saveProjectToIDB(this.state.doc);
    }, 450);
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToIDB(doc: ProjectDocument): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(doc, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful silent fallback if IDB blocked in restricted context
  }
}

export async function loadProjectFromIDB(): Promise<ProjectDocument | null> {
  try {
    const db = await openDB();
    const res = await new Promise<ProjectDocument | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as ProjectDocument) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res && Array.isArray(res.pages) && res.pages.length > 0) {
      return res;
    }
    return null;
  } catch {
    return null;
  }
}
