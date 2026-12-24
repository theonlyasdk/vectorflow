import React from 'react';
import {
  applyMatrix,
  computeSmartGuides,
  getLocalMatrix,
  getParentWorldMatrix,
  getSelectionBounds,
  getWorldBounds,
  getWorldMatrix,
  hitTestHandles,
  hitTestPage,
  invertMatrix,
  pointInPolygon,
  RAD_TO_DEG,
  rectsIntersect,
  screenToWorld,
  worldToScreen,
} from '../../engine/math';
import { paintRasterStroke, sampleCanvasHex, serializeRasterCanvas } from '../../engine/renderer';
import { applyAxisConstraint } from '../../engine/store';
import { DEFAULT_CONSTRAINTS, ENGINE_CONSTANTS, LayoutConstraints, NodeType, PathPoint, Point2D } from '../../engine/types';
import {
  buildArrowGeometry,
  CanvasPointerCtx,
  cursorForHandle,
  cursorForTool,
  rdpSimplify,
  smoothPathPoints,
  snapAngle45,
} from './canvasHelpers';

export function runPointerDown(ctx: CanvasPointerCtx, e: React.PointerEvent<HTMLDivElement>): void {
    if (e.button === 2) return; // Right click handled by context menu
    const screenPt = ctx.getLocalScreenPt(e.clientX, e.clientY);
    ctx.pointerScreenRef.current = screenPt;
    ctx.activePointersRef.current.set(e.pointerId, screenPt);

    // Two-finger touch pinch zoom & pan
    if (ctx.activePointersRef.current.size === 2) {
      const pts = Array.from(ctx.activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const cam = ctx.store.getActivePage().camera;
      ctx.pinchStartRef.current = { dist, zoom: cam.zoom, mid, camX: cam.x, camY: cam.y };
      ctx.dragRef.current = { kind: 'none' };
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    const page = ctx.store.getActivePage();
    const cam = page.camera;
    const worldPt = screenToWorld(screenPt.x, screenPt.y, cam);
    const tool = ctx.store.state.activeTool;

    // Commit active text editing if clicking outside
    if (ctx.store.state.editingTextId) {
      ctx.commitTextEdit();
    }

    // Middle mouse, Space+drag, or Hand tool => Pan
    if (e.button === 1 || ctx.spaceHeldRef.current || tool === 'hand') {
      ctx.dragRef.current = {
        kind: 'pan',
        startX: screenPt.x,
        startY: screenPt.y,
        camX: cam.x,
        camY: cam.y,
      };
      ctx.setCursorStyle('grabbing');
      return;
    }

    // Zoom tool click / Alt+click
    if (tool === 'zoom') {
      const stepFactor = 1 + ctx.zoomStepPercent / 100;
      const factor = e.altKey ? 1 / stepFactor : stepFactor;
      const nextZoom = Math.max(
        ENGINE_CONSTANTS.MIN_ZOOM,
        Math.min(ENGINE_CONSTANTS.MAX_ZOOM, cam.zoom * factor)
      );
      ctx.store.setCamera(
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
    if (tool === 'eyedropper' && ctx.mainRef.current) {
      const hex = sampleCanvasHex(ctx.mainRef.current, screenPt.x, screenPt.y);
      if (hex) {
        if (ctx.store.state.selectedIds.length > 0) {
          ctx.store.updateNodes(ctx.store.state.selectedIds, (n) => {
            if (n.fills.length > 0) {
              n.fills[0] = { ...n.fills[0], type: 'solid', color: hex, visible: true };
            } else {
              n.fills = [{ type: 'solid', color: hex, opacity: 1, visible: true }];
            }
          });
        }
        ctx.store.state.brush.color = hex;
        ctx.onSampledColor?.(hex);
        ctx.store.setTool('select');
      }
      return;
    }

    // Brush & Eraser painting on auto-created raster layer
    if (tool === 'brush' || tool === 'eraser') {
      const rasterId = ctx.store.ensureRasterLayerForPaint(worldPt.x, worldPt.y);
      const rNode = ctx.store.getActivePage().nodes[rasterId];
      if (!rNode) return;
      ctx.store.beginBatch();
      const inv = invertMatrix(getWorldMatrix(ctx.store.getActivePage(), rasterId));
      const localPt = applyMatrix(inv, worldPt);
      paintRasterStroke(rNode, localPt, localPt, ctx.store.state.brush, tool === 'eraser');
      ctx.dragRef.current = {
        kind: 'paint',
        rasterId,
        lastLocal: localPt,
        isEraser: tool === 'eraser',
      };
      ctx.store.emit(false);
      return;
    }

    // Lasso Select tool
    if (tool === 'lasso') {
      if (!e.shiftKey) ctx.store.setSelection([]);
      ctx.dragRef.current = { kind: 'lasso', points: [worldPt] };
      ctx.store.emit(false);
      return;
    }

    // Measure Ruler tool
    if (tool === 'measure') {
      ctx.rulerLineRef.current = { start: worldPt, end: worldPt };
      ctx.dragRef.current = { kind: 'measure', start: worldPt, end: worldPt };
      ctx.store.emit(false);
      return;
    }

    // Comment Pin tool
    if (tool === 'comment') {
      const hitNodeId = hitTestPage(page, worldPt, cam.zoom, { deep: false });
      ctx.onRequestAddComment?.(worldPt.x, worldPt.y, hitNodeId);
      return;
    }

    // Freehand Vector Pencil tool
    if (tool === 'pencil') {
      ctx.dragRef.current = { kind: 'pencil', points: [worldPt] };
      ctx.store.emit(false);
      return;
    }

    // Pen tool
    if (tool === 'pen') {
      const draft = ctx.store.state.penDraft;
      if (!draft) {
        ctx.store.state.penDraft = {
          nodeId: null,
          points: [{ x: Math.round(worldPt.x), y: Math.round(worldPt.y), cornerType: 'sharp' }],
        };
      } else {
        // Check if clicking near first point to close path
        const first = draft.points[0];
        const firstScreen = worldToScreen(first.x, first.y, cam);
        if (draft.points.length >= 3 && Math.hypot(screenPt.x - firstScreen.x, screenPt.y - firstScreen.y) <= 10) {
          ctx.store.finishPenPath(true);
          ctx.store.setTool('select');
          return;
        }
        draft.points.push({ x: Math.round(worldPt.x), y: Math.round(worldPt.y), cornerType: 'sharp' });
      }
      ctx.store.emit(false);
      return;
    }

    // Text tool
    if (tool === 'text') {
      const id = ctx.store.createNode(
        'text',
        Math.round(worldPt.x),
        Math.round(worldPt.y),
        ENGINE_CONSTANTS.DEFAULT_TEXT_WIDTH,
        ENGINE_CONSTANTS.DEFAULT_TEXT_HEIGHT,
        { text: 'Heading', fontSize: 20, fontWeight: 500 }
      );
      ctx.store.setSelection([id]);
      ctx.store.state.editingTextId = id;
      ctx.store.setTool('select');
      return;
    }

    // Arrow tool (creates normalized path with arrowhead)
    if (tool === 'arrow') {
      ctx.store.beginBatch();
      const id = ctx.store.createNode('path', Math.round(worldPt.x), Math.round(worldPt.y), 1, 1, {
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
      ctx.store.setSelection([id]);
      ctx.dragRef.current = {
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
      ctx.store.beginBatch();
      const id = ctx.store.createNode(nodeType, Math.round(worldPt.x), Math.round(worldPt.y), 1, 1);
      ctx.store.setSelection([id]);
      ctx.dragRef.current = {
        kind: 'create',
        tool,
        startWorld: worldPt,
        nodeId: id,
      };
      return;
    }

    // Path point editing mode
    if (ctx.store.state.editingPathId) {
      const pNode = page.nodes[ctx.store.state.editingPathId];
      if (pNode && pNode.type === 'path' && pNode.points) {
        const m = getWorldMatrix(page, pNode.id);
        for (let i = 0; i < pNode.points.length; i++) {
          const pt = pNode.points[i];
          const sp = worldToScreen(applyMatrix(m, pt).x, applyMatrix(m, pt).y, cam);
          if (Math.hypot(screenPt.x - sp.x, screenPt.y - sp.y) <= 9) {
            ctx.store.state.selectedPathPointIdx = i;
            ctx.store.beginBatch();
            ctx.dragRef.current = { kind: 'pathPoint', nodeId: pNode.id, pointIdx: i };
            ctx.store.emit(true);
            return;
          }
        }
      }
      ctx.store.state.editingPathId = null;
      ctx.store.state.selectedPathPointIdx = null;
    }

    // Prototype mode: check + noodle handle on selected or hovered node
    if (ctx.store.state.inspectorTab === 'prototype') {
      const noodleSourceId =
        ctx.store.state.selectedIds.length === 1
          ? ctx.store.state.selectedIds[0]
          : ctx.store.state.hoveredId;
      const selNode = noodleSourceId ? page.nodes[noodleSourceId] : null;
      if (selNode && selNode.visible) {
        const wb = getWorldBounds(page, selNode.id);
        const sEdge = worldToScreen(wb.x + wb.width, wb.y + wb.height / 2, cam);
        if (Math.hypot(screenPt.x - (sEdge.x + 10), screenPt.y - sEdge.y) <= 12) {
          ctx.store.setSelection([selNode.id]);
          ctx.store.state.prototypeDraft = { sourceId: selNode.id, currentWorld: worldPt };
          ctx.dragRef.current = { kind: 'protoNoodle', sourceId: selNode.id };
          ctx.store.emit(false);
          return;
        }
      }
    }

    // Persistent Manual Guide Line drag
    if (tool === 'select' && page.guides && page.guides.length > 0) {
      const hitGuide = page.guides.find((g) => {
        if (g.orientation === 'v') {
          const sx = worldToScreen(g.position, 0, cam).x;
          return Math.abs(screenPt.x - sx) <= 5;
        }
        const sy = worldToScreen(0, g.position, cam).y;
        return Math.abs(screenPt.y - sy) <= 5;
      });
      if (hitGuide) {
        ctx.store.beginBatch();
        if (ctx.activeGuideIdRef) ctx.activeGuideIdRef.current = hitGuide.id;
        ctx.dragRef.current = {
          kind: 'guideDrag',
          guideId: hitGuide.id,
          orientation: hitGuide.orientation,
        };
        ctx.setCursorStyle(hitGuide.orientation === 'v' ? 'ew-resize' : 'ns-resize');
        ctx.store.emit(false);
        return;
      }
    }

    // Select tool: check handles first
    const handleHit = hitTestHandles(page, ctx.store.state.selectedIds, screenPt, cam);
    if (handleHit) {
      ctx.store.beginBatch();
      if (handleHit.type.startsWith('rotate-') && handleHit.nodeId) {
        const node = page.nodes[handleHit.nodeId];
        const m = getWorldMatrix(page, node.id);
        const center = applyMatrix(m, { x: node.width / 2, y: node.height / 2 });
        const startAngle = Math.atan2(worldPt.y - center.y, worldPt.x - center.x) * RAD_TO_DEG;
        ctx.dragRef.current = {
          kind: 'rotate',
          nodeId: node.id,
          centerWorld: center,
          startAngle,
          initRotation: node.rotation || 0,
        };
        return;
      }

      const bounds = getSelectionBounds(page, ctx.store.state.selectedIds)!;
      const initNodes = new Map<
        string,
        {
          x: number;
          y: number;
          width: number;
          height: number;
          cornerRadius: number;
          cornerRadii?: [number, number, number, number];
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
        {
          parentId: string;
          parentIsConstraintContainer: boolean;
          parentInitWidth: number;
          parentInitHeight: number;
          constraints?: LayoutConstraints;
          x: number;
          y: number;
          width: number;
          height: number;
          fontSize?: number;
          points?: PathPoint[];
        }
      >();
      const collectDescendants = (parentId: string) => {
        const cur = page.nodes[parentId];
        if (!cur) return;
        const parentIsConstraintContainer =
          cur.type === 'frame' || cur.type === 'component' || cur.type === 'instance';
        for (const cid of cur.children) {
          const child = page.nodes[cid];
          if (!child) continue;
          initDescendants.set(cid, {
            parentId,
            parentIsConstraintContainer,
            parentInitWidth: cur.width,
            parentInitHeight: cur.height,
            constraints: child.constraints ? { ...child.constraints } : { ...DEFAULT_CONSTRAINTS },
            x: child.x,
            y: child.y,
            width: child.width,
            height: child.height,
            fontSize: child.fontSize,
            points: child.points ? child.points.map((pt) => ({ ...pt })) : undefined,
          });
          if (!child.autoLayout || child.autoLayout.mode === 'none') {
            collectDescendants(cid);
          }
        }
      };

      for (const id of ctx.store.state.selectedIds) {
        const n = page.nodes[id];
        if (!n) continue;
        initNodes.set(id, {
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          cornerRadius: n.cornerRadius,
          cornerRadii: n.cornerRadii ? [...n.cornerRadii] : undefined,
          sides: n.sides,
          innerRadius: n.innerRadius,
          gap: n.autoLayout?.gap,
          padX: n.autoLayout?.paddingLeft,
          padY: n.autoLayout?.paddingTop,
          points: n.points ? n.points.map((pt) => ({ ...pt })) : undefined,
        });
        const usesAutoLayout = Boolean(n.autoLayout && n.autoLayout.mode !== 'none');
        if (!usesAutoLayout && n.children.length > 0) {
          collectDescendants(id);
        }
      }
      ctx.dragRef.current = {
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
      let nextSel = ctx.store.state.selectedIds;
      if (e.shiftKey) {
        if (nextSel.includes(hitId)) {
          nextSel = nextSel.filter((id) => id !== hitId);
        } else {
          nextSel = [...nextSel, hitId];
        }
        ctx.store.setSelection(nextSel);
      } else if (!nextSel.includes(hitId)) {
        nextSel = [hitId];
        ctx.store.setSelection(nextSel);
      }

      // Prepare move drag
      const topIds = ctx.store.filterTopMostSelection(ctx.store.state.selectedIds);
      const origins = new Map<string, { x: number; y: number }>();
      for (const id of topIds) {
        const n = ctx.store.getActivePage().nodes[id];
        if (n && !n.locked) {
          origins.set(id, { x: n.x, y: n.y });
        }
      }
      if (origins.size > 0) {
        ctx.store.beginBatch();
        ctx.dragRef.current = {
          kind: 'move',
          startWorld: worldPt,
          origins,
          duplicated: false,
        };
      }
    } else {
      if (!e.shiftKey) {
        ctx.store.setSelection([]);
      }
      ctx.dragRef.current = { kind: 'marquee', startWorld: worldPt };
      ctx.store.state.marquee = { x: worldPt.x, y: worldPt.y, width: 0, height: 0 };
      ctx.store.emit(false);
    }
}
