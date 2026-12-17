import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadPreferences } from '../engine/preferences';
import { FillStyle } from '../engine/types';
import { KitColorToken, MATERIAL_3_KIT } from '../engine/kits';
import { SlidingSegmentedControl } from './Controls';
import { IconEyedropper } from './Icons';
import { Slider } from './ui';

type ColorInputFormat = 'hex' | 'rgb' | 'hsv' | 'hsl';

const CHECKER_BG =
  'repeating-conic-gradient(rgba(128,134,148,0.28) 0% 25%, transparent 0% 50%) 0 0 / 8px 8px';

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
  const [inputFormat, setInputFormat] = useState<ColorInputFormat>('hex');
  const [draggingBar, setDraggingBar] = useState<'sv' | 'hue' | 'alpha' | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [viewportClamp, setViewportClamp] = useState({ x: 0, y: 0 });
  const [isDraggingPopover, setIsDraggingPopover] = useState(false);
  const [stopMenu, setStopMenu] = useState<{ idx: number; left: number; top: number } | null>(null);
  const isGradient =
    fill && (fill.type === 'linear' || fill.type === 'radial' || fill.type === 'conic');
  const stops =
    isGradient && fill.gradientStops && fill.gradientStops.length >= 2
      ? fill.gradientStops
      : null;
  const safeStopIdx = stops ? Math.min(activeStopIdx, stops.length - 1) : 0;
  const activeColor = stops ? stops[safeStopIdx].color : color;

  const [hsv, setHsv] = useState(() => hexToHsv(activeColor));
  const [hexText, setHexText] = useState(activeColor.toUpperCase());
  const popoverRef = useRef<HTMLDivElement>(null);
  const svPadRef = useRef<HTMLDivElement>(null);
  const hueBarRef = useRef<HTMLDivElement>(null);
  const alphaBarRef = useRef<HTMLDivElement>(null);
  const gradBarRef = useRef<HTMLDivElement>(null);
  const hexInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHexText(activeColor.toUpperCase());
    setHsv((prev) => {
      const next = hexToHsv(activeColor);
      return next.s === 0 || next.v === 0 ? { ...next, h: prev.h } : next;
    });
  }, [activeColor]);

  // Keep ColorPickerPopover card fully inside the viewport on open or mode change
  useLayoutEffect(() => {
    const el = popoverRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    let dx = 0;
    let dy = 0;
    if (rect.right > window.innerWidth - pad) dx -= rect.right - (window.innerWidth - pad);
    if (rect.left + dx < pad) dx += pad - (rect.left + dx);
    if (rect.bottom > window.innerHeight - pad) dy -= rect.bottom - (window.innerHeight - pad);
    if (rect.top + dy < pad) dy += pad - (rect.top + dy);
    if (dx !== 0 || dy !== 0) {
      setViewportClamp((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    }
  }, [fill?.type]);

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

  const startBarDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    barKind: 'hue' | 'alpha',
    ref: React.RefObject<HTMLDivElement | null>,
    onFraction: (frac: number) => void
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const bar = ref.current;
    if (!bar) return;
    setDraggingBar(barKind);
    bar.setPointerCapture(e.pointerId);
    const apply = (clientX: number) => {
      const rect = bar.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      onFraction(frac);
    };
    apply(e.clientX);
    const onMove = (ev: PointerEvent) => apply(ev.clientX);
    const onUp = () => {
      setDraggingBar(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSvPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const pad = svPadRef.current;
    if (!pad) return;
    setDraggingBar('sv');
    pad.setPointerCapture(e.pointerId);
    const apply = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const s = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / Math.max(1, rect.height)));
      updateFromHsv(hsv.h, s, v);
    };
    apply(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => apply(ev.clientX, ev.clientY);
    const onUp = () => {
      setDraggingBar(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handlePopoverPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setStopMenu(null);
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, label, [data-interactive="true"]')) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const initOffset = { ...dragOffset };
    setIsDraggingPopover(true);
    const onMove = (ev: PointerEvent) => {
      setDragOffset({
        x: initOffset.x + (ev.clientX - startX),
        y: initOffset.y + (ev.clientY - startY),
      });
    };
    const onUp = () => {
      setIsDraggingPopover(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Photoshop-style gradient bar: click to add stop, drag handle to move, drag away vertically to remove
  const handleGradientBarClick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stops || !onChangeFillPatch || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-grad-stop="true"]')) return;
    const bar = gradBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const offset = Number(
      Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))).toFixed(2)
    );
    const newStop = { offset, color: activeColor };
    const nextStops = [...stops, newStop];
    onChangeFillPatch({ gradientStops: nextStops });
    setActiveStopIdx(nextStops.length - 1);
  };

  const handleStopDrag = (e: React.PointerEvent<HTMLButtonElement>, idx: number) => {
    if (!stops || !onChangeFillPatch || e.button !== 0) return;
    e.stopPropagation();
    setActiveStopIdx(idx);
    const bar = gradBarRef.current;
    if (!bar) return;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    let deleted = false;

    const onMove = (ev: PointerEvent) => {
      if (deleted) return;
      if (stops.length > 2 && Math.abs(ev.clientY - startY) > 30) {
        deleted = true;
        const nextStops = stops.filter((_, i) => i !== idx);
        onChangeFillPatch({ gradientStops: nextStops });
        setActiveStopIdx(Math.max(0, idx - 1));
        return;
      }
      const rect = bar.getBoundingClientRect();
      const offset = Number(
        Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width))).toFixed(2)
      );
      const nextStops = stops.map((s, i) => (i === idx ? { ...s, offset } : s));
      onChangeFillPatch({ gradientStops: nextStops });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const hueColor = hsvToHex(hsv.h, 1, 1);
  const rgb = hexToRgb(activeColor);
  const hsl = hsvToHsl(hsv.h, hsv.s, hsv.v);
  const paletteSwatches = swatches ?? MATERIAL_3_KIT.tokens;

  const renderAlphaBar = () =>
    onChangeOpacity ? (
      <div
        ref={alphaBarRef}
        data-interactive="true"
        onPointerDown={(e) =>
          startBarDrag(e, 'alpha', alphaBarRef, (frac) => onChangeOpacity(Number(frac.toFixed(2))))
        }
        aria-label="Alpha"
        style={{ background: CHECKER_BG }}
        className="relative w-full h-4 rounded-[0.3333em] border border-[var(--border-hairline)] cursor-pointer select-none touch-none"
      >
        <div
          className="absolute inset-0 rounded-[0.3333em] pointer-events-none"
          style={{
            background: `linear-gradient(to right, transparent, ${activeColor})`,
          }}
        />
        <div
          aria-hidden="true"
          style={{ left: `calc(7px + (100% - 14px) * ${opacity})` }}
          className={`absolute top-0.5 bottom-0.5 w-2.5 -translate-x-1/2 rounded-[0.2em] bg-white border border-black/50 shadow-[0_1px_3px_rgba(0,0,0,0.55)] pointer-events-none transition-transform duration-100 ${
            draggingBar === 'alpha' ? 'scale-110 ring-2 ring-[var(--accent)]' : ''
          }`}
        />
      </div>
    ) : null;

  return (
    <div
      ref={popoverRef}
      onPointerDown={handlePopoverPointerDown}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        transform: `translate3d(${dragOffset.x + viewportClamp.x}px, ${dragOffset.y + viewportClamp.y}px, 0)`,
      }}
      className={`relative w-[21rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] cursor-grab active:cursor-grabbing transition-opacity duration-100 ${
        isDraggingPopover ? 'opacity-50' : 'opacity-100'
      }`}
    >
      {/* Mode bar or token header bar */}
      {allowGradient && fill && (onSetFillType || onToggleFillType) ? (
        <div className="flex items-center justify-between gap-1.5 px-3 py-2 border-b border-[var(--border-hairline)]">
          {onEyedropper && (
            <button
              type="button"
              title="Eyedropper (I)"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                onEyedropper();
                if (loadPreferences().closePickerOnEyedropper) {
                  onClose();
                }
              }}
              className="w-7 h-7 flex items-center justify-center rounded-[0.3333em] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] shrink-0"
            >
              <IconEyedropper />
            </button>
          )}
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
        </div>
      ) : headerLabel ? (
        <div className="flex items-center justify-between h-8 px-3 border-b border-[var(--border-hairline)] gap-2">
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
        <div className="p-3 space-y-3">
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
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            style={{ background: CHECKER_BG }}
            className="group relative w-full h-32 rounded-[0.4167em] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center cursor-pointer hover:brightness-75 transition-[filter] duration-150"
          >
            {fill.imageSrc ? (
              <>
                <img
                  src={fill.imageSrc}
                  alt="Image fill preview"
                  className={`w-full h-full ${
                    fill.imageScaleMode === 'fit' ? 'object-contain' : 'object-cover'
                  }`}
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white text-[0.875rem] font-medium opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  Choose Image
                </span>
              </>
            ) : (
              <>
                <span className="text-[0.8333rem] text-[var(--text-muted)] px-3 text-center group-hover:hidden">
                  No image chosen, click here to import
                </span>
                <span className="text-[0.875rem] font-medium text-[var(--text-primary)] hidden group-hover:inline">
                  Choose Image
                </span>
              </>
            )}
          </button>
          <SlidingSegmentedControl
            size="sm"
            value={fill.imageScaleMode || 'fill'}
            options={[
              { value: 'fill', label: 'Fill' },
              { value: 'fit', label: 'Fit' },
              { value: 'tile', label: 'Tile' },
            ]}
            onChange={(m) => onChangeFillPatch?.({ imageScaleMode: m })}
          />
          {renderAlphaBar()}
        </div>
      ) : (
        <div className="p-3 space-y-3">
          {/* Photoshop-style Interactive Gradient Stop Bar */}
          {stops && onChangeFillPatch && (
            <div className="pb-3.5">
              <div
                ref={gradBarRef}
                data-interactive="true"
                onPointerDown={handleGradientBarClick}
                title="Click bar to add stop; drag handles to move; right-click for options"
                style={{ background: CHECKER_BG }}
                className="relative h-6 rounded-[0.3333em] border border-[var(--border-hairline)] cursor-crosshair select-none"
              >
                <div
                  className="absolute inset-0 rounded-[0.3333em] pointer-events-none"
                  style={{
                    background: `linear-gradient(90deg, ${[...stops]
                      .sort((a, b) => a.offset - b.offset)
                      .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
                      .join(', ')})`,
                  }}
                />
                {stops.map((st, idx) => {
                  const isSel = safeStopIdx === idx;
                  const pct = Math.max(0, Math.min(100, st.offset * 100));
                  return (
                    <button
                      key={idx}
                      type="button"
                      data-grad-stop="true"
                      onPointerDown={(e) => handleStopDrag(e, idx)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const box = popoverRef.current?.getBoundingClientRect();
                        setActiveStopIdx(idx);
                        setStopMenu({
                          idx,
                          left: box ? e.clientX - box.left : 16,
                          top: box ? e.clientY - box.top : 64,
                        });
                      }}
                      onKeyDown={(e) => {
                        if ((e.key === 'Delete' || e.key === 'Backspace') && stops.length > 2) {
                          e.preventDefault();
                          const nextStops = stops.filter((_, i) => i !== idx);
                          onChangeFillPatch({ gradientStops: nextStops });
                          setActiveStopIdx(Math.max(0, idx - 1));
                        }
                      }}
                      title={`${Math.round(pct)}% (${st.color}) — right-click for Edit / Delete`}
                      style={{ left: `calc(7px + (100% - 14px) * ${st.offset})` }}
                      className="absolute -bottom-4 -translate-x-1/2 flex flex-col items-center cursor-ew-resize focus:outline-none"
                    >
                      <span
                        className={`w-0 h-0 border-l-[5px] border-r-[5px] border-b-[5px] border-l-transparent border-r-transparent drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)] ${
                          isSel ? 'border-b-[var(--accent)]' : 'border-b-white'
                        }`}
                      />
                      <span
                        style={{ backgroundColor: st.color }}
                        className={`w-3.5 h-3.5 rounded-[0.2em] border border-white shadow-[0_0_0_1px_rgba(0,0,0,0.7),0_2px_4px_rgba(0,0,0,0.55)] ${
                          isSel ? 'ring-2 ring-[var(--accent)]' : ''
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2D Saturation / Value Pad */}
          <div
            ref={svPadRef}
            data-interactive="true"
            onPointerDown={handleSvPointer}
            style={{ backgroundColor: hueColor }}
            className="relative w-full h-40 rounded-[0.4167em] cursor-crosshair overflow-hidden border border-[var(--border-hairline)] select-none touch-none"
          >
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))' }}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' }}
            />
            <div
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_1px_3px_rgba(0,0,0,0.65),0_0_0_1px_rgba(0,0,0,0.45)] pointer-events-none transition-transform duration-100 ${
                draggingBar === 'sv' ? 'scale-125' : ''
              }`}
            />
          </div>

          {/* Rectangular Hue Bar */}
          <div
            ref={hueBarRef}
            data-interactive="true"
            onPointerDown={(e) =>
              startBarDrag(e, 'hue', hueBarRef, (frac) =>
                updateFromHsv(Math.round(frac * 359), hsv.s, hsv.v)
              )
            }
            aria-label="Hue"
            style={{
              background:
                'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="relative w-full h-4 rounded-[0.3333em] border border-[var(--border-hairline)] cursor-pointer select-none touch-none"
          >
            <div
              aria-hidden="true"
              style={{ left: `calc(7px + (100% - 14px) * ${hsv.h / 359})` }}
              className={`absolute top-0.5 bottom-0.5 w-2.5 -translate-x-1/2 rounded-[0.2em] bg-white border border-black/50 shadow-[0_1px_3px_rgba(0,0,0,0.55)] pointer-events-none transition-transform duration-100 ${
                draggingBar === 'hue' ? 'scale-110 ring-2 ring-[var(--accent)]' : ''
              }`}
            />
          </div>

          {/* Rectangular Checkerboard Alpha Bar (no label or readout) */}
          {renderAlphaBar()}

          {/* Format switcher (HEX / RGB / HSV / HSL) */}
          <SlidingSegmentedControl
            size="sm"
            value={inputFormat}
            options={[
              { value: 'hex', label: 'HEX' },
              { value: 'rgb', label: 'RGB' },
              { value: 'hsv', label: 'HSV' },
              { value: 'hsl', label: 'HSL' },
            ]}
            onChange={setInputFormat}
          />

          {/* Color Value Inputs */}
          <div className="flex items-center gap-1.5">
            <div
              style={{ background: CHECKER_BG }}
              className="w-7 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] overflow-hidden shrink-0"
            >
              <div
                style={{ backgroundColor: activeColor, opacity }}
                className="w-full h-full"
              />
            </div>

            {inputFormat === 'hex' && (
              <input
                ref={hexInputRef}
                type="text"
                aria-label="Hex color"
                value={hexText}
                onChange={(e) => {
                  const raw = e.target.value.toUpperCase();
                  setHexText(raw);
                  if (/^#[0-9A-F]{6}$/.test(raw)) {
                    applyActiveColor(raw);
                  }
                }}
                className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] font-mono-num text-[0.875rem] outline-none"
              />
            )}

            {inputFormat === 'rgb' && (
              <div className="flex-1 grid grid-cols-3 gap-1 min-w-0">
                {(
                  [
                    { label: 'R', val: rgb.r, max: 255, set: (v: number) => rgbToHex(v, rgb.g, rgb.b) },
                    { label: 'G', val: rgb.g, max: 255, set: (v: number) => rgbToHex(rgb.r, v, rgb.b) },
                    { label: 'B', val: rgb.b, max: 255, set: (v: number) => rgbToHex(rgb.r, rgb.g, v) },
                  ] as const
                ).map((ch) => (
                  <NumericChannel
                    key={ch.label}
                    label={ch.label}
                    value={ch.val}
                    max={ch.max}
                    onChange={(v) => applyActiveColor(ch.set(v))}
                  />
                ))}
              </div>
            )}

            {inputFormat === 'hsv' && (
              <div className="flex-1 grid grid-cols-3 gap-1 min-w-0">
                <NumericChannel
                  label="H"
                  value={Math.round(hsv.h)}
                  max={359}
                  onChange={(v) => updateFromHsv(v, hsv.s, hsv.v)}
                />
                <NumericChannel
                  label="S"
                  value={Math.round(hsv.s * 100)}
                  max={100}
                  onChange={(v) => updateFromHsv(hsv.h, v / 100, hsv.v)}
                />
                <NumericChannel
                  label="V"
                  value={Math.round(hsv.v * 100)}
                  max={100}
                  onChange={(v) => updateFromHsv(hsv.h, hsv.s, v / 100)}
                />
              </div>
            )}

            {inputFormat === 'hsl' && (
              <div className="flex-1 grid grid-cols-3 gap-1 min-w-0">
                <NumericChannel
                  label="H"
                  value={hsl.h}
                  max={359}
                  onChange={(v) => {
                    const next = hslToHsv(v, hsl.s, hsl.l);
                    updateFromHsv(next.h, next.s, next.v);
                  }}
                />
                <NumericChannel
                  label="S"
                  value={hsl.s}
                  max={100}
                  onChange={(v) => {
                    const next = hslToHsv(hsl.h, v, hsl.l);
                    updateFromHsv(next.h, next.s, next.v);
                  }}
                />
                <NumericChannel
                  label="L"
                  value={hsl.l}
                  max={100}
                  onChange={(v) => {
                    const next = hslToHsv(hsl.h, hsl.s, v);
                    updateFromHsv(next.h, next.s, next.v);
                  }}
                />
              </div>
            )}
          </div>

          {/* Gradient angle (linear / conic) */}
          {(fill?.type === 'linear' || fill?.type === 'conic') && onChangeGradientAngle && (
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[0.8333rem] text-[var(--text-muted)] w-9 shrink-0">Angle</span>
              <Slider
                compact
                ariaLabel="Gradient Angle"
                min={0}
                max={360}
                value={fill.gradientAngle ?? 135}
                onChange={onChangeGradientAngle}
                className="flex-1 min-w-0"
              />
              <span className="font-mono-num text-[0.8333rem] w-8 text-right text-[var(--text-secondary)] shrink-0">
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
      {/* Stop right-click context menu (Edit & Delete only) */}
      {stopMenu && stops && onChangeFillPatch && (
        <div
          style={{ left: stopMenu.left, top: stopMenu.top }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-50 w-28 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.5em] py-1"
        >
          <button
            type="button"
            onClick={() => {
              setActiveStopIdx(stopMenu.idx);
              setInputFormat('hex');
              setStopMenu(null);
              window.requestAnimationFrame(() => hexInputRef.current?.focus());
            }}
            className="w-full h-7 px-2.5 flex items-center text-[0.875rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Edit</span>
          </button>
          <button
            type="button"
            disabled={stops.length <= 2}
            onClick={() => {
              if (stops.length > 2) {
                const nextStops = stops.filter((_, i) => i !== stopMenu.idx);
                onChangeFillPatch({ gradientStops: nextStops });
                setActiveStopIdx(Math.max(0, stopMenu.idx - 1));
              }
              setStopMenu(null);
            }}
            className="w-full h-7 px-2.5 flex items-center text-[0.875rem] text-red-500 hover:bg-red-500/10 disabled:opacity-35 disabled:pointer-events-none"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Delete</span>
          </button>
        </div>
      )}
    </div>
  );
};

const NumericChannel: React.FC<{
  label: string;
  value: number;
  max: number;
  onChange: (val: number) => void;
}> = ({ label, value, max, onChange }) => (
  <label className="flex items-center h-7 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)] gap-1 min-w-0">
    <span className="text-[0.75rem] text-[var(--text-muted)] shrink-0">{label}</span>
    <input
      type="number"
      min={0}
      max={max}
      value={value}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (!Number.isNaN(n)) onChange(Math.max(0, Math.min(max, Math.round(n))));
      }}
      className="w-full min-w-0 bg-transparent font-mono-num text-[0.8125rem] text-right outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
    />
  </label>
);

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2) || '00', 16),
    g: parseInt(clean.slice(2, 4) || '00', 16),
    b: parseInt(clean.slice(4, 6) || '00', 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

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

function hsvToHsl(h: number, s: number, v: number): { h: number; s: number; l: number } {
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return {
    h: Math.round(h),
    s: Math.round(sl * 100),
    l: Math.round(l * 100),
  };
}

function hslToHsv(h: number, sPct: number, lPct: number): { h: number; s: number; v: number } {
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const v = l + s * Math.min(l, 1 - l);
  const sv = v === 0 ? 0 : 2 * (1 - l / v);
  return { h: ((h % 360) + 360) % 360, s: sv, v };
}
