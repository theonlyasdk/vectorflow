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
      className={`w-[1.375rem] h-[1.375rem] rounded-full flex items-center justify-center shrink-0 ${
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragThumbPct, setDragThumbPct] = useState<number | null>(null);
  const dragRef = useRef<{ active: boolean; dragging: boolean; pointerId: number; startX: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { active: true, dragging: false, pointerId: e.pointerId, startX: e.clientX };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const container = containerRef.current;
    if (!drag || !drag.active || !container) return;

    if (!drag.dragging) {
      if (Math.abs(e.clientX - drag.startX) < 4) return;
      drag.dragging = true;
      try {
        container.setPointerCapture(drag.pointerId);
      } catch {
        // ignore
      }
    }

    const rect = container.getBoundingClientRect();
    const innerW = Math.max(1, rect.width - 4);
    const segW = innerW / count;
    const localX = e.clientX - rect.left - 2;
    const clampedLeft = Math.max(0, Math.min(innerW - segW, localX - segW / 2));
    setDragThumbPct((clampedLeft / segW) * 100);

    const idx = Math.max(0, Math.min(count - 1, Math.floor(localX / segW)));
    const opt = options[idx];
    if (opt && !opt.disabled && opt.value !== value) {
      onChange(opt.value);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.dragging && containerRef.current) {
      try {
        if (containerRef.current.hasPointerCapture(e.pointerId)) {
          containerRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    dragRef.current = null;
    setDragThumbPct(null);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative flex items-center bg-[var(--bg-input)] p-0.5 rounded-[0.5em] select-none touch-none ${className}`}
    >
      {(activeIdx >= 0 || dragThumbPct !== null) && (
        <div
          aria-hidden="true"
          style={{
            width: `calc((100% - 4px) / ${count})`,
            transform: `translate3d(${dragThumbPct !== null ? dragThumbPct : activeIdx * 100}%, 0, 0)`,
          }}
          className={`absolute top-0.5 bottom-0.5 left-0.5 rounded-[0.3333em] pointer-events-none ${
            dragThumbPct !== null
              ? 'transition-none'
              : 'transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]'
          } ${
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
/* 2c. DRAGGABLE TABS (Supports pointer-drag scrubbing & instant switching)   */
/* -------------------------------------------------------------------------- */
export interface TabOption<T extends string | number> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  title?: string;
  disabled?: boolean;
  testId?: string;
}

export function DraggableTabs<T extends string | number>({
  value,
  options,
  onChange,
  variant = 'underline',
  className = '',
}: {
  value: T;
  options: TabOption<T>[];
  onChange: (val: T) => void;
  variant?: 'underline' | 'chips';
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragPct, setDragPct] = useState<number | null>(null);
  const dragRef = useRef<{ active: boolean; dragging: boolean; pointerId: number; startX: number } | null>(null);
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(0, options.findIndex((o) => o.value === value));

  const pickTabAtClientX = (clientX: number) => {
    const container = containerRef.current;
    if (!container) return;
    const buttons = container.querySelectorAll<HTMLButtonElement>('[data-tab-idx]');
    let chosenIdx = -1;
    buttons.forEach((btn) => {
      const r = btn.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right) {
        chosenIdx = Number(btn.dataset.tabIdx);
      }
    });
    if (chosenIdx < 0) {
      const rect = container.getBoundingClientRect();
      if (clientX < rect.left) chosenIdx = 0;
      else if (clientX > rect.right) chosenIdx = count - 1;
    }
    if (chosenIdx >= 0 && chosenIdx < options.length) {
      const opt = options[chosenIdx];
      if (opt && !opt.disabled && opt.value !== value) {
        onChange(opt.value);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { active: true, dragging: false, pointerId: e.pointerId, startX: e.clientX };
    pickTabAtClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const container = containerRef.current;
    if (!drag || !drag.active || !container) return;

    if (!drag.dragging) {
      if (Math.abs(e.clientX - drag.startX) < 4) return;
      drag.dragging = true;
      try {
        container.setPointerCapture(drag.pointerId);
      } catch {
        // ignore
      }
    }

    if (variant === 'underline') {
      const rect = container.getBoundingClientRect();
      const segW = Math.max(1, rect.width / count);
      const clampedLeft = Math.max(0, Math.min(rect.width - segW, e.clientX - rect.left - segW / 2));
      setDragPct((clampedLeft / segW) * 100);
    }
    pickTabAtClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.dragging && containerRef.current) {
      try {
        if (containerRef.current.hasPointerCapture(e.pointerId)) {
          containerRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    dragRef.current = null;
    setDragPct(null);
  };

  if (variant === 'chips') {
    return (
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex items-center gap-1 select-none touch-none ${className}`}
      >
        {options.map((opt, idx) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              data-tab-idx={idx}
              data-testid={opt.testId}
              title={opt.title}
              disabled={opt.disabled}
              onClick={() => !opt.disabled && onChange(opt.value)}
              className={`h-7 px-3 rounded-[0.4167em] text-[0.9167rem] font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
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

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative flex items-center h-9 border-b border-[var(--border-hairline)] shrink-0 select-none touch-none ${className}`}
    >
      <span
        aria-hidden="true"
        style={{
          width: `${100 / count}%`,
          transform: `translateX(${dragPct !== null ? dragPct : activeIdx * 100}%)`,
        }}
        className={`absolute bottom-0 left-0 h-[2px] bg-[var(--accent)] pointer-events-none ${
          dragPct !== null
            ? 'transition-none'
            : 'transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
      />
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            data-tab-idx={idx}
            data-testid={opt.testId}
            title={opt.title}
            disabled={opt.disabled}
            onClick={() => !opt.disabled && onChange(opt.value)}
            className={`flex-1 h-full flex items-center justify-center gap-1.5 text-[0.9167rem] font-medium transition-colors duration-100 disabled:opacity-40 disabled:pointer-events-none ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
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

export { ColorPickerPopover } from './ColorPickerPopover';
export { InlineShadowEditor } from './InlineShadowEditor';
