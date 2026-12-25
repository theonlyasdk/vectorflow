import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  applyMatrix,
  computeMeasureGuides,
  getSelectionBounds,
  getWorldBounds,
  getWorldMatrix,
  hitTestFrameLabel,
  hitTestPage,
  rectsIntersect,
  screenToWorld,
  worldToScreen,
} from '../engine/math';
import { getShapeTextBox, renderMainCanvas, renderOverlayCanvas, resolveShapeTextColor } from '../engine/renderer';
import { DesignStore } from '../engine/store';
import { ENGINE_CONSTANTS, isTextCapableShape, Point2D, Rect2D, SceneNode, ToolType } from '../engine/types';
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
import { RadialBrushMenu } from './RadialBrushMenu';
import { KitItemThumbnail } from './KitPreview';
import { PathPoint } from '../engine/types';
import { BrushSlider, CanvasPointerCtx, cursorForTool, DragMode, handleCanvasDrop, isTypingInInput } from './canvas/canvasHelpers';
import { CanvasRulers } from './canvas/CanvasRulers';
import { CanvasMinimap } from './canvas/CanvasMinimap';
import { CommentsOverlay } from './canvas/CommentsOverlay';
import { runPointerDown } from './canvas/pointerDownHandler';
import { runPointerMove, runPointerUp } from './canvas/pointerMoveUpHandlers';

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
  zoomStepPercent?: number;
  showRulers?: boolean;
  showMinimap?: boolean;
  showComments?: boolean;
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

export const CanvasStage: React.FC<CanvasStageProps> = ({
  store,
  version,
  isDark,
  accentColor,
  snapToGuides = true,
  snapThresholdPx = ENGINE_CONSTANTS.SNAP_THRESHOLD_PX,
  smoothScroll = true,
  smoothZoom = true,
  zoomStepPercent = 50,
  showRulers = true,
  showMinimap = true,
  showComments = true,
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
  const [renamingFrameId, setRenamingFrameId] = useState<string | null>(null);
  const [frameNameDraft, setFrameNameDraft] = useState('');
  const frameLabelInputRef = useRef<HTMLInputElement>(null);
  const frameLabelDownRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const [radialBrushMenu, setRadialBrushMenu] = useState<{ x: number; y: number } | null>(null);
  const [dragGhostScreen, setDragGhostScreen] = useState<Point2D | null>(null);
  const [pendingComment, setPendingComment] = useState<{ x: number; y: number; nodeId: string | null } | null>(null);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const activeGuideIdRef = useRef<string | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const shapeTextHadInitialRef = useRef<boolean>(false);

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
        activeGuideId: activeGuideIdRef.current,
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

    const commitFrameRename = () => {
    if (!renamingFrameId) return;
    const trimmed = frameNameDraft.trim();
    if (trimmed) {
      store.updateNodes([renamingFrameId], (n) => {
        n.name = trimmed;
      });
    }
    setRenamingFrameId(null);
  };

  let frameRenameStyle: React.CSSProperties | null = null;
  if (renamingFrameId && page.nodes[renamingFrameId]) {
    const fn = page.nodes[renamingFrameId];
    const wm = getWorldMatrix(page, fn.id);
    const topLeft = applyMatrix(wm, { x: 0, y: 0 });
    const sp = worldToScreen(topLeft.x, topLeft.y, page.camera);
    frameRenameStyle = {
      left: Math.round(sp.x),
      top: Math.round(sp.y - 20),
    };
  }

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
    const commitFrameRename = () => {
    if (!renamingFrameId) return;
    const trimmed = frameNameDraft.trim();
    if (trimmed) {
      store.updateNodes([renamingFrameId], (n) => {
        n.name = trimmed;
      });
    }
    setRenamingFrameId(null);
  };

  let frameRenameStyle: React.CSSProperties | null = null;
  if (renamingFrameId && page.nodes[renamingFrameId]) {
    const fn = page.nodes[renamingFrameId];
    const wm = getWorldMatrix(page, fn.id);
    const topLeft = applyMatrix(wm, { x: 0, y: 0 });
    const sp = worldToScreen(topLeft.x, topLeft.y, page.camera);
    frameRenameStyle = {
      left: Math.round(sp.x),
      top: Math.round(sp.y - 20),
    };
  }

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
        const factor = Math.exp(-e.deltaY * 0.008 * (zoomStepPercent / 50));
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
    const commitFrameRename = () => {
    if (!renamingFrameId) return;
    const trimmed = frameNameDraft.trim();
    if (trimmed) {
      store.updateNodes([renamingFrameId], (n) => {
        n.name = trimmed;
      });
    }
    setRenamingFrameId(null);
  };

  let frameRenameStyle: React.CSSProperties | null = null;
  if (renamingFrameId && page.nodes[renamingFrameId]) {
    const fn = page.nodes[renamingFrameId];
    const wm = getWorldMatrix(page, fn.id);
    const topLeft = applyMatrix(wm, { x: 0, y: 0 });
    const sp = worldToScreen(topLeft.x, topLeft.y, page.camera);
    frameRenameStyle = {
      left: Math.round(sp.x),
      top: Math.round(sp.y - 20),
    };
  }

  return () => {
      el.removeEventListener('wheel', onWheel);
      if (wheelRafRef.current !== null) {
        window.cancelAnimationFrame(wheelRafRef.current);
        wheelRafRef.current = null;
      }
    };
  }, [store, smoothScroll, smoothZoom, zoomStepPercent]);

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

  const pointerCtx: CanvasPointerCtx = {
    store,
    snapToGuides,
    snapThresholdPx,
    zoomStepPercent,
    mainRef,
    dragRef,
    pointerScreenRef,
    rulerLineRef,
    spaceHeldRef,
    altHeldRef,
    activePointersRef,
    pinchStartRef,
    getLocalScreenPt,
    setCursorStyle,
    commitTextEdit: () => commitTextEdit(),
    updateAltMeasure,
    onSampledColor,
    activeGuideIdRef,
    onRequestAddComment: (wx, wy, nodeId) => {
      setActiveCommentId(null);
      setPendingComment({ x: wx, y: wy, nodeId });
    },
  };
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 0 && store.state.activeTool === 'select' && !store.state.editingTextId) {
      const screenPt = getLocalScreenPt(e.clientX, e.clientY);
      const page = store.getActivePage();
      const worldPt = screenToWorld(screenPt.x, screenPt.y, page.camera);
      const labelHitId = hitTestFrameLabel(page, worldPt, page.camera.zoom);
      frameLabelDownRef.current = labelHitId
        ? { id: labelHitId, x: e.clientX, y: e.clientY }
        : null;
    } else {
      frameLabelDownRef.current = null;
    }
    runPointerDown(pointerCtx, e);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => runPointerMove(pointerCtx, e);
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const down = frameLabelDownRef.current;
    frameLabelDownRef.current = null;
    runPointerUp(pointerCtx, e);
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) {
      const node = store.getActivePage().nodes[down.id];
      if (node) {
        setRenamingFrameId(down.id);
        setFrameNameDraft(node.name);
        window.requestAnimationFrame(() => {
          frameLabelInputRef.current?.focus();
          frameLabelInputRef.current?.select();
        });
      }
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
      shapeTextHadInitialRef.current = true;
      store.beginBatch();
      store.state.editingTextId = hitId;
      store.emit(true);
    } else if (isTextCapableShape(node.type)) {
      shapeTextHadInitialRef.current = Boolean(node.text && node.text.length > 0);
      store.beginBatch();
      if (!node.fontFamily) node.fontFamily = 'IBM Plex Sans';
      if (!node.fontSize) node.fontSize = 14;
      if (!node.fontWeight) node.fontWeight = 500;
      if (!node.lineHeight) node.lineHeight = 1.35;
      if (!node.textAlign) node.textAlign = 'center';
      if (!node.textVerticalAlign) node.textVerticalAlign = 'middle';
      if (node.text === undefined) node.text = '';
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
    const node = store.getActivePage().nodes[tid];
    if (node && isTextCapableShape(node.type) && textDraft.trim() === '') {
      if (!shapeTextHadInitialRef.current) {
        store.cancelBatch();
        return;
      }
      store.updateNodes([tid], (n) => {
        n.text = undefined;
      });
      store.commitBatch();
      return;
    }
    store.updateNodes([tid], (n) => {
      n.text = textDraft;
    });
    store.commitBatch();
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
    handleCanvasDrop(e, getLocalScreenPt(e.clientX, e.clientY), store, activeColorMap, onDragKitItemEnd, onImportError);
  };
  // Compute Floating Contextual Action Bar position above current selection (integer-snapped)
  const page = store.getActivePage();
  const selIds = store.state.selectedIds;
  const selBounds = selIds.length > 0 ? getSelectionBounds(page, selIds) : null;
  const singleNode: SceneNode | null = selIds.length === 1 ? page.nodes[selIds[0]] || null : null;

  const ctxBarRef = useRef<HTMLDivElement>(null);
  const [ctxBarW, setCtxBarW] = useState(208);

  let floatBarPos: { centerX: number; top: number } | null = null;
  const isShowingBarDragState =
    dragRef.current.kind === 'none' ||
    (dragRef.current.kind === 'move' && !dragRef.current.moved);
  if (selBounds && !store.state.editingTextId && isShowingBarDragState) {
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

  // Compute In-Place Textarea overlay box (respects both horizontal & vertical alignment, and shape padding)
  let textWrapperStyle: React.CSSProperties | null = null;
  let textInputStyle: React.CSSProperties | null = null;
  if (editingTextId && page.nodes[editingTextId]) {
    const tn = page.nodes[editingTextId];
    const isShape = tn.type !== 'text';
    const box = getShapeTextBox(tn);
    const m = getWorldMatrix(page, tn.id);
    const topLeftWorld = applyMatrix(m, { x: box.x, y: box.y });
    const origin = worldToScreen(topLeftWorld.x, topLeftWorld.y, page.camera);
    const zoom = page.camera.zoom;
    const fill = tn.fills.find((f) => f.visible);
    const vAlign = tn.textVerticalAlign || (isShape ? 'middle' : 'top');
    const hAlign = tn.textAlign || (isShape ? 'center' : 'left');
    textWrapperStyle = {
      position: 'absolute',
      left: origin.x,
      top: origin.y,
      width: Math.max(24, box.width * zoom),
      height: Math.max(20, box.height * zoom),
      display: 'flex',
      flexDirection: 'column',
      justifyContent: vAlign === 'middle' ? 'center' : vAlign === 'bottom' ? 'flex-end' : 'flex-start',
      transform: tn.rotation ? `rotate(${tn.rotation}deg)` : undefined,
      transformOrigin: 'top left',
    };
    textInputStyle = {
      width: '100%',
      fontSize: (tn.fontSize || (isShape ? 14 : 16)) * zoom,
      fontWeight: tn.fontWeight || (isShape ? 500 : 400),
      fontFamily: `"${tn.fontFamily || 'IBM Plex Sans'}", system-ui, sans-serif`,
      lineHeight: tn.lineHeight || 1.35,
      letterSpacing: tn.letterSpacing ? `${tn.letterSpacing * zoom}px` : undefined,
      textAlign: hAlign,
      textTransform: tn.textCase && tn.textCase !== 'none' ? tn.textCase : undefined,
      color: isShape ? resolveShapeTextColor(tn) : fill?.color || '#141518',
    };
  }

  const isBrushActive = store.state.activeTool === 'brush' || store.state.activeTool === 'eraser';

  const commitFrameRename = () => {
    if (!renamingFrameId) return;
    const trimmed = frameNameDraft.trim();
    if (trimmed) {
      store.updateNodes([renamingFrameId], (n) => {
        n.name = trimmed;
      });
    }
    setRenamingFrameId(null);
  };

  let frameRenameStyle: React.CSSProperties | null = null;
  if (renamingFrameId && page.nodes[renamingFrameId]) {
    const fn = page.nodes[renamingFrameId];
    const wm = getWorldMatrix(page, fn.id);
    const topLeft = applyMatrix(wm, { x: 0, y: 0 });
    const sp = worldToScreen(topLeft.x, topLeft.y, page.camera);
    frameRenameStyle = {
      left: Math.round(sp.x),
      top: Math.round(sp.y - 20),
    };
  }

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
        if (store.state.activeTool === 'brush' || store.state.activeTool === 'eraser') {
          setRadialBrushMenu({ x: e.clientX, y: e.clientY });
          return;
        }
        const sp = getLocalScreenPt(e.clientX, e.clientY);
        const wp = screenToWorld(sp.x, sp.y, store.getActivePage().camera);
        onContextMenu(e, wp);
      }}
    >
      <canvas ref={mainRef} className="absolute inset-0 w-full h-full block" />
      <canvas ref={overlayRef} className="absolute inset-0 w-full h-full block pointer-events-none" />

      {showRulers && (
        <CanvasRulers
          store={store}
          width={viewportRef.current.width || 800}
          height={viewportRef.current.height || 600}
          camera={page.camera}
          isDark={isDark}
          hasGuides={Boolean(page.guides && page.guides.length > 0)}
          onClearAllGuides={() => store.clearPageGuides()}
          onStartCreateGuide={(orientation, clientX, clientY) => {
            const sp0 = getLocalScreenPt(clientX, clientY);
            const wp0 = screenToWorld(sp0.x, sp0.y, store.getActivePage().camera);
            const initPos = orientation === 'v' ? wp0.x : wp0.y;
            const guideId = store.addPageGuide(orientation, initPos);
            activeGuideIdRef.current = guideId;
            const onMove = (ev: PointerEvent) => {
              const sp = getLocalScreenPt(ev.clientX, ev.clientY);
              const wp = screenToWorld(sp.x, sp.y, store.getActivePage().camera);
              store.updatePageGuide(guideId, orientation === 'v' ? wp.x : wp.y, false);
            };
            const onUp = (ev: PointerEvent) => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              const sp = getLocalScreenPt(ev.clientX, ev.clientY);
              activeGuideIdRef.current = null;
              if ((orientation === 'v' && sp.x < 18) || (orientation === 'h' && sp.y < 18)) {
                store.removePageGuide(guideId);
              } else {
                const wp = screenToWorld(sp.x, sp.y, store.getActivePage().camera);
                store.updatePageGuide(guideId, orientation === 'v' ? wp.x : wp.y, true);
              }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
        />
      )}

      {(showComments || pendingComment !== null) && (
        <CommentsOverlay
          store={store}
          page={page}
          pendingPin={pendingComment}
          onCancelPending={() => setPendingComment(null)}
          activeCommentId={activeCommentId}
          onSelectComment={setActiveCommentId}
        />
      )}

      {showMinimap && (
        <CanvasMinimap
          store={store}
          viewportWidth={viewportRef.current.width || 800}
          viewportHeight={viewportRef.current.height || 600}
          accentColor={accentColor || (isDark ? '#2979FF' : '#0B63F6')}
          showRulers={showRulers}
          onPanToWorld={(wx, wy) => {
            const cam = store.getActivePage().camera;
            const vw = viewportRef.current.width || 800;
            const vh = viewportRef.current.height || 600;
            store.setCamera({ x: vw / 2 - wx * cam.zoom, y: vh / 2 - wy * cam.zoom }, false);
          }}
        />
      )}

      {/* Live on-canvas Virtual Agent Cursor (Computer-Use style) */}
      {agentCursor?.visible && (() => {
        const sp = worldToScreen(agentCursor.x, agentCursor.y, page.camera);
        const commitFrameRename = () => {
    if (!renamingFrameId) return;
    const trimmed = frameNameDraft.trim();
    if (trimmed) {
      store.updateNodes([renamingFrameId], (n) => {
        n.name = trimmed;
      });
    }
    setRenamingFrameId(null);
  };

  let frameRenameStyle: React.CSSProperties | null = null;
  if (renamingFrameId && page.nodes[renamingFrameId]) {
    const fn = page.nodes[renamingFrameId];
    const wm = getWorldMatrix(page, fn.id);
    const topLeft = applyMatrix(wm, { x: 0, y: 0 });
    const sp = worldToScreen(topLeft.x, topLeft.y, page.camera);
    frameRenameStyle = {
      left: Math.round(sp.x),
      top: Math.round(sp.y - 20),
    };
  }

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

      {/* In-Place Frame Name Editor */}
      {renamingFrameId && frameRenameStyle && (
        <input
          ref={frameLabelInputRef}
          value={frameNameDraft}
          onChange={(e) => setFrameNameDraft(e.target.value)}
          onBlur={commitFrameRename}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitFrameRename();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setRenamingFrameId(null);
            }
            e.stopPropagation();
          }}
          style={frameRenameStyle}
          className="absolute z-30 h-[18px] min-w-[72px] max-w-[220px] px-1 rounded-[0.25em] bg-[var(--bg-panel)] border border-[var(--accent)] text-[11px] font-medium text-[var(--text-primary)] outline-none shadow-xs"
        />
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
            className={`pointer-events-auto flex items-center gap-3.5 h-11 ${
              store.state.activeTool === 'brush' ? 'pl-2.5 pr-4' : 'px-4'
            } rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)]`}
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
      {radialBrushMenu && (
        <RadialBrushMenu
          x={radialBrushMenu.x}
          y={radialBrushMenu.y}
          store={store}
          onClose={() => setRadialBrushMenu(null)}
        />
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

