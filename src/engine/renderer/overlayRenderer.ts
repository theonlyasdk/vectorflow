import { ENGINE_CONSTANTS, GuideLine, Page, PathPoint, Point2D, Rect2D, ToolType } from '../types';
import {
  applyMatrix,
  getLocalMatrix,
  getPolygonVertices,
  getSelectionBounds,
  getStarVertices,
  getWorldBounds,
  getWorldCorners,
  getWorldMatrix,
  worldToScreen,
} from '../math';
import { hexToRgba } from '../colorUtils';
import { getCornerRadiusHandles, getEllipseArcHandles } from '../geom';

export interface OverlayRenderState {
  page: Page;
  selectedIds: string[];
  hoveredId: string | null;
  guides: GuideLine[];
  marquee: Rect2D | null;
  lassoPoints?: Point2D[] | null;
  pencilPoints?: Point2D[] | null;
  rulerLine?: { start: Point2D; end: Point2D } | null;
  activeTool: ToolType;
  editingPathId: string | null;
  selectedPathPointIdx: number | null;
  penDraft: { points: PathPoint[] } | null;
  pointerScreen: Point2D | null;
  brushSize: number;
  accentColor: string;
  inspectorTab?: 'design' | 'prototype' | 'inspect';
  prototypeDraft?: { sourceId: string; currentWorld: Point2D } | null;
  activeGuideId?: string | null;
}

export function renderOverlayCanvas(
  canvas: HTMLCanvasElement,
  ov: OverlayRenderState
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.width / dpr;
  const cssH = canvas.height / dpr;
  const { page, camera } = { page: ov.page, camera: ov.page.camera };
  const accent = ov.accentColor || '#0B63F6';

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // Persistent Manual Ruler Guide Lines (behind selection/tool overlays)
  if (page.guides && page.guides.length > 0) {
    ctx.save();
    for (const mg of page.guides) {
      const isActive = ov.activeGuideId === mg.id;
      ctx.strokeStyle = isActive ? '#0284C7' : 'rgba(14, 165, 233, 0.72)';
      ctx.lineWidth = isActive ? 1.5 : 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      if (mg.orientation === 'v') {
        const sx = Math.round(worldToScreen(mg.position, 0, camera).x) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, cssH);
        ctx.stroke();
        if (isActive) drawDimensionTag(ctx, sx + 22, 26, `X: ${mg.position}`, '#0284C7');
      } else {
        const sy = Math.round(worldToScreen(0, mg.position, camera).y) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(cssW, sy);
        ctx.stroke();
        if (isActive) drawDimensionTag(ctx, 44, sy - 12, `Y: ${mg.position}`, '#0284C7');
      }
    }
    ctx.restore();
  }

  // Draw top-level frame / component labels (and Flow start badge in Prototype mode)
  ctx.font = '500 11px "IBM Plex Sans", system-ui, sans-serif';
  for (const rid of page.rootIds) {
    const n = page.nodes[rid];
    if (!n || !n.visible) continue;
    if (n.type !== 'frame' && n.type !== 'component') continue;
    const isSel = ov.selectedIds.includes(rid);
    const pt = worldToScreen(n.x, n.y, camera);
    if (pt.x > cssW + 200 || pt.y > cssH + 200 || pt.x + n.width * camera.zoom < -200) continue;
    if (ov.inspectorTab === 'prototype' && page.prototypeStartFrameId === rid) {
      drawDimensionTag(ctx, Math.round(pt.x) + 26, Math.round(pt.y) - 12, '▶ Flow', accent);
      ctx.fillStyle = isSel ? accent : '#6E7382';
      ctx.fillText(n.name, Math.round(pt.x) + 58, Math.round(pt.y) - 8);
    } else {
      ctx.fillStyle = isSel ? accent : n.type === 'component' ? '#7B4CE2' : '#6E7382';
      ctx.fillText(n.name, Math.round(pt.x), Math.round(pt.y) - 6);
    }
  }

  // Hover highlight
  if (ov.hoveredId && !ov.selectedIds.includes(ov.hoveredId)) {
    const hNode = page.nodes[ov.hoveredId];
    if (hNode && hNode.visible) {
      const corners = getWorldCorners(page, ov.hoveredId).map((c) =>
        worldToScreen(c.x, c.y, camera)
      );
      if (corners.length === 4) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  // Selection outline + handles
  if (ov.selectedIds.length === 1) {
    const node = page.nodes[ov.selectedIds[0]];
    if (node && node.visible) {
      const m = getWorldMatrix(page, node.id);
      const toScreen = (lx: number, ly: number) => {
        const w = applyMatrix(m, { x: lx, y: ly });
        return worldToScreen(w.x, w.y, camera);
      };

      const isComponent = node.type === 'component' || node.type === 'instance';
      const selColor = isComponent ? '#7B4CE2' : accent;

      const c0 = toScreen(0, 0);
      const c1 = toScreen(node.width, 0);
      const c2 = toScreen(node.width, node.height);
      const c3 = toScreen(0, node.height);

      ctx.strokeStyle = selColor;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(c0.x, c0.y);
      ctx.lineTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.closePath();
      ctx.stroke();

      // Dimension badge below selected object
      const bBottom = Math.max(c0.y, c1.y, c2.y, c3.y);
      const bCenterX = (Math.min(c0.x, c1.x, c2.x, c3.x) + Math.max(c0.x, c1.x, c2.x, c3.x)) / 2;
      drawDimensionTag(
        ctx,
        bCenterX,
        bBottom + 16,
        `${Math.round(node.width)} × ${Math.round(node.height)}`,
        selColor
      );

      if (!node.locked && ov.editingPathId !== node.id) {
        // 8 square handles (sharp corners)
        const hs = ENGINE_CONSTANTS.HANDLE_SIZE;
        const pts = [
          c0,
          toScreen(node.width / 2, 0),
          c1,
          toScreen(node.width, node.height / 2),
          c2,
          toScreen(node.width / 2, node.height),
          c3,
          toScreen(0, node.height / 2),
        ];
        for (const p of pts) {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1.25;
          ctx.fillRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
          ctx.strokeRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
        }

        // Corner radius handles
        if (
          (node.type === 'rect' || node.type === 'frame' || node.type === 'component') &&
          node.width * camera.zoom >= 44 &&
          node.height * camera.zoom >= 44
        ) {
          for (const ch of getCornerRadiusHandles(node, camera.zoom)) {
            const rp = toScreen(ch.x, ch.y);
            drawRoundHandle(ctx, rp.x, rp.y, selColor);
          }
        }

        // Star inner radius handle
        if (node.type === 'star' && node.width * camera.zoom >= 36) {
          const ratio = node.innerRadius || 0.42;
          const angle = -Math.PI / 2 + Math.PI / Math.max(3, node.sides || 5);
          const sp = toScreen(
            node.width / 2 + Math.cos(angle) * (node.width / 2) * ratio,
            node.height / 2 + Math.sin(angle) * (node.height / 2) * ratio
          );
          drawRoundHandle(ctx, sp.x, sp.y, selColor);
        }

        // Polygon sides handle
        if (node.type === 'polygon' && node.width * camera.zoom >= 40) {
          const pp = toScreen(node.width * 0.78, node.height * 0.22);
          drawRoundHandle(ctx, pp.x, pp.y, selColor);
        }

        // Ellipse arc start / sweep / donut handles
        if (node.type === 'ellipse' && node.width * camera.zoom >= 40 && node.height * camera.zoom >= 40) {
          for (const eh of getEllipseArcHandles(node)) {
            const ep = toScreen(eh.x, eh.y);
            drawRoundHandle(ctx, ep.x, ep.y, selColor);
          }
        }

        // Auto Layout on-canvas gap & padding handles
        if (
          (node.type === 'frame' || node.type === 'component') &&
          node.autoLayout &&
          node.autoLayout.mode !== 'none'
        ) {
          const al = node.autoLayout;
          ctx.strokeStyle = '#E53973';
          ctx.lineWidth = 1.5;
          if (node.children.length >= 2) {
            const ch0 = page.nodes[node.children[0]];
            const ch1 = page.nodes[node.children[1]];
            if (ch0 && ch1) {
              const gx =
                al.mode === 'horizontal' ? (ch0.x + ch0.width + ch1.x) / 2 : node.width / 2;
              const gy =
                al.mode === 'vertical' ? (ch0.y + ch0.height + ch1.y) / 2 : node.height / 2;
              const gp = toScreen(gx, gy);
              ctx.beginPath();
              if (al.mode === 'horizontal') {
                ctx.moveTo(gp.x, gp.y - 7);
                ctx.lineTo(gp.x, gp.y + 7);
              } else {
                ctx.moveTo(gp.x - 7, gp.y);
                ctx.lineTo(gp.x + 7, gp.y);
              }
              ctx.stroke();
            }
          }
          const padL = toScreen(Math.max(8 / camera.zoom, al.paddingLeft / 2), node.height / 2);
          ctx.beginPath();
          ctx.moveTo(padL.x, padL.y - 6);
          ctx.lineTo(padL.x, padL.y + 6);
          ctx.stroke();

          const padT = toScreen(node.width / 2, Math.max(8 / camera.zoom, al.paddingTop / 2));
          ctx.beginPath();
          ctx.moveTo(padT.x - 6, padT.y);
          ctx.lineTo(padT.x + 6, padT.y);
          ctx.stroke();
        }

        // Frame Constraint pin guides (when inside a non-Auto-Layout frame/component)
        if (ov.inspectorTab !== 'prototype' && node.parentId) {
          const parent = page.nodes[node.parentId];
          if (
            parent &&
            (parent.type === 'frame' || parent.type === 'component') &&
            (!parent.autoLayout || parent.autoLayout.mode === 'none')
          ) {
            const c = node.constraints || { horizontal: 'left', vertical: 'top' };
            const pm = getWorldMatrix(page, parent.id);
            const pToScreen = (lx: number, ly: number) => {
              const w = applyMatrix(pm, { x: lx, y: ly });
              return worldToScreen(w.x, w.y, camera);
            };
            ctx.save();
            ctx.strokeStyle = selColor;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            const midY = node.y + node.height / 2;
            const midX = node.x + node.width / 2;
            if (c.horizontal === 'left' || c.horizontal === 'left-right') {
              const a = pToScreen(0, midY);
              const b = pToScreen(node.x, midY);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            if (c.horizontal === 'right' || c.horizontal === 'left-right') {
              const a = pToScreen(node.x + node.width, midY);
              const b = pToScreen(parent.width, midY);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            if (c.vertical === 'top' || c.vertical === 'top-bottom') {
              const a = pToScreen(midX, 0);
              const b = pToScreen(midX, node.y);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            if (c.vertical === 'bottom' || c.vertical === 'top-bottom') {
              const a = pToScreen(midX, node.y + node.height);
              const b = pToScreen(midX, parent.height);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Prototype Noodle Handle (+) on right edge when Prototype tab is active
        if (ov.inspectorTab === 'prototype') {
          const handlePt = toScreen(node.width, node.height / 2);
          ctx.save();
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.arc(handlePt.x + 10, handlePt.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(handlePt.x + 6.5, handlePt.y);
          ctx.lineTo(handlePt.x + 13.5, handlePt.y);
          ctx.moveTo(handlePt.x + 10, handlePt.y - 3.5);
          ctx.lineTo(handlePt.x + 10, handlePt.y + 3.5);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  } else if (ov.selectedIds.length > 1) {
    // Multi-selection individual outlines + combined AABB handles
    for (const id of ov.selectedIds) {
      const corners = getWorldCorners(page, id).map((c) => worldToScreen(c.x, c.y, camera));
      if (corners.length === 4) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
        ctx.closePath();
        ctx.stroke();
      }
    }
    const bounds = getSelectionBounds(page, ov.selectedIds);
    if (bounds) {
      const tl = worldToScreen(bounds.x, bounds.y, camera);
      const br = worldToScreen(bounds.x + bounds.width, bounds.y + bounds.height, camera);
      const w = br.x - tl.x;
      const h = br.y - tl.y;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(tl.x, tl.y, w, h);

      const hs = ENGINE_CONSTANTS.HANDLE_SIZE;
      const pts = [
        { x: tl.x, y: tl.y },
        { x: tl.x + w / 2, y: tl.y },
        { x: br.x, y: tl.y },
        { x: br.x, y: tl.y + h / 2 },
        { x: br.x, y: br.y },
        { x: tl.x + w / 2, y: br.y },
        { x: tl.x, y: br.y },
        { x: tl.x, y: tl.y + h / 2 },
      ];
      for (const p of pts) {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = accent;
        ctx.fillRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
        ctx.strokeRect(Math.round(p.x - hs / 2), Math.round(p.y - hs / 2), hs, hs);
      }
      drawDimensionTag(
        ctx,
        tl.x + w / 2,
        br.y + 16,
        `${Math.round(bounds.width)} × ${Math.round(bounds.height)}`,
        accent
      );
    }
  }

  // Vector Path Point Editing overlay
  if (ov.editingPathId) {
    const pNode = page.nodes[ov.editingPathId];
    if (pNode && pNode.type === 'path' && pNode.points) {
      const m = getWorldMatrix(page, pNode.id);
      const toScreen = (lx: number, ly: number) => {
        const w = applyMatrix(m, { x: lx, y: ly });
        return worldToScreen(w.x, w.y, camera);
      };
      pNode.points.forEach((pt, idx) => {
        const sp = toScreen(pt.x, pt.y);
        const isSelPt = ov.selectedPathPointIdx === idx;
        // Draw bezier handles
        if (pt.inX || pt.inY) {
          const hp = toScreen(pt.x + (pt.inX || 0), pt.y + (pt.inY || 0));
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(hp.x, hp.y);
          ctx.stroke();
          drawRoundHandle(ctx, hp.x, hp.y, accent);
        }
        if (pt.outX || pt.outY) {
          const hp = toScreen(pt.x + (pt.outX || 0), pt.y + (pt.outY || 0));
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(hp.x, hp.y);
          ctx.stroke();
          drawRoundHandle(ctx, hp.x, hp.y, accent);
        }
        ctx.fillStyle = isSelPt ? accent : '#FFFFFF';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.fillRect(sp.x - 4, sp.y - 4, 8, 8);
        ctx.strokeRect(sp.x - 4, sp.y - 4, 8, 8);
      });
    }
  }

  // Pen tool active draft path
  if (ov.penDraft && ov.penDraft.points.length > 0) {
    const pts = ov.penDraft.points;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const s0 = worldToScreen(pts[0].x, pts[0].y, camera);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const c1 = worldToScreen(p0.x + (p0.outX || 0), p0.y + (p0.outY || 0), camera);
      const c2 = worldToScreen(p1.x + (p1.inX || 0), p1.y + (p1.inY || 0), camera);
      const sp1 = worldToScreen(p1.x, p1.y, camera);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, sp1.x, sp1.y);
    }
    if (ov.pointerScreen) {
      ctx.lineTo(ov.pointerScreen.x, ov.pointerScreen.y);
    }
    ctx.stroke();

    for (const pt of pts) {
      const sp = worldToScreen(pt.x, pt.y, camera);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.fillRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
      ctx.strokeRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
    }
  }

  // Prototype Flow Noodles (when Prototype tab is active)
  if (ov.inspectorTab === 'prototype') {
    const drawNoodle = (
      sx: number,
      sy: number,
      tx: number,
      ty: number,
      highlighted: boolean,
      dashed = false
    ) => {
      ctx.save();
      ctx.strokeStyle = highlighted ? accent : 'rgba(11, 99, 246, 0.55)';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = highlighted ? 2 : 1.5;
      if (dashed) ctx.setLineDash([4, 4]);
      const dx = Math.max(40, Math.abs(tx - sx) * 0.45);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + dx, sy, tx - dx, ty, tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      // Start circle
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Arrowhead at target
      const angle = Math.atan2(ty - sy, tx - (tx - dx));
      const headLen = 8;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - Math.cos(angle - 0.45) * headLen, ty - Math.sin(angle - 0.45) * headLen);
      ctx.lineTo(tx - Math.cos(angle + 0.45) * headLen, ty - Math.sin(angle + 0.45) * headLen);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    for (const srcNode of Object.values(page.nodes)) {
      if (!srcNode.visible || !srcNode.interactions || srcNode.interactions.length === 0) continue;
      const sb = getWorldBounds(page, srcNode.id);
      const isHighlighted = ov.selectedIds.includes(srcNode.id) || ov.hoveredId === srcNode.id;
      const targetInters = srcNode.interactions.filter((inter) => Boolean(inter.targetFrameId));
      targetInters.forEach((inter, interIdx) => {
        if (!inter.targetFrameId) return;
        const tgt = page.nodes[inter.targetFrameId];
        if (!tgt || !tgt.visible) return;
        const tb = getWorldBounds(page, tgt.id);
        const yOffset = targetInters.length > 1 ? (interIdx - (targetInters.length - 1) / 2) * 14 : 0;
        const startPt = worldToScreen(sb.x + sb.width, sb.y + sb.height / 2 + yOffset, camera);
        const endPt = worldToScreen(tb.x, tb.y + tb.height / 2 + yOffset, camera);
        drawNoodle(startPt.x, startPt.y, endPt.x, endPt.y, isHighlighted);
        if (isHighlighted) {
          const midX = (startPt.x + endPt.x) / 2;
          const midY = (startPt.y + endPt.y) / 2;
          const transLabel =
            inter.transition === 'smart-animate'
              ? 'Smart'
              : inter.transition === 'instant'
                ? 'Instant'
                : inter.transition;
          drawDimensionTag(
            ctx,
            midX,
            midY - 12,
            `${inter.trigger === 'hover' ? 'Hover' : 'Click'} · ${transLabel}`,
            accent
          );
        }
      });
    }

    // Draw interactive + noodle handle on hovered node as well as selected node
    const noodleSourceId =
      ov.selectedIds.length === 1 ? ov.selectedIds[0] : ov.hoveredId;
    if (noodleSourceId && !ov.prototypeDraft && page.nodes[noodleSourceId]?.visible) {
      const n = page.nodes[noodleSourceId];
      const wb = getWorldBounds(page, n.id);
      const handlePt = worldToScreen(wb.x + wb.width, wb.y + wb.height / 2, camera);
      const hx = handlePt.x + 10;
      const hy = handlePt.y;
      ctx.save();
      ctx.fillStyle = accent;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy);
      ctx.lineTo(hx + 3, hy);
      ctx.moveTo(hx, hy - 3);
      ctx.lineTo(hx, hy + 3);
      ctx.stroke();
      ctx.restore();
    }

    if (ov.prototypeDraft && page.nodes[ov.prototypeDraft.sourceId]) {
      const sb = getWorldBounds(page, ov.prototypeDraft.sourceId);
      const startPt = worldToScreen(sb.x + sb.width, sb.y + sb.height / 2, camera);
      const endPt = worldToScreen(
        ov.prototypeDraft.currentWorld.x,
        ov.prototypeDraft.currentWorld.y,
        camera
      );
      drawNoodle(startPt.x, startPt.y, endPt.x, endPt.y, true, true);
    }
  }

  // Smart Guides & Distance Measurements (Redlines)
  if (ov.guides.length > 0) {
    for (const g of ov.guides) {
      const isExt = g.kind === 'measure-ext';
      const isMeasure = g.kind === 'measure' || isExt;
      ctx.save();
      ctx.strokeStyle = isExt ? 'rgba(229, 57, 115, 0.5)' : isMeasure ? '#E53973' : '#F24822';
      ctx.lineWidth = 1;
      if (isExt) ctx.setLineDash([3, 3]);
      ctx.beginPath();
      if (g.orientation === 'v') {
        const p1 = worldToScreen(g.position, g.start, camera);
        const p2 = worldToScreen(g.position, g.end, camera);
        const x = Math.round(p1.x) + 0.5;
        ctx.moveTo(x, p1.y);
        ctx.lineTo(x, p2.y);
        if (isMeasure && !isExt) {
          ctx.moveTo(x - 3.5, Math.round(p1.y) + 0.5);
          ctx.lineTo(x + 3.5, Math.round(p1.y) + 0.5);
          ctx.moveTo(x - 3.5, Math.round(p2.y) + 0.5);
          ctx.lineTo(x + 3.5, Math.round(p2.y) + 0.5);
        }
        ctx.stroke();
        if (g.distance !== undefined) {
          drawDimensionTag(ctx, x + 20, (p1.y + p2.y) / 2, `${g.distance}px`, '#E53973');
        }
      } else {
        const p1 = worldToScreen(g.start, g.position, camera);
        const p2 = worldToScreen(g.end, g.position, camera);
        const y = Math.round(p1.y) + 0.5;
        ctx.moveTo(p1.x, y);
        ctx.lineTo(p2.x, y);
        if (isMeasure && !isExt) {
          ctx.moveTo(Math.round(p1.x) + 0.5, y - 3.5);
          ctx.lineTo(Math.round(p1.x) + 0.5, y + 3.5);
          ctx.moveTo(Math.round(p2.x) + 0.5, y - 3.5);
          ctx.lineTo(Math.round(p2.x) + 0.5, y + 3.5);
        }
        ctx.stroke();
        if (g.distance !== undefined) {
          drawDimensionTag(ctx, (p1.x + p2.x) / 2, y - 12, `${g.distance}px`, '#E53973');
        }
      }
      ctx.restore();
    }
  }

  // Marquee selection box
  if (ov.marquee) {
    const tl = worldToScreen(ov.marquee.x, ov.marquee.y, camera);
    const br = worldToScreen(
      ov.marquee.x + ov.marquee.width,
      ov.marquee.y + ov.marquee.height,
      camera
    );
    ctx.fillStyle = 'rgba(11, 99, 246, 0.1)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }

  // Freehand Lasso selection polygon
  if (ov.lassoPoints && ov.lassoPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.fillStyle = 'rgba(11, 99, 246, 0.08)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    const s0 = worldToScreen(ov.lassoPoints[0].x, ov.lassoPoints[0].y, camera);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 1; i < ov.lassoPoints.length; i++) {
      const sp = worldToScreen(ov.lassoPoints[i].x, ov.lassoPoints[i].y, camera);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Freehand Vector Pencil live stroke preview
  if (ov.pencilPoints && ov.pencilPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const s0 = worldToScreen(ov.pencilPoints[0].x, ov.pencilPoints[0].y, camera);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 1; i < ov.pencilPoints.length; i++) {
      const sp = worldToScreen(ov.pencilPoints[i].x, ov.pencilPoints[i].y, camera);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Interactive Measure Ruler overlay
  if (ov.rulerLine) {
    const a = worldToScreen(ov.rulerLine.start.x, ov.rulerLine.start.y, camera);
    const b = worldToScreen(ov.rulerLine.end.x, ov.rulerLine.end.y, camera);
    const dx = ov.rulerLine.end.x - ov.rulerLine.start.x;
    const dy = ov.rulerLine.end.y - ov.rulerLine.start.y;
    const dist = Math.round(Math.hypot(dx, dy));
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

    ctx.save();
    // Subtle orthogonal projection legs
    ctx.strokeStyle = 'rgba(229, 57, 115, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Primary measurement vector
    ctx.setLineDash([]);
    ctx.strokeStyle = '#E53973';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    for (const pt of [a, b]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E53973';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawDimensionTag(
      ctx,
      (a.x + b.x) / 2,
      (a.y + b.y) / 2 - 14,
      `${dist}px · ${deg}° (${Math.round(Math.abs(dx))}×${Math.round(Math.abs(dy))})`,
      '#E53973'
    );
    ctx.restore();
  }

  // Brush / Eraser cursor ring
  if ((ov.activeTool === 'brush' || ov.activeTool === 'eraser') && ov.pointerScreen) {
    const r = Math.max(2, (ov.brushSize * camera.zoom) / 2);
    ctx.strokeStyle = ov.activeTool === 'eraser' ? '#E53973' : accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(ov.pointerScreen.x, ov.pointerScreen.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRoundHandle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawDimensionTag(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  bg: string
): void {
  ctx.save();
  ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
  const tw = ctx.measureText(text).width;
  const padX = 5;
  const h = 16;
  const w = tw + padX * 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), h, 3);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, Math.round(cx), Math.round(cy + 0.5));
  ctx.restore();
}

