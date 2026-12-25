import React, { useEffect, useReducer, useRef, useState } from 'react';
import { getWorldBounds } from '../../engine/geom';
import { DesignStore } from '../../engine/store';
import { Camera } from '../../engine/types';

interface CanvasMinimapProps {
  store: DesignStore;
  viewportWidth: number;
  viewportHeight: number;
  accentColor: string;
  showRulers?: boolean;
  onPanToWorld: (worldX: number, worldY: number) => void;
  onHideMinimap?: () => void;
}

const MAP_W = 124;
const MAP_H = 80;
const MAP_PAD = 7;

interface MinimapTransform {
  s: number;
  ox: number;
  oy: number;
}

/** Compact corner navigator showing page geometry and interactive camera viewport bounds. */
export const CanvasMinimap: React.FC<CanvasMinimapProps> = ({
  store,
  viewportWidth,
  viewportHeight,
  accentColor,
  showRulers = true,
  onPanToWorld,
}) => {
  const draggingRef = useRef(false);
  const dragTransformRef = useRef<MinimapTransform | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [, forceRender] = useReducer((n: number) => n + 1, 0);

  // Sync in real time with camera/node updates even when store.emit(false) skips full React tree updates
  useEffect(() => {
    let rafId = 0;
    const schedule = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        forceRender();
      });
    };
    const unsub = store.subscribeRender(schedule);
    return () => {
      unsub();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [store]);

  const page = store.getActivePage();
  if (page.rootIds.length === 0) return null;

  const cam: Camera = page.camera;
  const vwWorld = viewportWidth / Math.max(0.02, cam.zoom);
  const vhWorld = viewportHeight / Math.max(0.02, cam.zoom);
  const vxWorld = -cam.x / Math.max(0.02, cam.zoom);
  const vyWorld = -cam.y / Math.max(0.02, cam.zoom);

  const rects: Array<{ id: string; x: number; y: number; w: number; h: number; isFrame: boolean }> = [];
  let minX = vxWorld;
  let minY = vyWorld;
  let maxX = vxWorld + vwWorld;
  let maxY = vyWorld + vhWorld;

  for (const rid of page.rootIds) {
    const node = page.nodes[rid];
    if (!node || !node.visible) continue;
    const b = getWorldBounds(page, rid);
    rects.push({
      id: rid,
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
      isFrame: node.type === 'frame' || node.type === 'component',
    });
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }

  const spanW = Math.max(100, maxX - minX);
  const spanH = Math.max(100, maxY - minY);
  const availW = MAP_W - MAP_PAD * 2;
  const availH = MAP_H - MAP_PAD * 2;
  const computedTransform: MinimapTransform = {
    s: Math.min(availW / spanW, availH / spanH),
    ox: 0,
    oy: 0,
  };
  computedTransform.ox = MAP_PAD + (availW - spanW * computedTransform.s) / 2 - minX * computedTransform.s;
  computedTransform.oy = MAP_PAD + (availH - spanH * computedTransform.s) / 2 - minY * computedTransform.s;

  // Keep coordinate mapping locked while dragging so viewport expansion never shifts the cursor mapping
  const activeTransform = dragTransformRef.current ?? computedTransform;
  const { s, ox, oy } = activeTransform;

  const vpX = vxWorld * s + ox;
  const vpY = vyWorld * s + oy;
  const vpW = Math.max(6, vwWorld * s);
  const vpH = Math.max(6, vhWorld * s);

  const jumpAtEvent = (e: React.PointerEvent<SVGSVGElement>, t: MinimapTransform) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const wx = (mx - t.ox) / t.s;
    const wy = (my - t.oy) / t.s;
    onPanToWorld(wx, wy);
  };

  const endDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    dragTransformRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    store.emit(true);
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className={`absolute ${showRulers ? 'top-[26px]' : 'top-3'} right-3 z-20 rounded-[0.55em] bg-[var(--bg-panel)]/92 backdrop-blur-md border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden select-none transition-opacity duration-200 ${
        isDragging ? 'opacity-100' : 'opacity-25 hover:opacity-100'
      }`}
      style={{ width: MAP_W, height: MAP_H }}
      title="Canvas Minimap (Click or drag to pan)"
    >
      <svg
        width={MAP_W}
        height={MAP_H}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          dragTransformRef.current = computedTransform;
          setIsDragging(true);
          jumpAtEvent(e, computedTransform);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          jumpAtEvent(e, dragTransformRef.current ?? computedTransform);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="block cursor-crosshair"
      >
        {rects.map((r) => (
          <rect
            key={r.id}
            x={r.x * s + ox}
            y={r.y * s + oy}
            width={Math.max(2, r.w * s)}
            height={Math.max(2, r.h * s)}
            rx={1.5}
            fill={r.isFrame ? 'var(--bg-surface)' : 'var(--border-strong)'}
            stroke={r.isFrame ? 'var(--border-strong)' : 'none'}
            strokeWidth={0.75}
            opacity={0.9}
          />
        ))}
        <rect
          x={vpX}
          y={vpY}
          width={vpW}
          height={vpH}
          rx={2}
          fill={accentColor}
          fillOpacity={0.14}
          stroke={accentColor}
          strokeWidth={1.25}
        />
      </svg>
    </div>
  );
};
