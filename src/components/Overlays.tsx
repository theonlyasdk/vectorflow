import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, RotateCcw, Search } from 'lucide-react';
import { DesignStore } from '../engine/store';
import { ExportOptions, exportProject, getExportBounds } from '../engine/exporter';
import { buildHtmlDocument } from '../engine/htmlExporter';
import { renderNodeTree, serializeRasterCanvas } from '../engine/renderer';
import {
  DEFAULT_SHORTCUTS,
  eventToShortcutString,
  formatShortcutDisplay,
} from '../engine/shortcuts';
import { ShortcutBinding } from '../engine/types';
import { KitDefinition } from '../engine/kits';
import { ContextMenuItemDef } from './LeftPanel';
import { CustomCheckbox, LerpHeightBox, SlidingSegmentedControl } from './Controls';
import { Button, EmptyState, IconButton, PanelDivider, SearchInput } from './ui';
import {
  IconClose,
  IconEmptyBox,
  IconExport,
  IconM3Kit,
  IconSearch,
} from './Icons';

/* -------------------------------------------------------------------------- */
/* 1. UNIFIED CONTEXT MENU (open: nofade, close: fade, auto-sized no truncate)*/
/* -------------------------------------------------------------------------- */
export interface ActiveContextMenu {
  x: number;
  y: number;
  items: ContextMenuItemDef[];
}

export const ContextMenu: React.FC<{
  menu: ActiveContextMenu | null;
  onRequestClose: () => void;
}> = ({ menu, onRequestClose }) => {
  const [rendered, setRendered] = useState<ActiveContextMenu | null>(menu);
  const [closing, setClosing] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 8, top: 8 });
  const menuRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (menu) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setRendered(menu);
      setClosing(false);
      setPos({ left: menu.x, top: menu.y });
    } else if (rendered) {
      setClosing(true);
      timerRef.current = window.setTimeout(() => {
        setRendered(null);
        setClosing(false);
      }, 130);
    }
  }, [menu]);

  useLayoutEffect(() => {
    if (!rendered || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const clampedLeft = Math.max(8, Math.min(rendered.x, window.innerWidth - rect.width - 8));
    const clampedTop = Math.max(8, Math.min(rendered.y, window.innerHeight - rect.height - 8));
    setPos({ left: clampedLeft, top: clampedTop });
  }, [rendered]);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-50"
      onPointerDown={onRequestClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onRequestClose();
      }}
    >
      <div
        ref={menuRef}
        onPointerDown={(e) => e.stopPropagation()}
        style={{ left: pos.left, top: pos.top }}
        className={`fixed w-max min-w-[17.3333rem] max-w-[calc(100vw-16px)] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1 overflow-hidden ${
          closing ? 'menu-closing' : 'menu-open'
        }`}
      >
        {rendered.items.map((item, idx) =>
          item.divider ? (
            <hr key={`d_${idx}`} className="my-1 border-0 border-t border-[var(--border-hairline)]" />
          ) : (
            <button
              key={`${item.label}_${idx}`}
              type="button"
              disabled={item.disabled}
              onClick={() => {
                item.action?.();
                onRequestClose();
              }}
              className={`w-full h-7 pl-2.5 pr-3 flex items-center justify-between gap-5 text-[1rem] whitespace-nowrap disabled:opacity-35 disabled:pointer-events-none ${
                item.danger
                  ? 'text-[#DC2626] hover:bg-[#DC2626]/10 active:bg-[#DC2626] active:text-white active:[&_*]:!text-white'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon && (
                  <span className={item.danger ? 'text-[#DC2626]' : 'text-[var(--text-secondary)]'}>
                    {item.icon}
                  </span>
                )}
                <span className="[text-box:trim-both_cap_alphabetic]">{item.label}</span>
              </span>
              {item.shortcut && (
                <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">
                  {item.shortcut}
                </span>
              )}
            </button>
          )
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. COMMAND PALETTE (Ctrl+/) with Icons, Lerp Height & Not Found State      */
/* -------------------------------------------------------------------------- */
export interface CommandAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  run: () => void;
}

export const CommandPalette: React.FC<{
  commands: CommandAction[];
  kits: KitDefinition[];
  activeKitId?: string;
  activeColorMap?: Record<string, string>;
  store: DesignStore;
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  onClose: () => void;
}> = ({ commands, kits, activeKitId, activeColorMap, store, viewportRef, onClose }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const allItems = useMemo(() => {
    const kitItems: CommandAction[] = kits.flatMap((kit) =>
      kit.items.map((item) => ({
        id: `insert.${kit.id}.${item.id}`,
        label: `Insert ${kit.name}: ${item.name}`,
        icon: <IconM3Kit />,
        run: () => {
          const cam = store.getActivePage().camera;
          const vw = viewportRef.current.width || 800;
          const vh = viewportRef.current.height || 600;
          const cmap = kit.id === activeKitId ? activeColorMap : undefined;
          store.insertKitItem(item, (vw / 2 - cam.x) / cam.zoom, (vh / 2 - cam.y) / cam.zoom, cmap);
        },
      }))
    );
    const list = [...commands, ...kitItems];
    if (!query.trim()) return list.slice(0, 14);
    const q = query.toLowerCase();
    return list.filter((item) => fuzzyMatch(q, item.label.toLowerCase())).slice(0, 14);
  }, [commands, kits, activeKitId, activeColorMap, query, store, viewportRef]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 flex items-start justify-center pt-[14vh]"
      onPointerDown={onClose}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[38.3333rem] max-w-[92vw] rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        <div className="flex items-center h-10 px-3">
          <IconSearch className="text-[var(--text-muted)] mr-2" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(allItems.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && allItems[selectedIndex]) {
                e.preventDefault();
                allItems[selectedIndex].run();
                onClose();
              }
            }}
            placeholder="Run command or insert kit item..."
            className="w-full bg-transparent outline-none text-[1rem]"
          />
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

        <LerpHeightBox maxHeight={320}>
          {allItems.length === 0 ? (
            <EmptyState
              icon={<Search size={30} strokeWidth={1.6} />}
              title="No commands found"
              description="No commands or kit items match your query"
              action={
                <Button size="sm" variant="secondary" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              }
              className="py-10 px-4"
            />
          ) : (
            <div className="py-1">
              {allItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full h-8 pl-2.5 pr-3 flex items-center justify-between gap-2 text-[1rem] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white ${
                    idx === selectedIndex
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 flex items-center justify-center shrink-0 ${
                        idx === selectedIndex ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                      {item.label}
                    </span>
                  </span>
                  {item.shortcut && (
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">
                      {item.shortcut}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </LerpHeightBox>
      </div>
    </div>
  );
};

function fuzzyMatch(query: string, target: string): boolean {
  let qi = 0;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) qi++;
  }
  return qi === query.length;
}

/* -------------------------------------------------------------------------- */
/* 3. CUSTOM KEYBOARD SHORTCUTS MODAL (Lerp Height + Not Found State)         */
/* -------------------------------------------------------------------------- */
export const ShortcutsModal: React.FC<{
  shortcuts: ShortcutBinding[];
  onChangeShortcuts: (next: ShortcutBinding[]) => void;
  onClose: () => void;
}> = ({ shortcuts, onChangeShortcuts, onClose }) => {
  const [query, setQuery] = useState('');
  const [recordingId, setRecordingId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingId) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          setRecordingId(null);
          return;
        }
        const combo = eventToShortcutString(e);
        if (!combo) return;
        const next = shortcuts.map((s) => (s.id === recordingId ? { ...s, keys: combo } : s));
        onChangeShortcuts(next);
        setRecordingId(null);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recordingId, shortcuts, onChangeShortcuts, onClose]);

  const [activeMod, setActiveMod] = useState<'ctrl' | 'shift' | 'alt' | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const clearFilters = () => {
    setActiveMod(null);
    setSelectedKey(null);
    setQuery('');
  };

  const parseShortcut = (keys: string) => {
    const parts = keys.toLowerCase().split('+').map((p) => p.trim());
    const hasCtrl =
      parts.includes('mod') ||
      parts.includes('ctrl') ||
      parts.includes('cmd') ||
      parts.includes('meta');
    const hasShift = parts.includes('shift');
    const hasAlt = parts.includes('alt');
    const mainKey =
      parts.find((p) => !['mod', 'ctrl', 'cmd', 'meta', 'shift', 'alt'].includes(p)) || '';
    return { hasCtrl, hasShift, hasAlt, mainKey };
  };

  const normalizeKeyId = (k: string) => {
    const lower = k.toLowerCase();
    if (lower === 'backspace' || lower === 'delete' || lower === 'del') return 'backspace';
    if (lower === 'escape' || lower === 'esc') return 'esc';
    if (lower === ' ' || lower === 'space') return 'space';
    if (lower === 'arrowleft') return '←';
    if (lower === 'arrowright') return '→';
    if (lower === 'arrowup') return '↑';
    if (lower === 'arrowdown') return '↓';
    return lower;
  };

  const filtered = shortcuts.filter((s) => {
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      s.label.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.keys.toLowerCase().includes(q);
    if (!matchesQuery) return false;

    const parsed = parseShortcut(s.keys);
    if (activeMod === 'ctrl' && !parsed.hasCtrl) return false;
    if (activeMod === 'shift' && !parsed.hasShift) return false;
    if (activeMod === 'alt' && !parsed.hasAlt) return false;
    if (selectedKey && normalizeKeyId(parsed.mainKey) !== selectedKey) return false;
    return true;
  });

  // Map each keycap to matching shortcuts for the current modifier/query
  const keyMap = new Map<string, ShortcutBinding[]>();
  for (const s of shortcuts) {
    const q = query.trim().toLowerCase();
    if (
      q &&
      !s.label.toLowerCase().includes(q) &&
      !s.category.toLowerCase().includes(q) &&
      !s.keys.toLowerCase().includes(q)
    ) {
      continue;
    }
    const parsed = parseShortcut(s.keys);
    if (activeMod === 'ctrl' && !parsed.hasCtrl) continue;
    if (activeMod === 'shift' && !parsed.hasShift) continue;
    if (activeMod === 'alt' && !parsed.hasAlt) continue;
    const keyId = normalizeKeyId(parsed.mainKey);
    if (!keyId) continue;
    const list = keyMap.get(keyId) || [];
    list.push(s);
    keyMap.set(keyId, list);
  }

  type KeyDef = {
    id: string;
    label: string;
    units: number;
    mod?: 'ctrl' | 'shift' | 'alt';
    unmappable?: boolean;
    arrows?: boolean;
  };

  // 15-unit ANSI 65%-style keyboard: every row sums to 15.0 units so edges align flush
  const KEYBOARD_ROWS: KeyDef[][] = [
    [
      { id: 'esc', label: 'Esc', units: 1, unmappable: true },
      { id: '1', label: '1', units: 1 },
      { id: '2', label: '2', units: 1 },
      { id: '3', label: '3', units: 1 },
      { id: '4', label: '4', units: 1 },
      { id: '5', label: '5', units: 1 },
      { id: '6', label: '6', units: 1 },
      { id: '7', label: '7', units: 1 },
      { id: '8', label: '8', units: 1 },
      { id: '9', label: '9', units: 1 },
      { id: '0', label: '0', units: 1 },
      { id: '-', label: '-', units: 1 },
      { id: '=', label: '=', units: 1 },
      { id: 'backspace', label: '⌫', units: 2 },
    ],
    [
      { id: 'tab', label: 'Tab', units: 1.5, unmappable: true },
      { id: 'q', label: 'Q', units: 1 },
      { id: 'w', label: 'W', units: 1 },
      { id: 'e', label: 'E', units: 1 },
      { id: 'r', label: 'R', units: 1 },
      { id: 't', label: 'T', units: 1 },
      { id: 'y', label: 'Y', units: 1 },
      { id: 'u', label: 'U', units: 1 },
      { id: 'i', label: 'I', units: 1 },
      { id: 'o', label: 'O', units: 1 },
      { id: 'p', label: 'P', units: 1 },
      { id: '[', label: '[', units: 1 },
      { id: ']', label: ']', units: 1 },
      { id: '\\', label: '\\', units: 1.5 },
    ],
    [
      { id: 'caps', label: 'Caps', units: 1.75, unmappable: true },
      { id: 'a', label: 'A', units: 1 },
      { id: 's', label: 'S', units: 1 },
      { id: 'd', label: 'D', units: 1 },
      { id: 'f', label: 'F', units: 1 },
      { id: 'g', label: 'G', units: 1 },
      { id: 'h', label: 'H', units: 1 },
      { id: 'j', label: 'J', units: 1 },
      { id: 'k', label: 'K', units: 1 },
      { id: 'l', label: 'L', units: 1 },
      { id: ';', label: ';', units: 1 },
      { id: "'", label: "'", units: 1 },
      { id: 'enter', label: 'Return', units: 2.25 },
    ],
    [
      { id: 'shift', label: 'Shift', units: 2.25, mod: 'shift' },
      { id: 'z', label: 'Z', units: 1 },
      { id: 'x', label: 'X', units: 1 },
      { id: 'c', label: 'C', units: 1 },
      { id: 'v', label: 'V', units: 1 },
      { id: 'b', label: 'B', units: 1 },
      { id: 'n', label: 'N', units: 1 },
      { id: 'm', label: 'M', units: 1 },
      { id: ',', label: ',', units: 1 },
      { id: '.', label: '.', units: 1 },
      { id: '/', label: '/', units: 1 },
      { id: 'shift-r', label: 'Shift', units: 2.75, mod: 'shift' },
    ],
    [
      { id: 'fn', label: 'Fn', units: 1, unmappable: true },
      { id: 'ctrl', label: 'Ctrl', units: 1.25, mod: 'ctrl' },
      { id: 'alt', label: 'Alt', units: 1.25, mod: 'alt' },
      { id: 'meta', label: '⌘', units: 1.25, unmappable: true },
      { id: 'space', label: '', units: 6.25 },
      { id: 'alt-r', label: 'Alt', units: 1, mod: 'alt' },
      { id: '←', label: '←', units: 1 },
      { id: 'arrows-ud', label: '↑↓', units: 1, arrows: true },
      { id: '→', label: '→', units: 1 },
    ],
  ];

  const renderKeycap = (key: KeyDef, compactHeight?: boolean) => {
    const isModActive = key.mod ? activeMod === key.mod : false;
    const bound = !key.mod && !key.unmappable ? keyMap.get(key.id) || [] : [];
    const hasBound = bound.length > 0;
    const isSelected = !key.mod && !key.unmappable && selectedKey === key.id;
    const primaryLabel = bound[0]?.label;

    if (key.unmappable) {
      return (
        <button
          key={key.id}
          type="button"
          disabled
          style={{ flex: `${key.units} 1 0%` }}
          title={`${key.label} (cannot be mapped)`}
          className={`${compactHeight ? 'h-[1.25rem]' : 'h-11'} min-w-0 rounded-[0.4167em] px-1.5 py-1 flex flex-col justify-between text-left border border-[var(--border-hairline)] bg-[var(--bg-panel)]/40 text-[var(--text-muted)] opacity-35 cursor-not-allowed shadow-[inset_0_1px_0_rgba(255,255,255,0.03),0_1px_0_rgba(0,0,0,0.35)]`}
        >
          <span
            className={`font-sans font-light leading-none truncate w-full ${
              key.label.length > 1 ? 'text-[0.8125rem]' : 'text-[0.9375rem]'
            }`}
          >
            {key.label}
          </span>
        </button>
      );
    }

    const active = isModActive || isSelected;
    // Crisp, zero-blur embossed keycap bevels
    const activeEmboss =
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.32),inset_0_-1px_0_rgba(0,0,0,0.28),0_2px_0_rgba(0,0,0,0.65)]';
    const keyEmboss =
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-1px_0_rgba(0,0,0,0.3),0_2px_0_rgba(0,0,0,0.65)] active:translate-y-[1px] active:shadow-[inset_0_1px_0_rgba(0,0,0,0.28),0_1px_0_rgba(0,0,0,0.65)]';

    return (
      <button
        key={key.id}
        type="button"
        style={compactHeight ? undefined : { flex: `${key.units} 1 0%` }}
        onClick={() => {
          if (key.mod) {
            setActiveMod((prev) => (prev === key.mod ? null : key.mod!));
            setSelectedKey(null);
          } else {
            setSelectedKey((prev) => (prev === key.id ? null : key.id));
          }
        }}
        title={
          key.mod
            ? `Filter ${key.label} shortcuts`
            : hasBound
              ? bound.map((b) => `${b.label} (${formatShortcutDisplay(b.keys)})`).join(', ')
              : key.label || 'Space'
        }
        className={`${
          compactHeight ? 'h-[1.3125rem] w-full items-center justify-center' : 'h-11 px-1.5 py-1.5 flex-col justify-between text-left'
        } min-w-0 rounded-[0.4167em] flex border ${
          active
            ? `bg-gradient-to-b from-white/[0.14] to-black/[0.14] bg-[var(--accent)] text-white border-[var(--accent)] ${activeEmboss}`
            : hasBound
              ? `bg-gradient-to-b from-white/[0.08] to-black/[0.1] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-none hover:bg-[var(--accent)] hover:text-white hover:border-[var(--accent)] hover:[&_.key-sub]:text-white/90 ${keyEmboss}`
              : `bg-gradient-to-b from-white/[0.04] to-black/[0.12] bg-[var(--bg-panel)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:bg-none hover:bg-[var(--accent)] hover:text-white hover:border-[var(--accent)] ${keyEmboss}`
        }`}
      >
        <span
          className={`font-sans font-light leading-none truncate ${
            compactHeight
              ? 'text-[0.75rem]'
              : key.label.length > 1
                ? 'text-[0.8125rem]'
                : 'text-[0.9375rem]'
          }`}
        >
          {key.label}
        </span>
        {!compactHeight && primaryLabel && (
          <span
            className={`key-sub text-[0.6875rem] leading-none truncate w-full ${
              active ? 'text-white/90' : 'text-[var(--text-secondary)]'
            }`}
          >
            {primaryLabel}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[54rem] max-w-[95vw] rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between h-11 px-4 shrink-0">
          <span className="text-[1rem] font-medium">Keyboard Shortcuts</span>
          <div className="flex items-center gap-1">
            <IconButton
              size="sm"
              onClick={() => onChangeShortcuts(DEFAULT_SHORTCUTS.map((s) => ({ ...s })))}
              title="Reset All Shortcuts"
              aria-label="Reset All Shortcuts"
            >
              <RotateCcw size={14} />
            </IconButton>
            <IconButton size="sm" onClick={onClose} title="Close" aria-label="Close">
              <IconClose />
            </IconButton>
          </div>
        </div>

        <PanelDivider />

        <div className="px-3 py-2 shrink-0 flex items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Filter shortcuts by name, category, or key..."
            className="flex-1"
          />
          {(activeMod || selectedKey || query) && (
            <IconButton
              size="md"
              onClick={clearFilters}
              title="Clear filters"
              aria-label="Clear filters"
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
            >
              <IconClose />
            </IconButton>
          )}
        </div>

        {/* Visual Keyboard Chassis */}
        <div className="px-3 pb-3 shrink-0">
          <div className="rounded-[0.875rem] bg-[var(--bg-input)] border border-[var(--border-hairline)] p-2.5 pb-3 space-y-1.5 select-none shadow-[inset_0_1px_0_rgba(0,0,0,0.45)]">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex items-stretch gap-1.5 w-full">
                {row.map((key) => {
                  if (key.arrows) {
                    return (
                      <div
                        key={key.id}
                        style={{ flex: `${key.units} 1 0%` }}
                        className="flex flex-col justify-between gap-[2px] h-11 min-w-0"
                      >
                        {renderKeycap({ id: '↑', label: '↑', units: 1 }, true)}
                        {renderKeycap({ id: '↓', label: '↓', units: 1 }, true)}
                      </div>
                    );
                  }
                  return renderKeycap(key);
                })}
              </div>
            ))}
          </div>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

        <LerpHeightBox maxHeight={240}>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search size={30} strokeWidth={1.6} />}
              title="No matching shortcuts"
              description="No shortcuts match your current filter"
              action={
                <Button size="sm" variant="secondary" onClick={clearFilters}>
                  Clear filter
                </Button>
              }
              className="py-12 px-4"
            />
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {filtered.map((s) => {
                const isRec = recordingId === s.id;
                const isModified = s.keys !== s.defaultKeys;
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between h-9 px-3 hover:bg-[var(--bg-surface)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[1rem] text-[var(--text-primary)]">{s.label}</span>
                      <span className="text-[0.8333rem] text-[var(--text-muted)]">{s.category}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isModified && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeShortcuts(
                              shortcuts.map((item) =>
                                item.id === s.id ? { ...item, keys: item.defaultKeys } : item
                              )
                            )
                          }
                          className="inline-flex items-center justify-center min-h-[1.111rem] text-[0.8333rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 [text-box:trim-both_cap_alphabetic]"
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRecordingId(isRec ? null : s.id)}
                        className={`min-w-20 h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center font-mono-num text-[0.9167rem] border transition-colors ${
                          isRec
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'bg-[var(--bg-input)] border-[var(--border-hairline)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <span className="[text-box:trim-both_cap_alphabetic]">
                          {isRec ? 'Press keys...' : formatShortcutDisplay(s.keys)}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </LerpHeightBox>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. MULTI-FORMAT EXPORT MODAL (Visual + JSON Preview, Sliding Pills, 1px)   */
/* -------------------------------------------------------------------------- */
export const ExportModal: React.FC<{
  store: DesignStore;
  onClose: () => void;
}> = ({ store, onClose }) => {
  const page = store.getActivePage();
  const hasSelection = store.state.selectedIds.length > 0;
  const [format, setFormat] = useState<ExportOptions['format']>('png');
  const [scale, setScale] = useState<number>(2);
  const [scope, setScope] = useState<'selection' | 'page'>(hasSelection ? 'selection' : 'page');
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const target = getExportBounds(page, store.state.selectedIds, scope);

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

  // Formatted code preview string & byte size for JSON and HTML
  const codeMeta = useMemo(() => {
    if (format !== 'json' && format !== 'html') return null;
    if (format === 'html') {
      if (!target) return null;
      const raw = buildHtmlDocument(
        store.state.doc,
        page,
        target.ids,
        target.bounds,
        transparentBg,
        serializeRasterCanvas
      );
      const kb = (new Blob([raw]).size / 1024).toFixed(1);
      const snippet = raw.length > 2200 ? `${raw.slice(0, 2200)}\n  …` : raw;
      return {
        snippet,
        kb,
        pages: store.state.doc.pages.length,
        totalNodes: Object.keys(page.nodes).length,
      };
    }
    const raw = JSON.stringify(store.state.doc, null, 2);
    const kb = (new Blob([raw]).size / 1024).toFixed(1);
    const totalNodes = store.state.doc.pages.reduce(
      (sum, pg) => sum + Object.keys(pg.nodes).length,
      0
    );
    const snippet = raw.length > 1800 ? `${raw.slice(0, 1800)}\n  …` : raw;
    return { snippet, kb, pages: store.state.doc.pages.length, totalNodes };
  }, [format, store.state.doc, page, target, transparentBg]);

  // Render live visual export preview onto HiDPI canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || format === 'json' || format === 'html' || !target) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = 324;
    const cssH = 160;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const useChecker = transparentBg && (format === 'png' || format === 'svg');
    if (useChecker) {
      const sq = 8;
      for (let y = 0; y < cssH; y += sq) {
        for (let x = 0; x < cssW; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) & 1) === 0 ? '#E4E6EC' : '#F6F7FA';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    } else {
      ctx.fillStyle = format === 'jpg' && transparentBg ? '#FFFFFF' : page.background || '#FFFFFF';
      ctx.fillRect(0, 0, cssW, cssH);
    }

    const pad = 12;
    const availW = cssW - pad * 2;
    const availH = cssH - pad * 2;
    const fitScale = Math.min(
      availW / Math.max(1, target.bounds.width),
      availH / Math.max(1, target.bounds.height)
    );
    const ox = (cssW - target.bounds.width * fitScale) / 2;
    const oy = (cssH - target.bounds.height * fitScale) / 2;

    ctx.translate(ox, oy);
    ctx.scale(fitScale, fitScale);
    ctx.translate(-target.bounds.x, -target.bounds.y);
    for (const id of target.ids) {
      renderNodeTree(ctx, page, id, null, { forExport: true });
    }
    ctx.restore();
  }, [page, target, format, transparentBg]);

  const handleExport = () => {
    exportProject(store.state.doc, page, store.state.selectedIds, {
      format,
      scale,
      scope,
      transparentBg,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        data-testid="export-modal"
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[29.6667rem] max-w-full rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        <div className="flex items-center justify-between h-10 px-3">
          <span className="text-[1rem] font-medium">Export</span>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center hover:bg-[var(--bg-hover)]"
          >
            <IconClose />
          </button>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

        <LerpHeightBox maxHeight={560}>
          <div className="p-3 space-y-3">
            {/* Live Export Preview (Canvas for PNG/JPG/SVG, formatted source preview for HTML/JSON) */}
            <div className="rounded-[0.5em] border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)] h-[13.3333rem] flex items-center justify-center">
              {(format === 'json' || format === 'html') && codeMeta ? (
                <pre className="w-full h-full p-2.5 m-0 overflow-auto panel-scroll bg-[var(--bg-input)] font-mono-num text-[0.8333rem] leading-[1.45] text-[var(--text-secondary)] select-text whitespace-pre">
                  {codeMeta.snippet}
                </pre>
              ) : target ? (
                <canvas
                  ref={previewCanvasRef}
                  style={{ width: 324, height: 160 }}
                  className="block"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center px-4">
                  <Box size={34} strokeWidth={2} className="text-[var(--text-muted)] mb-2.5" />
                  <span className="text-[1rem] font-medium text-[var(--text-primary)]">
                    Nothing to export
                  </span>
                  <span className="text-[0.9167rem] text-[var(--text-secondary)] mt-0.5">
                    Add layers to this page to preview and export
                  </span>
                </div>
              )}
            </div>

            {/* Format sliding pill */}
            <SlidingSegmentedControl
              variant="accent"
              value={format}
              options={[
                { value: 'png', label: 'PNG' },
                { value: 'jpg', label: 'JPG' },
                { value: 'svg', label: 'SVG' },
                { value: 'html', label: 'HTML' },
                { value: 'json', label: 'JSON' },
              ]}
              onChange={(val) => setFormat(val)}
            />

            {/* Scope sliding pill */}
            {format !== 'json' && (
              <SlidingSegmentedControl
                value={scope}
                options={[
                  {
                    value: 'selection',
                    label: `Selection (${store.state.selectedIds.length})`,
                    disabled: !hasSelection,
                  },
                  { value: 'page', label: 'Full Page' },
                ]}
                onChange={(val) => setScope(val)}
              />
            )}

            {/* Resolution scale sliding pill */}
            {(format === 'png' || format === 'jpg') && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.9167rem] text-[var(--text-secondary)]">Resolution</span>
                <SlidingSegmentedControl
                  size="sm"
                  value={scale}
                  options={[
                    { value: 1, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">1x</span> },
                    { value: 2, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">2x</span> },
                    { value: 3, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">3x</span> },
                    { value: 4, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">4x</span> },
                  ]}
                  onChange={(val) => setScale(val)}
                  className="w-44"
                />
              </div>
            )}

            {/* Custom Apple HIG circular checkbox */}
            {(format === 'png' || format === 'svg' || format === 'html') && (
              <CustomCheckbox
                checked={transparentBg}
                onChange={setTransparentBg}
                label="Transparent background"
              />
            )}

            {/* Clean unboxed output summary line (no card box) */}
            {format === 'json' && codeMeta ? (
              <div className="flex items-center justify-between text-[0.9167rem] text-[var(--text-secondary)] pt-0.5">
                <span>Project JSON</span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  {codeMeta.pages} {codeMeta.pages === 1 ? 'page' : 'pages'} · {codeMeta.totalNodes} nodes · {codeMeta.kb} KB
                </span>
              </div>
            ) : format === 'html' && codeMeta && target ? (
              <div className="flex items-center justify-between text-[0.9167rem] text-[var(--text-secondary)] pt-0.5">
                <span>Standalone HTML</span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  {Math.ceil(target.bounds.width)} × {Math.ceil(target.bounds.height)} px · {codeMeta.kb} KB
                </span>
              </div>
            ) : target ? (
              <div className="flex items-center justify-between text-[0.9167rem] text-[var(--text-secondary)] pt-0.5">
                <span>Output</span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  {Math.ceil(target.bounds.width * (format === 'svg' ? 1 : scale))} ×{' '}
                  {Math.ceil(target.bounds.height * (format === 'svg' ? 1 : scale))} px
                </span>
              </div>
            ) : null}

            <button
              type="button"
              data-testid="export-download"
              disabled={format !== 'json' && !target}
              onClick={handleExport}
              className="w-full h-8 rounded-[0.5em] flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[1rem] font-medium disabled:opacity-40 transition-colors"
            >
              <IconExport />
              <span className="[text-box:trim-both_cap_alphabetic]">Download {format.toUpperCase()}</span>
            </button>
          </div>
        </LerpHeightBox>
      </div>
    </div>
  );
};
