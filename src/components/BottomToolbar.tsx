import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Circle,
  Eraser,
  Frame,
  Hand,
  Lasso,
  MessageSquare,
  MousePointer2,
  Paintbrush,
  Pencil,
  Pentagon,
  PenTool,
  Pipette,
  Ruler,
  Search,
  Slash,
  Smile,
  Square,
  Star,
  Type,
  X,
} from 'lucide-react';
import { DesignStore } from '../engine/store';
import { FRAME_PRESETS, ShortcutBinding, ToolType } from '../engine/types';
import { formatShortcutDisplay } from '../engine/shortcuts';
import { EmptyState } from './ui';

interface BottomToolbarProps {
  store: DesignStore;
  version: number;
  shortcuts: ShortcutBinding[];
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  isLayerUnderToolbar?: boolean;
  toolbarBoxRef?: React.RefObject<HTMLDivElement | null>;
  iconifyOpen?: boolean;
  onToggleIconify?: () => void;
}

const TOOL_ICON_PROPS = { size: 20, strokeWidth: 1.75 } as const;
const MENU_ICON_PROPS = { size: 16, strokeWidth: 1.75 } as const;

const SELECT_TOOLS: {
  tool: ToolType;
  label: string;
  renderIcon: (props: { size: number; strokeWidth: number }) => React.ReactNode;
  shortcutId: string;
}[] = [
  { tool: 'select', label: 'Move', renderIcon: (p) => <MousePointer2 {...p} />, shortcutId: 'tool.select' },
  { tool: 'lasso', label: 'Lasso Select', renderIcon: (p) => <Lasso {...p} />, shortcutId: 'tool.lasso' },
];

const SHAPE_TOOLS: {
  tool: ToolType;
  label: string;
  renderIcon: (props: { size: number; strokeWidth: number }) => React.ReactNode;
  shortcutId?: string;
}[] = [
  { tool: 'rect', label: 'Rectangle', renderIcon: (p) => <Square {...p} />, shortcutId: 'tool.rect' },
  { tool: 'ellipse', label: 'Ellipse', renderIcon: (p) => <Circle {...p} />, shortcutId: 'tool.ellipse' },
  { tool: 'line', label: 'Line', renderIcon: (p) => <Slash {...p} />, shortcutId: 'tool.line' },
  { tool: 'arrow', label: 'Arrow', renderIcon: (p) => <ArrowUpRight {...p} />, shortcutId: 'tool.arrow' },
  { tool: 'polygon', label: 'Polygon', renderIcon: (p) => <Pentagon {...p} /> },
  { tool: 'star', label: 'Star', renderIcon: (p) => <Star {...p} /> },
];

type ToolbarMenuKind = 'select' | 'frame' | 'shape';
type PillSlot =
  | 'selectGroup'
  | 'frame'
  | 'shapeGroup'
  | 'pen'
  | 'pencil'
  | 'text'
  | 'brush'
  | 'eraser'
  | 'eyedropper'
  | 'measure'
  | 'hand'
  | 'zoom'
  | 'comment';

function slotForTool(tool: ToolType): PillSlot {
  if (tool === 'select' || tool === 'lasso') return 'selectGroup';
  if (tool === 'frame') return 'frame';
  if (
    tool === 'rect' ||
    tool === 'ellipse' ||
    tool === 'line' ||
    tool === 'arrow' ||
    tool === 'polygon' ||
    tool === 'star'
  ) {
    return 'shapeGroup';
  }
  return tool as PillSlot;
}

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  store,
  shortcuts,
  viewportRef,
  isLayerUnderToolbar = false,
  toolbarBoxRef,
  iconifyOpen = false,
  onToggleIconify,
}) => {
  const [openMenu, setOpenMenu] = useState<ToolbarMenuKind | null>(null);
  const [closingMenu, setClosingMenu] = useState<ToolbarMenuKind | null>(null);
  const [lastSelect, setLastSelect] = useState<ToolType>('select');
  const [lastShape, setLastShape] = useState<ToolType>('rect');
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number } | null>(null);
  const [dragPillLeft, setDragPillLeft] = useState<number | null>(null);
  const [frameSearch, setFrameSearch] = useState('');

  const rootRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<PillSlot, HTMLButtonElement>>(new Map());
  const frameSearchRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    dragging: boolean;
    pointerId: number;
    startX: number;
  } | null>(null);

  const activeTool = store.state.activeTool;
  const activeSlot = slotForTool(activeTool);

  useEffect(() => {
    if (activeTool === 'select' || activeTool === 'lasso') {
      setLastSelect(activeTool);
    } else if (SHAPE_TOOLS.some((s) => s.tool === activeTool)) {
      setLastShape(activeTool);
    }
  }, [activeTool]);

  const setBtnRef = (slot: PillSlot) => (el: HTMLButtonElement | null) => {
    if (el) btnRefs.current.set(slot, el);
    else btnRefs.current.delete(slot);
  };

  useLayoutEffect(() => {
    const updatePill = () => {
      const root = rootRef.current;
      const btn = btnRefs.current.get(activeSlot);
      if (!root || !btn) return;
      const rootRect = root.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setPillStyle({
        left: Math.round(btnRect.left - rootRect.left - root.clientLeft),
        width: Math.round(btnRect.width),
      });
    };
    updatePill();
    const ro = new ResizeObserver(updatePill);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [activeSlot]);

  const closeMenu = () => {
    if (!openMenu) return;
    const prev = openMenu;
    setClosingMenu(prev);
    setOpenMenu(null);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setClosingMenu(null), 130);
  };

  const toggleMenu = (kind: ToolbarMenuKind) => {
    if (openMenu === kind) {
      closeMenu();
    } else {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      window.dispatchEvent(new CustomEvent('vectorflow:close-menus', { detail: 'bottom-toolbar' }));
      setClosingMenu(null);
      setOpenMenu(kind);
    }
  };

  useEffect(() => {
    const onGlobalClose = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== 'bottom-toolbar') {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        setClosingMenu(null);
        setOpenMenu(null);
      }
    };
    window.addEventListener('vectorflow:close-menus', onGlobalClose);
    return () => window.removeEventListener('vectorflow:close-menus', onGlobalClose);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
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
  }, [openMenu]);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  useEffect(() => {
    if (openMenu === 'frame') {
      const id = window.requestAnimationFrame(() => frameSearchRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    }
    setFrameSearch('');
  }, [openMenu]);

  const sortedFramePresets = useMemo(
    () =>
      [...FRAME_PRESETS].sort(
        (a, b) => a.width * a.height - b.width * b.height || a.width - b.width || a.height - b.height
      ),
    []
  );

  const filteredFramePresets = useMemo(() => {
    const q = frameSearch.trim().toLowerCase();
    if (!q) return sortedFramePresets;
    return sortedFramePresets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        `${p.width}x${p.height}`.includes(q) ||
        `${p.width}×${p.height}`.includes(q)
    );
  }, [frameSearch, sortedFramePresets]);

  const getKey = (id?: string) => {
    if (!id) return '';
    const found = shortcuts.find((s) => s.id === id);
    return found ? ` (${formatShortcutDisplay(found.keys)})` : '';
  };

  const currentSelectDef =
    SELECT_TOOLS.find((s) => s.tool === activeTool) ||
    SELECT_TOOLS.find((s) => s.tool === lastSelect) ||
    SELECT_TOOLS[0];
  const isSelectActive = activeTool === 'select' || activeTool === 'lasso';

  const currentShapeDef =
    SHAPE_TOOLS.find((s) => s.tool === activeTool) ||
    SHAPE_TOOLS.find((s) => s.tool === lastShape) ||
    SHAPE_TOOLS[0];
  const isShapeActive = SHAPE_TOOLS.some((s) => s.tool === activeTool);

  const insertPresetFrame = (name: string, width: number, height: number) => {
    const cam = store.getActivePage().camera;
    const vw = viewportRef.current.width || 800;
    const vh = viewportRef.current.height || 600;
    const wx = (vw / 2 - cam.x) / cam.zoom;
    const wy = (vh / 2 - cam.y) / cam.zoom;
    const id = store.createNode(
      'frame',
      Math.round(wx - width / 2),
      Math.round(wy - height / 2),
      width,
      height,
      { name }
    );
    store.setSelection([id]);
    store.setTool('select');
    closeMenu();
  };

  const visibleMenu = openMenu || closingMenu;
  const isClosing = !openMenu && Boolean(closingMenu);

  const assignRootRefs = (el: HTMLDivElement | null) => {
    rootRef.current = el;
    if (toolbarBoxRef) {
      toolbarBoxRef.current = el;
    }
  };

  const toolForSlot = (slot: PillSlot): ToolType => {
    if (slot === 'selectGroup') return lastSelect;
    if (slot === 'shapeGroup') return lastShape;
    return slot;
  };

  const handleToolbarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    // Don't hijack clicks on flyout chevron buttons or open flyout menus
    const target = e.target as HTMLElement;
    if (target.closest('[data-toolbar-chevron="true"]') || target.closest('[data-toolbar-menu="true"]')) {
      return;
    }
    dragRef.current = {
      active: true,
      dragging: false,
      pointerId: e.pointerId,
      startX: e.clientX,
    };
  };

  const handleToolbarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const root = rootRef.current;
    if (!drag || !drag.active || !root) return;

    if (!drag.dragging) {
      if (Math.abs(e.clientX - drag.startX) < 5) return;
      drag.dragging = true;
      closeMenu();
      try {
        root.setPointerCapture(drag.pointerId);
      } catch {
        // ignore if pointer capture is unavailable
      }
    }

    const rootRect = root.getBoundingClientRect();
    const localX = e.clientX - rootRect.left - root.clientLeft;

    let closestSlot: PillSlot | null = null;
    let closestDist = Infinity;
    let minLeft = Infinity;
    let maxLeft = -Infinity;
    let activeWidth = 44;

    btnRefs.current.forEach((btn, slot) => {
      const r = btn.getBoundingClientRect();
      const left = r.left - rootRect.left - root.clientLeft;
      const center = left + r.width / 2;
      if (left < minLeft) minLeft = left;
      if (left > maxLeft) maxLeft = left;
      const dist = Math.abs(localX - center);
      if (dist < closestDist) {
        closestDist = dist;
        closestSlot = slot;
        activeWidth = r.width;
      }
    });

    if (minLeft !== Infinity && maxLeft !== -Infinity) {
      const clampedLeft = Math.max(minLeft, Math.min(maxLeft, localX - activeWidth / 2));
      setDragPillLeft(clampedLeft);
    }

    if (closestSlot && closestSlot !== activeSlot) {
      store.setTool(toolForSlot(closestSlot));
    }
  };

  const handleToolbarPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.dragging && rootRef.current) {
      try {
        if (rootRef.current.hasPointerCapture(e.pointerId)) {
          rootRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    dragRef.current = null;
    setDragPillLeft(null);
  };

  return (
    <div className="fixed bottom-4 inset-x-0 z-30 flex justify-center pointer-events-none px-3">
      <div
        ref={assignRootRefs}
        onPointerDown={handleToolbarPointerDown}
        onPointerMove={handleToolbarPointerMove}
        onPointerUp={handleToolbarPointerUp}
        onPointerCancel={handleToolbarPointerUp}
        /* Concentric radius formula: inner items are 44px circles (r_inner = 22px) + padding 8px (p-2) => outer radius = 30px */
        className={`relative pointer-events-auto flex items-center border border-[var(--border-hairline)] shadow-[var(--shadow-float)] p-2 rounded-[1.875rem] gap-1 max-w-full select-none touch-none transition-[background-color,backdrop-filter] duration-150 ${
          isLayerUnderToolbar
            ? 'bg-[var(--bg-panel)]/72 backdrop-blur-md'
            : 'bg-[var(--bg-panel)]'
        }`}
      >
        {/* Sliding active tool pill */}
        {pillStyle && (
          <div
            aria-hidden="true"
            style={{
              width: pillStyle.width,
              transform: `translate3d(${dragPillLeft !== null ? dragPillLeft : pillStyle.left}px, 0, 0)`,
            }}
            className={`absolute top-2 left-0 h-11 rounded-full bg-[var(--accent)] pointer-events-none will-change-transform ${
              dragPillLeft !== null
                ? 'transition-none'
                : 'transition-[transform,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
          />
        )}

        {/* Move / Lasso Select + Flyout */}
        <div className="relative flex items-center z-10">
          <ToolBtn
            btnRef={setBtnRef('selectGroup')}
            title={`${currentSelectDef.label}${getKey(currentSelectDef.shortcutId)}`}
            active={isSelectActive}
            onSelect={() => {
              store.setTool(currentSelectDef.tool);
              closeMenu();
            }}
          >
            {currentSelectDef.renderIcon(TOOL_ICON_PROPS)}
          </ToolBtn>
          <button
            type="button"
            data-toolbar-chevron="true"
            title="Selection Tools"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              toggleMenu('select');
            }}
            className="w-5 h-11 -ml-0.5 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-120"
          >
            <ChevronDown className="w-[0.9rem] h-[0.9rem]" strokeWidth={2} />
          </button>

          {visibleMenu === 'select' && (
            <div
              data-toolbar-menu="true"
              className={`absolute bottom-[calc(100%+12px)] left-0 w-48 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.8333em] py-1.5 z-40 ${
                isClosing ? 'menu-closing' : 'menu-open'
              }`}
            >
              {SELECT_TOOLS.map((s) => (
                <button
                  key={s.tool}
                  type="button"
                  onClick={() => {
                    setLastSelect(s.tool);
                    store.setTool(s.tool);
                    closeMenu();
                  }}
                  className={`w-full h-8 pl-2.5 pr-3 flex items-center justify-between text-[1rem] hover:bg-[var(--bg-hover)] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white ${
                    activeTool === s.tool ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {s.renderIcon(MENU_ICON_PROPS)}
                    <span className="[text-box:trim-both_cap_alphabetic]">{s.label}</span>
                  </span>
                  <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)] [text-box:trim-both_cap_alphabetic]">
                    {formatShortcutDisplay(shortcuts.find((b) => b.id === s.shortcutId)?.keys || '')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Frame + Presets Flyout */}
        <div className="relative flex items-center z-10">
          <ToolBtn
            btnRef={setBtnRef('frame')}
            title={`Frame${getKey('tool.frame')}`}
            active={activeTool === 'frame'}
            onSelect={() => {
              store.setTool('frame');
              closeMenu();
            }}
          >
            <Frame {...TOOL_ICON_PROPS} />
          </ToolBtn>
          <button
            type="button"
            data-toolbar-chevron="true"
            title="Frame Presets"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              toggleMenu('frame');
            }}
            className="w-5 h-11 -ml-0.5 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-120"
          >
            <ChevronDown className="w-[0.9rem] h-[0.9rem]" strokeWidth={2} />
          </button>

          {visibleMenu === 'frame' && (
            <div
              data-toolbar-menu="true"
              className={`absolute bottom-[calc(100%+12px)] left-0 w-60 max-h-[min(26rem,calc(100dvh-6.5rem))] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.8333em] flex flex-col overflow-hidden z-40 ${
                isClosing ? 'menu-closing' : 'menu-open'
              }`}
            >
              <div className="flex-1 min-h-0 overflow-y-auto panel-scroll py-1.5">
                {filteredFramePresets.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<Frame size={22} strokeWidth={1.5} />}
                    title="No matching presets"
                    description="Try a device name or size"
                    className="py-5 px-3"
                  />
                ) : (
                  filteredFramePresets.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => insertPresetFrame(p.name, p.width, p.height)}
                      className="w-full h-8 pl-2.5 pr-3 flex items-center justify-between gap-2 text-[1rem] hover:bg-[var(--bg-hover)] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white text-[var(--text-primary)]"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Frame {...MENU_ICON_PROPS} className="text-[var(--text-secondary)] shrink-0" />
                        <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                          {p.name}
                        </span>
                      </span>
                      <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">
                        {p.width}×{p.height}
                      </span>
                    </button>
                  ))
                )}
              </div>
              <div className="p-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] shrink-0">
                <div className="flex items-center h-7 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
                  <Search size={13} strokeWidth={1.85} className="text-[var(--text-muted)] mr-1.5 shrink-0" />
                  <input
                    ref={frameSearchRef}
                    type="text"
                    value={frameSearch}
                    onChange={(e) => setFrameSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        closeMenu();
                      } else if (e.key === 'Enter' && filteredFramePresets.length > 0) {
                        e.preventDefault();
                        const first = filteredFramePresets[0];
                        insertPresetFrame(first.name, first.width, first.height);
                      }
                    }}
                    placeholder="Search frame presets..."
                    className="w-full min-w-0 bg-transparent outline-none text-[0.9167rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] select-text"
                  />
                  {frameSearch && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setFrameSearch('');
                        frameSearchRef.current?.focus();
                      }}
                      className="ml-1 w-4 h-4 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
                    >
                      <X size={11} strokeWidth={2} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Shapes + Arrow Flyout */}
        <div className="relative flex items-center z-10">
          <ToolBtn
            btnRef={setBtnRef('shapeGroup')}
            title={`${currentShapeDef.label}${getKey(currentShapeDef.shortcutId)}`}
            active={isShapeActive}
            onSelect={() => {
              store.setTool(currentShapeDef.tool);
              closeMenu();
            }}
          >
            {currentShapeDef.renderIcon(TOOL_ICON_PROPS)}
          </ToolBtn>
          <button
            type="button"
            data-toolbar-chevron="true"
            title="Shapes"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              toggleMenu('shape');
            }}
            className="w-5 h-11 -ml-0.5 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-120"
          >
            <ChevronDown className="w-[0.9rem] h-[0.9rem]" strokeWidth={2} />
          </button>

          {visibleMenu === 'shape' && (
            <div
              data-toolbar-menu="true"
              className={`absolute bottom-[calc(100%+12px)] left-0 w-48 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.8333em] py-1.5 z-40 ${
                isClosing ? 'menu-closing' : 'menu-open'
              }`}
            >
              {SHAPE_TOOLS.map((s) => (
                <button
                  key={s.tool}
                  type="button"
                  onClick={() => {
                    setLastShape(s.tool);
                    store.setTool(s.tool);
                    closeMenu();
                  }}
                  className={`w-full h-8 pl-2.5 pr-3 flex items-center justify-between text-[1rem] hover:bg-[var(--bg-hover)] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white ${
                    activeTool === s.tool ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {s.renderIcon(MENU_ICON_PROPS)}
                    <span className="[text-box:trim-both_cap_alphabetic]">{s.label}</span>
                  </span>
                  {s.shortcutId && (
                    <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)] [text-box:trim-both_cap_alphabetic]">
                      {formatShortcutDisplay(shortcuts.find((b) => b.id === s.shortcutId)?.keys || '')}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Pen */}
        <ToolBtn
          btnRef={setBtnRef('pen')}
          title={`Pen${getKey('tool.pen')}`}
          active={activeTool === 'pen'}
          onSelect={() => {
            store.setTool('pen');
            closeMenu();
          }}
        >
          <PenTool {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Freehand Pencil */}
        <ToolBtn
          btnRef={setBtnRef('pencil')}
          title={`Pencil${getKey('tool.pencil')}`}
          active={activeTool === 'pencil'}
          onSelect={() => {
            store.setTool('pencil');
            closeMenu();
          }}
        >
          <Pencil {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Text */}
        <ToolBtn
          btnRef={setBtnRef('text')}
          title={`Text${getKey('tool.text')}`}
          active={activeTool === 'text'}
          onSelect={() => {
            store.setTool('text');
            closeMenu();
          }}
        >
          <Type {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Insert Icon (Iconify) */}
        {onToggleIconify && (
          <button
            type="button"
            data-toolbar-chevron="true"
            title="Insert Icon (Iconify)"
            aria-label="Insert Icon"
            aria-pressed={iconifyOpen}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              closeMenu();
              onToggleIconify();
            }}
            className={`relative z-10 w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              iconifyOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Smile {...TOOL_ICON_PROPS} />
          </button>
        )}

        <div className="relative z-10 w-px h-7 bg-[var(--border-hairline)] mx-1.5 shrink-0" />

        {/* Brush */}
        <ToolBtn
          btnRef={setBtnRef('brush')}
          title={`Brush${getKey('tool.brush')}`}
          active={activeTool === 'brush'}
          onSelect={() => {
            store.setTool('brush');
            closeMenu();
          }}
        >
          <Paintbrush {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Eraser */}
        <ToolBtn
          btnRef={setBtnRef('eraser')}
          title={`Eraser${getKey('tool.eraser')}`}
          active={activeTool === 'eraser'}
          onSelect={() => {
            store.setTool('eraser');
            closeMenu();
          }}
        >
          <Eraser {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Eyedropper */}
        <ToolBtn
          btnRef={setBtnRef('eyedropper')}
          title={`Eyedropper${getKey('tool.eyedropper')}`}
          active={activeTool === 'eyedropper'}
          onSelect={() => {
            store.setTool('eyedropper');
            closeMenu();
          }}
        >
          <Pipette {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Measure Ruler */}
        <ToolBtn
          btnRef={setBtnRef('measure')}
          title={`Measure${getKey('tool.measure')}`}
          active={activeTool === 'measure'}
          onSelect={() => {
            store.setTool('measure');
            closeMenu();
          }}
        >
          <Ruler {...TOOL_ICON_PROPS} />
        </ToolBtn>

        <div className="relative z-10 w-px h-7 bg-[var(--border-hairline)] mx-1.5 shrink-0" />

        {/* Hand */}
        <ToolBtn
          btnRef={setBtnRef('hand')}
          title={`Hand${getKey('tool.hand')}`}
          active={activeTool === 'hand'}
          onSelect={() => {
            store.setTool('hand');
            closeMenu();
          }}
        >
          <Hand {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Zoom */}
        <ToolBtn
          btnRef={setBtnRef('zoom')}
          title={`Zoom${getKey('tool.zoom')}`}
          active={activeTool === 'zoom'}
          onSelect={() => {
            store.setTool('zoom');
            closeMenu();
          }}
        >
          <Search {...TOOL_ICON_PROPS} />
        </ToolBtn>

        {/* Comment Pin */}
        <ToolBtn
          btnRef={setBtnRef('comment')}
          title={`Comment${getKey('tool.comment')}`}
          active={activeTool === 'comment'}
          onSelect={() => {
            store.setTool('comment');
            closeMenu();
          }}
        >
          <MessageSquare {...TOOL_ICON_PROPS} />
        </ToolBtn>
      </div>
    </div>
  );
};

const ToolBtn: React.FC<{
  title: string;
  active: boolean;
  onSelect: () => void;
  btnRef?: (el: HTMLButtonElement | null) => void;
  children: React.ReactNode;
}> = ({ title, active, onSelect, btnRef, children }) => (
  <button
    ref={btnRef}
    type="button"
    title={title}
    onPointerDown={(e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      onSelect();
    }}
    className={`relative z-10 w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
      active
        ? 'text-white'
        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    }`}
  >
    {children}
  </button>
);
