import React, { useMemo, useRef } from 'react';
import { getWorldBounds } from '../../engine/geom';
import { Camera, Page } from '../../engine/types';

interface CanvasMinimapProps {
  page: Page;
  viewportWidth: number;
  viewportHeight: number;
  accentColor: string;
  onPanToWorld: (worldX: number, worldY: number) => void;
  onHideMinimap?: () => void;
}

const MAP_W = 168;
const MAP_H = 110;
const MAP_PAD = 10;

/** Compact corner navigator showing page geometry and interactive camera viewport bounds. */
export const CanvasMinimap: React.FC<CanvasMinimapProps> = ({
  page,
  viewportWidth,
  viewportHeight,
  accentColor,
  onPanToWorld,
}) => {
  const draggingRef = useRef(false);

  const data = useMemo(() => {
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
    const s = Math.min(availW / spanW, availH / spanH);
    const ox = MAP_PAD + (availW - spanW * s) / 2 - minX * s;
    const oy = MAP_PAD + (availH - spanH * s) / 2 - minY * s;

    return {
      rects,
      s,
      ox,
      oy,
      vpX: vxWorld * s + ox,
      vpY: vyWorld * s + oy,
      vpW: Math.max(6, vwWorld * s),
      vpH: Math.max(6, vhWorld * s),
    };
  }, [page, page.camera, page.rootIds, viewportWidth, viewportHeight]);

  if (page.rootIds.length === 0) return null;

  const jumpAtEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const wx = (mx - data.ox) / data.s;
    const wy = (my - data.oy) / data.s;
    onPanToWorld(wx, wy);
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute bottom-4 right-4 z-20 rounded-[0.6667em] bg-[var(--bg-panel)]/92 backdrop-blur-md border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden select-none"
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
          jumpAtEvent(e);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          jumpAtEvent(e);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
        }}
        className="block cursor-crosshair"
      >
        {data.rects.map((r) => (
          <rect
            key={r.id}
            x={r.x * data.s + data.ox}
            y={r.y * data.s + data.oy}
            width={Math.max(2, r.w * data.s)}
            height={Math.max(2, r.h * data.s)}
            rx={1.5}
            fill={r.isFrame ? 'var(--bg-surface)' : 'var(--border-strong)'}
            stroke={r.isFrame ? 'var(--border-strong)' : 'none'}
            strokeWidth={0.75}
            opacity={0.9}
          />
        ))}
        <rect
          x={data.vpX}
          y={data.vpY}
          width={data.vpW}
          height={data.vpH}
          rx={2}
          fill={accentColor}
          fillOpacity={0.12}
          stroke={accentColor}
          strokeWidth={1.25}
        />
      </svg>
    </div>
  );
};
