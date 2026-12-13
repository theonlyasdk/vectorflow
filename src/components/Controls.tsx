import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { DropShadowEffect, FillStyle } from '../engine/types';
import { KitColorToken, MATERIAL_3_KIT } from '../engine/kits';
import { NumberField } from './NumberField';
import { IconCheck, IconChevronDown, IconEyedropper } from './Icons';

/* -------------------------------------------------------------------------- */
/* 1. CUSTOM CHECKBOX (Apple-style rounded square + optically centered check) */
/* -------------------------------------------------------------------------- */
export const CustomCheckbox: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  title?: string;
  className?: string;
}> = ({ checked, onChange, label, title, className = '' }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    title={title || label}
    onClick={() => onChange(!checked)}
    className={`inline-flex items-center gap-2 text-left cursor-pointer select-none group ${className}`}
  >
    <span
      className={`w-[1.5rem] h-[1.5rem] rounded-[0.4167em] flex items-center justify-center shrink-0 ${
        checked
          ? 'bg-[var(--accent)] text-white'
          : 'bg-[var(--bg-active)] text-transparent'
      }`}
    >
      <Check
        size={12}
        strokeWidth={2.75}
        className={checked ? 'block opacity-100' : 'block opacity-0'}
      />
    </span>
    {label && (
      <span className="text-[0.9167rem] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] leading-none [text-box:trim-both_cap_alphabetic]">
        {label}
      </span>
    )}
  </button>
);

/* -------------------------------------------------------------------------- */
/* 2. CUSTOM DROPDOWN (Instant open, fade close, icon support)                */
/* -------------------------------------------------------------------------- */
export interface CustomSelectOption<T extends string | number = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  meta?: string;
  disabled?: boolean;
  onDelete?: () => void;
  deleteTitle?: string;
}

export function CustomSelect<T extends string | number>({
  value,
  options,
  onChange,
  title,
  disabled = false,
  className = '',
  triggerClassName = '',
  triggerBadge,
  onContextMenu,
  align = 'left',
}: {
  value: T;
  options: CustomSelectOption<T>[];
  onChange: (val: T) => void;
  title?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  triggerBadge?: React.ReactNode;
  onContextMenu?: React.MouseEventHandler<HTMLButtonElement>;
  align?: 'left' | 'right';
}) {
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const [openUpward, setOpenUpward] = useState<boolean>(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const openMenu = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    window.dispatchEvent(new CustomEvent('vectorflow:close-menus', { detail: menuId }));
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) {
      const estMenuH = Math.min(224, options.length * 28 + 8);
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      setOpenUpward(spaceBelow < estMenuH && spaceAbove > spaceBelow);
    } else {
      setOpenUpward(false);
    }
    setPhase('open');
  };

  const closeMenu = () => {
    if (phase !== 'open') return;
    setPhase('closing');
    timerRef.current = window.setTimeout(() => {
      setPhase('closed');
    }, 130);
  };

  useLayoutEffect(() => {
    if (phase !== 'open' || !rootRef.current || !menuRef.current) return;
    const menuEl = menuRef.current;
    const triggerRect = rootRef.current.getBoundingClientRect();
    const selectedEl = selectedItemRef.current;
    if (selectedEl && menuEl.scrollHeight > menuEl.clientHeight) {
      menuEl.scrollTop = Math.max(
        0,
        selectedEl.offsetTop + selectedEl.offsetHeight / 2 - menuEl.clientHeight / 2
      );
    }
    const menuRect = menuEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - triggerRect.bottom - 8;
    const spaceAbove = triggerRect.top - 8;
    setOpenUpward(spaceBelow < menuRect.height && spaceAbove > spaceBelow);
  }, [phase, value, options.length]);

  useEffect(() => {
    const onGlobalClose = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== menuId) {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        setPhase('closed');
      }
    };
    window.addEventListener('vectorflow:close-menus', onGlobalClose);
    return () => window.removeEventListener('vectorflow:close-menus', onGlobalClose);
  }, [menuId]);

  useEffect(() => {
    if (phase === 'closed') return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [phase]);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const current = options.find((o) => o.value === value) || options[0];

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        title={title}
        disabled={disabled}
        onContextMenu={onContextMenu}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          e.preventDefault();
          if (phase === 'open') closeMenu();
          else openMenu();
        }}
        className={
          triggerClassName ||
          'w-full h-7 pl-2 pr-1 flex items-center justify-between gap-1.5 bg-[var(--bg-input)] border border-transparent hover:border-[var(--border-hairline)] focus-visible:border-[var(--accent)] rounded-[0.3333em] text-[0.9167rem] text-[var(--text-primary)] disabled:opacity-55 disabled:pointer-events-none'
        }
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {current?.icon && <span className="shrink-0 text-[var(--text-secondary)]">{current.icon}</span>}
          <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
            {current?.label ?? ''}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {triggerBadge}
          <IconChevronDown className="text-[var(--text-muted)]" />
        </span>
      </button>

      {phase !== 'closed' && (
        <div
          ref={menuRef}
          className={`absolute ${
            openUpward ? 'bottom-[calc(100%+4px)]' : 'top-[calc(100%+4px)]'
          } ${
            align === 'right' ? 'right-0' : 'left-0'
          } min-w-full w-max max-w-[20rem] max-h-56 overflow-y-auto panel-scroll bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.5em] py-1 z-50 ${
            phase === 'closing' ? 'menu-closing' : 'menu-open'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                ref={active ? selectedItemRef : undefined}
                type="button"
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  closeMenu();
                }}
                className={`group w-full h-7 px-2 flex items-center justify-between gap-2 text-[0.9167rem] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white disabled:opacity-45 disabled:pointer-events-none ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {opt.icon ? (
                    <span className="shrink-0">{opt.icon}</span>
                  ) : (
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      {active && <IconCheck />}
                    </span>
                  )}
                  <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                    {opt.label}
                  </span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {opt.meta && (
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] [text-box:trim-both_cap_alphabetic]">
                      {opt.meta}
                    </span>
                  )}
                  {opt.onDelete && (
                    <span
                      role="button"
                      tabIndex={-1}
                      title={opt.deleteTitle || 'Delete'}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        opt.onDelete?.();
                      }}
                      className="w-5 h-5 rounded-[0.25em] flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-opacity"
                    >
                      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 3.2h8M4.5 3.2V2.1a.6.6 0 0 1 .6-.6h1.8a.6.6 0 0 1 .6.6v1.1M3.2 3.2l.5 6.4a.8.8 0 0 0 .8.7h3a.8.8 0 0 0 .8-.7l.5-6.4" />
                      </svg>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2b. SLIDING SEGMENTED CONTROL (Connected pill selector with slide thumb)   */
/* -------------------------------------------------------------------------- */
export interface SegmentedOption<T extends string | number> {
  value: T;
  label: React.ReactNode;
  title?: string;
  disabled?: boolean;
}

export function SlidingSegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  size = 'md',
  variant = 'surface',
  className = '',
}: {
  value: T | null;
  options: SegmentedOption<T>[];
  onChange: (val: T) => void;
  size?: 'sm' | 'md';
  variant?: 'surface' | 'accent';
  className?: string;
}) {
  const activeIdx = value === null ? -1 : options.findIndex((o) => o.value === value);
  const count = Math.max(1, options.length);
  const heightClass = size === 'sm' ? 'h-6' : 'h-7';

  return (
    <div
      className={`relative flex items-center bg-[var(--bg-input)] p-0.5 rounded-[0.5em] select-none ${className}`}
    >
      {activeIdx >= 0 && (
        <div
          aria-hidden="true"
          style={{
            width: `calc((100% - 4px) / ${count})`,
            transform: `translateX(${activeIdx * 100}%)`,
          }}
          className={`absolute top-0.5 bottom-0.5 left-0.5 rounded-[0.3333em] pointer-events-none transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            variant === 'accent'
              ? 'bg-[var(--accent)]'
              : 'bg-[var(--bg-panel)] border border-[var(--border-hairline)]'
          }`}
        />
      )}
      {options.map((opt) => {
        const isActive = value !== null && opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            title={opt.title}
            disabled={opt.disabled}
            onClick={() => !opt.disabled && onChange(opt.value)}
            className={`relative z-10 flex-1 min-w-0 ${heightClass} px-1.5 rounded-[0.3333em] flex items-center justify-center gap-1 text-[0.9167rem] font-medium transition-colors duration-150 disabled:opacity-35 disabled:cursor-not-allowed ${
              isActive
                ? variant === 'accent'
                  ? 'text-white'
                  : 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {typeof opt.label === 'string' || typeof opt.label === 'number' ? (
              <span className="[text-box:trim-both_cap_alphabetic]">{opt.label}</span>
            ) : (
              opt.label
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. SMOOTH LERP HEIGHT WRAPPER FOR DIALOGS (hides scrollbars while lerping) */
/* -------------------------------------------------------------------------- */
export const LerpHeightBox: React.FC<{
  children: React.ReactNode;
  maxHeight?: number;
  className?: string;
}> = ({ children, maxHeight = 520, className = '' }) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [animating, setAnimating] = useState(false);
  const currentRef = useRef<number | null>(null);
  const targetRef = useRef<number>(0);
  const rafRef = useRef<number>(0);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const tick = () => {
      const cur = currentRef.current ?? targetRef.current;
      const diff = targetRef.current - cur;
      if (Math.abs(diff) < 0.6) {
        currentRef.current = targetRef.current;
        setHeight(targetRef.current);
        setAnimating(false);
        rafRef.current = 0;
        return;
      }
      const next = cur + diff * 0.24;
      currentRef.current = next;
      setHeight(next);
      rafRef.current = requestAnimationFrame(tick);
    };

    const measure = () => {
      const nextTarget = Math.min(maxHeight, el.scrollHeight);
      targetRef.current = nextTarget;
      if (currentRef.current === null) {
        currentRef.current = nextTarget;
        setHeight(nextTarget);
        setAnimating(false);
      } else if (Math.abs(nextTarget - currentRef.current) >= 0.6) {
        setAnimating(true);
        if (!rafRef.current) {
          rafRef.current = requestAnimationFrame(tick);
        }
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [maxHeight]);

  return (
    <div
      style={height !== null ? { height: `${height}px` } : undefined}
      className={`${
        animating ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden panel-scroll'
      } ${className}`}
    >
      <div ref={innerRef}>{children}</div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. VISUAL COLOR PICKER POPOVER (2D SV pad, Hue, Alpha, Gradient, M3 Chips) */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* 5. INLINE SHADOW EDITOR (2D Offset Pad, X/Y, Blur/Alpha, M3 Elevations)    */
/* -------------------------------------------------------------------------- */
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
        <div className="flex items-center gap-1.5">
          <span className="w-8 text-[0.8333rem] text-[var(--text-secondary)]">Blur</span>
          <input
            type="range"
            min={0}
            max={64}
            value={shadow.blur}
            onChange={(e) => onChange({ ...shadow, blur: Number(e.target.value) }, false)}
            onPointerUp={() => onChange(shadow, true)}
            className="flex-1 min-w-0 accent-[var(--accent)]"
          />
          <span className="w-7 text-right font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
            {shadow.blur}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-8 text-[0.8333rem] text-[var(--text-secondary)]">Alpha</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(shadow.opacity * 100)}
            onChange={(e) => onChange({ ...shadow, opacity: Number(e.target.value) / 100 }, false)}
            onPointerUp={() => onChange(shadow, true)}
            className="flex-1 min-w-0 accent-[var(--accent)]"
          />
          <span className="w-7 text-right font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
            {Math.round(shadow.opacity * 100)}%
          </span>
        </div>
      </div>

      {/* M3 Elevation Level presets */}
      <div className="grid grid-cols-5 gap-1">
        {M3_ELEVATIONS.map((el) => {
          const isMatched =
            shadow.x === el.x &&
            shadow.y === el.y &&
            shadow.blur === el.blur &&
            Math.abs(shadow.opacity - el.opacity) < 0.02;
          return (
            <button
              key={el.label}
              type="button"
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
  );
};

/* --- Color Conversion Helpers --- */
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
