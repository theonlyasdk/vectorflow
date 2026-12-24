import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { DesignStore } from '../../engine/store';
import {
  ALL_KITS_ID,
  buildKitColorRemap,
  BUILTIN_KITS,
  COLOR_PALETTE_PRESETS,
  exportKitAsJson,
  KitColorToken,
  KitDefinition,
  KitItemDefinition,
} from '../../engine/kits';
import { ColorPickerPopover, CustomSelect } from '../Controls';
import { Button, EmptyState } from '../ui';
import { KitItemThumbnail, renderKitItemToCanvas } from '../KitPreview';
import type { ContextMenuItemDef } from '../LeftPanel';
import {
  IconCopy,
  IconExport,
  IconImport,
  IconLayers,
  IconM3Kit,
  IconPlus,
  IconSearch,
  IconSparkles,
} from '../Icons';

interface KitsSidebarTabProps {
  store: DesignStore;
  width: number;
  isOverlay?: boolean;
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  kits: KitDefinition[];
  controlledKitId?: string;
  onSelectKitId?: (id: string) => void;
  onImportKitJson: (file: File) => void;
  onUpdateKitTokens: (kitId: string, nextTokens: KitColorToken[]) => void;
  onDragKitItemStart: (item: KitItemDefinition | null, colorMap?: Record<string, string>) => void;
  onOpenAiKitGenerator?: () => void;
  isAiGenerating?: boolean;
  onOpenContextMenu: (x: number, y: number, items: ContextMenuItemDef[]) => void;
  onCloseOverlay?: () => void;
}

export const KitsSidebarTab: React.FC<KitsSidebarTabProps> = ({
  store,
  width,
  isOverlay,
  viewportRef,
  kits,
  controlledKitId,
  onSelectKitId,
  onImportKitJson,
  onUpdateKitTokens,
  onDragKitItemStart,
  onOpenAiKitGenerator,
  isAiGenerating,
  onOpenContextMenu,
  onCloseOverlay,
}) => {
  const [localKitId, setLocalKitId] = useState<string>(() => kits[0]?.id || 'material-3');
  const activeKitId = controlledKitId ?? localKitId;
  const setActiveKitId = (id: string) => {
    setLocalKitId(id);
    onSelectKitId?.(id);
  };

  const [kitQuery, setKitQuery] = useState('');
  const [hoveredKitItem, setHoveredKitItem] = useState<{
    item: KitItemDefinition;
    colorMap?: Record<string, string>;
    kitName?: string;
    top: number;
  } | null>(null);
  const [editingSwatch, setEditingSwatch] = useState<{ kitId: string; index: number; top: number } | null>(null);
  const [kitMenuOpen, setKitMenuOpen] = useState(false);
  const kitMenuRef = useRef<HTMLDivElement>(null);
  const kitFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!kitMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (kitMenuRef.current && !kitMenuRef.current.contains(e.target as Node)) setKitMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setKitMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [kitMenuOpen]);

  useEffect(() => {
    if (!editingSwatch) return;
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('[data-palette-popover]')) return;
      setEditingSwatch(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingSwatch(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [editingSwatch]);

  const page = store.getActivePage();
  const isAllKits = activeKitId === ALL_KITS_ID;
  const activeKit = isAllKits ? undefined : (kits.find((k) => k.id === activeKitId) || kits[0]);
  const activeBaseTokens = activeKit ? BUILTIN_KITS.find((b) => b.id === activeKit.id)?.tokens : undefined;
  const activeColorMap = buildKitColorRemap(activeKit?.tokens, activeBaseTokens);

  const colorMapByKitId = useMemo(() => {
    const map = new Map<string, Record<string, string> | undefined>();
    for (const k of kits) {
      const base = BUILTIN_KITS.find((b) => b.id === k.id)?.tokens;
      map.set(k.id, buildKitColorRemap(k.tokens, base));
    }
    return map;
  }, [kits]);

  const totalKitItems = useMemo(() => kits.reduce((sum, k) => sum + k.items.length, 0), [kits]);

  const insertKitAtCenter = (item: KitItemDefinition, colorMap?: Record<string, string>) => {
    const cam = page.camera;
    const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
    const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;
    store.insertKitItem(item, wx, wy, colorMap);
    onCloseOverlay?.();
  };

  const applyTokenColor = (hex: string) => {
    if (store.state.selectedIds.length === 0) return;
    store.updateNodes(store.state.selectedIds, (n) => {
      if (n.fills.length > 0) n.fills[0] = { ...n.fills[0], type: 'solid', color: hex, visible: true };
      else n.fills = [{ type: 'solid', color: hex, opacity: 1, visible: true }];
    });
  };

  const tokensMatch = (a?: KitColorToken[], b?: KitColorToken[]) =>
    Boolean(a && b && a.length === b.length && a.every((tok, idx) => tok.hex.toUpperCase() === b[idx]?.hex.toUpperCase()));

  const matchedPreset = activeKit ? COLOR_PALETTE_PRESETS.find((preset) => tokensMatch(preset.tokens, activeKit.tokens)) : undefined;
  const isDefaultKitTokens = !matchedPreset && Boolean(activeKit && activeBaseTokens && tokensMatch(activeBaseTokens, activeKit.tokens));
  const activePresetValue = matchedPreset ? matchedPreset.id : isDefaultKitTokens ? '__kit_default__' : 'custom';

  const renderPaletteDots = (colors: string[]) => (
    <span className="inline-flex items-center -space-x-1 shrink-0">
      {colors.slice(0, 3).map((c, idx) => (
        <span key={`${c}_${idx}`} style={{ backgroundColor: c }} className="w-2.5 h-2.5 rounded-full border border-[var(--bg-panel)]" />
      ))}
    </span>
  );

  const hasKitDefaultInPresets = Boolean(activeBaseTokens && COLOR_PALETTE_PRESETS.some((p) => tokensMatch(p.tokens, activeBaseTokens)));
  const paletteOptions = [
    ...(activePresetValue === 'custom' && activeKit ? [{ value: 'custom', label: 'Custom', icon: renderPaletteDots(activeKit.tokens.map((t) => t.hex)) }] : []),
    ...(activeKit && activeBaseTokens && !hasKitDefaultInPresets ? [{ value: '__kit_default__', label: `${activeKit.name} Default`, icon: renderPaletteDots(activeBaseTokens.map((t) => t.hex)) }] : []),
    ...COLOR_PALETTE_PRESETS.map((preset) => ({ value: preset.id, label: preset.name, icon: renderPaletteDots(preset.tokens.map((t) => t.hex)) })),
  ];

  const editingToken = editingSwatch && activeKit && editingSwatch.kitId === activeKit.id ? activeKit.tokens[editingSwatch.index] || null : null;
  const trimmedQuery = kitQuery.trim().toLowerCase();
  const filteredEntries = useMemo(() => {
    const source = isAllKits
      ? kits.flatMap((k) => k.items.map((item) => ({ kit: k, item, colorMap: colorMapByKitId.get(k.id) })))
      : activeKit
        ? activeKit.items.map((item) => ({ kit: activeKit, item, colorMap: activeColorMap }))
        : [];
    if (!trimmedQuery) return source;
    return source.filter(
      ({ kit, item }) =>
        item.name.toLowerCase().includes(trimmedQuery) ||
        item.category.toLowerCase().includes(trimmedQuery) ||
        (isAllKits && kit.name.toLowerCase().includes(trimmedQuery))
    );
  }, [isAllKits, kits, activeKit, activeColorMap, colorMapByKitId, trimmedQuery]);

  return (
    <>
      <input
        ref={kitFileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportKitJson(f);
          e.target.value = '';
        }}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="p-2 flex items-center gap-1 shrink-0">
          <CustomSelect
            value={isAllKits ? ALL_KITS_ID : (activeKit?.id || '')}
            options={[
              { value: ALL_KITS_ID, label: 'All Kits', icon: <IconM3Kit />, meta: `${totalKitItems}` },
              ...kits.map((k) => ({ value: k.id, label: k.name, icon: <IconM3Kit />, meta: `${k.items.length}` })),
            ]}
            onChange={(val) => {
              setEditingSwatch(null);
              setActiveKitId(val);
            }}
            title="Select Kit"
            className="flex-1 min-w-0"
          />
          <div ref={kitMenuRef} className="relative shrink-0">
            <button
              type="button"
              title="Kit Actions"
              onClick={() => setKitMenuOpen((v) => !v)}
              className={`w-7 h-7 rounded-[0.3333em] flex items-center justify-center border transition-colors ${
                isAiGenerating
                  ? 'ai-shimmer-btn bg-[var(--accent)] border-[var(--accent)] text-white'
                  : kitMenuOpen
                    ? 'bg-[var(--bg-hover)] border-[var(--border-hairline)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-input)] border-transparent hover:border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                <circle cx="3.5" cy="8" r="1.3" />
                <circle cx="8" cy="8" r="1.3" />
                <circle cx="12.5" cy="8" r="1.3" />
              </svg>
            </button>
            {kitMenuOpen && (
              <div className="absolute right-0 top-[calc(100%+4px)] w-48 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.5em] py-1 z-50 menu-open">
                <button
                  type="button"
                  onClick={() => {
                    setKitMenuOpen(false);
                    kitFileInputRef.current?.click();
                  }}
                  className="w-full h-7 pl-2 pr-2.5 flex items-center gap-2 text-[0.9167rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <IconImport className="text-[var(--text-secondary)] shrink-0" />
                  <span className="[text-box:trim-both_cap_alphabetic]">Import Kit JSON</span>
                </button>
                {activeKit && (
                  <button
                    type="button"
                    onClick={() => {
                      setKitMenuOpen(false);
                      exportKitAsJson(activeKit);
                    }}
                    className="w-full h-7 pl-2 pr-2.5 flex items-center gap-2 text-[0.9167rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <IconExport className="text-[var(--text-secondary)] shrink-0" />
                    <span className="[text-box:trim-both_cap_alphabetic]">Export Kit JSON</span>
                  </button>
                )}
                {onOpenAiKitGenerator && (
                  <>
                    <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setKitMenuOpen(false);
                        onOpenAiKitGenerator();
                      }}
                      className="w-full h-7 pl-[7px] pr-2.5 flex items-center gap-2 text-[0.9167rem] text-[var(--accent)] hover:bg-[var(--accent-soft)] font-medium"
                    >
                      <IconSparkles className="shrink-0" />
                      <span className="[text-box:trim-both_cap_alphabetic]">Generate Kit with AI</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-2 pb-2 shrink-0">
          <div className="flex items-center h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-transparent focus-within:border-[var(--accent)]">
            <IconSearch className="text-[var(--text-muted)] mr-1.5" />
            <input
              type="text"
              data-testid="kits-search"
              value={kitQuery}
              onChange={(e) => setKitQuery(e.target.value)}
              placeholder={isAllKits ? 'Search all kits' : 'Search kit items'}
              className="w-full bg-transparent outline-none text-[0.9167rem]"
            />
          </div>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

        <div className="flex-1 overflow-y-auto panel-scroll">
          {filteredEntries.length === 0 ? (
            <EmptyState
              icon={<Search size={30} strokeWidth={1.6} />}
              title="No matching items"
              description="Try another keyword or clear your filter"
              action={
                <Button size="sm" variant="secondary" onClick={() => setKitQuery('')}>
                  Clear filter
                </Button>
              }
              className="px-4 py-10"
            />
          ) : (
            <div className="p-2 grid grid-cols-1 gap-2">
              {filteredEntries.map(({ kit, item, colorMap }) => (
                <div
                  key={`${kit.id}:${item.id}`}
                  draggable
                  onMouseEnter={(e) =>
                    setHoveredKitItem({
                      item,
                      colorMap,
                      kitName: isAllKits ? kit.name : undefined,
                      top: e.currentTarget.getBoundingClientRect().top,
                    })
                  }
                  onMouseLeave={() => setHoveredKitItem(null)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenContextMenu(e.clientX, e.clientY, [
                      { label: 'Insert to Canvas', icon: <IconPlus />, action: () => insertKitAtCenter(item, colorMap) },
                      { label: 'Export Kit JSON', icon: <IconExport />, action: () => exportKitAsJson(kit) },
                    ]);
                  }}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-vecta-kit-item', JSON.stringify(item));
                    if (colorMap) {
                      e.dataTransfer.setData('application/x-vecta-kit-colormap', JSON.stringify(colorMap));
                    }
                    e.dataTransfer.effectAllowed = 'copy';
                    const dragCanvas = document.createElement('canvas');
                    const dw = Math.min(220, Math.max(80, item.width));
                    const dh = Math.min(140, Math.max(48, item.height));
                    renderKitItemToCanvas(dragCanvas, item, dw, dh, 4, colorMap);
                    dragCanvas.style.position = 'fixed';
                    dragCanvas.style.top = '-9999px';
                    document.body.appendChild(dragCanvas);
                    e.dataTransfer.setDragImage(dragCanvas, dw / 2, dh / 2);
                    requestAnimationFrame(() => document.body.removeChild(dragCanvas));
                    onDragKitItemStart(item, colorMap);
                    setHoveredKitItem(null);
                  }}
                  onDragEnd={() => onDragKitItemStart(null)}
                  onClick={() => insertKitAtCenter(item, colorMap)}
                  className="group rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-grab active:cursor-grabbing overflow-hidden transition-colors duration-100"
                >
                  <div className="h-[5.6667rem] flex items-center justify-center bg-[var(--bg-app)]/60 overflow-hidden">
                    <KitItemThumbnail item={item} width={200} height={64} colorMap={colorMap} />
                  </div>
                  <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
                  <div className="h-7 px-2 flex items-center justify-between gap-2">
                    <span className="truncate text-[0.9167rem] font-medium text-[var(--text-primary)]">{item.name}</span>
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0">
                      {isAllKits ? `${kit.name} · ` : ''}{item.width}×{item.height}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {activeKit && activeKit.tokens.length > 0 && (
          <div className="shrink-0 bg-[var(--bg-panel)] border-t border-[var(--border-hairline)] p-2 space-y-2">
            <CustomSelect
              value={activePresetValue}
              options={paletteOptions}
              title="Color Palette Preset"
              onChange={(presetId) => {
                if (presetId === '__kit_default__' && activeBaseTokens) {
                  onUpdateKitTokens(activeKit.id, activeBaseTokens.map((t) => ({ ...t })));
                  setEditingSwatch(null);
                  return;
                }
                const preset = COLOR_PALETTE_PRESETS.find((p) => p.id === presetId);
                if (!preset) return;
                onUpdateKitTokens(activeKit.id, preset.tokens.map((t) => ({ ...t })));
                setEditingSwatch(null);
              }}
            />
            <div className="grid grid-cols-7 gap-1">
              {activeKit.tokens.map((tok, idx) => {
                const isEditing = editingSwatch?.kitId === activeKit.id && editingSwatch.index === idx;
                return (
                  <button
                    key={tok.role}
                    type="button"
                    title={`${tok.name} (${tok.hex})`}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setEditingSwatch(
                        isEditing ? null : { kitId: activeKit.id, index: idx, top: Math.max(44, Math.min(window.innerHeight - 360, rect.top - 180)) }
                      );
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      onOpenContextMenu(e.clientX, e.clientY, [
                        { label: 'Edit Color', icon: <IconM3Kit />, action: () => setEditingSwatch({ kitId: activeKit.id, index: idx, top: Math.max(44, Math.min(window.innerHeight - 360, rect.top - 180)) }) },
                        { label: 'Apply to Selected Fill', icon: <IconLayers />, disabled: store.state.selectedIds.length === 0, action: () => applyTokenColor(tok.hex) },
                        { label: 'Copy Hex', icon: <IconCopy />, action: () => void navigator.clipboard?.writeText(tok.hex.toUpperCase()) },
                      ]);
                    }}
                    style={{ backgroundColor: tok.hex }}
                    className={`h-6 rounded-[0.3333em] border ${
                      isEditing ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--border-hairline)] hover:border-[var(--accent)]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

      {editingSwatch && editingToken && activeKit && (
        <div data-palette-popover style={{ left: (isOverlay ? 276 : width) + 8, top: editingSwatch.top }} className="fixed z-50">
          <ColorPickerPopover
            color={editingToken.hex}
            headerLabel={editingToken.name}
            swatches={activeBaseTokens ?? COLOR_PALETTE_PRESETS[0].tokens}
            actionLabel={store.state.selectedIds.length > 0 ? 'Apply Fill' : undefined}
            onAction={() => applyTokenColor(editingToken.hex)}
            onChangeColor={(hex) => {
              const nextTokens = activeKit.tokens.map((t, i) => (i === editingSwatch.index ? { ...t, hex } : t));
              onUpdateKitTokens(activeKit.id, nextTokens);
            }}
            onClose={() => setEditingSwatch(null)}
          />
        </div>
      )}

      {hoveredKitItem && !isOverlay && (
        <div
          style={{ left: width + 8, top: Math.max(44, Math.min(window.innerHeight - 210, hoveredKitItem.top)) }}
          className="fixed z-40 w-[20rem] rounded-[0.6667em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] pointer-events-none overflow-hidden"
        >
          <div className="h-[11.3333rem] flex items-center justify-center bg-[var(--bg-canvas)]">
            <KitItemThumbnail item={hoveredKitItem.item} width={224} height={124} colorMap={hoveredKitItem.colorMap} />
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          <div className="h-8 px-2.5 flex items-center justify-between gap-2 text-[0.9167rem]">
            <span className="font-medium truncate">{hoveredKitItem.item.name}</span>
            <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0">
              {hoveredKitItem.kitName ? `${hoveredKitItem.kitName} · ` : ''}{hoveredKitItem.item.width}×{hoveredKitItem.item.height}
            </span>
          </div>
        </div>
      )}
    </>
  );
};
