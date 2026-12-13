import React, { useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { DesignStore } from '../engine/store';
import { NodeType } from '../engine/types';
import {
  buildKitColorRemap,
  BUILTIN_KITS,
  COLOR_PALETTE_PRESETS,
  exportKitAsJson,
  KitColorToken,
  KitDefinition,
  KitItemDefinition,
} from '../engine/kits';
import { ColorPickerPopover, CustomSelect } from './Controls';
import { KitItemThumbnail, renderKitItemToCanvas } from './KitPreview';
import {
  IconBrush,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconComponent,
  IconCopy,
  IconEllipse,
  IconEmptyBox,
  IconExport,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconGroup,
  IconImage,
  IconImport,
  IconInstance,
  IconLayers,
  IconLine,
  IconLock,
  IconM3Kit,
  IconPage,
  IconPen,
  IconPlus,
  IconPolygon,
  IconRect,
  IconSearch,
  IconSparkles,
  IconStar,
  IconText,
  IconTrash,
  IconUnlock,
} from './Icons';

export interface ContextMenuItemDef {
  divider?: true;
  label?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  action?: () => void;
}

interface LeftPanelProps {
  store: DesignStore;
  version: number;
  width: number;
  onResizeWidth: (w: number) => void;
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  kits: KitDefinition[];
  activeKitId?: string;
  onSelectKitId?: (id: string) => void;
  onImportKitJson: (file: File) => void;
  onUpdateKitTokens: (kitId: string, tokens: KitColorToken[]) => void;
  onDragKitItemStart: (item: KitItemDefinition | null) => void;
  onOpenAiKitGenerator?: () => void;
  onModifySelectionWithAi?: () => void;
  isAiGenerating?: boolean;
  onOpenContextMenu: (x: number, y: number, items: ContextMenuItemDef[]) => void;
  isOverlay?: boolean;
  onCloseOverlay?: () => void;
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  store,
  width,
  onResizeWidth,
  viewportRef,
  kits,
  activeKitId: controlledKitId,
  onSelectKitId,
  onImportKitJson,
  onUpdateKitTokens,
  onDragKitItemStart,
  onOpenAiKitGenerator,
  onModifySelectionWithAi,
  isAiGenerating,
  onOpenContextMenu,
  isOverlay,
  onCloseOverlay,
}) => {
  const [tab, setTab] = useState<'layers' | 'kits'>('layers');
  const [localKitId, setLocalKitId] = useState<string>(() => kits[0]?.id || 'material-3');
  const activeKitId = controlledKitId ?? localKitId;
  const setActiveKitId = (id: string) => {
    setLocalKitId(id);
    onSelectKitId?.(id);
  };
  const [pagesExpanded, setPagesExpanded] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string;
    pos: 'before' | 'inside' | 'after';
  } | null>(null);
  const [kitQuery, setKitQuery] = useState('');
  const [hoveredKitItem, setHoveredKitItem] = useState<{
    item: KitItemDefinition;
    top: number;
  } | null>(null);
  const [editingSwatch, setEditingSwatch] = useState<{
    kitId: string;
    index: number;
    top: number;
  } | null>(null);

  const [kitMenuOpen, setKitMenuOpen] = useState(false);
  const kitMenuRef = useRef<HTMLDivElement>(null);
  const kitFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!kitMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (kitMenuRef.current && !kitMenuRef.current.contains(e.target as Node)) {
        setKitMenuOpen(false);
      }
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
      const target = e.target as HTMLElement;
      if (target.closest('[data-palette-popover]')) return;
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

  const doc = store.state.doc;
  const page = store.getActivePage();
  const selectedSet = new Set(store.state.selectedIds);
  const activeKit = kits.find((k) => k.id === activeKitId) || kits[0];
  const activeBaseTokens = activeKit
    ? BUILTIN_KITS.find((b) => b.id === activeKit.id)?.tokens
    : undefined;
  const activeColorMap = buildKitColorRemap(activeKit?.tokens, activeBaseTokens);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleEdgeResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      onResizeWidth(Math.max(160, Math.min(720, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const openLayerContextMenu = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const node = page.nodes[id];
    if (!node) return;
    if (!selectedSet.has(id)) {
      store.setSelection([id]);
    }
    onOpenContextMenu(e.clientX, e.clientY, [
      {
        label: 'Rename',
        icon: <IconText />,
        action: () => {
          setRenamingId(id);
          setRenameDraft(node.name);
        },
      },
      { label: 'Duplicate', icon: <IconLayers />, action: () => store.duplicateSelection() },
      ...(onModifySelectionWithAi
        ? [{ label: 'Modify with AI...', icon: <IconSparkles />, action: onModifySelectionWithAi }]
        : []),
      { divider: true },
      { label: 'Group', icon: <IconGroup />, action: () => store.groupSelection() },
      { label: 'Create Component', icon: <IconComponent />, action: () => store.createComponentFromSelection() },
      {
        label: node.locked ? 'Unlock' : 'Lock',
        icon: node.locked ? <IconUnlock /> : <IconLock />,
        action: () => store.updateNodes([id], (n) => { n.locked = !n.locked; }),
      },
      {
        label: node.visible ? 'Hide' : 'Show',
        icon: node.visible ? <IconEyeOff /> : <IconEye />,
        action: () => store.updateNodes([id], (n) => { n.visible = !n.visible; }),
      },
      { divider: true },
      { label: 'Delete', icon: <IconTrash />, danger: true, action: () => store.deleteNodes([id]) },
    ]);
  };

  const openPageContextMenu = (e: React.MouseEvent, pageId: string, pageName: string) => {
    e.preventDefault();
    e.stopPropagation();
    onOpenContextMenu(e.clientX, e.clientY, [
      {
        label: 'Rename Page',
        icon: <IconPage />,
        action: () => {
          setRenamingPageId(pageId);
          setRenameDraft(pageName);
        },
      },
      { label: 'Duplicate Page', icon: <IconLayers />, action: () => store.duplicatePage(pageId) },
      { label: 'New Page', icon: <IconPlus />, action: () => store.addPage() },
      ...(doc.pages.length > 1
        ? [
            { divider: true as const },
            {
              label: 'Delete Page',
              icon: <IconTrash />,
              danger: true,
              action: () => store.deletePage(pageId),
            },
          ]
        : []),
    ]);
  };

  const renderNodeRow = (id: string, depth: number): React.ReactNode => {
    const node = page.nodes[id];
    if (!node) return null;
    const hasChildren = node.children.length > 0;
    const isCollapsed = collapsedIds.has(id);
    const isSelected = selectedSet.has(id);
    const isDropTarget = dropIndicator?.targetId === id;

    return (
      <React.Fragment key={id}>
        <div
          draggable
          onContextMenu={(e) => openLayerContextMenu(e, id)}
          onDragStart={(e) => {
            setDraggedLayerId(id);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', id);
          }}
          onDragOver={(e) => {
            if (!draggedLayerId || draggedLayerId === id) return;
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = (e.clientY - rect.top) / rect.height;
            const pos: 'before' | 'inside' | 'after' =
              relY < 0.25 ? 'after' : relY > 0.75 ? 'before' : 'inside';
            setDropIndicator({ targetId: id, pos });
          }}
          onDragLeave={() => {
            if (dropIndicator?.targetId === id) setDropIndicator(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (draggedLayerId && draggedLayerId !== id && dropIndicator) {
              store.reparentNode(draggedLayerId, id, dropIndicator.pos);
            }
            setDraggedLayerId(null);
            setDropIndicator(null);
          }}
          onDragEnd={() => {
            setDraggedLayerId(null);
            setDropIndicator(null);
          }}
          onClick={(e) => {
            if (e.shiftKey) {
              const next = selectedSet.has(id)
                ? store.state.selectedIds.filter((s) => s !== id)
                : [...store.state.selectedIds, id];
              store.setSelection(next);
            } else {
              store.setSelection([id]);
            }
          }}
          onDoubleClick={() => {
            setRenamingId(id);
            setRenameDraft(node.name);
          }}
          style={{ paddingLeft: `${0.5 + depth * 1.15}em` }}
          className={`group relative flex items-center h-7 mx-1 pr-1.5 rounded-[0.3333em] cursor-default ${
            isSelected
              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
          } ${!node.visible ? 'opacity-45' : ''} ${
            isDropTarget && dropIndicator.pos === 'inside'
              ? 'outline-1 outline-[var(--accent)] -outline-offset-1'
              : ''
          }`}
        >
          {isDropTarget && dropIndicator.pos === 'after' && (
            <div className="absolute top-0 left-1 right-1 h-[2px] bg-[var(--accent)] pointer-events-none" />
          )}
          {isDropTarget && dropIndicator.pos === 'before' && (
            <div className="absolute bottom-0 left-1 right-1 h-[2px] bg-[var(--accent)] pointer-events-none" />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleCollapse(id);
            }}
            className={`w-4 h-4 flex items-center justify-center shrink-0 text-[var(--text-muted)] ${
              hasChildren ? 'visible' : 'invisible'
            }`}
          >
            {isCollapsed ? <IconChevronRight /> : <IconChevronDown />}
          </button>

          <span
            className={`w-4 h-4 mr-1.5 flex items-center justify-center shrink-0 ${
              node.type === 'component' || node.type === 'instance'
                ? 'text-[#7B4CE2]'
                : isSelected
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)]'
            }`}
          >
            {iconForNodeType(node.type)}
          </span>

          {renamingId === id ? (
            <input
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => {
                if (renameDraft.trim()) {
                  store.updateNodes([id], (n) => {
                    n.name = renameDraft.trim();
                  });
                }
                setRenamingId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (renameDraft.trim()) {
                    store.updateNodes([id], (n) => {
                      n.name = renameDraft.trim();
                    });
                  }
                  setRenamingId(null);
                } else if (e.key === 'Escape') {
                  setRenamingId(null);
                }
                e.stopPropagation();
              }}
              className="flex-1 min-w-0 h-5 px-1 rounded-[0.25em] bg-[var(--bg-input)] border border-[var(--accent)] text-[0.9167rem] outline-none"
            />
          ) : (
            <span className="flex-1 min-w-0 truncate text-[1rem]">
              {node.isMask ? `${node.name} (Mask)` : node.name}
            </span>
          )}

          <div className="flex items-center gap-0.5 ml-1 shrink-0">
            <button
              type="button"
              title={node.locked ? 'Unlock' : 'Lock'}
              onClick={(e) => {
                e.stopPropagation();
                store.updateNodes([id], (n) => {
                  n.locked = !n.locked;
                });
              }}
              className={`w-5 h-5 rounded-[0.25em] flex items-center justify-center hover:bg-[var(--bg-active)] text-[var(--text-secondary)] ${
                node.locked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              {node.locked ? <IconLock /> : <IconUnlock />}
            </button>
            <button
              type="button"
              title={node.visible ? 'Hide' : 'Show'}
              onClick={(e) => {
                e.stopPropagation();
                store.updateNodes([id], (n) => {
                  n.visible = !n.visible;
                });
              }}
              className={`w-5 h-5 rounded-[0.25em] flex items-center justify-center hover:bg-[var(--bg-active)] text-[var(--text-secondary)] ${
                !node.visible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              {node.visible ? <IconEye /> : <IconEyeOff />}
            </button>
          </div>
        </div>
        {hasChildren &&
          !isCollapsed &&
          [...node.children].reverse().map((cid) => renderNodeRow(cid, depth + 1))}
      </React.Fragment>
    );
  };

  const insertKitAtCenter = (item: KitItemDefinition) => {
    const cam = page.camera;
    const vw = viewportRef.current.width || 800;
    const vh = viewportRef.current.height || 600;
    const wx = (vw / 2 - cam.x) / cam.zoom;
    const wy = (vh / 2 - cam.y) / cam.zoom;
    store.insertKitItem(item, wx, wy, activeColorMap);
    onCloseOverlay?.();
  };

  const applyTokenColor = (hex: string) => {
    if (store.state.selectedIds.length === 0) return;
    store.updateNodes(store.state.selectedIds, (n) => {
      if (n.fills.length > 0) {
        n.fills[0] = { ...n.fills[0], type: 'solid', color: hex, visible: true };
      } else {
        n.fills = [{ type: 'solid', color: hex, opacity: 1, visible: true }];
      }
    });
  };

  const tokensMatch = (a?: KitColorToken[], b?: KitColorToken[]) =>
    Boolean(
      a &&
        b &&
        a.length === b.length &&
        a.every((tok, idx) => tok.hex.toUpperCase() === b[idx]?.hex.toUpperCase())
    );

  const matchedPreset = activeKit
    ? COLOR_PALETTE_PRESETS.find((preset) => tokensMatch(preset.tokens, activeKit.tokens))
    : undefined;

  const isDefaultKitTokens =
    !matchedPreset && Boolean(activeKit && activeBaseTokens && tokensMatch(activeBaseTokens, activeKit.tokens));

  const activePresetValue = matchedPreset
    ? matchedPreset.id
    : isDefaultKitTokens
      ? '__kit_default__'
      : 'custom';

  const renderPaletteDots = (colors: string[]) => (
    <span className="inline-flex items-center -space-x-1 shrink-0">
      {colors.slice(0, 3).map((c, idx) => (
        <span
          key={`${c}_${idx}`}
          style={{ backgroundColor: c }}
          className="w-2.5 h-2.5 rounded-full border border-[var(--bg-panel)]"
        />
      ))}
    </span>
  );

  const hasKitDefaultInPresets = Boolean(
    activeBaseTokens && COLOR_PALETTE_PRESETS.some((p) => tokensMatch(p.tokens, activeBaseTokens))
  );

  const paletteOptions = [
    ...(activePresetValue === 'custom' && activeKit
      ? [
          {
            value: 'custom',
            label: 'Custom',
            icon: renderPaletteDots(activeKit.tokens.map((t) => t.hex)),
          },
        ]
      : []),
    ...(activeKit && activeBaseTokens && !hasKitDefaultInPresets
      ? [
          {
            value: '__kit_default__',
            label: `${activeKit.name} Default`,
            icon: renderPaletteDots(activeBaseTokens.map((t) => t.hex)),
          },
        ]
      : []),
    ...COLOR_PALETTE_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.name,
      icon: renderPaletteDots(preset.tokens.map((t) => t.hex)),
    })),
  ];

  const editingToken =
    editingSwatch && activeKit && editingSwatch.kitId === activeKit.id
      ? activeKit.tokens[editingSwatch.index] || null
      : null;

  const filteredItems = activeKit
    ? activeKit.items.filter(
        (c) =>
          !kitQuery.trim() ||
          c.name.toLowerCase().includes(kitQuery.toLowerCase()) ||
          c.category.toLowerCase().includes(kitQuery.toLowerCase())
      )
    : [];

  return (
    <aside
      style={{ width: isOverlay ? '19rem' : width }}
      className={`relative h-full bg-[var(--bg-panel)] border-r border-[var(--border-hairline)] flex flex-col shrink-0 ${
        isOverlay ? 'shadow-[var(--shadow-float)]' : ''
      }`}
    >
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

      {/* Top slim tab switch: Layers | Kits (sliding bottom indicator, zero content shift) */}
      <div className="relative flex items-center h-9 border-b border-[var(--border-hairline)] shrink-0">
        <span
          aria-hidden="true"
          style={{ transform: tab === 'layers' ? 'translateX(0%)' : 'translateX(100%)' }}
          className="absolute bottom-0 left-0 w-1/2 h-[2px] bg-[var(--accent)] pointer-events-none transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
        <button
          type="button"
          onClick={() => setTab('layers')}
          className={`flex-1 h-full flex items-center justify-center gap-1.5 text-[0.9167rem] font-medium transition-colors duration-100 ${
            tab === 'layers'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <IconLayers />
          <span className="[text-box:trim-both_cap_alphabetic]">Layers</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('kits')}
          className={`flex-1 h-full flex items-center justify-center gap-1.5 text-[0.9167rem] font-medium transition-colors duration-100 ${
            tab === 'kits'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <IconM3Kit />
          <span className="[text-box:trim-both_cap_alphabetic]">Kits</span>
        </button>
      </div>

      {tab === 'layers' ? (
        <>
          {/* Refined Pages Selector */}
          <div className="shrink-0">
            <div className="flex items-center justify-between h-9 px-2 gap-1.5">
              {renamingPageId === page.id ? (
                <div className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] flex items-center gap-1.5 bg-[var(--bg-input)] border border-[var(--accent)]">
                  <IconPage className="text-[var(--accent)] shrink-0" />
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => {
                      store.renamePage(page.id, renameDraft);
                      setRenamingPageId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        store.renamePage(page.id, renameDraft);
                        setRenamingPageId(null);
                      } else if (e.key === 'Escape') {
                        setRenamingPageId(null);
                      }
                      e.stopPropagation();
                    }}
                    className="flex-1 min-w-0 bg-transparent text-[0.9167rem] text-[var(--text-primary)] outline-none"
                  />
                </div>
              ) : (
                <CustomSelect
                  className="flex-1 min-w-0"
                  value={doc.activePageId}
                  title="Switch Page (right-click for options)"
                  onContextMenu={(e) => openPageContextMenu(e, page.id, page.name)}
                  triggerBadge={
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] [text-box:trim-both_cap_alphabetic]">
                      {doc.pages.length}
                    </span>
                  }
                  options={doc.pages.map((pg) => ({
                    value: pg.id,
                    label: pg.name,
                    icon: (
                      <IconPage
                        className={
                          pg.id === doc.activePageId
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--text-muted)]'
                        }
                      />
                    ),
                    onDelete: doc.pages.length > 1 ? () => store.deletePage(pg.id) : undefined,
                    deleteTitle: `Delete ${pg.name}`,
                  }))}
                  onChange={(pageId) => store.switchPage(pageId)}
                />
              )}
              <button
                type="button"
                title="Add Page"
                onClick={() => store.addPage()}
                className="w-7 h-7 rounded-[0.3333em] flex items-center justify-center border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
              >
                <IconPlus />
              </button>
            </div>
          </div>

          {/* Full-width edge-to-edge HR */}
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

          {/* Layer Tree or Empty State */}
          <div className="flex-1 overflow-y-auto py-1.5 panel-scroll">
            {page.rootIds.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center px-5 py-8 text-center">
                <Layers size={32} strokeWidth={1.5} className="text-[var(--accent)] mb-2.5" />
                <div className="text-[1.0417rem] font-semibold text-[var(--text-primary)] tracking-[-0.01em]">
                  No layers yet
                </div>
                <div className="text-[0.9583rem] font-normal text-[var(--text-secondary)] mt-1 leading-[1.45] max-w-[15.8333rem]">
                  Draw on the canvas or drag a component from Kits
                </div>
              </div>
            ) : (
              [...page.rootIds].reverse().map((id) => renderNodeRow(id, 0))
            )}
          </div>
        </>
      ) : (
        /* General Kits Tab (JSON-defined Kits + Visual Previews + Drag Preview) */
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Kit Selector + Three-Dot Overflow Menu */}
          <div className="p-2 flex items-center gap-1 shrink-0">
            <CustomSelect
              value={activeKit?.id || ''}
              options={kits.map((k) => ({
                value: k.id,
                label: k.name,
                icon: <IconM3Kit />,
                meta: `${k.items.length}`,
              }))}
              onChange={(val) => setActiveKitId(val)}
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
                value={kitQuery}
                onChange={(e) => setKitQuery(e.target.value)}
                placeholder="Search kit items"
                className="w-full bg-transparent outline-none text-[0.9167rem]"
              />
            </div>
          </div>

          <hr className="border-0 border-t border-[var(--border-hairline)] m-0 shrink-0" />

          <div className="flex-1 overflow-y-auto panel-scroll">
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <div className="w-9 h-9 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-muted)] mb-2.5">
                  <IconSearch />
                </div>
                <div className="text-[1rem] font-medium text-[var(--text-primary)]">No matching items</div>
                <button
                  type="button"
                  onClick={() => setKitQuery('')}
                  className="mt-2 h-6 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem]"
                >
                  <span className="[text-box:trim-both_cap_alphabetic]">Clear filter</span>
                </button>
              </div>
            ) : (
              <div className="p-2 grid grid-cols-1 gap-2">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onMouseEnter={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredKitItem({ item, top: rect.top });
                    }}
                    onMouseLeave={() => setHoveredKitItem(null)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenContextMenu(e.clientX, e.clientY, [
                        { label: 'Insert to Canvas', icon: <IconPlus />, action: () => insertKitAtCenter(item) },
                        ...(activeKit
                          ? [{ label: 'Export Kit JSON', icon: <IconExport />, action: () => exportKitAsJson(activeKit) }]
                          : []),
                      ]);
                    }}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-vecta-kit-item', JSON.stringify(item));
                      e.dataTransfer.effectAllowed = 'copy';
                      // Crisp custom drag image so user sees exact component while dragging
                      const dragCanvas = document.createElement('canvas');
                      const dw = Math.min(220, Math.max(80, item.width));
                      const dh = Math.min(140, Math.max(48, item.height));
                      renderKitItemToCanvas(dragCanvas, item, dw, dh, 4, activeColorMap);
                      dragCanvas.style.position = 'fixed';
                      dragCanvas.style.top = '-9999px';
                      document.body.appendChild(dragCanvas);
                      e.dataTransfer.setDragImage(dragCanvas, dw / 2, dh / 2);
                      requestAnimationFrame(() => document.body.removeChild(dragCanvas));
                      onDragKitItemStart(item);
                      setHoveredKitItem(null);
                    }}
                    onDragEnd={() => onDragKitItemStart(null)}
                    onClick={() => insertKitAtCenter(item)}
                    className="group rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-grab active:cursor-grabbing overflow-hidden transition-colors duration-100"
                  >
                    {/* Live canvas thumbnail preview */}
                    <div className="h-[5.6667rem] flex items-center justify-center bg-[var(--bg-app)]/60 overflow-hidden">
                      <KitItemThumbnail
                        item={item}
                        width={200}
                        height={64}
                        colorMap={activeColorMap}
                      />
                    </div>
                    <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
                    <div className="h-7 px-2 flex items-center justify-between gap-2">
                      <span className="truncate text-[0.9167rem] font-medium text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0">
                        {item.width}×{item.height}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pinned Kit Color Palette Presets & Editable Swatches */}
          {activeKit && activeKit.tokens.length > 0 && (
            <div className="shrink-0 bg-[var(--bg-panel)] border-t border-[var(--border-hairline)] p-2 space-y-2">
              <CustomSelect
                value={activePresetValue}
                options={paletteOptions}
                title="Color Palette Preset"
                onChange={(presetId) => {
                  if (presetId === '__kit_default__' && activeBaseTokens) {
                    onUpdateKitTokens(
                      activeKit.id,
                      activeBaseTokens.map((t) => ({ ...t }))
                    );
                    setEditingSwatch(null);
                    return;
                  }
                  const preset = COLOR_PALETTE_PRESETS.find((p) => p.id === presetId);
                  if (!preset) return;
                  onUpdateKitTokens(
                    activeKit.id,
                    preset.tokens.map((t) => ({ ...t }))
                  );
                  setEditingSwatch(null);
                }}
              />
              <div className="grid grid-cols-7 gap-1">
                {activeKit.tokens.map((tok, idx) => {
                  const isEditing =
                    editingSwatch?.kitId === activeKit.id && editingSwatch.index === idx;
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
                        if (isEditing) {
                          setEditingSwatch(null);
                        } else {
                          setEditingSwatch({
                            kitId: activeKit.id,
                            index: idx,
                            top: Math.max(44, Math.min(window.innerHeight - 360, rect.top - 180)),
                          });
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        onOpenContextMenu(e.clientX, e.clientY, [
                          {
                            label: 'Edit Color',
                            icon: <IconM3Kit />,
                            action: () =>
                              setEditingSwatch({
                                kitId: activeKit.id,
                                index: idx,
                                top: Math.max(44, Math.min(window.innerHeight - 360, rect.top - 180)),
                              }),
                          },
                          {
                            label: 'Apply to Selected Fill',
                            icon: <IconLayers />,
                            disabled: store.state.selectedIds.length === 0,
                            action: () => applyTokenColor(tok.hex),
                          },
                          {
                            label: 'Copy Hex',
                            icon: <IconCopy />,
                            action: () => {
                              void navigator.clipboard?.writeText(tok.hex.toUpperCase());
                            },
                          },
                        ]);
                      }}
                      style={{ backgroundColor: tok.hex }}
                      className={`h-6 rounded-[0.3333em] border ${
                        isEditing
                          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'border-[var(--border-hairline)] hover:border-[var(--accent)]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Editable Palette Swatch Color Popover */}
      {editingSwatch && editingToken && activeKit && (
        <div
          data-palette-popover
          style={{
            left: (isOverlay ? 276 : width) + 8,
            top: editingSwatch.top,
          }}
          className="fixed z-50"
        >
          <ColorPickerPopover
            color={editingToken.hex}
            headerLabel={editingToken.name}
            swatches={activeBaseTokens ?? COLOR_PALETTE_PRESETS[0].tokens}
            actionLabel={store.state.selectedIds.length > 0 ? 'Apply Fill' : undefined}
            onAction={() => applyTokenColor(editingToken.hex)}
            onChangeColor={(hex) => {
              const nextTokens = activeKit.tokens.map((t, i) =>
                i === editingSwatch.index ? { ...t, hex } : t
              );
              onUpdateKitTokens(activeKit.id, nextTokens);
            }}
            onClose={() => setEditingSwatch(null)}
          />
        </div>
      )}

      {/* Hover enlarged Kit Preview Flyout (desktop) */}
      {hoveredKitItem && !isOverlay && (
        <div
          style={{
            left: width + 8,
            top: Math.max(44, Math.min(window.innerHeight - 210, hoveredKitItem.top)),
          }}
          className="fixed z-40 w-[20rem] rounded-[0.6667em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] pointer-events-none overflow-hidden"
        >
          <div className="h-[11.3333rem] flex items-center justify-center bg-[var(--bg-canvas)]">
            <KitItemThumbnail
              item={hoveredKitItem.item}
              width={224}
              height={124}
              colorMap={activeColorMap}
            />
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          <div className="h-8 px-2.5 flex items-center justify-between text-[0.9167rem]">
            <span className="font-medium truncate">{hoveredKitItem.item.name}</span>
            <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
              {hoveredKitItem.item.width}×{hoveredKitItem.item.height}
            </span>
          </div>
        </div>
      )}

      {!isOverlay && (
        <div
          onPointerDown={handleEdgeResize}
          className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-[var(--accent)] transition-colors duration-100 z-20"
        />
      )}
    </aside>
  );
};

function iconForNodeType(type: NodeType): React.ReactNode {
  switch (type) {
    case 'frame': return <IconFrame />;
    case 'group': return <IconGroup />;
    case 'rect': return <IconRect />;
    case 'ellipse': return <IconEllipse />;
    case 'line': return <IconLine />;
    case 'polygon': return <IconPolygon />;
    case 'star': return <IconStar />;
    case 'path': return <IconPen />;
    case 'text': return <IconText />;
    case 'image': return <IconImage />;
    case 'raster': return <IconBrush />;
    case 'component': return <IconComponent />;
    case 'instance': return <IconInstance />;
    default: return <IconRect />;
  }
}
