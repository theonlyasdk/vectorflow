import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DesignStore } from '../engine/store';
import { ExportOptions, exportProject, getExportBounds } from '../engine/exporter';
import { renderNodeTree } from '../engine/renderer';
import {
  DEFAULT_SHORTCUTS,
  eventToShortcutString,
  formatShortcutDisplay,
} from '../engine/shortcuts';
import { ShortcutBinding } from '../engine/types';
import { KitDefinition } from '../engine/kits';
import { ContextMenuItemDef } from './LeftPanel';
import { CustomCheckbox, LerpHeightBox, SlidingSegmentedControl } from './Controls';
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
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center">
              <div className="w-9 h-9 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-muted)] mb-2">
                <IconSearch />
              </div>
              <div className="text-[1rem] font-medium text-[var(--text-primary)]">No commands found</div>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-2 h-6 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem]"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Clear search</span>
              </button>
            </div>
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

  const filtered = shortcuts.filter(
    (s) =>
      !query.trim() ||
      s.label.toLowerCase().includes(query.toLowerCase()) ||
      s.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[43.3333rem] max-w-full rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between h-10 px-3 shrink-0">
          <span className="text-[1rem] font-medium">Keyboard Shortcuts</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeShortcuts(DEFAULT_SHORTCUTS.map((s) => ({ ...s })))}
              className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center text-[0.9167rem] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Reset All</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center hover:bg-[var(--bg-hover)]"
            >
              <IconClose />
            </button>
          </div>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

        <div className="p-2 shrink-0">
          <div className="flex items-center h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
            <IconSearch className="text-[var(--text-muted)] mr-1.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter shortcuts"
              className="w-full bg-transparent outline-none text-[0.9167rem]"
            />
          </div>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

        <LerpHeightBox maxHeight={420}>
          {filtered.length === 0 ? (
            <div className="py-12 px-4 flex flex-col items-center justify-center text-center">
              <div className="w-9 h-9 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-muted)] mb-2">
                <IconSearch />
              </div>
              <div className="text-[1rem] font-medium">No matching shortcuts</div>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-2 h-6 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[0.9167rem]"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Clear filter</span>
              </button>
            </div>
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

  // Formatted JSON preview string & byte size
  const jsonMeta = useMemo(() => {
    if (format !== 'json') return null;
    const raw = JSON.stringify(store.state.doc, null, 2);
    const kb = (new Blob([raw]).size / 1024).toFixed(1);
    const totalNodes = store.state.doc.pages.reduce(
      (sum, pg) => sum + Object.keys(pg.nodes).length,
      0
    );
    const snippet = raw.length > 1800 ? `${raw.slice(0, 1800)}\n  …` : raw;
    return { snippet, kb, pages: store.state.doc.pages.length, totalNodes };
  }, [format, store.state.doc]);

  // Render live visual export preview onto HiDPI canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || format === 'json' || !target) return;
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
            {/* Live Export Preview (Canvas for PNG/JPG/SVG, formatted JSON preview for JSON) */}
            <div className="rounded-[0.5em] border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)] h-[13.3333rem] flex items-center justify-center">
              {format === 'json' && jsonMeta ? (
                <pre className="w-full h-full p-2.5 m-0 overflow-auto panel-scroll bg-[var(--bg-input)] font-mono-num text-[0.8333rem] leading-[1.45] text-[var(--text-secondary)] select-text whitespace-pre">
                  {jsonMeta.snippet}
                </pre>
              ) : target ? (
                <canvas
                  ref={previewCanvasRef}
                  style={{ width: 324, height: 160 }}
                  className="block"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center px-4">
                  <div className="w-10 h-10 rounded-[0.8333em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] mb-2">
                    <IconEmptyBox />
                  </div>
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
            {(format === 'png' || format === 'svg') && (
              <CustomCheckbox
                checked={transparentBg}
                onChange={setTransparentBg}
                label="Transparent background"
              />
            )}

            {/* Clean unboxed output summary line (no card box) */}
            {format === 'json' && jsonMeta ? (
              <div className="flex items-center justify-between text-[0.9167rem] text-[var(--text-secondary)] pt-0.5">
                <span>Project JSON</span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  {jsonMeta.pages} {jsonMeta.pages === 1 ? 'page' : 'pages'} · {jsonMeta.totalNodes} nodes · {jsonMeta.kb} KB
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
