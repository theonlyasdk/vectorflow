import React, { useEffect, useRef } from 'react';
import { DesignStore } from '../../engine/store';
import { Camera } from '../../engine/types';

interface CanvasRulersProps {
  store: DesignStore;
  width: number;
  height: number;
  camera: Camera;
  isDark: boolean;
  onStartCreateGuide: (orientation: 'h' | 'v', clientX: number, clientY: number) => void;
  onClearAllGuides?: () => void;
  hasGuides: boolean;
}

const RULER_SIZE = 18;
const TICK_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

function pickTickStep(zoom: number): number {
  const minWorldPx = 56 / Math.max(0.02, zoom);
  return TICK_STEPS.find((s) => s >= minWorldPx) ?? 5000;
}

/** Synchronized top and left canvas rulers supporting drag-out persistent guide creation. */
export const CanvasRulers: React.FC<CanvasRulersProps> = ({
  store,
  width,
  height,
  camera,
  isDark,
  onStartCreateGuide,
  onClearAllGuides,
  hasGuides,
}) => {
  const hCanvasRef = useRef<HTMLCanvasElement>(null);
  const vCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const drawRulers = () => {
      const liveCam = store.getActivePage().camera;
      const dpr = window.devicePixelRatio || 1;
      const step = pickTickStep(liveCam.zoom);
      const minor = step / 5;
      const bg = isDark ? '#1A1C21' : '#F4F5F7';
      const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      const tickCol = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.25)';
      const textCol = isDark ? '#8E94A4' : '#646A78';

      // Top Horizontal Ruler
      const hc = hCanvasRef.current;
      const hW = Math.max(1, width - RULER_SIZE);
      if (hc) {
        const targetW = Math.round(hW * dpr);
        const targetH = Math.round(RULER_SIZE * dpr);
        if (hc.width !== targetW || hc.height !== targetH) {
          hc.width = targetW;
          hc.height = targetH;
        }
        const ctx = hc.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, hW, RULER_SIZE);
          ctx.fillStyle = border;
          ctx.fillRect(0, RULER_SIZE - 1, hW, 1);

          const worldStart = (RULER_SIZE - liveCam.x) / liveCam.zoom;
          const worldEnd = (width - liveCam.x) / liveCam.zoom;
          const firstTick = Math.floor(worldStart / minor) * minor;

          ctx.strokeStyle = tickCol;
          ctx.fillStyle = textCol;
          ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
          ctx.textBaseline = 'top';
          ctx.lineWidth = 1;

          for (let w = firstTick; w <= worldEnd; w += minor) {
            const sx = Math.round(w * liveCam.zoom + liveCam.x - RULER_SIZE) + 0.5;
            if (sx < 0 || sx > hW) continue;
            const isMajor = Math.abs(Math.round(w / step) * step - w) < 0.001;
            ctx.beginPath();
            ctx.moveTo(sx, isMajor ? 2 : 11);
            ctx.lineTo(sx, RULER_SIZE - 1);
            ctx.stroke();
            if (isMajor) {
              ctx.fillText(String(Math.round(w)), sx + 3, 2);
            }
          }
        }
      }

      // Left Vertical Ruler
      const vc = vCanvasRef.current;
      const vH = Math.max(1, height - RULER_SIZE);
      if (vc) {
        const targetW = Math.round(RULER_SIZE * dpr);
        const targetH = Math.round(vH * dpr);
        if (vc.width !== targetW || vc.height !== targetH) {
          vc.width = targetW;
          vc.height = targetH;
        }
        const ctx = vc.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, RULER_SIZE, vH);
          ctx.fillStyle = border;
          ctx.fillRect(RULER_SIZE - 1, 0, 1, vH);

          const worldStart = (RULER_SIZE - liveCam.y) / liveCam.zoom;
          const worldEnd = (height - liveCam.y) / liveCam.zoom;
          const firstTick = Math.floor(worldStart / minor) * minor;

          ctx.strokeStyle = tickCol;
          ctx.fillStyle = textCol;
          ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
          ctx.lineWidth = 1;

          for (let w = firstTick; w <= worldEnd; w += minor) {
            const sy = Math.round(w * liveCam.zoom + liveCam.y - RULER_SIZE) + 0.5;
            if (sy < 0 || sy > vH) continue;
            const isMajor = Math.abs(Math.round(w / step) * step - w) < 0.001;
            ctx.beginPath();
            ctx.moveTo(isMajor ? 2 : 11, sy);
            ctx.lineTo(RULER_SIZE - 1, sy);
            ctx.stroke();
            if (isMajor) {
              ctx.save();
              ctx.translate(2, sy + 3);
              ctx.rotate(-Math.PI / 2);
              ctx.textAlign = 'right';
              ctx.textBaseline = 'top';
              ctx.fillText(String(Math.round(w)), 0, 0);
              ctx.restore();
            }
          }
        }
      }
    };

    drawRulers();
    return store.subscribeRender(drawRulers);
  }, [store, width, height, camera.x, camera.y, camera.zoom, isDark]);

  return (
    <>
      {/* Corner intersection (double-click to clear all manual guides) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={() => hasGuides && onClearAllGuides?.()}
        title={hasGuides ? 'Rulers (Double-click to clear guides)' : 'Rulers (Drag out to create guides)'}
        style={{ width: RULER_SIZE, height: RULER_SIZE }}
        className="absolute top-0 left-0 z-25 bg-[var(--bg-panel)] border-r border-b border-[var(--border-hairline)] flex items-center justify-center text-[8px] font-mono-num text-[var(--text-muted)] select-none"
      >
        px
      </div>

      {/* Top horizontal ruler */}
      <canvas
        ref={hCanvasRef}
        title="Drag down to add horizontal guide"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          onStartCreateGuide('h', e.clientX, e.clientY);
        }}
        style={{
          left: RULER_SIZE,
          width: Math.max(1, width - RULER_SIZE),
          height: RULER_SIZE,
        }}
        className="absolute top-0 z-25 cursor-ns-resize block"
      />

      {/* Left vertical ruler */}
      <canvas
        ref={vCanvasRef}
        title="Drag right to add vertical guide"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          onStartCreateGuide('v', e.clientX, e.clientY);
        }}
        style={{
          top: RULER_SIZE,
          width: RULER_SIZE,
          height: Math.max(1, height - RULER_SIZE),
        }}
        className="absolute left-0 z-25 cursor-ew-resize block"
      />
    </>
  );
};
