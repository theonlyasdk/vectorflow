import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  applyMatrix,
  computeMeasureGuides,
  computeSmartGuides,
  getLocalMatrix,
  getParentWorldMatrix,
  getSelectionBounds,
  getWorldBounds,
  getWorldMatrix,
  HandleHit,
  hitTestHandles,
  hitTestPage,
  invertMatrix,
  RAD_TO_DEG,
  rectsIntersect,
  screenToWorld,
  worldToScreen,
} from '../engine/math';
import {
  paintRasterStroke,
  renderMainCanvas,
  renderOverlayCanvas,
  sampleCanvasHex,
  serializeRasterCanvas,
} from '../engine/renderer';
import { applyAxisConstraint, DesignStore } from '../engine/store';
import { importFileToCanvas, placeImageDataUrl } from '../engine/exporter';
import { fetchIconifySvg, IconifyDragPayload } from './IconifyModal';
import {
  DEFAULT_CONSTRAINTS,
  ENGINE_CONSTANTS,
  LayoutConstraints,
  NodeType,
  Point2D,
  Rect2D,
  SceneNode,
  ToolType,
} from '../engine/types';
import {
  IconAutoLayout,
  IconBoolSubtract,
  IconBoolUnion,
  IconComponent,
  IconDuplicate,
  IconFlipH,
  IconGroup,
  IconMask,
  IconPen,
  IconSparkles,
  IconTrash,
} from './Icons';

import { KitItemDefinition } from '../engine/kits';
import { KitItemThumbnail } from './KitPreview';
import { PathPoint } from '../engine/types';

export interface AgentCursorOverlay {
  visible: boolean;
  x: number;
  y: number;
  label?: string;
  action?: string;
  timestamp: number;
}

interface CanvasStageProps {
  store: DesignStore;
  version: number;
  isDark: boolean;
  accentColor?: string;
  snapToGuides?: boolean;
  snapThresholdPx?: number;
  smoothScroll?: boolean;
  smoothZoom?: boolean;
  draggedKitItem: KitItemDefinition | null;
  activeColorMap?: Record<string, string>;
  onDragKitItemEnd: () => void;
  onImportError?: (message: string) => void;
  onContextMenu: (e: React.MouseEvent, worldPt: Point2D) => void;
  onSampledColor?: (hex: string) => void;
  onModifySelectionWithAi?: () => void;
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  canvasElRef: React.MutableRefObject<HTMLCanvasElement | null>;
  toolbarRef?: React.RefObject<HTMLDivElement | null>;
  onToolbarOverlapChange?: (overlap: boolean) => void;
  agentCursor?: AgentCursorOverlay | null;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startX: number; startY: number; camX: number; camY: number }
  | {
      kind: 'move';
      startWorld: Point2D;
      origins: Map<string, { x: number; y: number }>;
      duplicated: boolean;
    }
  | {
      kind: 'marquee';
      startWorld: Point2D;
    }
  | {
      kind: 'lasso';
      points: Point2D[];
    }
  | {
      kind: 'pencil';
      points: Point2D[];
    }
  | {
      kind: 'measure';
      start: Point2D;
      end: Point2D;
    }
  | {
      kind: 'create';
      tool: ToolType;
      startWorld: Point2D;
      nodeId: string;
    }
  | {
      kind: 'resize';
      handle: HandleHit;
      startWorld: Point2D;
      initBounds: Rect2D;
      initNodes: Map<string, { x: number; y: number; width: number; height: number; cornerRadius: number; sides?: number; innerRadius?: number; gap?: number; padX?: number; padY?: number; points?: PathPoint[] }>;
      initDescendants: Map<string, { rootId: string; isFrameChild: boolean; constraints?: LayoutConstraints; x: number; y: number; width: number; height: number; fontSize?: number; points?: PathPoint[] }>;
    }
  | {
      kind: 'protoNoodle';
      sourceId: string;
    }
  | {
      kind: 'rotate';
      nodeId: string;
      centerWorld: Point2D;
      startAngle: number;
      initRotation: number;
    }
  | {
      kind: 'paint';
      rasterId: string;
      lastLocal: Point2D;
      isEraser: boolean;
    }
  | {
      kind: 'pathPoint';
      nodeId: string;
      pointIdx: number;
    };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  store,
  version,
  isDark,
  accentColor,
  snapToGuides = true,
  snapThresholdPx = ENGINE_CONSTANTS.SNAP_THRESHOLD_PX,
  smoothScroll = true,
  smoothZoom = true,
  draggedKitItem,
  activeColorMap,
  onDragKitItemEnd,
  onImportError,
  onContextMenu,
  onSampledColor,
  onModifySelectionWithAi,
  viewportRef,
  canvasElRef,
  toolbarRef,
  onToolbarOverlapChange,
  agentCursor,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragMode>({ kind: 'none' });
  const pointerScreenRef = useRef<Point2D | null>(null);
  const rulerLineRef = useRef<{ start: Point2D; end: Point2D } | null>(null);
  const lastOverlapRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const altHeldRef = useRef(false);
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number; mid: Point2D; camX: number; camY: number } | null>(null);

  const [cursorStyle, setCursorStyle] = useState<string>('default');
  const [textDraft, setTextDraft] = useState<string>('');
  const [dragGhostScreen, setDragGhostScreen] = useState<Point2D | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Sync canvasRef to parent for eyedropper / export access
  useEffect(() => {
    canvasElRef.current = mainRef.current;
  }, [canvasElRef]);

  // Dirty-flag RAF render loop (60fps, zero React rerenders on pan/zoom/drag)
  useEffect(() => {
    let dirty = true;
    let rafId = 0;

    const schedule = () => {
      if (dirty) return;
      dirty = true;
      rafId = requestAnimationFrame(flush);
    };

    const flush = () => {
      dirty = false;
      const main = mainRef.current;
      const overlay = overlayRef.current;
      if (!main || !overlay) return;
      const page = store.getActivePage();
      const accent = accentColor || (isDark ? '#2979FF' : '#0B63F6');
      const now = performance.now();
      if (store.fadingDeletes.length > 0) {
        store.fadingDeletes = store.fadingDeletes.filter(
          (entry) => now - entry.startTime < entry.duration
        );
      }

      renderMainCanvas(main, page, {
        showGrid: store.state.showGrid,
        editingTextId: store.state.editingTextId,
        onAssetLoad: schedule,
        fadingDeletes: store.fadingDeletes,
      });

      if (store.fadingDeletes.length > 0) {
        schedule();
      }

      renderOverlayCanvas(overlay, {
        page,
        selectedIds: store.state.selectedIds,
        hoveredId: store.state.hoveredId,
        guides: store.state.guides,
        marquee: store.state.marquee,
        lassoPoints: dragRef.current.kind === 'lasso' ? dragRef.current.points : null,
        pencilPoints: dragRef.current.kind === 'pencil' ? dragRef.current.points : null,
        rulerLine:
          dragRef.current.kind === 'measure'
            ? { start: dragRef.current.start, end: dragRef.current.end }
            : rulerLineRef.current,
        activeTool: store.state.activeTool,
        editingPathId: store.state.editingPathId,
        selectedPathPointIdx: store.state.selectedPathPointIdx,
        penDraft: store.state.penDraft,
        pointerScreen: pointerScreenRef.current,
        brushSize: store.state.brush.size,
        accentColor: accent,
        inspectorTab: store.state.inspectorTab,
        prototypeDraft: store.state.prototypeDraft,
      });

      // Detect whether any visible canvas layer lies underneath the floating bottom toolbar
      if (toolbarRef?.current && containerRef.current && onToolbarOverlapChange) {
        const tbRect = toolbarRef.current.getBoundingClientRect();
        const cRect = containerRef.current.getBoundingClientRect();
        if (tbRect.width > 0 && tbRect.height > 0 && cRect.width > 0) {
          const tl = screenToWorld(tbRect.left - cRect.left, tbRect.top - cRect.top, page.camera);
          const br = screenToWorld(tbRect.right - cRect.left, tbRect.bottom - cRect.top, page.camera);
          const toolbarWorld: Rect2D = {
            x: tl.x,
            y: tl.y,
            width: br.x - tl.x,
            height: br.y - tl.y,
          };
          let overlaps = false;
          for (const rootId of page.rootIds) {
            const rn = page.nodes[rootId];
            if (!rn || !rn.visible) continue;
            if (rectsIntersect(getWorldBounds(page, rootId), toolbarWorld)) {
              overlaps = true;
              break;
            }
          }
          if (overlaps !== lastOverlapRef.current) {
            lastOverlapRef.current = overlaps;
            onToolbarOverlapChange(overlaps);
          }
        }
      }
    };

    const resize = () => {
      const el = containerRef.current;
      const main = mainRef.current;
      const overlay = overlayRef.current;
      if (!el || !main || !overlay) return;
      const rect = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      viewportRef.current = { width: rect.width, height: rect.height };
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      const changed =
        main.width !== targetW ||
        main.height !== targetH ||
        overlay.width !== targetW ||
        overlay.height !== targetH;
      if (!changed) return;
      main.width = targetW;
      main.height = targetH;
      overlay.width = targetW;
      overlay.height = targetH;
      // Repaint synchronously in the same frame so resizing never shows a cleared/black canvas frame
      flush();
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (containerRef.current) ro.observe(containerRef.current);

    const unsub = store.subscribeRender(schedule);
    rafId = requestAnimationFrame(flush);

    return () => {
      ro.disconnect();
      unsub();
      cancelAnimationFrame(rafId);
    };
  }, [store, isDark, accentColor, viewportRef, toolbarRef, onToolbarOverlapChange]);

  // Track Space & Alt keys for pan and measurement
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingInInput(e.target)) {
        spaceHeldRef.current = true;
        setCursorStyle('grab');
      }
      if (e.key === 'Alt') {
        altHeldRef.current = true;
        updateAltMeasure();
      }
      if (e.key === 'Enter' && store.state.activeTool === 'pen' && store.state.penDraft) {
        e.preventDefault();
        store.finishPenPath(false);
      }
      if (e.key === 'Escape') {
        if (store.state.penDraft) {
          store.finishPenPath(false);
        } else if (rulerLineRef.current) {
          rulerLineRef.current = null;
          store.emit(false);
        } else if (store.state.editingPathId) {
          store.state.editingPathId = null;
          store.state.selectedPathPointIdx = null;
          store.emit(true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceHeldRef.current = false;
        setCursorStyle(cursorForTool(store.state.activeTool));
      }
      if (e.key === 'Alt') {
        altHeldRef.current = false;
        if (store.state.guides.some((g) => g.kind === 'measure' || g.kind === 'measure-ext')) {
          store.state.guides = [];
          store.emit(false);
        }
      }
    };
    const onBlur = () => {
      altHeldRef.current = false;
      spaceHeldRef.current = false;
      if (store.state.guides.some((g) => g.kind === 'measure' || g.kind === 'measure-ext')) {
        store.state.guides = [];
        store.emit(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [store]);

  // Sync editing text content when double-clicking a text node
  const editingTextId = store.state.editingTextId;
  useEffect(() => {
    if (editingTextId) {
      const node = store.getActivePage().nodes[editingTextId];
      if (node) {
        setTextDraft(node.text || '');
        requestAnimationFrame(() => {
          const ta = textAreaRef.current;
          if (ta) {
            ta.style.height = 'auto';
            ta.style.height = `${ta.scrollHeight}px`;
            ta.focus();
            ta.select();
          }
        });
      }
    }
  }, [editingTextId, store]);

  useEffect(() => {
    const ta = textAreaRef.current;
    if (!editingTextId || !ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight}px`;
  }, [textDraft, editingTextId, version]);

  // Wheel pan + cursor-centered pinch/Ctrl zoom (with optional smooth interpolation)
  const wheelTargetRef = useRef<{
    x: number;
    y: number;
    zoom: number;
    anchorSx: number;
    anchorSy: number;
    active: boolean;
  }>({ x: 0, y: 0, zoom: 1, anchorSx: 0, anchorSy: 0, active: false });
  const wheelRafRef = useRef<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stepSmoothWheel = () => {
      const target = wheelTargetRef.current;
      if (!target.active) {
        wheelRafRef.current = null;
        return;
      }
      const cam = store.getActivePage().camera;
      const dx = target.x - cam.x;
      const dy = target.y - cam.y;
      const dz = target.zoom - cam.zoom;
      const done =
        Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25 && Math.abs(dz) < 0.0005;

      if (done) {
        target.active = false;
        wheelRafRef.current = null;
        store.setCamera(
          { x: target.x, y: target.y, zoom: target.zoom },
          Math.abs(dz) > 0.0001
        );
        return;
      }

      const nextZoom = cam.zoom + dz * 0.26;
      const nextX = cam.x + dx * 0.26;
      const nextY = cam.y + dy * 0.26;
      store.setCamera(
        { x: nextX, y: nextY, zoom: nextZoom },
        Math.abs(dz) >= 0.0005
      );
      wheelRafRef.current = window.requestAnimationFrame(stepSmoothWheel);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cam = store.getActivePage().camera;
      const target = wheelTargetRef.current;

      if (e.ctrlKey || e.metaKey) {
        const baseZoom = target.active ? target.zoom : cam.zoom;
        const baseX = target.active ? target.x : cam.x;
        const baseY = target.active ? target.y : cam.y;
        const factor = Math.exp(-e.deltaY * 0.008);
        const nextZoom = Math.max(
          ENGINE_CONSTANTS.MIN_ZOOM,
          Math.min(ENGINE_CONSTANTS.MAX_ZOOM, baseZoom * factor)
        );
        const wx = (sx - baseX) / baseZoom;
        const wy = (sy - baseY) / baseZoom;
        const nextX = sx - wx * nextZoom;
        const nextY = sy - wy * nextZoom;

        if (!smoothZoom) {
          target.active = false;
          store.setCamera({ zoom: nextZoom, x: nextX, y: nextY }, true);
          return;
        }

        target.zoom = nextZoom;
        target.x = nextX;
        target.y = nextY;
        target.anchorSx = sx;
        target.anchorSy = sy;
        target.active = true;
        if (wheelRafRef.current === null) {
          wheelRafRef.current = window.requestAnimationFrame(stepSmoothWheel);
        }
      } else {
        const baseX = target.active ? target.x : cam.x;
        const baseY = target.active ? target.y : cam.y;
        const baseZoom = target.active ? target.zoom : cam.zoom;
        const nextX = baseX - e.deltaX;
        const nextY = baseY - e.deltaY;

        if (!smoothScroll) {
          target.active = false;
          store.setCamera({ x: nextX, y: nextY }, false);
          return;
        }

        target.x = nextX;
        target.y = nextY;
        target.zoom = baseZoom;
        target.active = true;
        if (wheelRafRef.current === null) {
          wheelRafRef.current = window.requestAnimationFrame(stepSmoothWheel);
        }
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (wheelRafRef.current !== null) {
        window.cancelAnimationFrame(wheelRafRef.current);
        wheelRafRef.current = null;
      }
    };
  }, [store, smoothScroll, smoothZoom]);

  // Update cursor and clear measure ruler when switching away from measure tool
  useEffect(() => {
    if (!spaceHeldRef.current) {
      setCursorStyle(cursorForTool(store.state.activeTool));
    }
    if (store.state.activeTool !== 'measure' && rulerLineRef.current) {
      rulerLineRef.current = null;
      store.emit(false);
    }
  }, [store.state.activeTool, version, store]);

  const getLocalScreenPt = (clientX: number, clientY: number): Point2D => {
    const rect = containerRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const updateAltMeasure = () => {
    if (!altHeldRef.current || store.state.selectedIds.length === 0 || dragRef.current.kind !== 'none') {
      return;
    }
    const page = store.getActivePage();
    const selBounds = getSelectionBounds(page, store.state.selectedIds);
    if (!selBounds) return;

    let targetId = store.state.hoveredId;
    if (pointerScreenRef.current) {
      const wp = screenToWorld(pointerScreenRef.current.x, pointerScreenRef.current.y, page.camera);
      const deepHov = hitTestPage(page, wp, page.camera.zoom, { deep: true });
      if (deepHov && !store.state.selectedIds.includes(deepHov)) {
        targetId = deepHov;
      } else {
        // Fallback: if cursor is over the selected node's parent frame (or empty area inside it), measure to parent
        const primary = page.nodes[store.state.selectedIds[0]];
        if (primary?.parentId && page.nodes[primary.parentId]) {
          const pb = getWorldBounds(page, primary.parentId);
          if (wp.x >= pb.x && wp.x <= pb.x + pb.width && wp.y >= pb.y && wp.y <= pb.y + pb.height) {
            targetId = primary.parentId;
          }
        }
      }
    }

    if (!targetId || store.state.selectedIds.includes(targetId)) {
      if (store.state.guides.length > 0) {
        store.state.guides = [];
        store.emit(false);
      }
      return;
    }
    const targetBounds = getWorldBounds(page, targetId);
    store.state.guides = computeMeasureGuides(selBounds, targetBounds);
    store.emit(false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) return; // Right click handled by context menu
    const screenPt = getLocalScreenPt(e.clientX, e.clientY);
    pointerScreenRef.current = screenPt;
    activePointersRef.current.set(e.pointerId, screenPt);

    // Two-finger touch pinch zoom & pan
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const cam = store.getActivePage().camera;
      pinchStartRef.current = { dist, zoom: cam.zoom, mid, camX: cam.x, camY: cam.y };
      dragRef.current = { kind: 'none' };
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    const page = store.getActivePage();
    const cam = page.camera;
    const worldPt = screenToWorld(screenPt.x, screenPt.y, cam);
    const tool = store.state.activeTool;

    // Commit active text editing if clicking outside
    if (store.state.editingTextId) {
      commitTextEdit();
    }

    // Middle mouse, Space+drag, or Hand tool => Pan
    if (e.button === 1 || spaceHeldRef.current || tool === 'hand') {
      dragRef.current = {
        kind: 'pan',
        startX: screenPt.x,
        startY: screenPt.y,
        camX: cam.x,
        camY: cam.y,
      };
      setCursorStyle('grabbing');
      return;
    }

    // Zoom tool click / Alt+click
    if (tool === 'zoom') {
      const factor = e.altKey ? 0.5 : 2;
      const nextZoom = Math.max(
        ENGINE_CONSTANTS.MIN_ZOOM,
        Math.min(ENGINE_CONSTANTS.MAX_ZOOM, cam.zoom * factor)
      );
      store.setCamera(
        {
          zoom: nextZoom,
          x: screenPt.x - worldPt.x * nextZoom,
          y: screenPt.y - worldPt.y * nextZoom,
        },
        true
      );
      return;
    }

    // Eyedropper tool
    if (tool === 'eyedropper' && mainRef.current) {
      const hex = sampleCanvasHex(mainRef.current, screenPt.x, screenPt.y);
      if (hex) {
        if (store.state.selectedIds.length > 0) {
          store.updateNodes(store.state.selectedIds, (n) => {
            if (n.fills.length > 0) {
              n.fills[0] = { ...n.fills[0], type: 'solid', color: hex, visible: true };
            } else {
              n.fills = [{ type: 'solid', color: hex, opacity: 1, visible: true }];
            }
          });
        }
        store.state.brush.color = hex;
        onSampledColor?.(hex);
        store.setTool('select');
      }
      return;
    }

    // Brush & Eraser painting on auto-created raster layer
    if (tool === 'brush' || tool === 'eraser') {
      const rasterId = store.ensureRasterLayerForPaint(worldPt.x, worldPt.y);
      const rNode = store.getActivePage().nodes[rasterId];
      if (!rNode) return;
      store.beginBatch();
      const inv = invertMatrix(getWorldMatrix(store.getActivePage(), rasterId));
      const localPt = applyMatrix(inv, worldPt);
      paintRasterStroke(rNode, localPt, localPt, store.state.brush, tool === 'eraser');
      dragRef.current = {
        kind: 'paint',
        rasterId,
        lastLocal: localPt,
        isEraser: tool === 'eraser',
      };
      store.emit(false);
      return;
    }

    // Lasso Select tool
    if (tool === 'lasso') {
      if (!e.shiftKey) store.setSelection([]);
      dragRef.current = { kind: 'lasso', points: [worldPt] };
      store.emit(false);
      return;
    }

    // Measure Ruler tool
    if (tool === 'measure') {
      rulerLineRef.current = { start: worldPt, end: worldPt };
      dragRef.current = { kind: 'measure', start: worldPt, end: worldPt };
      store.emit(false);
      return;
    }

    // Freehand Vector Pencil tool
    if (tool === 'pencil') {
      dragRef.current = { kind: 'pencil', points: [worldPt] };
      store.emit(false);
      return;
    }

    // Pen tool
    if (tool === 'pen') {
      const draft = store.state.penDraft;
      if (!draft) {
        store.state.penDraft = {
          nodeId: null,
          points: [{ x: Math.round(worldPt.x), y: Math.round(worldPt.y), cornerType: 'sharp' }],
        };
      } else {
        // Check if clicking near first point to close path
        const first = draft.points[0];
        const firstScreen = worldToScreen(first.x, first.y, cam);
        if (draft.points.length >= 3 && Math.hypot(screenPt.x - firstScreen.x, screenPt.y - firstScreen.y) <= 10) {
          store.finishPenPath(true);
          store.setTool('select');
          return;
        }
        draft.points.push({ x: Math.round(worldPt.x), y: Math.round(worldPt.y), cornerType: 'sharp' });
      }
      store.emit(false);
      return;
    }

    // Text tool
    if (tool === 'text') {
      const id = store.createNode(
        'text',
        Math.round(worldPt.x),
        Math.round(worldPt.y),
        ENGINE_CONSTANTS.DEFAULT_TEXT_WIDTH,
        ENGINE_CONSTANTS.DEFAULT_TEXT_HEIGHT,
        { text: 'Heading', fontSize: 20, fontWeight: 500 }
      );
      store.setSelection([id]);
      store.state.editingTextId = id;
      store.setTool('select');
      return;
    }

    // Arrow tool (creates normalized path with arrowhead)
    if (tool === 'arrow') {
      store.beginBatch();
      const id = store.createNode('path', Math.round(worldPt.x), Math.round(worldPt.y), 1, 1, {
        name: 'Arrow',
        fills: [],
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
        closed: false,
        points: [
          { x: 0, y: 0, cornerType: 'sharp' },
          { x: 1, y: 0, cornerType: 'sharp' },
        ],
      });
      store.setSelection([id]);
      dragRef.current = {
        kind: 'create',
        tool,
        startWorld: worldPt,
        nodeId: id,
      };
      return;
    }

    // Shape / Frame creation tools
    if (
      tool === 'frame' ||
      tool === 'rect' ||
      tool === 'ellipse' ||
      tool === 'line' ||
      tool === 'polygon' ||
      tool === 'star'
    ) {
      const nodeType = tool as NodeType;
      store.beginBatch();
      const id = store.createNode(nodeType, Math.round(worldPt.x), Math.round(worldPt.y), 1, 1);
      store.setSelection([id]);
      dragRef.current = {
        kind: 'create',
        tool,
        startWorld: worldPt,
        nodeId: id,
      };
      return;
    }

    // Path point editing mode
    if (store.state.editingPathId) {
      const pNode = page.nodes[store.state.editingPathId];
      if (pNode && pNode.type === 'path' && pNode.points) {
        const m = getWorldMatrix(page, pNode.id);
        for (let i = 0; i < pNode.points.length; i++) {
          const pt = pNode.points[i];
          const sp = worldToScreen(applyMatrix(m, pt).x, applyMatrix(m, pt).y, cam);
          if (Math.hypot(screenPt.x - sp.x, screenPt.y - sp.y) <= 9) {
            store.state.selectedPathPointIdx = i;
            store.beginBatch();
            dragRef.current = { kind: 'pathPoint', nodeId: pNode.id, pointIdx: i };
            store.emit(true);
            return;
          }
        }
      }
      store.state.editingPathId = null;
      store.state.selectedPathPointIdx = null;
    }

    // Prototype mode: check + noodle handle on selected node
    if (store.state.inspectorTab === 'prototype' && store.state.selectedIds.length === 1) {
      const selNode = page.nodes[store.state.selectedIds[0]];
      if (selNode && selNode.visible) {
        const m = getWorldMatrix(page, selNode.id);
        const wEdge = applyMatrix(m, { x: selNode.width, y: selNode.height / 2 });
        const sEdge = worldToScreen(wEdge.x, wEdge.y, cam);
        if (Math.hypot(screenPt.x - (sEdge.x + 10), screenPt.y - sEdge.y) <= 11) {
          store.state.prototypeDraft = { sourceId: selNode.id, currentWorld: worldPt };
          dragRef.current = { kind: 'protoNoodle', sourceId: selNode.id };
          store.emit(false);
          return;
        }
      }
    }

    // Select tool: check handles first
    const handleHit = hitTestHandles(page, store.state.selectedIds, screenPt, cam);
    if (handleHit) {
      store.beginBatch();
      if (handleHit.type.startsWith('rotate-') && handleHit.nodeId) {
        const node = page.nodes[handleHit.nodeId];
        const m = getWorldMatrix(page, node.id);
        const center = applyMatrix(m, { x: node.width / 2, y: node.height / 2 });
        const startAngle = Math.atan2(worldPt.y - center.y, worldPt.x - center.x) * RAD_TO_DEG;
        dragRef.current = {
          kind: 'rotate',
          nodeId: node.id,
          centerWorld: center,
          startAngle,
          initRotation: node.rotation || 0,
        };
        return;
      }

      const bounds = getSelectionBounds(page, store.state.selectedIds)!;
      const initNodes = new Map<
        string,
        {
          x: number;
          y: number;
          width: number;
          height: number;
          cornerRadius: number;
          sides?: number;
          innerRadius?: number;
          gap?: number;
          padX?: number;
          padY?: number;
          points?: PathPoint[];
        }
      >();
      const initDescendants = new Map<
        string,
        { rootId: string; isFrameChild: boolean; constraints?: LayoutConstraints; x: number; y: number; width: number; height: number; fontSize?: number; points?: PathPoint[] }
      >();
      const collectDescendants = (rootId: string, curId: string, rootIsFrame: boolean) => {
        const cur = page.nodes[curId];
        if (!cur) return;
        for (const cid of cur.children) {
          const child = page.nodes[cid];
          if (!child) continue;
          initDescendants.set(cid, {
            rootId,
            isFrameChild: rootIsFrame && curId === rootId,
            constraints: child.constraints ? { ...child.constraints } : { ...DEFAULT_CONSTRAINTS },
            x: child.x,
            y: child.y,
            width: child.width,
            height: child.height,
            fontSize: child.fontSize,
            points: child.points ? child.points.map((pt) => ({ ...pt })) : undefined,
          });
          if (!child.autoLayout || child.autoLayout.mode === 'none') {
            collectDescendants(rootId, cid, false);
          }
        }
      };

      for (const id of store.state.selectedIds) {
        const n = page.nodes[id];
        if (!n) continue;
        initNodes.set(id, {
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          cornerRadius: n.cornerRadius,
          sides: n.sides,
          innerRadius: n.innerRadius,
          gap: n.autoLayout?.gap,
          padX: n.autoLayout?.paddingLeft,
          padY: n.autoLayout?.paddingTop,
          points: n.points ? n.points.map((pt) => ({ ...pt })) : undefined,
        });
        const usesAutoLayout = Boolean(n.autoLayout && n.autoLayout.mode !== 'none');
        if (!usesAutoLayout && n.children.length > 0) {
          collectDescendants(id, id, n.type === 'frame' || n.type === 'component');
        }
      }
      dragRef.current = {
        kind: 'resize',
        handle: handleHit,
        startWorld: worldPt,
        initBounds: bounds,
        initNodes,
        initDescendants,
      };
      return;
    }

    // Hit-test scene graph
    const hitId = hitTestPage(page, worldPt, cam.zoom, { deep: e.metaKey || e.ctrlKey });
    if (hitId) {
      let nextSel = store.state.selectedIds;
      if (e.shiftKey) {
        if (nextSel.includes(hitId)) {
          nextSel = nextSel.filter((id) => id !== hitId);
        } else {
          nextSel = [...nextSel, hitId];
        }
        store.setSelection(nextSel);
      } else if (!nextSel.includes(hitId)) {
        nextSel = [hitId];
        store.setSelection(nextSel);
      }

      // Prepare move drag
      const topIds = store.filterTopMostSelection(store.state.selectedIds);
      const origins = new Map<string, { x: number; y: number }>();
      for (const id of topIds) {
        const n = store.getActivePage().nodes[id];
        if (n && !n.locked) {
          origins.set(id, { x: n.x, y: n.y });
        }
      }
      if (origins.size > 0) {
        store.beginBatch();
        dragRef.current = {
          kind: 'move',
          startWorld: worldPt,
          origins,
          duplicated: false,
        };
      }
    } else {
      if (!e.shiftKey) {
        store.setSelection([]);
      }
      dragRef.current = { kind: 'marquee', startWorld: worldPt };
      store.state.marquee = { x: worldPt.x, y: worldPt.y, width: 0, height: 0 };
      store.emit(false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const screenPt = getLocalScreenPt(e.clientX, e.clientY);
    pointerScreenRef.current = screenPt;

    // Two-finger pinch zoom
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, screenPt);
    }
    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const ps = pinchStartRef.current;
      const ratio = dist / Math.max(1, ps.dist);
      const nextZoom = Math.max(
        ENGINE_CONSTANTS.MIN_ZOOM,
        Math.min(ENGINE_CONSTANTS.MAX_ZOOM, ps.zoom * ratio)
      );
      const wx = (ps.mid.x - ps.camX) / ps.zoom;
      const wy = (ps.mid.y - ps.camY) / ps.zoom;
      store.setCamera(
        {
          zoom: nextZoom,
          x: mid.x - wx * nextZoom,
          y: mid.y - wy * nextZoom,
        },
        true
      );
      return;
    }

    const page = store.getActivePage();
    const cam = page.camera;
    const worldPt = screenToWorld(screenPt.x, screenPt.y, cam);
    const drag = dragRef.current;

    if (drag.kind === 'none') {
      altHeldRef.current = e.altKey;
      // Hover detection & dynamic handle cursor
      if (store.state.activeTool === 'select' && !spaceHeldRef.current) {
        const hHit = hitTestHandles(page, store.state.selectedIds, screenPt, cam);
        if (hHit) {
          setCursorStyle(cursorForHandle(hHit.type));
        } else {
          setCursorStyle('default');
        }
        const hov = hitTestPage(page, worldPt, cam.zoom, { deep: e.altKey || e.metaKey || e.ctrlKey });
        const hovChanged = hov !== store.state.hoveredId;
        if (hovChanged) {
          store.state.hoveredId = hov;
        }
        if (e.altKey) {
          updateAltMeasure();
        } else {
          if (store.state.guides.some((g) => g.kind === 'measure' || g.kind === 'measure-ext')) {
            store.state.guides = [];
            store.emit(false);
          } else if (hovChanged) {
            store.emit(false);
          }
        }
      } else if (
        store.state.activeTool === 'brush' ||
        store.state.activeTool === 'eraser' ||
        store.state.penDraft
      ) {
        store.emit(false);
      }
      return;
    }

    if (drag.kind === 'protoNoodle') {
      store.state.prototypeDraft = { sourceId: drag.sourceId, currentWorld: worldPt };
      store.emit(false);
      return;
    }

    if (drag.kind === 'pan') {
      store.setCamera(
        {
          x: drag.camX + (screenPt.x - drag.startX),
          y: drag.camY + (screenPt.y - drag.startY),
        },
        false
      );
      return;
    }

    if (drag.kind === 'paint') {
      const rNode = page.nodes[drag.rasterId];
      if (!rNode) return;
      const inv = invertMatrix(getWorldMatrix(page, drag.rasterId));
      const localPt = applyMatrix(inv, worldPt);
      paintRasterStroke(rNode, drag.lastLocal, localPt, store.state.brush, drag.isEraser);
      drag.lastLocal = localPt;
      store.emit(false);
      return;
    }

    if (drag.kind === 'lasso') {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(worldPt.x - last.x, worldPt.y - last.y) >= 4 / cam.zoom) {
        drag.points.push(worldPt);
        store.emit(false);
      }
      return;
    }

    if (drag.kind === 'pencil') {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(worldPt.x - last.x, worldPt.y - last.y) >= 3 / cam.zoom) {
        drag.points.push(worldPt);
        store.emit(false);
      }
      return;
    }

    if (drag.kind === 'measure') {
      const endPt = e.shiftKey ? snapAngle45(drag.start, worldPt) : worldPt;
      drag.end = endPt;
      rulerLineRef.current = { start: drag.start, end: endPt };
      store.emit(false);
      return;
    }

    if (drag.kind === 'create') {
      const n = page.nodes[drag.nodeId];
      if (!n) return;
      if (drag.tool === 'arrow') {
        const endPt = e.shiftKey ? snapAngle45(drag.startWorld, worldPt) : worldPt;
        const geom = buildArrowGeometry(drag.startWorld, endPt);
        n.x = geom.x;
        n.y = geom.y;
        n.width = geom.width;
        n.height = geom.height;
        n.points = geom.points;
        store.emit(false);
        return;
      }
      let dx = worldPt.x - drag.startWorld.x;
      let dy = worldPt.y - drag.startWorld.y;
      if (e.shiftKey && drag.tool !== 'line') {
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * side;
        dy = Math.sign(dy || 1) * side;
      }
      if (drag.tool === 'line') {
        n.x = Math.round(drag.startWorld.x);
        n.y = Math.round(drag.startWorld.y);
        n.width = Math.round(dx);
        n.height = Math.round(dy);
      } else if (e.altKey) {
        n.x = Math.round(drag.startWorld.x - Math.abs(dx));
        n.y = Math.round(drag.startWorld.y - Math.abs(dy));
        n.width = Math.max(1, Math.round(Math.abs(dx) * 2));
        n.height = Math.max(1, Math.round(Math.abs(dy) * 2));
      } else {
        n.x = Math.round(Math.min(drag.startWorld.x, drag.startWorld.x + dx));
        n.y = Math.round(Math.min(drag.startWorld.y, drag.startWorld.y + dy));
        n.width = Math.max(1, Math.round(Math.abs(dx)));
        n.height = Math.max(1, Math.round(Math.abs(dy)));
      }
      store.emit(false);
      return;
    }

    if (drag.kind === 'marquee') {
      const x = Math.min(drag.startWorld.x, worldPt.x);
      const y = Math.min(drag.startWorld.y, worldPt.y);
      const width = Math.abs(worldPt.x - drag.startWorld.x);
      const height = Math.abs(worldPt.y - drag.startWorld.y);
      store.state.marquee = { x, y, width, height };
      store.emit(false);
      return;
    }

    if (drag.kind === 'move') {
      // Alt+drag duplicate on first significant movement
      if (e.altKey && !drag.duplicated && Math.hypot(worldPt.x - drag.startWorld.x, worldPt.y - drag.startWorld.y) > 3 / cam.zoom) {
        drag.duplicated = true;
        const created = store.duplicateSelection(0, 0);
        const newOrigins = new Map<string, { x: number; y: number }>();
        for (const id of created) {
          const n = store.getActivePage().nodes[id];
          if (n) newOrigins.set(id, { x: n.x, y: n.y });
        }
        drag.origins = newOrigins;
      }

      let dx = worldPt.x - drag.startWorld.x;
      let dy = worldPt.y - drag.startWorld.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }

      // Tentatively position nodes
      drag.origins.forEach((orig, id) => {
        const n = page.nodes[id];
        if (n) {
          n.x = Math.round(orig.x + dx);
          n.y = Math.round(orig.y + dy);
        }
      });

      // Smart guides & snapping (disabled in Preferences or when Ctrl/Cmd held)
      if (snapToGuides && !e.ctrlKey && !e.metaKey) {
        const ids = Array.from(drag.origins.keys());
        const movingBounds = getSelectionBounds(page, ids);
        if (movingBounds) {
          const snap = computeSmartGuides(page, new Set(ids), movingBounds, cam.zoom, snapThresholdPx);
          if (snap.dx !== 0 || snap.dy !== 0) {
            ids.forEach((id) => {
              const n = page.nodes[id];
              if (n) {
                n.x = Math.round(n.x + snap.dx);
                n.y = Math.round(n.y + snap.dy);
              }
            });
          }
          store.state.guides = snap.guides;
        }
      } else {
        store.state.guides = [];
      }

      store.emit(false);
      return;
    }

    if (drag.kind === 'rotate') {
      const node = page.nodes[drag.nodeId];
      if (!node) return;
      const curAngle =
        Math.atan2(worldPt.y - drag.centerWorld.y, worldPt.x - drag.centerWorld.x) * RAD_TO_DEG;
      let nextRot = drag.initRotation + (curAngle - drag.startAngle);
      if (e.shiftKey) {
        nextRot = Math.round(nextRot / 15) * 15;
      } else {
        nextRot = Math.round(nextRot);
      }
      node.rotation = ((nextRot % 360) + 360) % 360;
      store.emit(false);
      return;
    }

    if (drag.kind === 'resize') {
      const hType = drag.handle.type;
      const dx = worldPt.x - drag.startWorld.x;
      const dy = worldPt.y - drag.startWorld.y;

      // Special parametric handles (single node)
      if (drag.handle.nodeId && (hType === 'radius' || hType === 'star-inner' || hType === 'polygon-sides' || hType === 'al-gap' || hType === 'al-pad-x' || hType === 'al-pad-y')) {
        const n = page.nodes[drag.handle.nodeId];
        const init = drag.initNodes.get(drag.handle.nodeId);
        if (!n || !init) return;
        if (hType === 'radius') {
          const maxR = Math.min(n.width, n.height) / 2;
          n.cornerRadius = Math.max(0, Math.min(maxR, Math.round(init.cornerRadius + (dx + dy) * 0.5)));
        } else if (hType === 'star-inner') {
          const ratio = (init.innerRadius ?? 0.42) + (dx - dy) / Math.max(40, n.width);
          n.innerRadius = Number(Math.max(0.1, Math.min(0.92, ratio)).toFixed(2));
        } else if (hType === 'polygon-sides') {
          const sides = Math.round((init.sides ?? 3) + dx / 18);
          n.sides = Math.max(3, Math.min(16, sides));
        } else if (hType === 'al-gap' && n.autoLayout) {
          const delta = n.autoLayout.mode === 'horizontal' ? dx : dy;
          n.autoLayout.gap = Math.max(0, Math.round((init.gap ?? 12) + delta));
          store.reflowAutoLayout(page, n.id);
        } else if (hType === 'al-pad-x' && n.autoLayout) {
          const pad = Math.max(0, Math.round((init.padX ?? 16) + dx));
          n.autoLayout.paddingLeft = pad;
          n.autoLayout.paddingRight = pad;
          store.reflowAutoLayout(page, n.id);
        } else if (hType === 'al-pad-y' && n.autoLayout) {
          const pad = Math.max(0, Math.round((init.padY ?? 16) + dy));
          n.autoLayout.paddingTop = pad;
          n.autoLayout.paddingBottom = pad;
          store.reflowAutoLayout(page, n.id);
        }
        store.emit(false);
        return;
      }

      // Standard 8-direction resize
      const ib = drag.initBounds;
      let newX = ib.x;
      let newY = ib.y;
      let newW = ib.width;
      let newH = ib.height;

      if (hType.includes('e')) newW = Math.max(2, ib.width + dx);
      if (hType.includes('s')) newH = Math.max(2, ib.height + dy);
      if (hType.includes('w')) {
        const clampedDx = Math.min(dx, ib.width - 2);
        newX = ib.x + clampedDx;
        newW = ib.width - clampedDx;
      }
      if (hType.includes('n')) {
        const clampedDy = Math.min(dy, ib.height - 2);
        newY = ib.y + clampedDy;
        newH = ib.height - clampedDy;
      }

      const anyAspectLocked = Array.from(drag.initNodes.keys()).some(
        (id) => page.nodes[id]?.lockAspectRatio
      );
      if ((e.shiftKey || anyAspectLocked) && ib.width > 0 && ib.height > 0) {
        const aspect = ib.width / ib.height;
        if (newW / newH > aspect) newW = newH * aspect;
        else newH = newW / aspect;
      }

      if (drag.initNodes.size === 1) {
        const [onlyId] = Array.from(drag.initNodes.keys());
        const onlyNode = page.nodes[onlyId];
        if (onlyNode) {
          if (typeof onlyNode.minWidth === 'number') newW = Math.max(onlyNode.minWidth, newW);
          if (typeof onlyNode.maxWidth === 'number') newW = Math.min(onlyNode.maxWidth, newW);
          if (typeof onlyNode.minHeight === 'number') newH = Math.max(onlyNode.minHeight, newH);
          if (typeof onlyNode.maxHeight === 'number') newH = Math.min(onlyNode.maxHeight, newH);
        }
      }

      const scaleX = newW / Math.max(1, ib.width);
      const scaleY = newH / Math.max(1, ib.height);

      drag.initNodes.forEach((init, id) => {
        const n = page.nodes[id];
        if (!n) return;
        if (drag.initNodes.size === 1) {
          const parentMat = getParentWorldMatrix(page, n);
          const parentInv = invertMatrix(parentMat);
          const localOrigin = applyMatrix(parentInv, { x: newX, y: newY });
          n.x = Math.round(localOrigin.x);
          n.y = Math.round(localOrigin.y);
          n.width = Math.max(1, Math.round(newW));
          n.height = Math.max(1, Math.round(newH));
        } else {
          n.x = Math.round(newX + (init.x - ib.x) * scaleX);
          n.y = Math.round(newY + (init.y - ib.y) * scaleY);
          n.width = Math.max(1, Math.round(init.width * scaleX));
          n.height = Math.max(1, Math.round(init.height * scaleY));
        }
        if (n.type === 'path' && init.points) {
          const psx = n.width / Math.max(1, init.width);
          const psy = n.height / Math.max(1, init.height);
          n.points = init.points.map((pt) => ({
            ...pt,
            x: Number((pt.x * psx).toFixed(2)),
            y: Number((pt.y * psy).toFixed(2)),
            inX: pt.inX !== undefined ? Number((pt.inX * psx).toFixed(2)) : undefined,
            inY: pt.inY !== undefined ? Number((pt.inY * psy).toFixed(2)) : undefined,
            outX: pt.outX !== undefined ? Number((pt.outX * psx).toFixed(2)) : undefined,
            outY: pt.outY !== undefined ? Number((pt.outY * psy).toFixed(2)) : undefined,
          }));
        }
        if (n.autoLayout && n.autoLayout.mode !== 'none') {
          store.reflowAutoLayout(page, n.id);
        }
      });

      // Apply Frame Constraints for non-autolayout frames/components, or proportional scale for groups
      drag.initDescendants.forEach((descInit, descId) => {
        const desc = page.nodes[descId];
        const rootInit = drag.initNodes.get(descInit.rootId);
        const rootNow = page.nodes[descInit.rootId];
        if (!desc || !rootInit || !rootNow) return;

        if (descInit.isFrameChild) {
          const c = descInit.constraints || DEFAULT_CONSTRAINTS;
          const hRes = applyAxisConstraint(c.horizontal, descInit.x, descInit.width, rootInit.width, rootNow.width);
          const vRes = applyAxisConstraint(c.vertical, descInit.y, descInit.height, rootInit.height, rootNow.height);
          const prevW = desc.width;
          const prevH = desc.height;
          desc.x = Math.round(hRes.pos);
          desc.width = Math.max(1, Math.round(hRes.size));
          desc.y = Math.round(vRes.pos);
          desc.height = Math.max(1, Math.round(vRes.size));
          if (desc.type === 'path' && descInit.points) {
            const psx = desc.width / Math.max(1, descInit.width);
            const psy = desc.height / Math.max(1, descInit.height);
            desc.points = descInit.points.map((pt) => ({
              ...pt,
              x: Number((pt.x * psx).toFixed(2)),
              y: Number((pt.y * psy).toFixed(2)),
              inX: pt.inX !== undefined ? Number((pt.inX * psx).toFixed(2)) : undefined,
              inY: pt.inY !== undefined ? Number((pt.inY * psy).toFixed(2)) : undefined,
              outX: pt.outX !== undefined ? Number((pt.outX * psx).toFixed(2)) : undefined,
              outY: pt.outY !== undefined ? Number((pt.outY * psy).toFixed(2)) : undefined,
            }));
          }
          if (desc.autoLayout && desc.autoLayout.mode !== 'none' && (desc.width !== prevW || desc.height !== prevH)) {
            store.reflowAutoLayout(page, desc.id);
          }
          return;
        }

        const sx = rootNow.width / Math.max(1, rootInit.width);
        const sy = rootNow.height / Math.max(1, rootInit.height);
        desc.x = Math.round(descInit.x * sx);
        desc.y = Math.round(descInit.y * sy);
        desc.width = Math.max(1, Math.round(descInit.width * sx));
        desc.height = Math.max(1, Math.round(descInit.height * sy));
        if (desc.type === 'path' && descInit.points) {
          desc.points = descInit.points.map((pt) => ({
            ...pt,
            x: Number((pt.x * sx).toFixed(2)),
            y: Number((pt.y * sy).toFixed(2)),
            inX: pt.inX !== undefined ? Number((pt.inX * sx).toFixed(2)) : undefined,
            inY: pt.inY !== undefined ? Number((pt.inY * sy).toFixed(2)) : undefined,
            outX: pt.outX !== undefined ? Number((pt.outX * sx).toFixed(2)) : undefined,
            outY: pt.outY !== undefined ? Number((pt.outY * sy).toFixed(2)) : undefined,
          }));
        }
        if (desc.type === 'text' && descInit.fontSize && e.shiftKey) {
          desc.fontSize = Math.max(6, Math.round(descInit.fontSize * Math.min(sx, sy)));
        }
      });

      store.emit(false);
      return;
    }

    if (drag.kind === 'pathPoint') {
      const n = page.nodes[drag.nodeId];
      if (!n || !n.points || !n.points[drag.pointIdx]) return;
      const inv = invertMatrix(getWorldMatrix(page, n.id));
      const localPt = applyMatrix(inv, worldPt);
      n.points[drag.pointIdx] = {
        ...n.points[drag.pointIdx],
        x: Number(localPt.x.toFixed(1)),
        y: Number(localPt.y.toFixed(1)),
      };
      store.emit(false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    const drag = dragRef.current;
    dragRef.current = { kind: 'none' };
    store.state.guides = [];

    if (drag.kind === 'pan') {
      setCursorStyle(spaceHeldRef.current ? 'grab' : cursorForTool(store.state.activeTool));
      store.emit(true);
      return;
    }

    if (drag.kind === 'paint') {
      const page = store.getActivePage();
      const rNode = page.nodes[drag.rasterId];
      if (rNode) {
        const dataUrl = serializeRasterCanvas(drag.rasterId);
        if (dataUrl) rNode.imageSrc = dataUrl;
      }
      store.commitBatch();
      return;
    }

    if (drag.kind === 'lasso') {
      const poly = drag.points;
      if (poly.length >= 3) {
        const page = store.getActivePage();
        const hits: string[] = e.shiftKey ? [...store.state.selectedIds] : [];
        for (const id of page.rootIds) {
          const n = page.nodes[id];
          if (!n || !n.visible || n.locked) continue;
          const wb = getWorldBounds(page, id);
          const testPts: Point2D[] = [
            { x: wb.x + wb.width / 2, y: wb.y + wb.height / 2 },
            { x: wb.x, y: wb.y },
            { x: wb.x + wb.width, y: wb.y },
            { x: wb.x + wb.width, y: wb.y + wb.height },
            { x: wb.x, y: wb.y + wb.height },
          ];
          const inside = testPts.some((pt) => pointInPolygon(pt, poly));
          if (inside && !hits.includes(id)) {
            hits.push(id);
          }
        }
        store.setSelection(hits);
      } else {
        store.emit(false);
      }
      return;
    }

    if (drag.kind === 'pencil') {
      const page = store.getActivePage();
      if (drag.points.length >= 2) {
        const simplified = rdpSimplify(drag.points, 2.2 / page.camera.zoom);
        if (simplified.length >= 2) {
          const smoothed = smoothPathPoints(simplified);
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const p of smoothed) {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
          }
          const localPts = smoothed.map((p) => ({
            ...p,
            x: Number((p.x - minX).toFixed(1)),
            y: Number((p.y - minY).toFixed(1)),
          }));
          const id = store.createNode(
            'path',
            Math.round(minX),
            Math.round(minY),
            Math.max(1, Math.round(maxX - minX)),
            Math.max(1, Math.round(maxY - minY)),
            {
              name: 'Pencil Path',
              points: localPts,
              closed: false,
              fills: [],
              strokes: [
                {
                  color: store.state.brush.color || '#141518',
                  width: 2,
                  opacity: 1,
                  visible: true,
                  align: 'center',
                  dash: [],
                  cap: 'round',
                  join: 'round',
                },
              ],
            }
          );
          store.setSelection([id]);
          return;
        }
      }
      store.emit(false);
      return;
    }

    if (drag.kind === 'measure') {
      rulerLineRef.current = { start: drag.start, end: drag.end };
      store.emit(false);
      return;
    }

    if (drag.kind === 'create') {
      const page = store.getActivePage();
      const n = page.nodes[drag.nodeId];
      if (n) {
        const moved = Math.hypot(n.width, n.height);
        // Single click places default-size shape/frame/arrow
        if (moved < 5) {
          if (drag.tool === 'arrow') {
            const geom = buildArrowGeometry(
              { x: drag.startWorld.x - 70, y: drag.startWorld.y },
              { x: drag.startWorld.x + 70, y: drag.startWorld.y }
            );
            n.x = geom.x;
            n.y = geom.y;
            n.width = geom.width;
            n.height = geom.height;
            n.points = geom.points;
          } else {
            if (drag.tool === 'frame') {
              n.width = ENGINE_CONSTANTS.DEFAULT_FRAME_WIDTH;
              n.height = ENGINE_CONSTANTS.DEFAULT_FRAME_HEIGHT;
            } else if (drag.tool === 'line') {
              n.width = 160;
              n.height = 0;
            } else {
              n.width = ENGINE_CONSTANTS.DEFAULT_SHAPE_SIZE;
              n.height = ENGINE_CONSTANTS.DEFAULT_SHAPE_SIZE;
            }
            n.x = Math.round(drag.startWorld.x - n.width / 2);
            n.y = Math.round(drag.startWorld.y - n.height / 2);
          }
        }
      }
      store.commitBatch();
      store.setTool('select');
      return;
    }

    if (drag.kind === 'marquee') {
      const box = store.state.marquee;
      store.state.marquee = null;
      if (box && box.width > 2 && box.height > 2) {
        const page = store.getActivePage();
        const hits: string[] = [];
        for (const id of page.rootIds) {
          const n = page.nodes[id];
          if (!n || !n.visible || n.locked) continue;
          if (rectsIntersect(box, getWorldBounds(page, id))) {
            hits.push(id);
          }
        }
        store.setSelection(hits);
      } else {
        store.emit(false);
      }
      return;
    }

    if (drag.kind === 'protoNoodle') {
      const page = store.getActivePage();
      const screenPt = getLocalScreenPt(e.clientX, e.clientY);
      const worldPt = screenToWorld(screenPt.x, screenPt.y, page.camera);
      store.state.prototypeDraft = null;
      // Find top-level frame/component under cursor
      let targetFrameId: string | null = null;
      for (let i = page.rootIds.length - 1; i >= 0; i--) {
        const rid = page.rootIds[i];
        const rn = page.nodes[rid];
        if (!rn || !rn.visible || rid === drag.sourceId) continue;
        if (rn.type !== 'frame' && rn.type !== 'component') continue;
        const wb = getWorldBounds(page, rid);
        if (worldPt.x >= wb.x && worldPt.x <= wb.x + wb.width && worldPt.y >= wb.y && worldPt.y <= wb.y + wb.height) {
          targetFrameId = rid;
          break;
        }
      }
      if (targetFrameId) {
        store.addInteraction(drag.sourceId, {
          trigger: 'click',
          action: 'navigate',
          targetFrameId,
          transition: 'dissolve',
          durationMs: 240,
        });
      } else {
        store.emit(false);
      }
      return;
    }

    if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'rotate' || drag.kind === 'pathPoint') {
      // Reflow any parent auto-layouts and sync components
      const page = store.getActivePage();
      const parents = new Set<string>();
      for (const id of store.state.selectedIds) {
        const n = page.nodes[id];
        if (n?.parentId) parents.add(n.parentId);
      }
      parents.forEach((pid) => store.reflowAutoLayout(page, pid));
      store.commitBatch();
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const screenPt = getLocalScreenPt(e.clientX, e.clientY);
    const page = store.getActivePage();
    const worldPt = screenToWorld(screenPt.x, screenPt.y, page.camera);

    if (store.state.activeTool === 'pen' && store.state.penDraft) {
      store.finishPenPath(false);
      store.setTool('select');
      return;
    }

    const hitId = hitTestPage(page, worldPt, page.camera.zoom, { deep: true });
    if (!hitId) return;
    const node = page.nodes[hitId];
    if (!node || node.locked) return;

    store.setSelection([hitId]);
    if (node.type === 'text') {
      store.state.editingTextId = hitId;
      store.emit(true);
    } else if (node.type === 'path') {
      store.state.editingPathId = hitId;
      store.state.selectedPathPointIdx = 0;
      store.emit(true);
    }
  };

  const commitTextEdit = () => {
    const tid = store.state.editingTextId;
    if (!tid) return;
    store.state.editingTextId = null;
    store.updateNodes([tid], (n) => {
      n.text = textDraft;
    });
  };

  // Drag & Drop from OS (Images, SVGs, JSON) or from Kits sidebar with live ghost preview
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (draggedKitItem) {
      setDragGhostScreen(getLocalScreenPt(e.clientX, e.clientY));
    }
  };

  const handleDragLeave = () => {
    setDragGhostScreen(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragGhostScreen(null);
    const screenPt = getLocalScreenPt(e.clientX, e.clientY);
    const worldPt = screenToWorld(screenPt.x, screenPt.y, store.getActivePage().camera);

    const iconifyJson = e.dataTransfer.getData('application/x-vecta-iconify');
    if (iconifyJson) {
      try {
        const payload = JSON.parse(iconifyJson) as IconifyDragPayload;
        void fetchIconifySvg(payload.icon, payload.size, payload.color)
          .then((svg) => {
            const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            placeImageDataUrl(dataUrl, payload.icon, store, worldPt.x, worldPt.y);
          })
          .catch((err) => {
            onImportError?.(err instanceof Error ? err.message : 'Failed to load Iconify icon.');
          });
      } catch {
        onImportError?.('Invalid Iconify icon data.');
      }
      return;
    }

    const kitJson = e.dataTransfer.getData('application/x-vecta-kit-item');
    if (kitJson) {
      try {
        const parsed = JSON.parse(kitJson) as KitItemDefinition;
        store.insertKitItem(parsed, worldPt.x, worldPt.y, activeColorMap);
      } catch {
        onImportError?.('Invalid kit item data.');
      }
      onDragKitItemEnd();
      return;
    }

    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      const supported =
        file.type.startsWith('image/') ||
        file.name.toLowerCase().endsWith('.svg') ||
        file.name.toLowerCase().endsWith('.json');
      if (!supported) {
        onImportError?.(`Unsupported file type: ${file.name}`);
        continue;
      }
      void importFileToCanvas(file, store, worldPt.x, worldPt.y);
    }
  };

  // Compute Floating Contextual Action Bar position above current selection (integer-snapped)
  const page = store.getActivePage();
  const selIds = store.state.selectedIds;
  const selBounds = selIds.length > 0 ? getSelectionBounds(page, selIds) : null;
  const singleNode: SceneNode | null = selIds.length === 1 ? page.nodes[selIds[0]] || null : null;

  const ctxBarRef = useRef<HTMLDivElement>(null);
  const [ctxBarW, setCtxBarW] = useState(208);

  let floatBarPos: { centerX: number; top: number } | null = null;
  if (selBounds && !store.state.editingTextId && dragRef.current.kind === 'none') {
    const topCenter = worldToScreen(selBounds.x + selBounds.width / 2, selBounds.y, page.camera);
    floatBarPos = {
      centerX: Math.round(topCenter.x),
      top: Math.round(Math.max(12, topCenter.y - 46)),
    };
  }

  useLayoutEffect(() => {
    const el = ctxBarRef.current;
    if (!el) return;
    const w = el.offsetWidth;
    if (w > 0 && w !== ctxBarW) {
      setCtxBarW(w);
    }
  });

  const vw = viewportRef.current.width || 800;
  const floatBarLeft = floatBarPos
    ? Math.round(Math.max(8, Math.min(vw - ctxBarW - 8, floatBarPos.centerX - ctxBarW / 2)))
    : 0;

  // Compute In-Place Textarea overlay box (respects both horizontal & vertical alignment)
  let textWrapperStyle: React.CSSProperties | null = null;
  let textInputStyle: React.CSSProperties | null = null;
  if (editingTextId && page.nodes[editingTextId]) {
    const tn = page.nodes[editingTextId];
    const m = getWorldMatrix(page, tn.id);
    const origin = worldToScreen(applyMatrix(m, { x: 0, y: 0 }).x, applyMatrix(m, { x: 0, y: 0 }).y, page.camera);
    const zoom = page.camera.zoom;
    const fill = tn.fills.find((f) => f.visible);
    const vAlign = tn.textVerticalAlign || 'top';
    textWrapperStyle = {
      position: 'absolute',
      left: origin.x,
      top: origin.y,
      width: Math.max(40, tn.width * zoom),
      height: Math.max(20, tn.height * zoom),
      display: 'flex',
      flexDirection: 'column',
      justifyContent: vAlign === 'middle' ? 'center' : vAlign === 'bottom' ? 'flex-end' : 'flex-start',
      transform: tn.rotation ? `rotate(${tn.rotation}deg)` : undefined,
      transformOrigin: 'top left',
    };
    textInputStyle = {
      width: '100%',
      fontSize: (tn.fontSize || 16) * zoom,
      fontWeight: tn.fontWeight || 400,
      fontFamily: `"${tn.fontFamily || 'IBM Plex Sans'}", system-ui, sans-serif`,
      lineHeight: tn.lineHeight || 1.35,
      letterSpacing: tn.letterSpacing ? `${tn.letterSpacing * zoom}px` : undefined,
      textAlign: tn.textAlign || 'left',
      textTransform: tn.textCase && tn.textCase !== 'none' ? tn.textCase : undefined,
      color: fill?.color || '#141518',
    };
  }

  const isBrushActive = store.state.activeTool === 'brush' || store.state.activeTool === 'eraser';

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-hidden touch-none select-none"
      style={{ cursor: cursorStyle }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onContextMenu={(e) => {
        e.preventDefault();
        const sp = getLocalScreenPt(e.clientX, e.clientY);
        const wp = screenToWorld(sp.x, sp.y, store.getActivePage().camera);
        onContextMenu(e, wp);
      }}
    >
      <canvas ref={mainRef} className="absolute inset-0 w-full h-full block" />
      <canvas ref={overlayRef} className="absolute inset-0 w-full h-full block pointer-events-none" />

      {/* Live on-canvas Virtual Agent Cursor (Computer-Use style) */}
      {agentCursor?.visible && (() => {
        const sp = worldToScreen(agentCursor.x, agentCursor.y, page.camera);
        return (
          <div
            style={{
              transform: `translate3d(${sp.x}px, ${sp.y}px, 0)`,
              transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="absolute left-0 top-0 z-30 pointer-events-none select-none"
          >
            {/* Click / action ripple */}
            {agentCursor.action && agentCursor.action !== 'move' && (
              <span
                key={agentCursor.timestamp}
                className="absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-[var(--accent)]/40 animate-ping"
              />
            )}
            {/* Cursor arrow */}
            <svg
              width="20"
              height="22"
              viewBox="0 0 20 22"
              fill="none"
              className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
            >
              <path
                d="M2.5 1.5L17.5 10.5L10.2 12.2L6.8 19.2L2.5 1.5Z"
                fill="#2563EB"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            {/* Agent label pill */}
            {agentCursor.label && (
              <div className="ml-4 -mt-1 px-2 py-0.5 min-h-[21px] inline-flex items-center justify-center rounded-full bg-[#2563EB] text-white text-[11px] font-medium whitespace-nowrap shadow-md border border-white/25">
                <span className="[text-box:trim-both_cap_alphabetic]">{agentCursor.label}</span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Live on-canvas Kit Drop Preview Ghost */}
      {draggedKitItem && dragGhostScreen && (
        <div
          style={{
            left: dragGhostScreen.x,
            top: dragGhostScreen.y,
            width: Math.max(24, draggedKitItem.width * page.camera.zoom),
            height: Math.max(24, draggedKitItem.height * page.camera.zoom),
            transform: 'translate(-50%, -50%)',
          }}
          className="absolute z-20 pointer-events-none border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] rounded-[0.3333em] flex items-center justify-center overflow-hidden opacity-85"
        >
          <KitItemThumbnail
            item={draggedKitItem}
            width={Math.max(24, Math.min(480, Math.round(draggedKitItem.width * page.camera.zoom)))}
            height={Math.max(24, Math.min(360, Math.round(draggedKitItem.height * page.camera.zoom)))}
            colorMap={activeColorMap}
          />
        </div>
      )}

      {/* In-Place Text Editor (flex-aligned vertically inside exact textbox bounds) */}
      {editingTextId && textWrapperStyle && textInputStyle && (
        <div
          style={textWrapperStyle}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              e.preventDefault();
              textAreaRef.current?.focus();
            }
          }}
          className="z-20 outline-1 outline-[var(--accent)] cursor-text"
        >
          <textarea
            ref={textAreaRef}
            rows={1}
            value={textDraft}
            onChange={(e) => {
              setTextDraft(e.target.value);
              const tn = store.getActivePage().nodes[editingTextId];
              if (tn) tn.text = e.target.value;
            }}
            onBlur={commitTextEdit}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
                e.preventDefault();
                commitTextEdit();
              }
              e.stopPropagation();
            }}
            style={textInputStyle}
            className="block bg-transparent outline-none resize-none overflow-hidden p-0 m-0"
          />
        </div>
      )}

      {/* Floating Contextual Action Bar above selection (integer-snapped, zero transform blur) */}
      {floatBarPos && selIds.length > 0 && (
        <div
          ref={ctxBarRef}
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: floatBarLeft, top: floatBarPos.top }}
          className="absolute z-20 flex items-center h-8 rounded-[0.6667em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] px-1 gap-0.5"
        >
          {selIds.length >= 2 ? (
            <>
              <CtxBtn title="Union" onClick={() => store.applyBooleanOp('union')}>
                <IconBoolUnion />
              </CtxBtn>
              <CtxBtn title="Subtract" onClick={() => store.applyBooleanOp('subtract')}>
                <IconBoolSubtract />
              </CtxBtn>
              <CtxBtn title="Group (Ctrl+G)" onClick={() => store.groupSelection()}>
                <IconGroup />
              </CtxBtn>
              <CtxBtn title="Auto Layout (Shift+A)" onClick={() => store.toggleAutoLayoutOnSelection()}>
                <IconAutoLayout />
              </CtxBtn>
              <CtxBtn title="Duplicate (Ctrl+D)" onClick={() => store.duplicateSelection()}>
                <IconDuplicate />
              </CtxBtn>
            </>
          ) : singleNode ? (
            <>
              {(singleNode.type === 'frame' || singleNode.type === 'component') && (
                <CtxBtn
                  title="Toggle Auto Layout (Shift+A)"
                  active={singleNode.autoLayout?.mode !== 'none'}
                  onClick={() => store.toggleAutoLayoutOnSelection()}
                >
                  <IconAutoLayout />
                </CtxBtn>
              )}
              {singleNode.type === 'path' && (
                <CtxBtn
                  title="Edit Path Points"
                  active={store.state.editingPathId === singleNode.id}
                  onClick={() => {
                    store.state.editingPathId =
                      store.state.editingPathId === singleNode.id ? null : singleNode.id;
                    store.emit(true);
                  }}
                >
                  <IconPen />
                </CtxBtn>
              )}
              <CtxBtn
                title="Create Component (Ctrl+Alt+K)"
                onClick={() => store.createComponentFromSelection()}
              >
                <IconComponent />
              </CtxBtn>
              <CtxBtn
                title="Toggle Mask"
                active={Boolean(singleNode.isMask)}
                onClick={() =>
                  store.updateNodes([singleNode.id], (n) => {
                    n.isMask = !n.isMask;
                  })
                }
              >
                <IconMask />
              </CtxBtn>
              <CtxBtn title="Flip Horizontal (Shift+H)" onClick={() => store.flipSelection('h')}>
                <IconFlipH />
              </CtxBtn>
              <CtxBtn title="Duplicate (Ctrl+D)" onClick={() => store.duplicateSelection()}>
                <IconDuplicate />
              </CtxBtn>
            </>
          ) : null}
          {onModifySelectionWithAi && (
            <>
              <div className="w-px h-4 bg-[var(--border-hairline)] mx-0.5" />
              <CtxBtn title="Modify with AI" onClick={onModifySelectionWithAi}>
                <IconSparkles className="text-[var(--accent)]" />
              </CtxBtn>
            </>
          )}
          <div className="w-px h-4 bg-[var(--border-hairline)] mx-0.5" />
          <CtxBtn title="Delete" onClick={() => store.deleteNodes(selIds)}>
            <IconTrash />
          </CtxBtn>
        </div>
      )}

      {/* Floating Brush / Eraser Options Bar (positioned cleanly above BottomToolbar) */}
      {isBrushActive && (
        <div className="absolute bottom-[5.5rem] inset-x-0 z-20 flex justify-center pointer-events-none px-3">
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto flex items-center gap-3.5 h-11 px-4 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)]"
          >
            {store.state.activeTool === 'brush' && (
              <>
                <label
                  className="relative w-6 h-6 rounded-full border border-[var(--border-strong)] shadow-xs cursor-pointer shrink-0 overflow-hidden hover:scale-105 transition-transform"
                  style={{ backgroundColor: store.state.brush.color }}
                  title="Brush Color"
                >
                  <input
                    type="color"
                    value={store.state.brush.color}
                    onChange={(e) => {
                      store.state.brush.color = e.target.value;
                      store.emit(true);
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
                <div className="w-px h-5 bg-[var(--border-hairline)] shrink-0" />
              </>
            )}

            <BrushSlider
              label="Size"
              value={store.state.brush.size}
              min={1}
              max={120}
              unit="px"
              widthClass="w-24"
              onChange={(val) => {
                store.state.brush.size = val;
                store.emit(true);
              }}
            />

            <div className="w-px h-5 bg-[var(--border-hairline)] shrink-0" />

            <BrushSlider
              label="Hardness"
              value={Math.round(store.state.brush.hardness * 100)}
              min={10}
              max={100}
              unit="%"
              widthClass="w-20"
              onChange={(val) => {
                store.state.brush.hardness = val / 100;
                store.emit(true);
              }}
            />

            <div className="w-px h-5 bg-[var(--border-hairline)] shrink-0" />

            <BrushSlider
              label="Opacity"
              value={Math.round(store.state.brush.opacity * 100)}
              min={5}
              max={100}
              unit="%"
              widthClass="w-20"
              onChange={(val) => {
                store.state.brush.opacity = val / 100;
                store.emit(true);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

const CtxBtn: React.FC<{
  title: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ title, active, onClick, children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={`w-7 h-7 rounded-[0.4167em] flex items-center justify-center transition-colors duration-100 ${
      active
        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    }`}
  >
    {children}
  </button>
);

function cursorForTool(tool: ToolType): string {
  switch (tool) {
    case 'hand':
      return 'grab';
    case 'zoom':
      return 'zoom-in';
    case 'text':
      return 'text';
    case 'lasso':
    case 'eyedropper':
    case 'pen':
    case 'pencil':
    case 'measure':
    case 'frame':
    case 'rect':
    case 'ellipse':
    case 'line':
    case 'arrow':
    case 'polygon':
    case 'star':
      return 'crosshair';
    case 'brush':
    case 'eraser':
      return 'none';
    default:
      return 'default';
  }
}

function cursorForHandle(type: HandleHit['type']): string {
  switch (type) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    case 'rotate-nw':
    case 'rotate-ne':
    case 'rotate-se':
    case 'rotate-sw':
      return 'grab';
    default:
      return 'pointer';
  }
}

function isTypingInInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function snapAngle45(origin: Point2D, pt: Point2D): Point2D {
  const dx = pt.x - origin.x;
  const dy = pt.y - origin.y;
  const len = Math.hypot(dx, dy);
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: origin.x + Math.cos(angle) * len,
    y: origin.y + Math.sin(angle) * len,
  };
}

function buildArrowGeometry(
  start: Point2D,
  end: Point2D
): { x: number; y: number; width: number; height: number; points: PathPoint[] } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(22, Math.max(8, len * 0.24));
  const spread = Math.PI / 6;
  const w1 = {
    x: end.x - Math.cos(angle - spread) * headLen,
    y: end.y - Math.sin(angle - spread) * headLen,
  };
  const w2 = {
    x: end.x - Math.cos(angle + spread) * headLen,
    y: end.y - Math.sin(angle + spread) * headLen,
  };
  const raw = [start, end, w1, end, w2];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(1, Math.round(maxX - minX)),
    height: Math.max(1, Math.round(maxY - minY)),
    points: raw.map((p) => ({
      x: Number((p.x - minX).toFixed(1)),
      y: Number((p.y - minY).toFixed(1)),
      cornerType: 'sharp',
    })),
  };
}

function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function perpDistToSeg(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdpSimplify(pts: Point2D[], eps: number): Point2D[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDistToSeg(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, idx + 1), eps);
    const right = rdpSimplify(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function smoothPathPoints(pts: Point2D[]): PathPoint[] {
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) {
      return { x: p.x, y: p.y, cornerType: 'sharp' };
    }
    const prev = pts[i - 1];
    const next = pts[i + 1];
    const tx = (next.x - prev.x) * 0.2;
    const ty = (next.y - prev.y) * 0.2;
    return {
      x: p.x,
      y: p.y,
      inX: Number((-tx).toFixed(2)),
      inY: Number((-ty).toFixed(2)),
      outX: Number(tx.toFixed(2)),
      outY: Number(ty.toFixed(2)),
      cornerType: 'mirror',
    };
  });
}

const BrushSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  widthClass?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, unit, widthClass = 'w-20', onChange }) => {
  const span = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  return (
    <div className="flex items-center gap-2">
      <span className="text-[0.9167rem] font-medium text-[var(--text-secondary)] shrink-0">
        {label}
      </span>
      <div className={`relative h-5 ${widthClass} flex items-center group`}>
        <div className="relative w-full h-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-hidden">
          <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-[var(--accent)]" />
        </div>
        <div
          aria-hidden="true"
          style={{ left: `${pct}%` }}
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[var(--accent)] shadow-xs pointer-events-none transition-transform duration-100 group-hover:scale-110"
        />
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
        />
      </div>
      <span className="font-mono-num text-[0.9167rem] font-medium text-[var(--text-primary)] w-9 text-right shrink-0">
        {value}
        {unit}
      </span>
    </div>
  );
};
