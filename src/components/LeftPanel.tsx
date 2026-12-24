import React, { useMemo, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { DesignStore } from '../engine/store';
import { NodeType } from '../engine/types';
import { KitColorToken, KitDefinition, KitItemDefinition } from '../engine/kits';
import { CustomSelect, DraggableTabs } from './Controls';
import { KitsSidebarTab } from './left/KitsSidebarTab';
import {
  IconBrush,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconComponent,
  IconCopy,
  IconEllipse,
  IconEmptyBox,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconGroup,
  IconImage,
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
  onDragKitItemStart: (item: KitItemDefinition | null, colorMap?: Record<string, string>) => void;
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
  const selectionAnchorIdRef = useRef<string | null>(null);

  const doc = store.state.doc;
  const page = store.getActivePage();
  const selectedSet = new Set(store.state.selectedIds);

  // Flat top-to-bottom order of currently visible layer rows (matches rendered tree order)
  const visibleLayerIds = useMemo(() => {
    const order: string[] = [];
    const walk = (ids: string[]) => {
      for (let i = ids.length - 1; i >= 0; i--) {
        const nid = ids[i];
        const n = page.nodes[nid];
        if (!n) continue;
        order.push(nid);
        if (n.children.length > 0 && !collapsedIds.has(nid)) {
          walk(n.children);
        }
      }
    };
    walk(page.rootIds);
    return order;
  }, [page.rootIds, page.nodes, collapsedIds]);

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
      selectionAnchorIdRef.current = id;
      store.setSelection([id]);
    }
    const isGroup = node.type === 'group';
    const hasChildren = node.children.length > 0;
    onOpenContextMenu(e.clientX, e.clientY, [
      {
        label: 'Rename',
        icon: <IconText />,
        action: () => {
          setRenamingId(id);
          setRenameDraft(node.name);
        },
      },
      { label: 'Duplicate', icon: <IconLayers />, shortcut: 'Ctrl+D', action: () => store.duplicateSelection() },
      { label: 'Copy', shortcut: 'Ctrl+C', action: () => store.copySelection() },
      { label: 'Paste', shortcut: 'Ctrl+V', action: () => store.pasteClipboard() },
      ...(onModifySelectionWithAi
        ? [{ label: 'Modify with AI...', icon: <IconSparkles />, action: onModifySelectionWithAi }]
        : []),
      { divider: true },
      { label: 'Bring to Front', shortcut: ']', action: () => store.reorderZ('front') },
      { label: 'Bring Forward', action: () => store.reorderZ('forward') },
      { label: 'Send Backward', action: () => store.reorderZ('backward') },
      { label: 'Send to Back', shortcut: '[', action: () => store.reorderZ('back') },
      { divider: true },
      ...(isGroup
        ? [{ label: 'Ungroup', icon: <IconGroup />, action: () => store.ungroupSelection() }]
        : [{ label: 'Group', icon: <IconGroup />, action: () => store.groupSelection() }]),
      { label: 'Create Component', icon: <IconComponent />, action: () => store.createComponentFromSelection() },
      ...(hasChildren
        ? [
            {
              label: 'Select Children',
              action: () => store.setSelection([...node.children]),
            },
          ]
        : []),
      { divider: true },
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

  const openLayersAreaContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onOpenContextMenu(e.clientX, e.clientY, [
      { label: 'Paste', shortcut: 'Ctrl+V', action: () => store.pasteClipboard() },
      {
        label: 'Select All Layers',
        shortcut: 'Ctrl+A',
        disabled: page.rootIds.length === 0,
        action: () => store.setSelection([...page.rootIds]),
      },
      { divider: true },
      {
        label: 'Expand All',
        disabled: page.rootIds.length === 0,
        action: () => setCollapsedIds(new Set()),
      },
      {
        label: 'Collapse All',
        disabled: page.rootIds.length === 0,
        action: () => {
          const allParents = Object.values(page.nodes)
            .filter((n) => n.children.length > 0)
            .map((n) => n.id);
          setCollapsedIds(new Set(allParents));
        },
      },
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
            const isContainer =
              node.type === 'frame' ||
              node.type === 'group' ||
              node.type === 'component' ||
              node.type === 'instance';
            const pos: 'before' | 'inside' | 'after' = isContainer
              ? relY < 0.25
                ? 'after'
                : relY > 0.75
                  ? 'before'
                  : 'inside'
              : relY < 0.5
                ? 'after'
                : 'before';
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
            const isCtrl = e.ctrlKey || e.metaKey;
            if (e.shiftKey) {
              const clickedIdx = visibleLayerIds.indexOf(id);
              const fallbackAnchor =
                [...store.state.selectedIds].reverse().find((sid) => visibleLayerIds.includes(sid)) ?? id;
              const anchorId =
                selectionAnchorIdRef.current && visibleLayerIds.includes(selectionAnchorIdRef.current)
                  ? selectionAnchorIdRef.current
                  : fallbackAnchor;
              const anchorIdx = visibleLayerIds.indexOf(anchorId);
              if (clickedIdx >= 0 && anchorIdx >= 0) {
                const start = Math.min(anchorIdx, clickedIdx);
                const end = Math.max(anchorIdx, clickedIdx);
                const range = visibleLayerIds.slice(start, end + 1);
                if (!selectionAnchorIdRef.current) selectionAnchorIdRef.current = anchorId;
                store.setSelection(isCtrl ? [...store.state.selectedIds, ...range] : range);
              } else {
                selectionAnchorIdRef.current = id;
                store.setSelection([id]);
              }
            } else if (isCtrl) {
              const next = selectedSet.has(id)
                ? store.state.selectedIds.filter((s) => s !== id)
                : [...store.state.selectedIds, id];
              selectionAnchorIdRef.current = id;
              store.setSelection(next);
            } else {
              selectionAnchorIdRef.current = id;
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
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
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

  return (
    <aside
      style={{ width: isOverlay ? '19rem' : width }}
      className={`relative h-full bg-[var(--bg-panel)] border-r border-[var(--border-hairline)] flex flex-col shrink-0 ${
        isOverlay ? 'shadow-[var(--shadow-float)]' : ''
      }`}
    >

      {/* Top slim tab switch: Layers | Kits (draggable & sliding bottom indicator) */}
      <DraggableTabs<'layers' | 'kits'>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'layers', label: 'Layers', icon: <IconLayers /> },
          { value: 'kits', label: 'Kits', icon: <IconM3Kit /> },
        ]}
      />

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
          <div
            onContextMenu={openLayersAreaContextMenu}
            className="flex-1 overflow-y-auto py-1.5 panel-scroll"
          >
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
        <KitsSidebarTab
          store={store}
          width={width}
          isOverlay={isOverlay}
          viewportRef={viewportRef}
          kits={kits}
          controlledKitId={controlledKitId}
          onSelectKitId={onSelectKitId}
          onImportKitJson={onImportKitJson}
          onUpdateKitTokens={onUpdateKitTokens}
          onDragKitItemStart={onDragKitItemStart}
          onOpenAiKitGenerator={onOpenAiKitGenerator}
          isAiGenerating={isAiGenerating}
          onOpenContextMenu={onOpenContextMenu}
          onCloseOverlay={onCloseOverlay}
        />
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
