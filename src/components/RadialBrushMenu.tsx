import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Paintbrush, Pipette } from 'lucide-react';
import { DesignStore } from '../engine/store';
import { ToolType } from '../engine/types';

interface RadialBrushMenuProps {
  x: number;
  y: number;
  store: DesignStore;
  onClose: () => void;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = lNorm - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const SIZE_PX = 272;
const CENTER = SIZE_PX / 2; // 136
const R_OUTER_MAX = 134;
const R_OUTER_MIN = 104;
const R_HUE_MAX = 100;
const R_HUE_MIN = 72;
const R_LIGHT_MAX = 68;
const R_LIGHT_MIN = 44;

type ActiveRing = 'size' | 'hue' | 'lightness' | null;

export const RadialBrushMenu: React.FC<RadialBrushMenuProps> = ({ x, y, store, onClose }) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const activeRingRef = useRef<ActiveRing>(null);
  const initialHsl = hexToHsl(store.state.brush.color);
  const [hue, setHue] = useState(initialHsl.h);
  const [sat] = useState(Math.max(85, initialHsl.s || 90));
  const [lightness, setLightness] = useState(initialHsl.l);
  const [size, setSize] = useState(store.state.brush.size);
  const [activeTool, setActiveTool] = useState<ToolType>(store.state.activeTool);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedX = Math.max(CENTER + 8, Math.min(vw - CENTER - 8, x));
  const clampedY = Math.max(CENTER + 8, Math.min(vh - CENTER - 8, y));

  const getPolar = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return { r: 0, deg: 0 };
    const dx = clientX - (rect.left + CENTER);
    const dy = clientY - (rect.top + CENTER);
    const r = Math.hypot(dx, dy);
    // 0 deg at top (12 o'clock), increasing clockwise
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    return { r, deg };
  };

  const applyRingValue = (ring: ActiveRing, deg: number) => {
    const frac = Math.max(0, Math.min(1, deg / 360));
    if (ring === 'size') {
      const nextSize = Math.max(1, Math.min(120, Math.round(1 + frac * 119)));
      setSize(nextSize);
      store.state.brush.size = nextSize;
      store.emit(true);
    } else if (ring === 'hue') {
      const nextHue = Math.round(deg) % 360;
      setHue(nextHue);
      store.state.brush.color = hslToHex(nextHue, sat, lightness);
      store.emit(true);
    } else if (ring === 'lightness') {
      const nextL = Math.max(5, Math.min(95, Math.round(5 + frac * 90)));
      setLightness(nextL);
      store.state.brush.color = hslToHex(hue, sat, nextL);
      store.emit(true);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0 && e.button !== 2) return;
    const { r, deg } = getPolar(e.clientX, e.clientY);
    let ring: ActiveRing = null;
    if (r >= R_OUTER_MIN && r <= R_OUTER_MAX) ring = 'size';
    else if (r >= R_HUE_MIN && r <= R_HUE_MAX) ring = 'hue';
    else if (r >= R_LIGHT_MIN && r <= R_LIGHT_MAX) ring = 'lightness';
    if (!ring) return;

    activeRingRef.current = ring;
    try {
      wheelRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    applyRingValue(ring, deg);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ring = activeRingRef.current;
    if (!ring) return;
    const { deg } = getPolar(e.clientX, e.clientY);
    applyRingValue(ring, deg);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeRingRef.current) return;
    activeRingRef.current = null;
    try {
      if (wheelRef.current?.hasPointerCapture(e.pointerId)) {
        wheelRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const sizeFrac = (size - 1) / 119;
  const sizeCircumference = 2 * Math.PI * 119;
  const sizeAngleRad = ((sizeFrac * 360 - 90) * Math.PI) / 180;
  const hueAngleRad = ((hue - 90) * Math.PI) / 180;
  const lightFrac = (lightness - 5) / 90;
  const lightAngleRad = ((lightFrac * 360 - 90) * Math.PI) / 180;

  const currentHex = hslToHex(hue, sat, lightness);

  const selectTool = (t: ToolType) => {
    store.setTool(t);
    setActiveTool(t);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50"
      onPointerDown={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          width: SIZE_PX,
          height: SIZE_PX,
          left: clampedX - CENTER,
          top: clampedY - CENTER,
        }}
        className="fixed rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] select-none touch-none"
      >
        {/* 1. Outer Ring: Brush Size Gauge (r: 104..134) */}
        <svg
          width={SIZE_PX}
          height={SIZE_PX}
          viewBox={`0 0 ${SIZE_PX} ${SIZE_PX}`}
          className="absolute inset-0 pointer-events-none"
        >
          <circle
            cx={CENTER}
            cy={CENTER}
            r={119}
            fill="none"
            stroke="var(--bg-input)"
            strokeWidth={24}
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={119}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={24}
            strokeDasharray={sizeCircumference}
            strokeDashoffset={sizeCircumference * (1 - sizeFrac)}
            strokeLinecap="butt"
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
          />
          {/* Size marker dot */}
          <circle
            cx={CENTER + Math.cos(sizeAngleRad) * 119}
            cy={CENTER + Math.sin(sizeAngleRad) * 119}
            r={5}
            fill="#ffffff"
            stroke="rgba(0,0,0,0.45)"
            strokeWidth={1.5}
          />
        </svg>

        {/* Live size badge at top of outer ring */}
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[var(--bg-panel)]/90 border border-[var(--border-hairline)] font-mono-num text-[0.75rem] font-medium text-[var(--text-primary)] leading-none pointer-events-none">
          {size}px
        </div>

        {/* 2. Second Ring: Hue Wheel (r: 72..100) */}
        <div
          style={{
            inset: CENTER - R_HUE_MAX,
            background:
              'conic-gradient(from 0deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            WebkitMask: `radial-gradient(circle, transparent ${R_HUE_MIN}px, #000 ${R_HUE_MIN + 0.5}px, #000 ${R_HUE_MAX - 0.5}px, transparent ${R_HUE_MAX}px)`,
            mask: `radial-gradient(circle, transparent ${R_HUE_MIN}px, #000 ${R_HUE_MIN + 0.5}px, #000 ${R_HUE_MAX - 0.5}px, transparent ${R_HUE_MAX}px)`,
          }}
          className="absolute rounded-full pointer-events-none"
        />
        {/* Hue indicator dot */}
        <div
          style={{
            left: CENTER + Math.cos(hueAngleRad) * ((R_HUE_MIN + R_HUE_MAX) / 2),
            top: CENTER + Math.sin(hueAngleRad) * ((R_HUE_MIN + R_HUE_MAX) / 2),
          }}
          className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white border border-black/50 pointer-events-none"
        />

        {/* 3. Third Ring: Lightness Ring (r: 44..68) */}
        <div
          style={{
            inset: CENTER - R_LIGHT_MAX,
            background: `conic-gradient(from 0deg, hsl(${hue}, ${sat}%, 5%), hsl(${hue}, ${sat}%, 50%), hsl(${hue}, ${sat}%, 95%))`,
            WebkitMask: `radial-gradient(circle, transparent ${R_LIGHT_MIN}px, #000 ${R_LIGHT_MIN + 0.5}px, #000 ${R_LIGHT_MAX - 0.5}px, transparent ${R_LIGHT_MAX}px)`,
            mask: `radial-gradient(circle, transparent ${R_LIGHT_MIN}px, #000 ${R_LIGHT_MIN + 0.5}px, #000 ${R_LIGHT_MAX - 0.5}px, transparent ${R_LIGHT_MAX}px)`,
          }}
          className="absolute rounded-full pointer-events-none"
        />
        {/* Lightness indicator dot */}
        <div
          style={{
            left: CENTER + Math.cos(lightAngleRad) * ((R_LIGHT_MIN + R_LIGHT_MAX) / 2),
            top: CENTER + Math.sin(lightAngleRad) * ((R_LIGHT_MIN + R_LIGHT_MAX) / 2),
          }}
          className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white border border-black/50 pointer-events-none"
        />

        {/* 4. Innermost Hub: Quick Tools + Live Color Swatch */}
        <div
          style={{
            width: R_LIGHT_MIN * 2 - 4,
            height: R_LIGHT_MIN * 2 - 4,
          }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex flex-col items-center justify-center gap-1"
        >
          <div
            style={{ backgroundColor: currentHex }}
            title={`Color ${currentHex}`}
            className="w-4 h-4 rounded-full border border-[var(--border-strong)] shrink-0"
          />
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Brush"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => selectTool('brush')}
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                activeTool === 'brush'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Paintbrush size={12} />
            </button>
            <button
              type="button"
              title="Eraser"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => selectTool('eraser')}
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                activeTool === 'eraser'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eraser size={12} />
            </button>
            <button
              type="button"
              title="Eyedropper"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => selectTool('eyedropper')}
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                activeTool === 'eyedropper'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Pipette size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
