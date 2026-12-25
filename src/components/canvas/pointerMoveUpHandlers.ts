import React from 'react';
import {
  applyMatrix,
  computeResizeSmartGuides,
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

export function runPointerMove(ctx: CanvasPointerCtx, e: React.PointerEvent<HTMLDivElement>): void {
    const screenPt = ctx.getLocalScreenPt(e.clientX, e.clientY);
    ctx.pointerScreenRef.current = screenPt;

    // Two-finger pinch zoom
    if (ctx.activePointersRef.current.has(e.pointerId)) {
      ctx.activePointersRef.current.set(e.pointerId, screenPt);
    }
    if (ctx.activePointersRef.current.size === 2 && ctx.pinchStartRef.current) {
      const pts = Array.from(ctx.activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const ps = ctx.pinchStartRef.current;
      const ratio = dist / Math.max(1, ps.dist);
      const nextZoom = Math.max(
        ENGINE_CONSTANTS.MIN_ZOOM,
        Math.min(ENGINE_CONSTANTS.MAX_ZOOM, ps.zoom * ratio)
      );
      const wx = (ps.mid.x - ps.camX) / ps.zoom;
      const wy = (ps.mid.y - ps.camY) / ps.zoom;
      ctx.store.setCamera(
        {
          zoom: nextZoom,
          x: mid.x - wx * nextZoom,
          y: mid.y - wy * nextZoom,
        },
        true
      );
      return;
    }

    const page = ctx.store.getActivePage();
    const cam = page.camera;
    const worldPt = screenToWorld(screenPt.x, screenPt.y, cam);
    const drag = ctx.dragRef.current;

    if (drag.kind === 'none') {
      ctx.altHeldRef.current = e.altKey;
      // Hover detection & dynamic handle cursor
      if (ctx.store.state.activeTool === 'select' && !ctx.spaceHeldRef.current) {
        const hHit = hitTestHandles(page, ctx.store.state.selectedIds, screenPt, cam);
        if (hHit) {
          ctx.setCursorStyle(cursorForHandle(hHit.type));
        } else {
          ctx.setCursorStyle('default');
        }
        const hov = hitTestPage(page, worldPt, cam.zoom, { deep: e.altKey || e.metaKey || e.ctrlKey });
        if (!hHit && page.guides && page.guides.length > 0) {
          const hitGuide = page.guides.find((g) => {
            if (g.orientation === 'v') {
              return Math.abs(screenPt.x - worldToScreen(g.position, 0, cam).x) <= 5;
            }
            return Math.abs(screenPt.y - worldToScreen(0, g.position, cam).y) <= 5;
          });
          if (hitGuide) {
            ctx.setCursorStyle(hitGuide.orientation === 'v' ? 'ew-resize' : 'ns-resize');
          }
        }
        const hovChanged = hov !== ctx.store.state.hoveredId;
        if (hovChanged) {
          ctx.store.state.hoveredId = hov;
        }
        if (e.altKey) {
          ctx.updateAltMeasure();
        } else {
          if (ctx.store.state.guides.some((g) => g.kind === 'measure' || g.kind === 'measure-ext')) {
            ctx.store.state.guides = [];
            ctx.store.emit(false);
          } else if (hovChanged) {
            ctx.store.emit(false);
          }
        }
      } else if (
        ctx.store.state.activeTool === 'brush' ||
        ctx.store.state.activeTool === 'eraser' ||
        ctx.store.state.penDraft
      ) {
        ctx.store.emit(false);
      }
      return;
    }

    if (drag.kind === 'protoNoodle') {
      ctx.store.state.prototypeDraft = { sourceId: drag.sourceId, currentWorld: worldPt };
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'guideDrag') {
      const pos = drag.orientation === 'v' ? Math.round(worldPt.x) : Math.round(worldPt.y);
      ctx.store.updatePageGuide(drag.guideId, pos, false);
      return;
    }

    if (drag.kind === 'pan') {
      ctx.store.setCamera(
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
      paintRasterStroke(rNode, drag.lastLocal, localPt, ctx.store.state.brush, drag.isEraser);
      drag.lastLocal = localPt;
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'lasso') {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(worldPt.x - last.x, worldPt.y - last.y) >= 4 / cam.zoom) {
        drag.points.push(worldPt);
        ctx.store.emit(false);
      }
      return;
    }

    if (drag.kind === 'pencil') {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(worldPt.x - last.x, worldPt.y - last.y) >= 3 / cam.zoom) {
        drag.points.push(worldPt);
        ctx.store.emit(false);
      }
      return;
    }

    if (drag.kind === 'measure') {
      const endPt = e.shiftKey ? snapAngle45(drag.start, worldPt) : worldPt;
      drag.end = endPt;
      ctx.rulerLineRef.current = { start: drag.start, end: endPt };
      ctx.store.emit(false);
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
        ctx.store.emit(false);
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
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'marquee') {
      const x = Math.min(drag.startWorld.x, worldPt.x);
      const y = Math.min(drag.startWorld.y, worldPt.y);
      const width = Math.abs(worldPt.x - drag.startWorld.x);
      const height = Math.abs(worldPt.y - drag.startWorld.y);
      ctx.store.state.marquee = { x, y, width, height };
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'move') {
      // Alt+drag duplicate on first significant movement
      if (e.altKey && !drag.duplicated && Math.hypot(worldPt.x - drag.startWorld.x, worldPt.y - drag.startWorld.y) > 3 / cam.zoom) {
        drag.duplicated = true;
        const created = ctx.store.duplicateSelection(0, 0);
        const newOrigins = new Map<string, { x: number; y: number }>();
        for (const id of created) {
          const n = ctx.store.getActivePage().nodes[id];
          if (n) newOrigins.set(id, { x: n.x, y: n.y });
        }
        drag.origins = newOrigins;
      }

      let dx = worldPt.x - drag.startWorld.x;
      let dy = worldPt.y - drag.startWorld.y;
      const didStartMove = !drag.moved && Math.hypot(dx, dy) * cam.zoom > 3;
      if (didStartMove) {
        drag.moved = true;
      }
      if (!drag.moved) return;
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
      if (ctx.snapToGuides && !e.ctrlKey && !e.metaKey) {
        const ids = Array.from(drag.origins.keys());
        const movingBounds = getSelectionBounds(page, ids);
        if (movingBounds) {
          const snap = computeSmartGuides(page, new Set(ids), movingBounds, cam.zoom, ctx.snapThresholdPx);
          if (snap.dx !== 0 || snap.dy !== 0) {
            ids.forEach((id) => {
              const n = page.nodes[id];
              if (n) {
                n.x = Math.round(n.x + snap.dx);
                n.y = Math.round(n.y + snap.dy);
              }
            });
          }
          ctx.store.state.guides = snap.guides;
        }
      } else {
        ctx.store.state.guides = [];
      }

      ctx.store.emit(didStartMove);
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
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'resize') {
      const hType = drag.handle.type;
      const dx = worldPt.x - drag.startWorld.x;
      const dy = worldPt.y - drag.startWorld.y;

      // Special parametric handles (single node)
      const isCornerRadiusHandle =
        hType === 'radius' ||
        hType === 'radius-nw' ||
        hType === 'radius-ne' ||
        hType === 'radius-se' ||
        hType === 'radius-sw';
      if (drag.handle.nodeId && (isCornerRadiusHandle || hType === 'star-inner' || hType === 'polygon-sides' || hType === 'ellipse-arc-start' || hType === 'ellipse-arc-sweep' || hType === 'ellipse-donut' || hType === 'al-gap' || hType === 'al-pad-x' || hType === 'al-pad-y')) {
        const n = page.nodes[drag.handle.nodeId];
        const init = drag.initNodes.get(drag.handle.nodeId);
        if (!n || !init) return;
        if (isCornerRadiusHandle) {
          const maxR = Math.min(n.width, n.height) / 2;
          const cornerIdx: 0 | 1 | 2 | 3 =
            hType === 'radius-ne' ? 1 : hType === 'radius-se' ? 2 : hType === 'radius-sw' ? 3 : 0;
          const delta =
            hType === 'radius-ne'
              ? (-dx + dy) * 0.5
              : hType === 'radius-se'
                ? (-dx - dy) * 0.5
                : hType === 'radius-sw'
                  ? (dx - dy) * 0.5
                  : (dx + dy) * 0.5;
          const baseRadius = init.cornerRadii ? init.cornerRadii[cornerIdx] : init.cornerRadius;
          const nextR = Math.max(0, Math.min(maxR, Math.round(baseRadius + delta)));

          if (e.shiftKey || hType === 'radius') {
            n.cornerRadius = nextR;
            n.cornerRadii = undefined;
          } else {
            const radii: [number, number, number, number] = init.cornerRadii
              ? [...init.cornerRadii]
              : [init.cornerRadius, init.cornerRadius, init.cornerRadius, init.cornerRadius];
            radii[cornerIdx] = nextR;
            if (radii[0] === radii[1] && radii[1] === radii[2] && radii[2] === radii[3]) {
              n.cornerRadius = radii[0];
              n.cornerRadii = undefined;
            } else {
              n.cornerRadii = radii;
            }
          }
        } else if (hType === 'star-inner') {
          const ratio = (init.innerRadius ?? 0.42) + (dx - dy) / Math.max(40, n.width);
          n.innerRadius = Number(Math.max(0.1, Math.min(0.92, ratio)).toFixed(2));
        } else if (hType === 'polygon-sides') {
          const sides = Math.round((init.sides ?? 3) + dx / 18);
          n.sides = Math.max(3, Math.min(16, sides));
        } else if (hType === 'ellipse-arc-start' || hType === 'ellipse-arc-sweep' || hType === 'ellipse-donut') {
          const inv = invertMatrix(getWorldMatrix(page, n.id));
          const localPt = applyMatrix(inv, worldPt);
          const rx = Math.max(1, n.width / 2);
          const ry = Math.max(1, n.height / 2);
          const nx = (localPt.x - rx) / rx;
          const ny = (localPt.y - ry) / ry;
          let deg = Math.round((Math.atan2(ny, nx) * 180) / Math.PI);
          if (deg < 0) deg += 360;
          if (hType === 'ellipse-donut') {
            const dist = Math.hypot(nx, ny);
            n.donutRatio = Number(Math.max(0, Math.min(0.95, dist)).toFixed(2));
          } else if (hType === 'ellipse-arc-start') {
            const oldStart = n.arcStart ?? 0;
            const oldEnd = oldStart + (n.arcSweep ?? 360);
            const newSweep = ((oldEnd - deg) % 360 + 360) % 360;
            n.arcStart = deg;
            n.arcSweep = newSweep < 4 ? 4 : newSweep;
          } else {
            const startDeg = n.arcStart ?? 0;
            let sweep = ((deg - startDeg) % 360 + 360) % 360;
            if (sweep < 4) sweep = 360;
            n.arcSweep = sweep;
          }
        } else if (hType === 'al-gap' && n.autoLayout) {
          const delta = n.autoLayout.mode === 'horizontal' ? dx : dy;
          n.autoLayout.gap = Math.max(0, Math.round((init.gap ?? 12) + delta));
          ctx.store.reflowAutoLayout(page, n.id);
        } else if (hType === 'al-pad-x' && n.autoLayout) {
          const pad = Math.max(0, Math.round((init.padX ?? 16) + dx));
          n.autoLayout.paddingLeft = pad;
          n.autoLayout.paddingRight = pad;
          ctx.store.reflowAutoLayout(page, n.id);
        } else if (hType === 'al-pad-y' && n.autoLayout) {
          const pad = Math.max(0, Math.round((init.padY ?? 16) + dy));
          n.autoLayout.paddingTop = pad;
          n.autoLayout.paddingBottom = pad;
          ctx.store.reflowAutoLayout(page, n.id);
        }
        ctx.store.state.guides = [];
        ctx.store.emit(false);
        return;
      }

      // Standard 8-direction resize
      const ib = drag.initBounds;
      const centerX = ib.x + ib.width / 2;
      const centerY = ib.y + ib.height / 2;
      const fromCenter = e.altKey;
      let newX = ib.x;
      let newY = ib.y;
      let newW = ib.width;
      let newH = ib.height;

      const resizeW = hType.includes('w');
      const resizeE = hType.includes('e');
      const resizeN = hType.includes('n');
      const resizeS = hType.includes('s');

      if (fromCenter) {
        if (resizeE) newW = Math.max(2, ib.width + 2 * dx);
        else if (resizeW) newW = Math.max(2, ib.width - 2 * dx);
        if (resizeS) newH = Math.max(2, ib.height + 2 * dy);
        else if (resizeN) newH = Math.max(2, ib.height - 2 * dy);
        newX = centerX - newW / 2;
        newY = centerY - newH / 2;
      } else {
        if (resizeE) newW = Math.max(2, ib.width + dx);
        if (resizeS) newH = Math.max(2, ib.height + dy);
        if (resizeW) {
          const clampedDx = Math.min(dx, ib.width - 2);
          newX = ib.x + clampedDx;
          newW = ib.width - clampedDx;
        }
        if (resizeN) {
          const clampedDy = Math.min(dy, ib.height - 2);
          newY = ib.y + clampedDy;
          newH = ib.height - clampedDy;
        }
      }

      const anyAspectLocked = Array.from(drag.initNodes.keys()).some((id) => {
        const node = page.nodes[id];
        if (!node) return false;
        if (node.lockAspectRatio !== undefined) return node.lockAspectRatio;
        const isIconify =
          node.type === 'image' &&
          Boolean(node.imageSrc?.startsWith('data:image/svg+xml')) &&
          /^[a-z0-9-]+:[a-z0-9-]+$/i.test(node.name);
        return isIconify || node.name.startsWith('Icon · ');
      });
      const aspectLocked = !e.ctrlKey && (e.shiftKey || anyAspectLocked) && ib.width > 0 && ib.height > 0;
      const aspect = ib.width / Math.max(1, ib.height);
      const isHorizontalEdgeOnly = (resizeW || resizeE) && !resizeN && !resizeS;
      const isVerticalEdgeOnly = (resizeN || resizeS) && !resizeW && !resizeE;
      const applyAspectLock = (preferAxis: 'x' | 'y' | 'auto' = 'auto') => {
        if (!aspectLocked) return;
        const axis =
          preferAxis !== 'auto'
            ? preferAxis
            : isHorizontalEdgeOnly
              ? 'x'
              : isVerticalEdgeOnly
                ? 'y'
                : newW / newH <= aspect
                  ? 'x'
                  : 'y';
        if (axis === 'x') {
          newH = Math.max(2, newW / aspect);
        } else {
          newW = Math.max(2, newH * aspect);
        }
        if (fromCenter) {
          newX = centerX - newW / 2;
          newY = centerY - newH / 2;
        } else {
          if (resizeW) newX = ib.x + ib.width - newW;
          if (resizeN) newY = ib.y + ib.height - newH;
        }
      };
      applyAspectLock();

      // Smart guides & snapping during resize (same toggle & Ctrl/Cmd override as move)
      if (ctx.snapToGuides && !e.ctrlKey && !e.metaKey) {
        const resizingIds = new Set(drag.initNodes.keys());
        const snap = computeResizeSmartGuides(
          page,
          resizingIds,
          { x: newX, y: newY, width: newW, height: newH },
          {
            left: resizeW || (fromCenter && resizeE),
            right: resizeE || (fromCenter && resizeW),
            top: resizeN || (fromCenter && resizeS),
            bottom: resizeS || (fromCenter && resizeN),
          },
          cam.zoom,
          ctx.snapThresholdPx
        );
        if (fromCenter) {
          if (snap.dxLeft !== 0) newW = Math.max(2, newW - 2 * snap.dxLeft);
          else if (snap.dxRight !== 0) newW = Math.max(2, newW + 2 * snap.dxRight);
          if (snap.dyTop !== 0) newH = Math.max(2, newH - 2 * snap.dyTop);
          else if (snap.dyBottom !== 0) newH = Math.max(2, newH + 2 * snap.dyBottom);
          newX = centerX - newW / 2;
          newY = centerY - newH / 2;
        } else {
          if (snap.dxLeft !== 0) {
            const nextW = Math.max(2, newW - snap.dxLeft);
            newX = newX + newW - nextW;
            newW = nextW;
          }
          if (snap.dxRight !== 0) {
            newW = Math.max(2, newW + snap.dxRight);
          }
          if (snap.dyTop !== 0) {
            const nextH = Math.max(2, newH - snap.dyTop);
            newY = newY + newH - nextH;
            newH = nextH;
          }
          if (snap.dyBottom !== 0) {
            newH = Math.max(2, newH + snap.dyBottom);
          }
        }
        if (aspectLocked && (snap.dxLeft !== 0 || snap.dxRight !== 0 || snap.dyTop !== 0 || snap.dyBottom !== 0)) {
          const xDelta = Math.abs(snap.dxLeft || snap.dxRight);
          const yDelta = Math.abs(snap.dyTop || snap.dyBottom);
          const hasXSnap = snap.dxLeft !== 0 || snap.dxRight !== 0;
          const hasYSnap = snap.dyTop !== 0 || snap.dyBottom !== 0;
          const preferAxis: 'x' | 'y' =
            hasXSnap && (!hasYSnap || xDelta <= yDelta) ? 'x' : 'y';
          applyAspectLock(preferAxis);
          // Recompute guides against final aspect-locked bounds so only active matching guides show
          const finalSnap = computeResizeSmartGuides(
            page,
            resizingIds,
            { x: newX, y: newY, width: newW, height: newH },
            {
              left: resizeW || (fromCenter && resizeE),
              right: resizeE || (fromCenter && resizeW),
              top: resizeN || (fromCenter && resizeS),
              bottom: resizeS || (fromCenter && resizeN),
            },
            cam.zoom,
            0.5 * cam.zoom
          );
          ctx.store.state.guides = finalSnap.guides;
        } else {
          ctx.store.state.guides = snap.guides;
        }
      } else {
        ctx.store.state.guides = [];
      }

      if (drag.initNodes.size === 1) {
        const [onlyId] = Array.from(drag.initNodes.keys());
        const onlyNode = page.nodes[onlyId];
        if (onlyNode) {
          const prevW = newW;
          const prevH = newH;
          if (typeof onlyNode.minWidth === 'number') newW = Math.max(onlyNode.minWidth, newW);
          if (typeof onlyNode.maxWidth === 'number') newW = Math.min(onlyNode.maxWidth, newW);
          if (typeof onlyNode.minHeight === 'number') newH = Math.max(onlyNode.minHeight, newH);
          if (typeof onlyNode.maxHeight === 'number') newH = Math.min(onlyNode.maxHeight, newH);
          if (fromCenter) {
            newX = centerX - newW / 2;
            newY = centerY - newH / 2;
          } else {
            if (resizeW && newW !== prevW) newX = ib.x + ib.width - newW;
            if (resizeN && newH !== prevH) newY = ib.y + ib.height - newH;
          }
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
          ctx.store.reflowAutoLayout(page, n.id);
        }
      });

      // Recursively propagate Frame/Component/Instance Constraints or proportional Group scale top-down
      drag.initDescendants.forEach((descInit, descId) => {
        const desc = page.nodes[descId];
        const parentNow = page.nodes[descInit.parentId];
        if (!desc || !parentNow) return;

        const prevW = desc.width;
        const prevH = desc.height;
        const pInitW = Math.max(1, descInit.parentInitWidth);
        const pInitH = Math.max(1, descInit.parentInitHeight);

        if (descInit.parentIsConstraintContainer) {
          const c = descInit.constraints || DEFAULT_CONSTRAINTS;
          const hRes = applyAxisConstraint(c.horizontal, descInit.x, descInit.width, pInitW, parentNow.width);
          const vRes = applyAxisConstraint(c.vertical, descInit.y, descInit.height, pInitH, parentNow.height);
          let nextW = desc.type === 'line' && descInit.width === 0 ? 0 : Math.max(1, Math.round(hRes.size));
          let nextH = desc.type === 'line' && descInit.height === 0 ? 0 : Math.max(1, Math.round(vRes.size));
          let nextX = Math.round(hRes.pos);
          let nextY = Math.round(vRes.pos);
          if (desc.lockAspectRatio && descInit.width > 0 && descInit.height > 0 && (nextW !== descInit.width || nextH !== descInit.height)) {
            const aspect = descInit.width / descInit.height;
            const uniform = Math.min(nextW / descInit.width, nextH / descInit.height);
            const fixedW = Math.max(1, Math.round(descInit.width * uniform));
            const fixedH = Math.max(1, Math.round(fixedW / aspect));
            nextX += Math.round((nextW - fixedW) / 2);
            nextY += Math.round((nextH - fixedH) / 2);
            nextW = fixedW;
            nextH = fixedH;
          }
          desc.x = nextX;
          desc.width = nextW;
          desc.y = nextY;
          desc.height = nextH;
        } else {
          const sx = parentNow.width / pInitW;
          const sy = parentNow.height / pInitH;
          if (desc.lockAspectRatio && descInit.width > 0 && descInit.height > 0) {
            const uniform = Math.min(sx, sy);
            const fixedW = desc.type === 'line' && descInit.width === 0 ? 0 : Math.max(1, Math.round(descInit.width * uniform));
            const fixedH = desc.type === 'line' && descInit.height === 0 ? 0 : Math.max(1, Math.round(descInit.height * uniform));
            desc.x = Math.round((descInit.x + descInit.width / 2) * sx - fixedW / 2);
            desc.y = Math.round((descInit.y + descInit.height / 2) * sy - fixedH / 2);
            desc.width = fixedW;
            desc.height = fixedH;
          } else {
            desc.x = Math.round(descInit.x * sx);
            desc.y = Math.round(descInit.y * sy);
            desc.width = desc.type === 'line' && descInit.width === 0 ? 0 : Math.max(1, Math.round(descInit.width * sx));
            desc.height = desc.type === 'line' && descInit.height === 0 ? 0 : Math.max(1, Math.round(descInit.height * sy));
          }
          if (desc.type === 'text' && descInit.fontSize && e.shiftKey) {
            desc.fontSize = Math.max(6, Math.round(descInit.fontSize * Math.min(sx, sy)));
          }
        }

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
          ctx.store.reflowAutoLayout(page, desc.id);
        }
      });

      ctx.store.emit(false);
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
      ctx.store.emit(false);
    }
}

export function runPointerUp(ctx: CanvasPointerCtx, e: React.PointerEvent<HTMLDivElement>): void {
    ctx.activePointersRef.current.delete(e.pointerId);
    if (ctx.activePointersRef.current.size < 2) {
      ctx.pinchStartRef.current = null;
    }

    const drag = ctx.dragRef.current;
    ctx.dragRef.current = { kind: 'none' };
    ctx.store.state.guides = [];

    if (drag.kind === 'pan') {
      ctx.setCursorStyle(ctx.spaceHeldRef.current ? 'grab' : cursorForTool(ctx.store.state.activeTool));
      ctx.store.emit(true);
      return;
    }

    if (drag.kind === 'guideDrag') {
      const sp = ctx.getLocalScreenPt(e.clientX, e.clientY);
      if (ctx.activeGuideIdRef) ctx.activeGuideIdRef.current = null;
      if ((drag.orientation === 'v' && sp.x < 18) || (drag.orientation === 'h' && sp.y < 18)) {
        ctx.store.removePageGuide(drag.guideId);
        ctx.store.commitBatch();
      } else {
        ctx.store.commitBatch();
      }
      ctx.setCursorStyle(cursorForTool(ctx.store.state.activeTool));
      return;
    }

    if (drag.kind === 'paint') {
      const page = ctx.store.getActivePage();
      const rNode = page.nodes[drag.rasterId];
      if (rNode) {
        const dataUrl = serializeRasterCanvas(drag.rasterId);
        if (dataUrl) rNode.imageSrc = dataUrl;
      }
      ctx.store.commitBatch();
      return;
    }

    if (drag.kind === 'lasso') {
      const poly = drag.points;
      if (poly.length >= 3) {
        const page = ctx.store.getActivePage();
        const hits: string[] = e.shiftKey ? [...ctx.store.state.selectedIds] : [];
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
        ctx.store.setSelection(hits);
      } else {
        ctx.store.emit(false);
      }
      return;
    }

    if (drag.kind === 'pencil') {
      const page = ctx.store.getActivePage();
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
          const id = ctx.store.createNode(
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
                  color: ctx.store.state.brush.color || '#141518',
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
          ctx.store.setSelection([id]);
          return;
        }
      }
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'measure') {
      ctx.rulerLineRef.current = { start: drag.start, end: drag.end };
      ctx.store.emit(false);
      return;
    }

    if (drag.kind === 'create') {
      const page = ctx.store.getActivePage();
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
      ctx.store.commitBatch();
      ctx.store.setTool('select');
      return;
    }

    if (drag.kind === 'marquee') {
      const box = ctx.store.state.marquee;
      ctx.store.state.marquee = null;
      if (box && box.width > 2 && box.height > 2) {
        const page = ctx.store.getActivePage();
        const hits: string[] = [];
        for (const id of page.rootIds) {
          const n = page.nodes[id];
          if (!n || !n.visible || n.locked) continue;
          if (rectsIntersect(box, getWorldBounds(page, id))) {
            hits.push(id);
          }
        }
        ctx.store.setSelection(hits);
      } else {
        ctx.store.emit(false);
      }
      return;
    }

    if (drag.kind === 'protoNoodle') {
      const page = ctx.store.getActivePage();
      const screenPt = ctx.getLocalScreenPt(e.clientX, e.clientY);
      const worldPt = screenToWorld(screenPt.x, screenPt.y, page.camera);
      ctx.store.state.prototypeDraft = null;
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
        ctx.store.addInteraction(drag.sourceId, {
          trigger: 'click',
          action: 'navigate',
          targetFrameId,
          transition: 'dissolve',
          durationMs: 240,
        });
      } else {
        ctx.store.emit(false);
      }
      return;
    }

    if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'rotate' || drag.kind === 'pathPoint') {
      // Reflow any parent auto-layouts and sync components
      const page = ctx.store.getActivePage();
      const parents = new Set<string>();
      for (const id of ctx.store.state.selectedIds) {
        const n = page.nodes[id];
        if (n?.parentId) parents.add(n.parentId);
      }
      parents.forEach((pid) => ctx.store.reflowAutoLayout(page, pid));
      ctx.store.commitBatch();
      ctx.store.emit(true);
    }
}
