import React, { useEffect, useRef, useState } from 'react';
import { FillStyle } from '../engine/types';
import { KitColorToken, MATERIAL_3_KIT } from '../engine/kits';
import { SlidingSegmentedControl } from './Controls';
import { IconEyedropper } from './Icons';

export const ColorPickerPopover: React.FC<{
  color: string;
  opacity?: number;
  fill?: FillStyle;
  allowGradient?: boolean;
  headerLabel?: string;
  swatches?: KitColorToken[];
  actionLabel?: string;
  onAction?: () => void;
  onChangeColor: (hex: string) => void;
  onChangeOpacity?: (op: number) => void;
  onToggleFillType?: () => void;
  onSetFillType?: (nextType: FillStyle['type']) => void;
  onChangeFillPatch?: (patch: Partial<FillStyle>) => void;
  onChangeGradientEnd?: (hex: string) => void;
  onChangeGradientAngle?: (deg: number) => void;
  onEyedropper?: () => void;
  onClose: () => void;
}> = ({
  color,
  opacity = 1,
  fill,
  allowGradient,
  headerLabel,
  swatches,
  actionLabel,
  onAction,
  onChangeColor,
  onChangeOpacity,
  onToggleFillType,
  onSetFillType,
  onChangeFillPatch,
  onChangeGradientEnd,
  onChangeGradientAngle,
  onEyedropper,
  onClose,
}) => {
  const [activeStopIdx, setActiveStopIdx] = useState(0);
  const isGradient =
    fill && (fill.type === 'linear' || fill.type === 'radial' || fill.type === 'conic');
  const stops = isGradient && fill.gradientStops && fill.gradientStops.length >= 2
    ? fill.gradientStops
    : null;
  const safeStopIdx = stops ? Math.min(activeStopIdx, stops.length - 1) : 0;
  const activeColor = stops ? stops[safeStopIdx].color : color;

  const [hsv, setHsv] = useState(() => hexToHsv(activeColor));
  const [hexText, setHexText] = useState(activeColor.toUpperCase());
  const svPadRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHexText(activeColor.toUpperCase());
    setHsv(hexToHsv(activeColor));
  }, [activeColor]);

  const applyActiveColor = (hex: string) => {
    if (stops && onChangeFillPatch) {
      const nextStops = stops.map((s, idx) => (idx === safeStopIdx ? { ...s, color: hex } : s));
      onChangeFillPatch({
        gradientStops: nextStops,
        ...(safeStopIdx === 0 ? { color: hex } : {}),
      });
      if (safeStopIdx === 1 && onChangeGradientEnd) onChangeGradientEnd(hex);
    } else {
      onChangeColor(hex);
    }
  };

  const updateFromHsv = (h: number, s: number, v: number) => {
    const clampedH = ((h % 360) + 360) % 360;
    const clampedS = Math.max(0, Math.min(1, s));
    const clampedV = Math.max(0, Math.min(1, v));
    setHsv({ h: clampedH, s: clampedS, v: clampedV });
    const hex = hsvToHex(clampedH, clampedS, clampedV);
    setHexText(hex);
    applyActiveColor(hex);
  };

  const handleSvPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const pad = svPadRef.current;
    if (!pad) return;
    pad.setPointerCapture(e.pointerId);
    const apply = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
      updateFromHsv(hsv.h, s, v);
    };
    apply(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => apply(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const hueColor = hsvToHex(hsv.h, 1, 1);
  const paletteSwatches = swatches ?? MATERIAL_3_KIT.tokens;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="w-[19.6667rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] overflow-hidden"
    >
      {/* Mode bar or token header bar */}
      {allowGradient && fill && (onSetFillType || onToggleFillType) ? (
        <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 border-b border-[var(--border-hairline)]">
          {onSetFillType ? (
            <SlidingSegmentedControl
              size="sm"
              className="flex-1 min-w-0"
              value={fill.type === 'conic' ? 'linear' : fill.type}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'linear', label: 'Linear' },
                { value: 'radial', label: 'Radial' },
                { value: 'image', label: 'Image' },
              ]}
              onChange={(nextType) => {
                if (nextType !== fill.type) onSetFillType(nextType);
              }}
            />
          ) : (
            <SlidingSegmentedControl
              size="sm"
              className="w-32"
              value={fill.type}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'linear', label: 'Linear' },
              ]}
              onChange={(nextType) => {
                if (nextType !== fill.type) onToggleFillType?.();
              }}
            />
          )}
          {onEyedropper && (
            <button
              type="button"
              title="Eyedropper (I)"
              onClick={() => {
                onEyedropper();
                onClose();
              }}
              className="w-7 h-7 flex items-center justify-center rounded-[0.3333em] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] shrink-0"
            >
              <IconEyedropper />
            </button>
          )}
        </div>
      ) : headerLabel ? (
        <div className="flex items-center justify-between h-8 px-2.5 border-b border-[var(--border-hairline)] gap-2">
          <span className="text-[0.9167rem] font-medium text-[var(--text-primary)] truncate">
            {headerLabel}
          </span>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="h-5 px-2 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white text-[0.8333rem] font-medium shrink-0"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">{actionLabel}</span>
            </button>
          )}
        </div>
      ) : null}

      {fill?.type === 'image' ? (
        <div className="p-2.5 space-y-2.5">
          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file || !onChangeFillPatch) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  onChangeFillPatch({ type: 'image', imageSrc: reader.result });
                }
              };
              reader.readAsDataURL(file);
              e.target.value = '';
            }}
          />
          <div className="relative h-28 rounded-[0.4167em] border border-[var(--border-hairline)] bg-[var(--bg-input)] overflow-hidden flex items-center justify-center">
            {fill.imageSrc ? (
              <img
                src={fill.imageSrc}
                alt="Image fill preview"
                className={`w-full h-full ${
                  fill.imageScaleMode === 'fit' ? 'object-contain' : 'object-cover'
                }`}
              />
            ) : (
              <span className="text-[0.8333rem] text-[var(--text-muted)]">No image chosen</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => imgInputRef.current?.click()}
              className="flex-1 h-7 rounded-[0.3333em] flex items-center justify-center bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[0.875rem] font-medium"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">
                {fill.imageSrc ? 'Replace Image' : 'Choose Image'}
              </span>
            </button>
            <SlidingSegmentedControl
              size="sm"
              className="w-28"
              value={fill.imageScaleMode || 'fill'}
              options={[
                { value: 'fill', label: 'Fill' },
                { value: 'fit', label: 'Fit' },
                { value: 'tile', label: 'Tile' },
              ]}
              onChange={(m) => onChangeFillPatch?.({ imageScaleMode: m })}
            />
          </div>
          {onChangeOpacity && (
            <div className="flex items-center gap-2">
              <span className="text-[0.8333rem] text-[var(--text-muted)] w-8">Alpha</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(opacity * 100)}
                onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
                className="flex-1 accent-[var(--accent)]"
              />
              <span className="font-mono-num text-[0.8333rem] w-8 text-right text-[var(--text-secondary)]">
                {Math.round(opacity * 100)}%
              </span>
            </div>
          )}
        </div>
      ) : (
      <div className="p-2.5 space-y-2.5">
        {/* Gradient stops strip */}
        {stops && onChangeFillPatch && (
          <div className="space-y-1.5">
            <div
              className="h-4 rounded-full border border-[var(--border-hairline)] relative"
              style={{
                background: `linear-gradient(90deg, ${[...stops]
                  .sort((a, b) => a.offset - b.offset)
                  .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
                  .join(', ')})`,
              }}
            />
            <div className="flex items-center gap-1 flex-wrap">
              {stops.map((st, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveStopIdx(idx)}
                  className={`h-6 pl-1 pr-1.5 rounded-[0.3333em] inline-flex items-center gap-1 border text-[0.75rem] font-mono-num ${
                    safeStopIdx === idx
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span
                    style={{ backgroundColor: st.color }}
                    className="w-3 h-3 rounded-full border border-[var(--border-hairline)] shrink-0"
                  />
                  <span className="[text-box:trim-both_cap_alphabetic]">{Math.round(st.offset * 100)}%</span>
                </button>
              ))}
              <button
                type="button"
                title="Add Color Stop"
                onClick={() => {
                  const midOffset = 0.5;
                  const nextStops = [...stops, { offset: midOffset, color: activeColor }].sort(
                    (a, b) => a.offset - b.offset
                  );
                  onChangeFillPatch({ gradientStops: nextStops });
                  setActiveStopIdx(nextStops.findIndex((s) => s.offset === midOffset));
                }}
                className="w-6 h-6 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem]"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">+</span>
              </button>
              {stops.length > 2 && (
                <button
                  type="button"
                  title="Remove Active Stop"
                  onClick={() => {
                    const nextStops = stops.filter((_, i) => i !== safeStopIdx);
                    onChangeFillPatch({ gradientStops: nextStops });
                    setActiveStopIdx(Math.max(0, safeStopIdx - 1));
                  }}
                  className="w-6 h-6 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[#DC2626] hover:text-[#DC2626] text-[0.875rem]"
                >
                  <span className="[text-box:trim-both_cap_alphabetic]">−</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[0.8333rem] text-[var(--text-muted)] w-8">Stop</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(stops[safeStopIdx].offset * 100)}
                onChange={(e) => {
                  const nextOff = Number(e.target.value) / 100;
                  const nextStops = stops.map((s, i) =>
                    i === safeStopIdx ? { ...s, offset: nextOff } : s
                  );
                  onChangeFillPatch({ gradientStops: nextStops });
                }}
                className="flex-1 accent-[var(--accent)]"
              />
              <span className="font-mono-num text-[0.8333rem] w-8 text-right text-[var(--text-secondary)]">
                {Math.round(stops[safeStopIdx].offset * 100)}%
              </span>
            </div>
          </div>
        )}

        {/* 2D Saturation / Value Pad */}
        <div
          ref={svPadRef}
          onPointerDown={handleSvPointer}
          style={{ backgroundColor: hueColor }}
          className="relative w-full h-32 rounded-[0.4167em] cursor-crosshair overflow-hidden border border-[var(--border-hairline)]"
        >
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))' }}
          />
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' }}
          />
          <div
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)] pointer-events-none"
          />
        </div>

        {/* Hue slider */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={359}
            value={Math.round(hsv.h)}
            onChange={(e) => updateFromHsv(Number(e.target.value), hsv.s, hsv.v)}
            style={{
              background:
                'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-white"
          />
          {onChangeOpacity && (
            <div className="flex items-center gap-2">
              <span className="text-[0.8333rem] text-[var(--text-muted)] w-8">Alpha</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(opacity * 100)}
                onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
                className="flex-1 accent-[var(--accent)]"
              />
              <span className="font-mono-num text-[0.8333rem] w-8 text-right text-[var(--text-secondary)]">
                {Math.round(opacity * 100)}%
              </span>
            </div>
          )}
        </div>

        {/* Hex input */}
        <div className="flex items-center gap-1.5">
          <div
            style={{ backgroundColor: activeColor }}
            className="w-7 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] shrink-0"
          />
          <input
            type="text"
            value={hexText}
            onChange={(e) => {
              const raw = e.target.value.toUpperCase();
              setHexText(raw);
              if (/^#[0-9A-F]{6}$/.test(raw)) {
                applyActiveColor(raw);
              }
            }}
            className="flex-1 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] font-mono-num text-[0.9167rem] outline-none"
          />
        </div>

        {/* Gradient angle (linear / conic) */}
        {(fill?.type === 'linear' || fill?.type === 'conic') && onChangeGradientAngle && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <span className="text-[0.8333rem] text-[var(--text-muted)] w-8">Angle</span>
            <input
              type="range"
              min={0}
              max={360}
              value={fill.gradientAngle ?? 135}
              onChange={(e) => onChangeGradientAngle(Number(e.target.value))}
              className="flex-1 accent-[var(--accent)]"
            />
            <span className="font-mono-num text-[0.8333rem] w-8 text-right text-[var(--text-secondary)]">
              {fill.gradientAngle ?? 135}°
            </span>
          </div>
        )}
      </div>
      )}

      {/* Full-width divider */}
      <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

      {/* Quick tonal swatches */}
      {paletteSwatches.length > 0 && (
        <div className="p-2.5 grid grid-cols-7 gap-1">
          {paletteSwatches.map((t) => (
            <button
              key={t.role}
              type="button"
              title={`${t.name} (${t.hex})`}
              onClick={() => applyActiveColor(t.hex)}
              style={{ backgroundColor: t.hex }}
              className="h-5 rounded-[0.25em] border border-[var(--border-hairline)] hover:border-[var(--accent)]"
            />
          ))}
        </div>
      )}
    </div>
  );
};


function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '00', 16) / 255;
  const g = parseInt(clean.slice(2, 4) || '00', 16) / 255;
  const b = parseInt(clean.slice(4, 6) || '00', 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

