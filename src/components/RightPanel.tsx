import React, { useEffect, useRef, useState } from 'react';
import { DesignStore } from '../engine/store';
import {
  BlendMode,
  DEFAULT_AUTO_LAYOUT,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DropShadowEffect,
  FillStyle,
  FRAME_PRESETS,
  FrameThemeMode,
  LayoutGrid,
  LayoutSizing,
  Page,
  SceneNode,
  StrokeAlign,
  TextAutoResize,
  TextCase,
  TextDecoration,
} from '../engine/types';
import { KitColorToken } from '../engine/kits';
import { splitImageByGrid, splitImageByTransparency } from '../engine/imageSplitter';
import { NumberField } from './NumberField';
import {
  ColorPickerPopover,
  CustomCheckbox,
  CustomSelect,
  InlineShadowEditor,
  SlidingSegmentedControl,
} from './Controls';
import {
  ConstraintsEditor,
  DevInspectPanel,
  LocalStylesSection,
  PrototypeInspector,
} from './InspectorTabs';
import {
  IconAlignBottom,
  IconAlignCenterH,
  IconAlignCenterV,
  IconAlignLeft,
  IconAlignRight,
  IconAlignTop,
  IconAutoLayout,
  IconBoolExclude,
  IconBoolIntersect,
  IconBoolSubtract,
  IconBoolUnion,
  IconCode,
  IconComponent,
  IconCorner,
  IconDistributeH,
  IconDistributeV,
  IconExport,
  IconEye,
  IconEyeOff,
  IconEyedropper,
  IconFlipH,
  IconFlipV,
  IconGrid,
  IconImageSparkle,
  IconInstance,
  IconLock,
  IconMinus,
  IconPlay,
  IconPlus,
  IconRotate,
  IconShadow,
  IconSparkles,
  IconTextAlignCenter,
  IconTextAlignJustify,
  IconTextAlignLeft,
  IconTextAlignRight,
  IconTextVAlignBottom,
  IconTextVAlignMiddle,
  IconTextVAlignTop,
  IconUnlock,
  IconVariable,
  IconWrap,
} from './Icons';

interface RightPanelProps {
  store: DesignStore;
  version: number;
  width: number;
  onResizeWidth: (w: number) => void;
  onOpenExport: () => void;
  onPlayPrototype?: () => void;
  onModifyWithAi?: () => void;
  onEditImageWithAi?: () => void;
  kitTokens?: KitColorToken[];
  isOverlay?: boolean;
}

const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'difference', label: 'Difference' },
];

const FONT_FAMILIES = [
  { value: 'IBM Plex Sans', label: 'IBM Plex Sans' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'system-ui', label: 'System UI' },
];

const FONT_WEIGHTS = [
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 600, label: 'SemiBold' },
  { value: 700, label: 'Bold' },
];

const STROKE_ALIGNS: { value: StrokeAlign; label: string }[] = [
  { value: 'inside', label: 'Inside' },
  { value: 'center', label: 'Center' },
  { value: 'outside', label: 'Outside' },
];

const AL_ALIGN_OPTIONS = [
  { value: 'start', label: 'Start' },
  { value: 'center', label: 'Center' },
  { value: 'end', label: 'End' },
  { value: 'space-between', label: 'Space' },
];

type ActivePopover = null | {
  kind: 'canvasBg' | 'fill' | 'stroke' | 'shadowColor' | 'selectionColor' | 'gridColor';
  index?: number;
  hex?: string;
  top: number;
};

function isMixedValue(nodes: SceneNode[], getter: (n: SceneNode) => number): boolean {
  if (nodes.length <= 1) return false;
  const first = getter(nodes[0]);
  for (let i = 1; i < nodes.length; i++) {
    if (Math.abs(getter(nodes[i]) - first) > 0.001) return true;
  }
  return false;
}

function collectSelectionColors(
  page: Page,
  rootIds: string[]
): Array<{ hex: string; count: number }> {
  const counts = new Map<string, number>();
  const visited = new Set<string>();
  const walk = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = page.nodes[id];
    if (!node) return;
    for (const f of node.fills) {
      if (!f.visible) continue;
      if (f.type === 'solid') {
        const hex = f.color.toUpperCase();
        counts.set(hex, (counts.get(hex) || 0) + 1);
      } else if (f.gradientStops) {
        for (const st of f.gradientStops) {
          const hex = st.color.toUpperCase();
          counts.set(hex, (counts.get(hex) || 0) + 1);
        }
      }
    }
    for (const s of node.strokes) {
      if (!s.visible) continue;
      const hex = s.color.toUpperCase();
      counts.set(hex, (counts.get(hex) || 0) + 1);
    }
    for (const cid of node.children) walk(cid);
  };
  for (const rid of rootIds) walk(rid);
  return Array.from(counts.entries()).map(([hex, count]) => ({ hex, count }));
}

function getNodeShadows(node: SceneNode): DropShadowEffect[] {
  if (node.shadows !== undefined) return node.shadows;
  return node.shadow ? [node.shadow] : [];
}

function mutateNodeShadows(
  node: SceneNode,
  updater: (list: DropShadowEffect[]) => DropShadowEffect[]
): void {
  const current = getNodeShadows(node).map((s) => ({ ...s }));
  node.shadows = updater(current);
  delete node.shadow;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  store,
  version,
  width,
  onResizeWidth,
  onOpenExport,
  onPlayPrototype,
  onModifyWithAi,
  onEditImageWithAi,
  kitTokens,
  isOverlay,
}) => {
  const [popover, setPopover] = useState<ActivePopover>(null);
  const [expandedShadowIdx, setExpandedShadowIdx] = useState<number | null>(null);
  const [expandedStrokeIdx, setExpandedStrokeIdx] = useState<number | null>(null);
  const [showIndividualCorners, setShowIndividualCorners] = useState(false);
  const [showMinMax, setShowMinMax] = useState(false);
  const [showPerSidePadding, setShowPerSidePadding] = useState(false);
  const [newPropName, setNewPropName] = useState('');
  const [newPropType, setNewPropType] = useState<'text' | 'boolean'>('text');
  const [showEffectMenu, setShowEffectMenu] = useState(false);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!popover) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-popover-root]')) return;
      setPopover(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [popover]);

  const doc = store.state.doc;
  const page = store.getActivePage();
  const selIds = store.state.selectedIds;
  const selectedNodes = selIds
    .map((id) => page.nodes[id])
    .filter((n): n is SceneNode => Boolean(n));

  const primary = selectedNodes[0] || null;
  const primaryParent = primary?.parentId ? page.nodes[primary.parentId] || null : null;
  const inAutoLayoutParent = Boolean(primaryParent?.autoLayout && primaryParent.autoLayout.mode !== 'none');
  const inNonAutoLayoutFrame = Boolean(
    primaryParent &&
      (primaryParent.type === 'frame' || primaryParent.type === 'component') &&
      (!primaryParent.autoLayout || primaryParent.autoLayout.mode === 'none')
  );
  const isSelfAutoLayout = Boolean(primary?.autoLayout && primary.autoLayout.mode !== 'none');
  const inspectorTab = store.state.inspectorTab;
  const colorStyles = doc.colorStyles || [];
  const textStyles = doc.textStyles || [];

  const openPop = (
    kind: NonNullable<ActivePopover>['kind'],
    el: HTMLElement,
    index = 0,
    hex?: string
  ) => {
    if (popover?.kind === kind && (popover.index ?? 0) === index && popover.hex === hex) {
      setPopover(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setPopover({
      kind,
      index,
      hex,
      top: Math.max(44, Math.min(window.innerHeight - 360, rect.top)),
    });
  };

  const handleEdgeResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      onResizeWidth(Math.max(200, Math.min(720, startW - (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const popRightOffset = (isOverlay ? 276 : width) + 8;

  const tabIndex = inspectorTab === 'design' ? 0 : inspectorTab === 'prototype' ? 1 : 2;

  return (
    <aside
      ref={panelRef}
      style={{ width: isOverlay ? '19rem' : width }}
      className={`relative h-full bg-[var(--bg-panel)] border-l border-[var(--border-hairline)] flex flex-col shrink-0 overflow-hidden ${
        isOverlay ? 'shadow-[var(--shadow-float)]' : ''
      }`}
    >
      {!isOverlay && (
        <div
          onPointerDown={handleEdgeResize}
          className="absolute top-0 left-0 w-1.5 h-full cursor-col-resize hover:bg-[var(--accent)] transition-colors duration-100 z-20"
        />
      )}

      {/* Top Inspector Mode Tabs: Design | Prototype | Inspect */}
      <div className="relative flex items-center h-9 border-b border-[var(--border-hairline)] shrink-0">
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${tabIndex * 100}%)` }}
          className="absolute bottom-0 left-0 w-1/3 h-[2px] bg-[var(--accent)] pointer-events-none transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
        {(
          [
            { id: 'design', label: 'Design' },
            { id: 'prototype', label: 'Prototype' },
            { id: 'inspect', label: 'Inspect' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => store.setInspectorTab(t.id)}
            className={`flex-1 h-full flex items-center justify-center text-[0.9167rem] font-medium transition-colors duration-100 ${
              inspectorTab === t.id
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="[text-box:trim-both_cap_alphabetic]">{t.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto panel-scroll flex flex-col min-h-0">
      {inspectorTab === 'prototype' && (
        <PrototypeInspector
          store={store}
          primary={primary}
          onPlayPrototype={() => onPlayPrototype?.()}
        />
      )}

      {inspectorTab === 'inspect' && (
        <DevInspectPanel store={store} version={version} primary={primary} />
      )}

      {inspectorTab === 'design' && (
      <>
      {/* No selection: Canvas Background, Grid & Local Styles */}
      {selectedNodes.length === 0 && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Canvas</div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Canvas Background"
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  openPop('canvasBg', e.currentTarget);
                }}
                style={{ backgroundColor: page.background || '#E8E9EC' }}
                className="w-7 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
              />
              <input
                type="text"
                aria-label="Canvas Background Hex"
                value={(page.background || '#E8E9EC').toUpperCase()}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                    store.mutateDoc((_d, p) => {
                      p.background = v;
                    });
                  }
                }}
                className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-transparent hover:border-[var(--border-hairline)] font-mono-num text-[0.9167rem] outline-none"
              />
              <button
                type="button"
                title="Toggle Pixel Grid"
                onClick={() => {
                  store.state.showGrid = !store.state.showGrid;
                  store.emit(true);
                }}
                className={`w-7 h-7 rounded-[0.3333em] flex items-center justify-center transition-colors ${
                  store.state.showGrid
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <IconGrid />
              </button>
            </div>
          </div>

          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

          <LocalStylesSection store={store} />

          <div className="p-2.5">
            <button
              type="button"
              onClick={onOpenExport}
              className="w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium"
            >
              <IconExport />
              <span className="[text-box:trim-both_cap_alphabetic]">Export Page</span>
            </button>
          </div>
        </>
      )}

      {/* Alignment Row (Top of Inspector) + Multi-selection Distribute & Boolean Ops */}
      {selectedNodes.length >= 1 && (
        <>
          <div className="p-2.5 space-y-1.5">
            {(() => {
              const canAlign = selectedNodes.length >= 2 || Boolean(primary?.parentId);
              const canDistribute = selectedNodes.length >= 3;
              return (
                <div className="grid grid-cols-8 gap-0.5">
                  <IconBtn title="Align Left" disabled={!canAlign} onClick={() => store.alignSelection('left')}><IconAlignLeft /></IconBtn>
                  <IconBtn title="Align Horizontal Center" disabled={!canAlign} onClick={() => store.alignSelection('centerX')}><IconAlignCenterH /></IconBtn>
                  <IconBtn title="Align Right" disabled={!canAlign} onClick={() => store.alignSelection('right')}><IconAlignRight /></IconBtn>
                  <IconBtn title="Align Top" disabled={!canAlign} onClick={() => store.alignSelection('top')}><IconAlignTop /></IconBtn>
                  <IconBtn title="Align Vertical Middle" disabled={!canAlign} onClick={() => store.alignSelection('centerY')}><IconAlignCenterV /></IconBtn>
                  <IconBtn title="Align Bottom" disabled={!canAlign} onClick={() => store.alignSelection('bottom')}><IconAlignBottom /></IconBtn>
                  <IconBtn title="Distribute Horizontal" disabled={!canDistribute} onClick={() => store.distributeSelection('horizontal')}><IconDistributeH /></IconBtn>
                  <IconBtn title="Distribute Vertical" disabled={!canDistribute} onClick={() => store.distributeSelection('vertical')}><IconDistributeV /></IconBtn>
                </div>
              );
            })()}
            {selectedNodes.length >= 2 && (
              <div className="grid grid-cols-4 gap-0.5">
                <IconBtn title="Boolean Union" onClick={() => store.applyBooleanOp('union')}><IconBoolUnion /></IconBtn>
                <IconBtn title="Boolean Subtract" onClick={() => store.applyBooleanOp('subtract')}><IconBoolSubtract /></IconBtn>
                <IconBtn title="Boolean Intersect" onClick={() => store.applyBooleanOp('intersect')}><IconBoolIntersect /></IconBtn>
                <IconBtn title="Boolean Exclude" onClick={() => store.applyBooleanOp('exclude')}><IconBoolExclude /></IconBtn>
              </div>
            )}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Component / Instance Controls (Variants, Properties, Swap, Reset, Detach) */}
      {primary && (primary.type === 'component' || primary.type === 'instance') && (() => {
        const allComponents = Object.values(page.nodes).filter(
          (n): n is SceneNode => n.type === 'component'
        );
        const masterComp =
          primary.type === 'instance' && primary.componentId
            ? page.nodes[primary.componentId] || null
            : primary.type === 'component'
              ? primary
              : null;
        const variantSiblings =
          masterComp?.variantGroup
            ? allComponents.filter((c) => c.variantGroup === masterComp.variantGroup)
            : [];
        const propsList = masterComp?.componentProperties || [];
        return (
          <>
            <div className="p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[0.875rem] font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                  {primary.type === 'component' ? (
                    <IconComponent className="text-[#7B4CE2]" />
                  ) : (
                    <IconInstance className="text-[#7B4CE2]" />
                  )}
                  <span>{primary.type === 'component' ? 'Component' : 'Instance'}</span>
                </span>
                {primary.type === 'instance' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Reset Instance Overrides"
                      onClick={() => store.resetInstanceOverrides(primary.id)}
                      className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border-hairline)] text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <span className="[text-box:trim-both_cap_alphabetic]">Reset</span>
                    </button>
                    <button
                      type="button"
                      title="Detach Instance"
                      onClick={() => store.detachInstance(primary.id)}
                      className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border-hairline)] text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <span className="[text-box:trim-both_cap_alphabetic]">Detach</span>
                    </button>
                  </div>
                )}
              </div>

              {primary.type === 'component' ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => store.createInstanceOfComponent(primary.id)}
                      className="flex-1 h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem]"
                    >
                      <IconInstance className="text-[#7B4CE2]" />
                      <span className="[text-box:trim-both_cap_alphabetic]">Create Instance</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => store.createComponentVariant(primary.id)}
                      className="flex-1 h-7 rounded-[0.4167em] flex items-center justify-center gap-1 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem]"
                    >
                      <IconPlus />
                      <span className="[text-box:trim-both_cap_alphabetic]">Add Variant</span>
                    </button>
                  </div>

                  {/* Component Properties Builder */}
                  <div className="space-y-1">
                    {propsList.map((prop) => (
                      <div
                        key={prop.id}
                        className="flex items-center justify-between gap-1.5 h-6.5 px-2 rounded-[0.3333em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[0.8333rem]"
                      >
                        <span className="truncate text-[var(--text-primary)]">{prop.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[0.75rem] text-[var(--text-muted)] uppercase">
                            {prop.type}
                          </span>
                          <IconBtn
                            title="Remove Property"
                            onClick={() => store.removeComponentProperty(primary.id, prop.id)}
                          >
                            <IconMinus />
                          </IconBtn>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newPropName}
                        onChange={(e) => setNewPropName(e.target.value)}
                        placeholder="Property name..."
                        className="flex-1 min-w-0 h-6.5 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.8333rem] outline-none focus:border-[var(--accent)]"
                      />
                      <CustomSelect<'text' | 'boolean'>
                        value={newPropType}
                        options={[
                          { value: 'text', label: 'Text' },
                          { value: 'boolean', label: 'Bool' },
                        ]}
                        onChange={setNewPropType}
                        className="w-[4.75rem] shrink-0"
                      />
                      <IconBtn
                        title="Add Component Property"
                        onClick={() => {
                          const targetText =
                            primary.children.find((cid) => page.nodes[cid]?.type === 'text') ||
                            primary.children[0];
                          const name = newPropName.trim() || `Prop ${propsList.length + 1}`;
                          store.addComponentProperty(primary.id, {
                            name,
                            type: newPropType,
                            defaultValue:
                              newPropType === 'boolean'
                                ? true
                                : (targetText && page.nodes[targetText]?.text) || 'Label',
                            targetNodeId: targetText,
                          });
                          setNewPropName('');
                        }}
                      >
                        <IconPlus />
                      </IconBtn>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {/* Swap Instance */}
                  <CustomSelect
                    value={primary.componentId || ''}
                    options={allComponents.map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                    onChange={(newCid) => {
                      if (newCid && newCid !== primary.componentId) {
                        store.swapInstance(primary.id, newCid);
                      }
                    }}
                    title="Swap Instance Component"
                  />

                  {/* Variant Switcher when variants exist */}
                  {variantSiblings.length > 1 && (
                    <div className="space-y-1">
                      <span className="text-[0.75rem] text-[var(--text-muted)]">Variant</span>
                      <CustomSelect
                        value={primary.componentId || ''}
                        options={variantSiblings.map((v) => ({
                          value: v.id,
                          label: v.variantProperties?.Variant || v.name,
                        }))}
                        onChange={(newCid) => {
                          if (newCid && newCid !== primary.componentId) {
                            store.swapInstance(primary.id, newCid);
                          }
                        }}
                      />
                    </div>
                  )}

                  {/* Instance Property Controls */}
                  {propsList.map((prop) => {
                    const curVal =
                      primary.propertyValues && prop.id in primary.propertyValues
                        ? primary.propertyValues[prop.id]
                        : prop.defaultValue;
                    return (
                      <div key={prop.id} className="flex items-center justify-between gap-2">
                        <span className="text-[0.8333rem] text-[var(--text-secondary)] truncate">
                          {prop.name}
                        </span>
                        {prop.type === 'boolean' ? (
                          <CustomCheckbox
                            checked={Boolean(curVal)}
                            onChange={(checked) =>
                              store.setInstancePropertyValue(primary.id, prop.id, checked)
                            }
                            label=""
                          />
                        ) : (
                          <input
                            type="text"
                            value={String(curVal)}
                            onChange={(e) =>
                              store.setInstancePropertyValue(primary.id, prop.id, e.target.value)
                            }
                            className="w-32 h-6.5 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.8333rem] outline-none focus:border-[var(--accent)]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          </>
        );
      })()}

      {/* Transform & Geometry */}
      {primary && (
        <>
          {onModifyWithAi && (
            <>
              <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[0.9167rem] font-medium text-[var(--text-secondary)] truncate">
                  {selectedNodes.length > 1 ? `${selectedNodes.length} layers` : primary.name}
                </span>
                <button
                  type="button"
                  onClick={onModifyWithAi}
                  className="h-6 pl-[5px] pr-2 rounded-[0.4167em] flex items-center gap-1 bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white text-[0.9167rem] font-medium shrink-0 transition-colors duration-100"
                >
                  <IconSparkles />
                  <span className="[text-box:trim-both_cap_alphabetic]">Modify with AI</span>
                </button>
              </div>
              <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
            </>
          )}
          <div className="p-2.5 space-y-1.5">
            {(primary.type === 'frame' || primary.type === 'component') && (
              <CustomSelect
                value={
                  FRAME_PRESETS.find(
                    (fp) => fp.width === Math.round(primary.width) && fp.height === Math.round(primary.height)
                  )?.name || ''
                }
                options={[
                  { value: '', label: `Frame Preset (${Math.round(primary.width)}×${Math.round(primary.height)})` },
                  ...FRAME_PRESETS.map((fp) => ({
                    value: fp.name,
                    label: fp.name,
                    meta: `${fp.width}×${fp.height}`,
                  })),
                ]}
                onChange={(name) => {
                  const preset = FRAME_PRESETS.find((fp) => fp.name === name);
                  if (preset) store.resizeNodesWithConstraints(selIds, preset.width, preset.height, true);
                }}
                title="Frame Size Preset"
              />
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="X"
                title="X Position"
                value={primary.x}
                mixed={isMixedValue(selectedNodes, (n) => n.x)}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.x = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.x = v; }, true)}
              />
              <NumberField
                prefix="Y"
                title="Y Position"
                value={primary.y}
                mixed={isMixedValue(selectedNodes, (n) => n.y)}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.y = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.y = v; }, true)}
              />
              <NumberField
                prefix="W"
                title="Width"
                min={1}
                value={primary.width}
                mixed={isMixedValue(selectedNodes, (n) => n.width)}
                onChange={(v) => {
                  const nextW = Math.max(1, v);
                  if (primary.lockAspectRatio && primary.width > 0) {
                    const nextH = Math.max(1, Math.round(nextW * (primary.height / primary.width)));
                    store.resizeNodesWithConstraints(selIds, nextW, nextH, false);
                  } else {
                    store.resizeNodesWithConstraints(selIds, nextW, null, false);
                  }
                }}
                onCommit={(v) => {
                  const nextW = Math.max(1, v);
                  if (primary.lockAspectRatio && primary.width > 0) {
                    const nextH = Math.max(1, Math.round(nextW * (primary.height / primary.width)));
                    store.resizeNodesWithConstraints(selIds, nextW, nextH, true);
                  } else {
                    store.resizeNodesWithConstraints(selIds, nextW, null, true);
                  }
                }}
              />
              <div className="flex items-center gap-1 min-w-0">
                <NumberField
                  prefix="H"
                  title="Height"
                  min={1}
                  value={primary.height}
                  mixed={isMixedValue(selectedNodes, (n) => n.height)}
                  className="flex-1 min-w-0"
                  onChange={(v) => {
                    const nextH = Math.max(1, v);
                    if (primary.lockAspectRatio && primary.height > 0) {
                      const nextW = Math.max(1, Math.round(nextH * (primary.width / primary.height)));
                      store.resizeNodesWithConstraints(selIds, nextW, nextH, false);
                    } else {
                      store.resizeNodesWithConstraints(selIds, null, nextH, false);
                    }
                  }}
                  onCommit={(v) => {
                    const nextH = Math.max(1, v);
                    if (primary.lockAspectRatio && primary.height > 0) {
                      const nextW = Math.max(1, Math.round(nextH * (primary.width / primary.height)));
                      store.resizeNodesWithConstraints(selIds, nextW, nextH, true);
                    } else {
                      store.resizeNodesWithConstraints(selIds, null, nextH, true);
                    }
                  }}
                />
                <IconBtn
                  title={primary.lockAspectRatio ? 'Unlock Aspect Ratio' : 'Lock Aspect Ratio'}
                  active={Boolean(primary.lockAspectRatio)}
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      n.lockAspectRatio = !n.lockAspectRatio;
                    })
                  }
                >
                  {primary.lockAspectRatio ? <IconLock /> : <IconUnlock />}
                </IconBtn>
              </div>
              <div className="flex items-center gap-1 min-w-0">
                <NumberField
                  prefix={<IconRotate />}
                  suffix="°"
                  title="Rotation"
                  min={-360}
                  max={360}
                  value={primary.rotation}
                  mixed={isMixedValue(selectedNodes, (n) => n.rotation)}
                  className="flex-1 min-w-0"
                  onChange={(v) => store.updateNodes(selIds, (n) => { n.rotation = v; }, false)}
                  onCommit={(v) => store.updateNodes(selIds, (n) => { n.rotation = v; }, true)}
                />
                <IconBtn
                  title="Flip Horizontal"
                  active={Boolean(primary.flipX)}
                  onClick={() => store.flipSelection('h')}
                >
                  <IconFlipH />
                </IconBtn>
                <IconBtn
                  title="Flip Vertical"
                  active={Boolean(primary.flipY)}
                  onClick={() => store.flipSelection('v')}
                >
                  <IconFlipV />
                </IconBtn>
              </div>
              {(primary.type === 'rect' ||
                primary.type === 'frame' ||
                primary.type === 'component' ||
                primary.type === 'instance' ||
                primary.type === 'image') && (
                <div className="flex items-center gap-1 min-w-0">
                  <NumberField
                    prefix={<IconCorner />}
                    title="Corner Radius"
                    min={0}
                    max={500}
                    value={primary.cornerRadius}
                    mixed={isMixedValue(selectedNodes, (n) => n.cornerRadius)}
                    className="flex-1 min-w-0"
                    onChange={(v) =>
                      store.updateNodes(
                        selIds,
                        (n) => {
                          const r = Math.max(0, v);
                          n.cornerRadius = r;
                          n.cornerRadii = undefined;
                        },
                        false
                      )
                    }
                    onCommit={(v) =>
                      store.updateNodes(
                        selIds,
                        (n) => {
                          const r = Math.max(0, v);
                          n.cornerRadius = r;
                          n.cornerRadii = undefined;
                        },
                        true
                      )
                    }
                  />
                  <IconBtn
                    title="Individual Corner Radii"
                    active={showIndividualCorners || Boolean(primary.cornerRadii)}
                    onClick={() => setShowIndividualCorners((v) => !v)}
                  >
                    <IconGrid />
                  </IconBtn>
                </div>
              )}
            </div>

            {/* Individual 4-corner radii */}
            {(showIndividualCorners || Boolean(primary.cornerRadii)) &&
              (primary.type === 'rect' ||
                primary.type === 'frame' ||
                primary.type === 'component' ||
                primary.type === 'instance' ||
                primary.type === 'image') && (() => {
                const base = primary.cornerRadius || 0;
                const radii = primary.cornerRadii || [base, base, base, base];
                const labels = ['TL', 'TR', 'BR', 'BL'] as const;
                return (
                  <div className="grid grid-cols-4 gap-1 pt-0.5">
                    {labels.map((lbl, idx) => (
                      <NumberField
                        key={lbl}
                        prefix={lbl}
                        min={0}
                        max={500}
                        value={radii[idx]}
                        onChange={(v) =>
                          store.updateNodes(
                            selIds,
                            (n) => {
                              const b = n.cornerRadius || 0;
                              const next: [number, number, number, number] = n.cornerRadii
                                ? ([...n.cornerRadii] as [number, number, number, number])
                                : [b, b, b, b];
                              next[idx] = Math.max(0, v);
                              n.cornerRadii = next;
                            },
                            false
                          )
                        }
                        onCommit={(v) =>
                          store.updateNodes(
                            selIds,
                            (n) => {
                              const b = n.cornerRadius || 0;
                              const next: [number, number, number, number] = n.cornerRadii
                                ? ([...n.cornerRadii] as [number, number, number, number])
                                : [b, b, b, b];
                              next[idx] = Math.max(0, v);
                              n.cornerRadii = next;
                            },
                            true
                          )
                        }
                      />
                    ))}
                  </div>
                );
              })()}

            {/* Ellipse Arc & Donut Ratio */}
            {primary.type === 'ellipse' && (
              <div className="grid grid-cols-3 gap-1 pt-1">
                <NumberField
                  prefix="St"
                  suffix="°"
                  title="Arc Start Angle"
                  min={0}
                  max={360}
                  value={primary.arcStart ?? 0}
                  onChange={(v) => store.updateNodes(selIds, (n) => { n.arcStart = v; }, false)}
                  onCommit={(v) => store.updateNodes(selIds, (n) => { n.arcStart = v; }, true)}
                />
                <NumberField
                  prefix="Sw"
                  suffix="°"
                  title="Arc Sweep Angle"
                  min={1}
                  max={360}
                  value={primary.arcSweep ?? 360}
                  onChange={(v) => store.updateNodes(selIds, (n) => { n.arcSweep = Math.max(1, Math.min(360, v)); }, false)}
                  onCommit={(v) => store.updateNodes(selIds, (n) => { n.arcSweep = Math.max(1, Math.min(360, v)); }, true)}
                />
                <NumberField
                  prefix="In"
                  suffix="%"
                  title="Donut Inner Ratio"
                  min={0}
                  max={95}
                  value={Math.round((primary.donutRatio ?? 0) * 100)}
                  onChange={(v) => store.updateNodes(selIds, (n) => { n.donutRatio = Math.max(0, Math.min(0.95, v / 100)); }, false)}
                  onCommit={(v) => store.updateNodes(selIds, (n) => { n.donutRatio = Math.max(0, Math.min(0.95, v / 100)); }, true)}
                />
              </div>
            )}

            {(primary.type === 'polygon' || primary.type === 'star') && (
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <NumberField
                  prefix="N"
                  title={primary.type === 'star' ? 'Star Points' : 'Polygon Sides'}
                  min={3}
                  max={24}
                  value={primary.sides || (primary.type === 'star' ? 5 : 3)}
                  onChange={(v) => store.updateNodes(selIds, (n) => { n.sides = Math.max(3, Math.round(v)); }, false)}
                  onCommit={(v) => store.updateNodes(selIds, (n) => { n.sides = Math.max(3, Math.round(v)); }, true)}
                />
                {primary.type === 'star' && (
                  <NumberField
                    prefix="R"
                    suffix="%"
                    title="Inner Radius Ratio"
                    min={10}
                    max={95}
                    value={Math.round((primary.innerRadius || 0.42) * 100)}
                    onChange={(v) => store.updateNodes(selIds, (n) => { n.innerRadius = v / 100; }, false)}
                    onCommit={(v) => store.updateNodes(selIds, (n) => { n.innerRadius = v / 100; }, true)}
                  />
                )}
              </div>
            )}

            {(primary.type === 'frame' || primary.type === 'component' || primary.type === 'instance') && (
              <div className="pt-1 space-y-2">
                {primary.type !== 'instance' && (
                  <CustomCheckbox
                    checked={Boolean(primary.clipContent)}
                    onChange={(checked) =>
                      store.updateNodes(selIds, (n) => {
                        n.clipContent = checked;
                      })
                    }
                    label="Clip content"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.9167rem] text-[var(--text-secondary)]">Mode</span>
                  <SlidingSegmentedControl<FrameThemeMode>
                    size="sm"
                    value={primary.themeMode || 'auto'}
                    options={[
                      { value: 'auto', label: 'Auto' },
                      { value: 'light', label: 'Light' },
                      { value: 'dark', label: 'Dark' },
                    ]}
                    onChange={(mode) => store.setFrameThemeMode(selIds, mode)}
                    className="w-36"
                  />
                </div>
              </div>
            )}

            {(inAutoLayoutParent || isSelfAutoLayout || showMinMax || primary.minWidth || primary.maxWidth || primary.minHeight || primary.maxHeight) && (
              <div className="pt-1.5 space-y-1.5">
                {(inAutoLayoutParent || isSelfAutoLayout) && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="space-y-0.5">
                      <span className="text-[0.8333rem] text-[var(--text-muted)]">W Sizing</span>
                      <CustomSelect<LayoutSizing>
                        value={primary.layoutSizingHorizontal || 'fixed'}
                        options={[
                          { value: 'fixed', label: 'Fixed' },
                          ...(isSelfAutoLayout || primary.type === 'text' ? [{ value: 'hug' as const, label: 'Hug' }] : []),
                          ...(inAutoLayoutParent ? [{ value: 'fill' as const, label: 'Fill' }] : []),
                        ]}
                        onChange={(val) =>
                          store.updateNodes(selIds, (n) => {
                            n.layoutSizingHorizontal = val;
                          })
                        }
                        title="Horizontal Resizing"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[0.8333rem] text-[var(--text-muted)]">H Sizing</span>
                      <CustomSelect<LayoutSizing>
                        value={primary.layoutSizingVertical || 'fixed'}
                        options={[
                          { value: 'fixed', label: 'Fixed' },
                          ...(isSelfAutoLayout || primary.type === 'text' ? [{ value: 'hug' as const, label: 'Hug' }] : []),
                          ...(inAutoLayoutParent ? [{ value: 'fill' as const, label: 'Fill' }] : []),
                        ]}
                        onChange={(val) =>
                          store.updateNodes(selIds, (n) => {
                            n.layoutSizingVertical = val;
                          })
                        }
                        title="Vertical Resizing"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowMinMax((v) => !v)}
                    className="h-5 px-1.5 rounded-[0.25em] inline-flex items-center text-[0.75rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">
                      {showMinMax ? 'Hide Min/Max' : '+ Min/Max Size'}
                    </span>
                  </button>
                </div>

                {(showMinMax || primary.minWidth !== undefined || primary.maxWidth !== undefined || primary.minHeight !== undefined || primary.maxHeight !== undefined) && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="mW"
                      title="Min Width (0 = none)"
                      min={0}
                      max={10000}
                      value={primary.minWidth ?? 0}
                      onChange={(v) => store.updateNodes(selIds, (n) => { n.minWidth = v > 0 ? v : undefined; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { n.minWidth = v > 0 ? v : undefined; }, true)}
                    />
                    <NumberField
                      prefix="MW"
                      title="Max Width (0 = none)"
                      min={0}
                      max={10000}
                      value={primary.maxWidth ?? 0}
                      onChange={(v) => store.updateNodes(selIds, (n) => { n.maxWidth = v > 0 ? v : undefined; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { n.maxWidth = v > 0 ? v : undefined; }, true)}
                    />
                    <NumberField
                      prefix="mH"
                      title="Min Height (0 = none)"
                      min={0}
                      max={10000}
                      value={primary.minHeight ?? 0}
                      onChange={(v) => store.updateNodes(selIds, (n) => { n.minHeight = v > 0 ? v : undefined; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { n.minHeight = v > 0 ? v : undefined; }, true)}
                    />
                    <NumberField
                      prefix="MH"
                      title="Max Height (0 = none)"
                      min={0}
                      max={10000}
                      value={primary.maxHeight ?? 0}
                      onChange={(v) => store.updateNodes(selIds, (n) => { n.maxHeight = v > 0 ? v : undefined; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { n.maxHeight = v > 0 ? v : undefined; }, true)}
                    />
                  </div>
                )}
              </div>
            )}
            {!(inAutoLayoutParent || isSelfAutoLayout || showMinMax || primary.minWidth || primary.maxWidth || primary.minHeight || primary.maxHeight) && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowMinMax(true)}
                  className="h-5 px-1.5 rounded-[0.25em] inline-flex items-center text-[0.75rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="[text-box:trim-both_cap_alphabetic]">+ Min/Max Size</span>
                </button>
              </div>
            )}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Frame Constraints (when child of non-Auto-Layout frame/component) */}
      {primary && inNonAutoLayoutFrame && (
        <>
          <ConstraintsEditor
            constraints={primary.constraints}
            onChange={(next) =>
              store.updateNodes(selIds, (n) => {
                n.constraints = next;
              })
            }
          />
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Auto Layout (Frames & Components only) */}
      {primary && (primary.type === 'frame' || primary.type === 'component') && (
        <>
          <div className="p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                Auto Layout
              </span>
              <div className="flex items-center gap-1">
                <IconBtn
                  title="Horizontal Layout"
                  active={primary.autoLayout?.mode === 'horizontal'}
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      const cur = n.autoLayout || { ...DEFAULT_AUTO_LAYOUT };
                      n.autoLayout = {
                        ...cur,
                        mode: cur.mode === 'horizontal' ? 'none' : 'horizontal',
                      };
                    })
                  }
                >
                  <IconAutoLayout />
                </IconBtn>
                <IconBtn
                  title="Vertical Layout"
                  active={primary.autoLayout?.mode === 'vertical'}
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      const cur = n.autoLayout || { ...DEFAULT_AUTO_LAYOUT };
                      n.autoLayout = {
                        ...cur,
                        mode: cur.mode === 'vertical' ? 'none' : 'vertical',
                      };
                    })
                  }
                >
                  <IconAutoLayout className="rotate-90" />
                </IconBtn>
                {primary.autoLayout && primary.autoLayout.mode !== 'none' && (
                  <IconBtn
                    title="Wrap Items (flex-wrap)"
                    active={Boolean(primary.autoLayout.wrap)}
                    onClick={() =>
                      store.updateNodes(selIds, (n) => {
                        if (n.autoLayout) {
                          n.autoLayout.wrap = !n.autoLayout.wrap;
                        }
                      })
                    }
                  >
                    <IconWrap />
                  </IconBtn>
                )}
              </div>
            </div>
            {primary.autoLayout && primary.autoLayout.mode !== 'none' && (() => {
              const al = primary.autoLayout;
              const isRow = al.mode === 'horizontal';
              const alignOptions = ['start', 'center', 'end'] as const;
              return (
                <div className="space-y-2">
                  {/* 9-Point Alignment Box + Space-Between & Wrap Row */}
                  <div className="flex items-start gap-2">
                    <div
                      title="9-Point Content Alignment"
                      className="grid grid-cols-3 gap-0.5 p-1 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] shrink-0"
                    >
                      {[0, 1, 2].map((rowIdx) =>
                        [0, 1, 2].map((colIdx) => {
                          const xAlign = alignOptions[colIdx];
                          const yAlign = alignOptions[rowIdx];
                          const matchPrimary = isRow ? xAlign : yAlign;
                          const matchCounter = isRow ? yAlign : xAlign;
                          const isSelected =
                            al.primaryAlign === matchPrimary && al.counterAlign === matchCounter;
                          return (
                            <button
                              key={`${rowIdx}-${colIdx}`}
                              type="button"
                              title={`Align ${rowIdx === 0 ? 'Top' : rowIdx === 1 ? 'Middle' : 'Bottom'} ${colIdx === 0 ? 'Left' : colIdx === 1 ? 'Center' : 'Right'}`}
                              onClick={() =>
                                store.updateNodes(selIds, (n) => {
                                  if (!n.autoLayout) return;
                                  n.autoLayout.primaryAlign = matchPrimary;
                                  n.autoLayout.counterAlign = matchCounter;
                                })
                              }
                              className={`w-4.5 h-4.5 rounded-[0.2em] flex items-center justify-center transition-colors ${
                                isSelected
                                  ? 'bg-[var(--accent)] text-white'
                                  : 'hover:bg-[var(--bg-hover)] text-[var(--text-muted)]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isSelected ? 'bg-white' : 'bg-current opacity-50'
                                }`}
                              />
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <CustomSelect
                        value={al.primaryAlign}
                        options={AL_ALIGN_OPTIONS}
                        onChange={(val) =>
                          store.updateNodes(selIds, (n) => {
                            if (n.autoLayout) {
                              n.autoLayout.primaryAlign = val as typeof n.autoLayout.primaryAlign;
                            }
                          })
                        }
                        title="Primary Axis Distribution"
                      />
                      <div className="grid grid-cols-2 gap-1">
                        <NumberField
                          prefix="G"
                          title="Gap"
                          min={0}
                          value={al.gap}
                          onChange={(v) =>
                            store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.gap = v; }, false)
                          }
                          onCommit={(v) =>
                            store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.gap = v; }, true)
                          }
                        />
                        {al.wrap ? (
                          <NumberField
                            prefix="RG"
                            title="Wrap Row/Col Gap"
                            min={0}
                            value={al.counterGap ?? al.gap}
                            onChange={(v) =>
                              store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.counterGap = v; }, false)
                            }
                            onCommit={(v) =>
                              store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.counterGap = v; }, true)
                            }
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowPerSidePadding((v) => !v)}
                            className={`h-7 px-1.5 rounded-[0.3333em] border text-[0.75rem] flex items-center justify-center transition-colors ${
                              showPerSidePadding
                                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                                : 'bg-[var(--bg-input)] border-transparent hover:border-[var(--border-hairline)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <span className="[text-box:trim-both_cap_alphabetic]">4-Pad</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {!showPerSidePadding ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumberField
                        prefix="PX"
                        title="Horizontal Padding"
                        min={0}
                        value={al.paddingLeft}
                        onChange={(v) =>
                          store.updateNodes(
                            selIds,
                            (n) => {
                              if (n.autoLayout) {
                                n.autoLayout.paddingLeft = v;
                                n.autoLayout.paddingRight = v;
                              }
                            },
                            false
                          )
                        }
                        onCommit={(v) =>
                          store.updateNodes(
                            selIds,
                            (n) => {
                              if (n.autoLayout) {
                                n.autoLayout.paddingLeft = v;
                                n.autoLayout.paddingRight = v;
                              }
                            },
                            true
                          )
                        }
                      />
                      <NumberField
                        prefix="PY"
                        title="Vertical Padding"
                        min={0}
                        value={al.paddingTop}
                        onChange={(v) =>
                          store.updateNodes(
                            selIds,
                            (n) => {
                              if (n.autoLayout) {
                                n.autoLayout.paddingTop = v;
                                n.autoLayout.paddingBottom = v;
                              }
                            },
                            false
                          )
                        }
                        onCommit={(v) =>
                          store.updateNodes(
                            selIds,
                            (n) => {
                              if (n.autoLayout) {
                                n.autoLayout.paddingTop = v;
                                n.autoLayout.paddingBottom = v;
                              }
                            },
                            true
                          )
                        }
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-1">
                      <NumberField
                        prefix="T"
                        min={0}
                        value={al.paddingTop}
                        onChange={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingTop = v; }, false)}
                        onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingTop = v; }, true)}
                      />
                      <NumberField
                        prefix="R"
                        min={0}
                        value={al.paddingRight}
                        onChange={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingRight = v; }, false)}
                        onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingRight = v; }, true)}
                      />
                      <NumberField
                        prefix="B"
                        min={0}
                        value={al.paddingBottom}
                        onChange={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingBottom = v; }, false)}
                        onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingBottom = v; }, true)}
                      />
                      <NumberField
                        prefix="L"
                        min={0}
                        value={al.paddingLeft}
                        onChange={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingLeft = v; }, false)}
                        onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.paddingLeft = v; }, true)}
                      />
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Layout Grid for Frames & Components */}
      {primary && (primary.type === 'frame' || primary.type === 'component') && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                Layout Grid{primary.layoutGrids && primary.layoutGrids.length > 0 ? ` (${primary.layoutGrids.length})` : ''}
              </span>
              <IconBtn
                title="Add Layout Grid"
                onClick={() =>
                  store.updateNodes(selIds, (n) => {
                    if (!n.layoutGrids) n.layoutGrids = [];
                    n.layoutGrids.push({
                      visible: true,
                      pattern: 'columns',
                      count: 12,
                      gutter: 16,
                      margin: 24,
                      size: 8,
                      color: '#FF3B30',
                      opacity: 0.1,
                    });
                  })
                }
              >
                <IconPlus />
              </IconBtn>
            </div>
            {(primary.layoutGrids || []).map((lg: LayoutGrid, gIdx: number) => (
              <div key={gIdx} className="p-1.5 rounded-[0.4167em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Grid Color"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      openPop('gridColor', e.currentTarget, gIdx);
                    }}
                    style={{ backgroundColor: lg.color }}
                    className="w-6 h-6 rounded-[0.25em] border border-[var(--border-hairline)] shrink-0"
                  />
                  <CustomSelect
                    value={lg.pattern}
                    options={[
                      { value: 'columns', label: 'Columns' },
                      { value: 'rows', label: 'Rows' },
                      { value: 'grid', label: 'Grid' },
                    ]}
                    onChange={(pat) =>
                      store.updateNodes(selIds, (n) => {
                        if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].pattern = pat;
                      })
                    }
                    className="flex-1 min-w-0"
                  />
                  <IconBtn
                    title={lg.visible ? 'Hide Grid' : 'Show Grid'}
                    onClick={() =>
                      store.updateNodes(selIds, (n) => {
                        if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].visible = !n.layoutGrids[gIdx].visible;
                      })
                    }
                  >
                    {lg.visible ? <IconEye /> : <IconEyeOff />}
                  </IconBtn>
                  <IconBtn
                    title="Remove Grid"
                    onClick={() =>
                      store.updateNodes(selIds, (n) => {
                        n.layoutGrids?.splice(gIdx, 1);
                      })
                    }
                  >
                    <IconMinus />
                  </IconBtn>
                </div>
                {lg.pattern === 'grid' ? (
                  <NumberField
                    prefix="Sz"
                    suffix="px"
                    min={2}
                    max={256}
                    value={lg.size}
                    onChange={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].size = v; }, false)}
                    onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].size = v; }, true)}
                  />
                ) : (
                  <div className="grid grid-cols-3 gap-1">
                    <NumberField
                      prefix="#"
                      title="Count"
                      min={1}
                      max={64}
                      value={lg.count}
                      onChange={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].count = v; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].count = v; }, true)}
                    />
                    <NumberField
                      prefix="M"
                      title="Margin"
                      min={0}
                      max={500}
                      value={lg.margin}
                      onChange={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].margin = v; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].margin = v; }, true)}
                    />
                    <NumberField
                      prefix="G"
                      title="Gutter"
                      min={0}
                      max={200}
                      value={lg.gutter}
                      onChange={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].gutter = v; }, false)}
                      onCommit={(v) => store.updateNodes(selIds, (n) => { if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].gutter = v; }, true)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Typography (Text only — with Text Styles + Horizontal & Vertical Alignment) */}
      {primary && primary.type === 'text' && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center gap-1">
              <CustomSelect
                value={primary.textStyleId || ''}
                options={[
                  { value: '', label: 'Custom Typography' },
                  ...textStyles.map((ts) => ({
                    value: ts.id,
                    label: ts.name,
                    meta: `${ts.fontSize}px`,
                  })),
                ]}
                onChange={(val) => store.applyTextStyleToNodes(selIds, val || null)}
                title="Text Style"
                className="flex-1 min-w-0"
              />
              <IconBtn
                title="Save as Text Style"
                onClick={() => {
                  const id = store.addTextStyle({
                    name: primary.name || `Text ${textStyles.length + 1}`,
                    fontFamily: primary.fontFamily || 'IBM Plex Sans',
                    fontSize: primary.fontSize || 16,
                    fontWeight: primary.fontWeight || 400,
                    lineHeight: primary.lineHeight || 1.35,
                    letterSpacing: primary.letterSpacing,
                  });
                  store.applyTextStyleToNodes(selIds, id);
                }}
              >
                <IconPlus />
              </IconBtn>
            </div>

            <CustomSelect
              value={primary.fontFamily || 'IBM Plex Sans'}
              options={FONT_FAMILIES}
              onChange={(val) =>
                store.updateNodes(selIds, (n) => {
                  n.fontFamily = val;
                  n.textStyleId = null;
                })
              }
              title="Font Family"
            />

            <div className="grid grid-cols-2 gap-1.5">
              <CustomSelect
                value={primary.fontWeight || 400}
                options={FONT_WEIGHTS}
                onChange={(val) =>
                  store.updateNodes(selIds, (n) => {
                    n.fontWeight = val;
                    n.textStyleId = null;
                  })
                }
                title="Font Weight"
              />
              <NumberField
                prefix="S"
                title="Font Size"
                min={6}
                max={400}
                value={primary.fontSize || 16}
                mixed={isMixedValue(selectedNodes, (n) => n.fontSize || 16)}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.fontSize = v; n.textStyleId = null; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.fontSize = v; n.textStyleId = null; }, true)}
              />
            </div>

            <div className="grid grid-cols-3 gap-1">
              <NumberField
                prefix="LH"
                title="Line Height"
                min={0.8}
                max={3}
                step={0.05}
                value={primary.lineHeight || 1.35}
                mixed={isMixedValue(selectedNodes, (n) => n.lineHeight || 1.35)}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.lineHeight = v; n.textStyleId = null; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.lineHeight = v; n.textStyleId = null; }, true)}
              />
              <NumberField
                prefix="LS"
                title="Letter Spacing (px)"
                min={-20}
                max={80}
                step={0.5}
                value={primary.letterSpacing || 0}
                mixed={isMixedValue(selectedNodes, (n) => n.letterSpacing || 0)}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.letterSpacing = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.letterSpacing = v; }, true)}
              />
              <NumberField
                prefix="PS"
                title="Paragraph Spacing (px)"
                min={0}
                max={200}
                value={primary.paragraphSpacing || 0}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.paragraphSpacing = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.paragraphSpacing = v; }, true)}
              />
            </div>

            {/* Text Resizing Mode (Auto Width / Auto Height / Fixed) */}
            <SlidingSegmentedControl<TextAutoResize>
              size="sm"
              value={primary.textAutoResize || 'fixed'}
              options={[
                { value: 'auto-width', label: 'Auto W', title: 'Auto Width' },
                { value: 'auto-height', label: 'Auto H', title: 'Auto Height' },
                { value: 'fixed', label: 'Fixed', title: 'Fixed Size' },
              ]}
              onChange={(mode) =>
                store.updateNodes(selIds, (n) => {
                  n.textAutoResize = mode;
                  if (mode === 'auto-width') {
                    n.layoutSizingHorizontal = 'hug';
                    n.layoutSizingVertical = 'hug';
                  } else if (mode === 'auto-height') {
                    n.layoutSizingHorizontal = 'fixed';
                    n.layoutSizingVertical = 'hug';
                  } else {
                    n.layoutSizingHorizontal = 'fixed';
                    n.layoutSizingVertical = 'fixed';
                  }
                })
              }
            />

            {/* Horizontal (incl. Justify) + Vertical Text Alignment */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <SlidingSegmentedControl
                size="sm"
                value={primary.textAlign || 'left'}
                options={[
                  { value: 'left', label: <IconTextAlignLeft />, title: 'Align Left' },
                  { value: 'center', label: <IconTextAlignCenter />, title: 'Align Center' },
                  { value: 'right', label: <IconTextAlignRight />, title: 'Align Right' },
                  { value: 'justify', label: <IconTextAlignJustify />, title: 'Justify' },
                ]}
                onChange={(val) => store.updateNodes(selIds, (n) => { n.textAlign = val; })}
              />
              <SlidingSegmentedControl
                size="sm"
                value={primary.textVerticalAlign || 'top'}
                options={[
                  { value: 'top', label: <IconTextVAlignTop />, title: 'Vertical Align Top' },
                  { value: 'middle', label: <IconTextVAlignMiddle />, title: 'Vertical Align Middle' },
                  { value: 'bottom', label: <IconTextVAlignBottom />, title: 'Vertical Align Bottom' },
                ]}
                onChange={(val) => store.updateNodes(selIds, (n) => { n.textVerticalAlign = val; })}
              />
            </div>

            {/* Decoration, Case, and Truncate */}
            <div className="flex items-center gap-1.5 pt-0.5">
              <SlidingSegmentedControl<TextDecoration>
                size="sm"
                className="flex-1 min-w-0"
                value={primary.textDecoration || 'none'}
                options={[
                  { value: 'none', label: '—', title: 'No Decoration' },
                  { value: 'underline', label: 'U', title: 'Underline' },
                  { value: 'strikethrough', label: 'S', title: 'Strikethrough' },
                ]}
                onChange={(val) => store.updateNodes(selIds, (n) => { n.textDecoration = val; })}
              />
              <SlidingSegmentedControl<TextCase>
                size="sm"
                className="flex-1 min-w-0"
                value={primary.textCase || 'none'}
                options={[
                  { value: 'none', label: 'Aa', title: 'As typed' },
                  { value: 'uppercase', label: 'AA', title: 'Uppercase' },
                  { value: 'lowercase', label: 'aa', title: 'Lowercase' },
                ]}
                onChange={(val) => store.updateNodes(selIds, (n) => { n.textCase = val; })}
              />
              <button
                type="button"
                title="Truncate text with ellipsis"
                onClick={() => store.updateNodes(selIds, (n) => { n.textTruncate = !n.textTruncate; })}
                className={`h-7 px-2 rounded-[0.3333em] border text-[0.8333rem] font-mono-num shrink-0 transition-colors ${
                  primary.textTruncate
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-medium'
                    : 'bg-[var(--bg-input)] border-transparent hover:border-[var(--border-hairline)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="[text-box:trim-both_cap_alphabetic]">…</span>
              </button>
            </div>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Layer: Opacity & Blend Mode */}
      {primary && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Layer</div>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="%"
                title="Opacity (keys 0–9)"
                min={0}
                max={100}
                value={Math.round(primary.opacity * 100)}
                mixed={isMixedValue(selectedNodes, (n) => Math.round(n.opacity * 100))}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.opacity = v / 100; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.opacity = v / 100; }, true)}
              />
              <CustomSelect
                value={primary.blendMode || 'source-over'}
                options={BLEND_MODES}
                onChange={(val) =>
                  store.updateNodes(selIds, (n) => {
                    n.blendMode = val;
                  })
                }
                title="Blend Mode"
                align="right"
              />
            </div>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Multiple Fills (Solid / Linear / Radial / Conic / Image) */}
      {primary && primary.type !== 'group' && primary.type !== 'line' && primary.type !== 'raster' && primary.type !== 'image' && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                Fill{primary.fills.length > 1 ? ` (${primary.fills.length})` : ''}
              </span>
              <div className="flex items-center gap-0.5">
                <IconBtn title="Eyedropper (I)" onClick={() => store.setTool('eyedropper')}>
                  <IconEyedropper />
                </IconBtn>
                <IconBtn
                  title="Add Fill"
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      n.fills.push({
                        type: 'solid',
                        color: n.fills.length > 0 ? '#0B63F6' : '#C9CDD6',
                        opacity: n.fills.length > 0 ? 0.25 : 1,
                        visible: true,
                      });
                    })
                  }
                >
                  <IconPlus />
                </IconBtn>
              </div>
            </div>

            {primary.fills.map((f: FillStyle, fIdx: number) => {
              const swatchBg =
                f.type === 'image' && f.imageSrc
                  ? `url(${f.imageSrc}) center/cover`
                  : (f.type === 'linear' || f.type === 'radial' || f.type === 'conic') && f.gradientStops && f.gradientStops.length >= 2
                    ? `linear-gradient(${f.gradientAngle ?? 135}deg, ${f.gradientStops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ')})`
                    : f.color;
              return (
                <div key={fIdx} className="space-y-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Open Fill Picker"
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        e.stopPropagation();
                        openPop('fill', e.currentTarget, fIdx);
                      }}
                      style={{ background: swatchBg }}
                      className="w-7 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                    />
                    {f.type === 'solid' ? (
                      <input
                        type="text"
                        value={f.color.toUpperCase()}
                        onChange={(e) => {
                          if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                            store.updateNodes(selIds, (n) => {
                              if (n.fills[fIdx]) {
                                n.fills[fIdx].color = e.target.value;
                                n.fills[fIdx].colorStyleId = null;
                              }
                            });
                          }
                        }}
                        className="flex-1 min-w-0 h-7 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] font-mono-num text-[0.9167rem] outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          e.stopPropagation();
                          openPop('fill', e.currentTarget, fIdx);
                        }}
                        className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-transparent hover:border-[var(--border-hairline)] text-left text-[0.875rem] text-[var(--text-primary)] truncate"
                      >
                        <span className="[text-box:trim-both_cap_alphabetic] capitalize">{f.type} fill</span>
                      </button>
                    )}
                    <NumberField
                      min={0}
                      max={100}
                      suffix="%"
                      title="Fill Opacity"
                      value={Math.round(f.opacity * 100)}
                      onChange={(v) =>
                        store.updateNodes(selIds, (n) => { if (n.fills[fIdx]) n.fills[fIdx].opacity = v / 100; }, false)
                      }
                      onCommit={(v) =>
                        store.updateNodes(selIds, (n) => { if (n.fills[fIdx]) n.fills[fIdx].opacity = v / 100; }, true)
                      }
                      className="w-[3.75rem] shrink-0"
                    />
                    <IconBtn
                      title={f.visible ? 'Hide Fill' : 'Show Fill'}
                      onClick={() =>
                        store.updateNodes(selIds, (n) => {
                          if (n.fills[fIdx]) n.fills[fIdx].visible = !n.fills[fIdx].visible;
                        })
                      }
                    >
                      {f.visible ? <IconEye /> : <IconEyeOff />}
                    </IconBtn>
                    <IconBtn
                      title="Remove Fill"
                      onClick={() => {
                        if (popover?.kind === 'fill' && popover.index === fIdx) setPopover(null);
                        store.updateNodes(selIds, (n) => {
                          n.fills.splice(fIdx, 1);
                        });
                      }}
                    >
                      <IconMinus />
                    </IconBtn>
                  </div>

                  {/* Color Style / Variable Link */}
                  {fIdx === 0 && (
                    <div className="flex items-center gap-1">
                      <CustomSelect
                        value={f.colorStyleId || ''}
                        options={[
                          { value: '', label: 'Custom Fill (No Style)', icon: <IconVariable /> },
                          ...colorStyles.map((cs) => ({
                            value: cs.id,
                            label: cs.name,
                            icon: (
                              <span
                                style={{ backgroundColor: cs.lightHex }}
                                className="w-3 h-3 rounded-full border border-[var(--border-hairline)] block"
                              />
                            ),
                          })),
                        ]}
                        onChange={(val) => store.linkFillColorStyle(selIds, val || null, 0)}
                        title="Link Fill to Local Color Style"
                        className="flex-1 min-w-0"
                      />
                      <IconBtn
                        title="Save Fill as Local Color Style"
                        onClick={() => {
                          const hex = primary.fills[0]?.color || '#0B63F6';
                          const id = store.addColorStyle(primary.name || `Color ${colorStyles.length + 1}`, hex);
                          store.linkFillColorStyle(selIds, id, 0);
                        }}
                      >
                        <IconPlus />
                      </IconBtn>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Multiple Strokes (including Text strokes, Per-Side, Cap, Join, Dash) */}
      {primary && primary.type !== 'group' && primary.type !== 'raster' && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                Stroke{primary.strokes.length > 1 ? ` (${primary.strokes.length})` : ''}
              </span>
              <IconBtn
                title="Add Stroke"
                onClick={() =>
                  store.updateNodes(selIds, (n) => {
                    n.strokes.push({
                      color: n.strokes.length > 0 ? '#6750A4' : '#141518',
                      width: 1,
                      opacity: 1,
                      visible: true,
                      align: 'inside',
                      dash: [],
                      cap: 'round',
                      join: 'round',
                    });
                  })
                }
              >
                <IconPlus />
              </IconBtn>
            </div>

            {primary.strokes.map((st, idx) => {
              const isExpanded = expandedStrokeIdx === idx;
              const isBoxNode =
                primary.type === 'rect' ||
                primary.type === 'frame' ||
                primary.type === 'component' ||
                primary.type === 'instance';
              const sides = st.sides || { top: true, right: true, bottom: true, left: true };
              return (
              <div key={idx} className="space-y-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Stroke Color"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    openPop('stroke', e.currentTarget, idx);
                  }}
                  style={{ backgroundColor: st.color, opacity: st.visible ? st.opacity : 0.35 }}
                  className="w-6 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                />
                <NumberField
                  prefix="W"
                  title="Stroke Width"
                  min={0}
                  max={100}
                  value={st.width}
                  onChange={(v) =>
                    store.updateNodes(selIds, (n) => { if (n.strokes[idx]) n.strokes[idx].width = v; }, false)
                  }
                  onCommit={(v) =>
                    store.updateNodes(selIds, (n) => { if (n.strokes[idx]) n.strokes[idx].width = v; }, true)
                  }
                  className="flex-1 min-w-0"
                />
                {primary.type !== 'text' && (
                  <CustomSelect
                    value={st.align}
                    options={STROKE_ALIGNS}
                    onChange={(val) =>
                      store.updateNodes(selIds, (n) => {
                        if (n.strokes[idx]) n.strokes[idx].align = val;
                      })
                    }
                    title="Stroke Align"
                    align="right"
                    className="w-[5.1rem] shrink-0"
                  />
                )}
                <IconBtn
                  title="Stroke Options (Cap, Join, Dash, Sides)"
                  active={isExpanded}
                  onClick={() => setExpandedStrokeIdx(isExpanded ? null : idx)}
                >
                  <span className="font-mono-num text-[0.8333rem] [text-box:trim-both_cap_alphabetic]">⋯</span>
                </IconBtn>
                <IconBtn
                  title={st.visible ? 'Hide Stroke' : 'Show Stroke'}
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      if (n.strokes[idx]) n.strokes[idx].visible = !n.strokes[idx].visible;
                    })
                  }
                >
                  {st.visible ? <IconEye /> : <IconEyeOff />}
                </IconBtn>
                <IconBtn
                  title="Remove Stroke"
                  onClick={() => {
                    if (popover?.kind === 'stroke' && popover.index === idx) setPopover(null);
                    store.updateNodes(selIds, (n) => {
                      n.strokes.splice(idx, 1);
                    });
                  }}
                >
                  <IconMinus />
                </IconBtn>
              </div>

              {isExpanded && (
                <div className="p-2 rounded-[0.4167em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <CustomSelect<CanvasLineCap>
                      value={st.cap || 'round'}
                      options={[
                        { value: 'butt', label: 'Cap: Butt' },
                        { value: 'round', label: 'Cap: Round' },
                        { value: 'square', label: 'Cap: Square' },
                      ]}
                      onChange={(cap) =>
                        store.updateNodes(selIds, (n) => {
                          if (n.strokes[idx]) n.strokes[idx].cap = cap;
                        })
                      }
                    />
                    <CustomSelect<CanvasLineJoin>
                      value={st.join || 'round'}
                      options={[
                        { value: 'miter', label: 'Join: Miter' },
                        { value: 'round', label: 'Join: Round' },
                        { value: 'bevel', label: 'Join: Bevel' },
                      ]}
                      onChange={(join) =>
                        store.updateNodes(selIds, (n) => {
                          if (n.strokes[idx]) n.strokes[idx].join = join;
                        })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="D"
                      title="Dash Length (0 = solid)"
                      min={0}
                      max={100}
                      value={st.dash[0] ?? 0}
                      onChange={(v) =>
                        store.updateNodes(
                          selIds,
                          (n) => {
                            if (!n.strokes[idx]) return;
                            const gap = n.strokes[idx].dash[1] ?? Math.max(2, v);
                            n.strokes[idx].dash = v > 0 ? [v, gap] : [];
                          },
                          false
                        )
                      }
                      onCommit={(v) =>
                        store.updateNodes(
                          selIds,
                          (n) => {
                            if (!n.strokes[idx]) return;
                            const gap = n.strokes[idx].dash[1] ?? Math.max(2, v);
                            n.strokes[idx].dash = v > 0 ? [v, gap] : [];
                          },
                          true
                        )
                      }
                    />
                    <NumberField
                      prefix="Gp"
                      title="Dash Gap"
                      min={0}
                      max={100}
                      value={st.dash[1] ?? (st.dash[0] || 0)}
                      onChange={(v) =>
                        store.updateNodes(
                          selIds,
                          (n) => {
                            if (!n.strokes[idx]) return;
                            const d = n.strokes[idx].dash[0] ?? 4;
                            if (d > 0) n.strokes[idx].dash = [d, Math.max(1, v)];
                          },
                          false
                        )
                      }
                      onCommit={(v) =>
                        store.updateNodes(
                          selIds,
                          (n) => {
                            if (!n.strokes[idx]) return;
                            const d = n.strokes[idx].dash[0] ?? 4;
                            if (d > 0) n.strokes[idx].dash = [d, Math.max(1, v)];
                          },
                          true
                        )
                      }
                    />
                  </div>
                  {isBoxNode && (
                    <div className="grid grid-cols-4 gap-1">
                      {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() =>
                            store.updateNodes(selIds, (n) => {
                              const s = n.strokes[idx];
                              if (!s) return;
                              const cur = s.sides || { top: true, right: true, bottom: true, left: true };
                              s.sides = { ...cur, [side]: !cur[side] };
                            })
                          }
                          className={`h-6 rounded-[0.25em] border text-[0.75rem] font-medium uppercase flex items-center justify-center ${
                            sides[side]
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                              : 'bg-[var(--bg-panel)] border-[var(--border-hairline)] text-[var(--text-muted)]'
                          }`}
                        >
                          <span className="[text-box:trim-both_cap_alphabetic]">{side[0]}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {idx === 0 && colorStyles.length > 0 && (
                <CustomSelect
                  value={st.colorStyleId || ''}
                  options={[
                    { value: '', label: 'Custom Stroke (No Style)', icon: <IconVariable /> },
                    ...colorStyles.map((cs) => ({
                      value: cs.id,
                      label: cs.name,
                      icon: (
                        <span
                          style={{ backgroundColor: cs.lightHex }}
                          className="w-3 h-3 rounded-full border border-[var(--border-hairline)] block"
                        />
                      ),
                    })),
                  ]}
                  onChange={(val) => store.linkStrokeColorStyle(selIds, val || null, idx)}
                  title="Link Stroke to Color Style"
                />
              )}
              </div>
              );
            })}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* AI Image Edit action for Image & Raster layers */}
      {primary && (primary.type === 'image' || primary.type === 'raster') && onEditImageWithAi && (
        <>
          <div className="p-2.5">
            <button
              type="button"
              onClick={onEditImageWithAi}
              className="w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white text-[0.9167rem] font-medium transition-colors duration-100"
            >
              <IconImageSparkle />
              <span className="[text-box:trim-both_cap_alphabetic]">Edit Image with AI</span>
            </button>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Non-destructive Image Adjustments */}
      {primary && primary.type === 'image' && (
        <>
          <div className="p-2.5 space-y-2">
            <div className="text-[0.9167rem] font-medium text-[var(--text-primary)]">Split &amp; Slice PNG</div>
            <button
              type="button"
              onClick={() => {
                void splitImageByTransparency(primary, store);
              }}
              className="w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.9167rem] font-medium transition-colors duration-100"
              title="Detect separate non-transparent parts and split them into individual layers"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Auto-Split Parts (Transparency)</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 1, 2);
                }}
                className="h-6 rounded-[0.3333em] flex items-center justify-center bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Split 1×2 (H)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 2, 1);
                }}
                className="h-6 rounded-[0.3333em] flex items-center justify-center bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Split 2×1 (V)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 2, 2);
                }}
                className="h-6 rounded-[0.3333em] flex items-center justify-center bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Grid 2×2</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 3, 3);
                }}
                className="h-6 rounded-[0.3333em] flex items-center justify-center bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Grid 3×3</span>
              </button>
            </div>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          <div className="p-2.5 space-y-2">
            {(['brightness', 'contrast', 'saturation', 'hue', 'blur'] as const).map((key) => {
              const adj = primary.adjustments || DEFAULT_IMAGE_ADJUSTMENTS;
              const min = key === 'blur' ? 0 : key === 'hue' ? -180 : -100;
              const max = key === 'blur' ? 30 : key === 'hue' ? 180 : 100;
              return (
                <div key={key} className="flex items-center gap-2">
                  <span className="w-16 text-[0.9167rem] text-[var(--text-secondary)] capitalize">{key}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={adj[key]}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      store.updateNodes(
                        selIds,
                        (n) => {
                          n.adjustments = { ...(n.adjustments || DEFAULT_IMAGE_ADJUSTMENTS), [key]: val };
                        },
                        false
                      );
                    }}
                    onPointerUp={() => store.commitBatch()}
                    onPointerDown={() => store.beginBatch()}
                    className="flex-1 accent-[var(--accent)]"
                  />
                  <span className="w-7 text-right font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
                    {adj[key]}
                  </span>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() =>
                store.updateNodes(selIds, (n) => {
                  n.adjustments = { ...DEFAULT_IMAGE_ADJUSTMENTS };
                })
              }
              className="w-full h-7 rounded-[0.3333em] flex items-center justify-center text-[0.9167rem] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Reset Adjustments</span>
            </button>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Effects (Drop Shadow, Inner Shadow, Layer Blur, Background Blur) */}
      {primary && (() => {
        const shadows = getNodeShadows(primary);
        const hasLayerBlur = primary.blur !== undefined;
        const hasBgBlur = primary.backdropBlur !== undefined;
        const effectCount = shadows.length + (hasLayerBlur ? 1 : 0) + (hasBgBlur ? 1 : 0);
        return (
          <>
            <div className="p-2.5 space-y-1.5 relative">
              <div className="flex items-center justify-between">
                <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                  Effects{effectCount > 1 ? ` (${effectCount})` : ''}
                </span>
                <div className="relative">
                  <IconBtn
                    title="Add Effect"
                    active={showEffectMenu}
                    onClick={() => setShowEffectMenu((v) => !v)}
                  >
                    <IconPlus />
                  </IconBtn>
                  {showEffectMenu && (
                    <div className="absolute right-0 top-[calc(100%+4px)] w-36 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.4167em] py-1 z-30 menu-open">
                      {(
                        [
                          { id: 'drop', label: 'Drop Shadow' },
                          { id: 'inner', label: 'Inner Shadow' },
                          { id: 'layer-blur', label: 'Layer Blur' },
                          { id: 'bg-blur', label: 'Background Blur' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setShowEffectMenu(false);
                            if (opt.id === 'drop' || opt.id === 'inner') {
                              const nextIdx = shadows.length;
                              store.updateNodes(selIds, (n) => {
                                mutateNodeShadows(n, (arr) => [
                                  ...arr,
                                  {
                                    type: opt.id === 'inner' ? 'inner-shadow' : 'drop-shadow',
                                    visible: true,
                                    x: 0,
                                    y: opt.id === 'inner' ? 2 : 4,
                                    blur: 12,
                                    spread: 0,
                                    color: '#000000',
                                    opacity: 0.16,
                                  },
                                ]);
                              });
                              setExpandedShadowIdx(nextIdx);
                            } else if (opt.id === 'layer-blur') {
                              store.updateNodes(selIds, (n) => { n.blur = n.blur ?? 8; });
                            } else {
                              store.updateNodes(selIds, (n) => { n.backdropBlur = n.backdropBlur ?? 12; });
                            }
                          }}
                          className="w-full h-7 px-2.5 flex items-center text-[0.875rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <span className="[text-box:trim-both_cap_alphabetic]">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {shadows.map((sh, idx) => {
                const isExpanded = expandedShadowIdx === idx;
                const isInner = sh.type === 'inner-shadow';
                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Shadow Color"
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          e.stopPropagation();
                          openPop('shadowColor', e.currentTarget, idx);
                        }}
                        style={{ backgroundColor: sh.color, opacity: sh.visible ? Math.max(0.25, sh.opacity) : 0.25 }}
                        className="w-6 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => setExpandedShadowIdx(isExpanded ? null : idx)}
                        className={`flex-1 min-w-0 h-7 pl-1.5 pr-2 rounded-[0.3333em] flex items-center justify-between gap-1 border text-[0.8333rem] ${
                          isExpanded
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                            : 'bg-[var(--bg-input)] border-transparent hover:border-[var(--border-hairline)] text-[var(--text-primary)]'
                        } ${!sh.visible ? 'opacity-50' : ''}`}
                      >
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <IconShadow className="shrink-0" />
                          <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                            {isInner ? 'Inner' : 'Drop'} · {sh.blur}px
                          </span>
                        </span>
                        <span className="font-mono-num text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">
                          {Math.round(sh.opacity * 100)}%
                        </span>
                      </button>
                      <IconBtn
                        title={sh.visible ? 'Hide Shadow' : 'Show Shadow'}
                        onClick={() =>
                          store.updateNodes(selIds, (n) => {
                            mutateNodeShadows(n, (arr) =>
                              arr.map((item, i) => (i === idx ? { ...item, visible: !item.visible } : item))
                            );
                          })
                        }
                      >
                        {sh.visible ? <IconEye /> : <IconEyeOff />}
                      </IconBtn>
                      <IconBtn
                        title="Remove Effect"
                        onClick={() => {
                          if (popover?.kind === 'shadowColor' && popover.index === idx) setPopover(null);
                          store.updateNodes(selIds, (n) => {
                            mutateNodeShadows(n, (arr) => arr.filter((_, i) => i !== idx));
                          });
                          if (expandedShadowIdx === idx) {
                            setExpandedShadowIdx(shadows.length > 1 ? 0 : null);
                          } else if (expandedShadowIdx !== null && expandedShadowIdx > idx) {
                            setExpandedShadowIdx(expandedShadowIdx - 1);
                          }
                        }}
                      >
                        <IconMinus />
                      </IconBtn>
                    </div>

                    {isExpanded && (
                      <div className="space-y-1.5">
                        <SlidingSegmentedControl<'drop-shadow' | 'inner-shadow'>
                          size="sm"
                          value={sh.type ?? 'drop-shadow'}
                          options={[
                            { value: 'drop-shadow', label: 'Drop Shadow' },
                            { value: 'inner-shadow', label: 'Inner Shadow' },
                          ]}
                          onChange={(t) =>
                            store.updateNodes(selIds, (n) => {
                              mutateNodeShadows(n, (arr) =>
                                arr.map((item, i) => (i === idx ? { ...item, type: t } : item))
                              );
                            })
                          }
                        />
                        <InlineShadowEditor
                          shadow={sh}
                          onChange={(next, commit) =>
                            store.updateNodes(
                              selIds,
                              (n) => {
                                mutateNodeShadows(n, (arr) =>
                                  arr.map((item, i) => (i === idx ? next : item))
                                );
                              },
                              commit
                            )
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {hasLayerBlur && (
                <div className="flex items-center gap-1">
                  <span className="text-[0.8333rem] text-[var(--text-secondary)] w-18 shrink-0">Layer Blur</span>
                  <NumberField
                    prefix="R"
                    suffix="px"
                    min={0}
                    max={80}
                    value={primary.blur || 0}
                    onChange={(v) => store.updateNodes(selIds, (n) => { n.blur = Math.max(0, v); }, false)}
                    onCommit={(v) => store.updateNodes(selIds, (n) => { n.blur = Math.max(0, v); }, true)}
                    className="flex-1 min-w-0"
                  />
                  <IconBtn
                    title="Remove Layer Blur"
                    onClick={() => store.updateNodes(selIds, (n) => { delete n.blur; })}
                  >
                    <IconMinus />
                  </IconBtn>
                </div>
              )}

              {hasBgBlur && (
                <div className="flex items-center gap-1">
                  <span className="text-[0.8333rem] text-[var(--text-secondary)] w-18 shrink-0">Bg Blur</span>
                  <NumberField
                    prefix="R"
                    suffix="px"
                    min={0}
                    max={80}
                    value={primary.backdropBlur || 0}
                    onChange={(v) => store.updateNodes(selIds, (n) => { n.backdropBlur = Math.max(0, v); }, false)}
                    onCommit={(v) => store.updateNodes(selIds, (n) => { n.backdropBlur = Math.max(0, v); }, true)}
                    className="flex-1 min-w-0"
                  />
                  <IconBtn
                    title="Remove Background Blur"
                    onClick={() => store.updateNodes(selIds, (n) => { delete n.backdropBlur; })}
                  >
                    <IconMinus />
                  </IconBtn>
                </div>
              )}
            </div>
            <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          </>
        );
      })()}

      {/* Selection Colors (all unique colors inside selection subtree) */}
      {primary && (() => {
        const selColors = collectSelectionColors(page, selIds);
        if (selColors.length === 0) return null;
        return (
          <>
            <div className="p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                  Selection Colors ({selColors.length})
                </span>
              </div>
              <div className="space-y-1">
                {selColors.slice(0, 12).map((sc) => (
                  <div key={sc.hex} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      title={`Edit all ${sc.hex}`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        e.stopPropagation();
                        openPop('selectionColor', e.currentTarget, 0, sc.hex);
                      }}
                      style={{ backgroundColor: sc.hex }}
                      className="w-6 h-6 rounded-[0.25em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                    />
                    <span className="flex-1 font-mono-num text-[0.8333rem] text-[var(--text-primary)] truncate">
                      {sc.hex}
                    </span>
                    <span className="font-mono-num text-[0.75rem] text-[var(--text-muted)] shrink-0">
                      ×{sc.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          </>
        );
      })()}

      {/* Quick Export for selection */}
      {primary && (
        <div className="p-2.5">
          <button
            type="button"
            onClick={onOpenExport}
            className="w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium"
          >
            <IconExport />
            <span className="[text-box:trim-both_cap_alphabetic]">Export Selection</span>
          </button>
        </div>
      )}
      </>
      )}
      </div>

      {/* Visual Popover Layer (Color Picker / Shadow Builder) */}
      {popover && (
        <div
          data-popover-root
          style={{ right: popRightOffset, top: popover.top }}
          className="fixed z-50"
        >
          {popover.kind === 'canvasBg' && (
            <ColorPickerPopover
              color={page.background || '#E8E9EC'}
              swatches={kitTokens}
              onChangeColor={(hex) =>
                store.mutateDoc((_d, p) => {
                  p.background = hex;
                })
              }
              onClose={() => setPopover(null)}
            />
          )}

          {popover.kind === 'fill' && primary?.fills[popover.index ?? 0] && (() => {
            const fIdx = popover.index ?? 0;
            const targetFill = primary.fills[fIdx];
            if (!targetFill) return null;
            return (
              <ColorPickerPopover
                color={targetFill.color}
                opacity={targetFill.opacity}
                fill={targetFill}
                swatches={kitTokens}
                allowGradient
                onEyedropper={() => store.setTool('eyedropper')}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (!n.fills[fIdx]) return;
                    n.fills[fIdx].color = hex;
                    n.fills[fIdx].colorStyleId = null;
                    if (n.fills[fIdx].gradientStops?.[0]) {
                      n.fills[fIdx].gradientStops![0].color = hex;
                    }
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]) n.fills[fIdx].opacity = op;
                  }, false)
                }
                onSetFillType={(nextType) =>
                  store.updateNodes(selIds, (n) => {
                    const f = n.fills[fIdx];
                    if (!f) return;
                    f.type = nextType;
                    if ((nextType === 'linear' || nextType === 'radial' || nextType === 'conic') && (!f.gradientStops || f.gradientStops.length < 2)) {
                      f.gradientAngle = f.gradientAngle ?? 135;
                      f.gradientStops = [
                        { offset: 0, color: f.color },
                        { offset: 1, color: '#6750A4' },
                      ];
                    }
                  })
                }
                onChangeFillPatch={(patch) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]) Object.assign(n.fills[fIdx], patch);
                  }, false)
                }
                onChangeGradientEnd={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]?.gradientStops?.[1]) {
                      n.fills[fIdx].gradientStops![1].color = hex;
                    }
                  }, false)
                }
                onChangeGradientAngle={(deg) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]) n.fills[fIdx].gradientAngle = deg;
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}

          {popover.kind === 'selectionColor' && popover.hex && (
            <ColorPickerPopover
              color={popover.hex}
              headerLabel="Selection Color"
              swatches={kitTokens}
              onChangeColor={(hex) => {
                if (popover.hex) {
                  store.replaceSelectionColor(selIds, popover.hex, hex);
                  setPopover((prev) => (prev ? { ...prev, hex } : null));
                }
              }}
              onClose={() => setPopover(null)}
            />
          )}

          {popover.kind === 'gridColor' && primary?.layoutGrids?.[popover.index ?? 0] && (() => {
            const gIdx = popover.index ?? 0;
            const g = primary.layoutGrids![gIdx];
            if (!g) return null;
            return (
              <ColorPickerPopover
                color={g.color}
                opacity={g.opacity}
                headerLabel="Layout Grid Color"
                swatches={kitTokens}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].color = hex;
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].opacity = op;
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}

          {popover.kind === 'stroke' && primary?.strokes[popover.index ?? 0] && (() => {
            const stIdx = popover.index ?? 0;
            const targetStroke = primary.strokes[stIdx];
            if (!targetStroke) return null;
            return (
              <ColorPickerPopover
                color={targetStroke.color}
                opacity={targetStroke.opacity}
                swatches={kitTokens}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.strokes[stIdx]) {
                      n.strokes[stIdx].color = hex;
                      n.strokes[stIdx].colorStyleId = null;
                    }
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.strokes[stIdx]) n.strokes[stIdx].opacity = op;
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}

          {popover.kind === 'shadowColor' && primary && (() => {
            const shIdx = popover.index ?? 0;
            const shList = getNodeShadows(primary);
            const targetShadow = shList[shIdx];
            if (!targetShadow) return null;
            return (
              <ColorPickerPopover
                color={targetShadow.color}
                opacity={targetShadow.opacity}
                swatches={kitTokens}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    mutateNodeShadows(n, (arr) =>
                      arr.map((item, i) => (i === shIdx ? { ...item, color: hex } : item))
                    );
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    mutateNodeShadows(n, (arr) =>
                      arr.map((item, i) => (i === shIdx ? { ...item, opacity: op } : item))
                    );
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}
        </div>
      )}
    </aside>
  );
};

const IconBtn: React.FC<{
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ title, active, disabled, onClick, children }) => (
  <button
    type="button"
    title={title}
    disabled={disabled}
    onClick={onClick}
    className={`h-7 w-7 rounded-[0.3333em] flex items-center justify-center transition-colors duration-100 ${
      disabled
        ? 'opacity-35 cursor-not-allowed text-[var(--text-muted)]'
        : active
          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    }`}
  >
    {children}
  </button>
);
