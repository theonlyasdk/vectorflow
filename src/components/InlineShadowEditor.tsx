import React, { useRef } from 'react';
import { DropShadowEffect } from '../engine/types';
import { Slider } from './ui';
import { NumberField } from './NumberField';

const M3_ELEVATIONS: { label: string; x: number; y: number; blur: number; opacity: number }[] = [
  { label: 'L1', x: 0, y: 1, blur: 3, opacity: 0.14 },
  { label: 'L2', x: 0, y: 3, blur: 6, opacity: 0.16 },
  { label: 'L3', x: 0, y: 6, blur: 12, opacity: 0.18 },
  { label: 'L4', x: 0, y: 10, blur: 20, opacity: 0.2 },
  { label: 'L5', x: 0, y: 16, blur: 30, opacity: 0.24 },
];

export const InlineShadowEditor: React.FC<{
  shadow: DropShadowEffect;
  onChange: (next: DropShadowEffect, commit: boolean) => void;
}> = ({ shadow, onChange }) => {
  const padRef = useRef<HTMLDivElement>(null);

  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pad = padRef.current;
    if (!pad) return;
    pad.setPointerCapture(e.pointerId);
    const compute = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
      return { x: Math.round(nx * 24), y: Math.round(ny * 24) };
    };
    const initial = compute(e.clientX, e.clientY);
    onChange({ ...shadow, ...initial }, false);

    const onMove = (ev: PointerEvent) => {
      const pos = compute(ev.clientX, ev.clientY);
      onChange({ ...shadow, ...pos }, false);
    };
    const onUp = (ev: PointerEvent) => {
      const pos = compute(ev.clientX, ev.clientY);
      onChange({ ...shadow, ...pos }, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const dotLeft = 50 + Math.max(-24, Math.min(24, shadow.x)) * (50 / 24);
  const dotTop = 50 + Math.max(-24, Math.min(24, shadow.y)) * (50 / 24);

  return (
    <div className="p-2 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
      {/* 2D Offset Pad + X / Y numeric inputs */}
      <div className="flex items-center gap-2">
        <div
          ref={padRef}
          onPointerDown={handlePadDown}
          title="Drag shadow offset (X / Y)"
          className="relative w-16 h-16 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] cursor-crosshair shrink-0"
        >
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--border-hairline)]" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-[var(--border-hairline)]" />
          <div
            style={{ left: `${dotLeft}%`, top: `${dotTop}%`, transform: 'translate(-50%,-50%)' }}
            className="absolute w-2.5 h-2.5 rounded-full bg-[var(--accent)] border border-white shadow-xs pointer-events-none"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <NumberField
            prefix="X"
            title="Shadow X Offset"
            min={-120}
            max={120}
            value={shadow.x}
            onChange={(v) => onChange({ ...shadow, x: v }, false)}
            onCommit={(v) => onChange({ ...shadow, x: v }, true)}
          />
          <NumberField
            prefix="Y"
            title="Shadow Y Offset"
            min={-120}
            max={120}
            value={shadow.y}
            onChange={(v) => onChange({ ...shadow, y: v }, false)}
            onCommit={(v) => onChange({ ...shadow, y: v }, true)}
          />
        </div>
      </div>

      {/* Blur & Alpha sliders */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="w-8 text-[0.8333rem] text-[var(--text-secondary)]">Blur</span>
          <Slider
            compact
            ariaLabel="Blur"
            min={0}
            max={64}
            value={shadow.blur}
            onChange={(val) => onChange({ ...shadow, blur: val }, false)}
            onCommit={() => onChange(shadow, true)}
            className="flex-1 min-w-0"
          />
          <span className="w-7 text-right font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
            {shadow.blur}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-8 text-[0.8333rem] text-[var(--text-secondary)]">Alpha</span>
          <Slider
            compact
            ariaLabel="Alpha"
            min={0}
            max={100}
            value={Math.round(shadow.opacity * 100)}
            onChange={(val) => onChange({ ...shadow, opacity: val / 100 }, false)}
            onCommit={() => onChange(shadow, true)}
            className="flex-1 min-w-0"
          />
          <span className="w-7 text-right font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
            {Math.round(shadow.opacity * 100)}%
          </span>
        </div>
      </div>

      {/* M3 Elevation Level presets */}
      <div className="space-y-1">
        <span className="block text-[0.75rem] text-[var(--text-muted)]">Elevation Presets</span>
        <div className="grid grid-cols-5 gap-1">
          {M3_ELEVATIONS.map((el, idx) => {
            const isMatched =
              shadow.x === el.x &&
              shadow.y === el.y &&
              shadow.blur === el.blur &&
              Math.abs(shadow.opacity - el.opacity) < 0.02;
            return (
              <button
                key={el.label}
                type="button"
                title={`Elevation Level ${idx + 1} (Y: ${el.y}, Blur: ${el.blur})`}
                onClick={() => onChange({ ...shadow, x: el.x, y: el.y, blur: el.blur, opacity: el.opacity }, true)}
                className={`h-6 rounded-[0.3333em] flex items-center justify-center font-mono-num text-[0.8333rem] border active:bg-[var(--accent)] active:text-white ${
                  isMatched
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-medium'
                    : 'bg-[var(--bg-panel)] border-[var(--border-hairline)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                }`}
              >
                <span className="[text-box:trim-both_cap_alphabetic]">{el.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

