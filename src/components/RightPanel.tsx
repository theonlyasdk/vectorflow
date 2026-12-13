import React, { useEffect, useRef, useState } from 'react';
import { DesignStore } from '../engine/store';
import {
  BlendMode,
  DEFAULT_AUTO_LAYOUT,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DropShadowEffect,
  FrameThemeMode,
  LayoutSizing,
  SceneNode,
  StrokeAlign,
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
  IconGrid,
  IconImageSparkle,
  IconInstance,
  IconMinus,
  IconPlay,
  IconPlus,
  IconRotate,
  IconShadow,
  IconSparkles,
  IconTextAlignCenter,
  IconTextAlignLeft,
  IconTextAlignRight,
  IconTextVAlignBottom,
  IconTextVAlignMiddle,
  IconTextVAlignTop,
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
  kind: 'canvasBg' | 'fill' | 'stroke' | 'shadowColor';
  index?: number;
  top: number;
};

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

  const openPop = (kind: NonNullable<ActivePopover>['kind'], el: HTMLElement, index = 0) => {
    if (popover?.kind === kind && (popover.index ?? 0) === index) {
      setPopover(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setPopover({
      kind,
      index,
      top: Math.max(44, Math.min(window.innerHeight - 360, rect.top)),
    });
  };

  const handleEdgeResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      onResizeWidth(Math.max(228, Math.min(340, startW - (ev.clientX - startX))));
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
          className="absolute top-0 left-0 w-1 h-full cursor-col-resize hover:bg-[var(--accent)] transition-colors duration-100 z-10"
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
            <span>{t.label}</span>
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
              <span>Export Page</span>
            </button>
          </div>
        </>
      )}

      {/* Multi-selection Align, Distribute & Boolean Ops */}
      {selectedNodes.length >= 2 && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="grid grid-cols-6 gap-0.5">
              <IconBtn title="Align Left" onClick={() => store.alignSelection('left')}><IconAlignLeft /></IconBtn>
              <IconBtn title="Align Horizontal Center" onClick={() => store.alignSelection('centerX')}><IconAlignCenterH /></IconBtn>
              <IconBtn title="Align Right" onClick={() => store.alignSelection('right')}><IconAlignRight /></IconBtn>
              <IconBtn title="Align Top" onClick={() => store.alignSelection('top')}><IconAlignTop /></IconBtn>
              <IconBtn title="Align Vertical Center" onClick={() => store.alignSelection('centerY')}><IconAlignCenterV /></IconBtn>
              <IconBtn title="Align Bottom" onClick={() => store.alignSelection('bottom')}><IconAlignBottom /></IconBtn>
            </div>
            <div className="grid grid-cols-6 gap-0.5">
              <IconBtn title="Distribute Horizontal" onClick={() => store.distributeSelection('horizontal')}><IconDistributeH /></IconBtn>
              <IconBtn title="Distribute Vertical" onClick={() => store.distributeSelection('vertical')}><IconDistributeV /></IconBtn>
              <IconBtn title="Boolean Union" onClick={() => store.applyBooleanOp('union')}><IconBoolUnion /></IconBtn>
              <IconBtn title="Boolean Subtract" onClick={() => store.applyBooleanOp('subtract')}><IconBoolSubtract /></IconBtn>
              <IconBtn title="Boolean Intersect" onClick={() => store.applyBooleanOp('intersect')}><IconBoolIntersect /></IconBtn>
              <IconBtn title="Boolean Exclude" onClick={() => store.applyBooleanOp('exclude')}><IconBoolExclude /></IconBtn>
            </div>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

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
                  className="h-6 px-2 rounded-[0.4167em] flex items-center gap-1 bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white text-[0.9167rem] font-medium shrink-0 transition-colors duration-100"
                >
                  <IconSparkles />
                  <span>Modify with AI</span>
                </button>
              </div>
              <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
            </>
          )}
          <div className="p-2.5 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="X"
                title="X Position"
                value={primary.x}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.x = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.x = v; }, true)}
              />
              <NumberField
                prefix="Y"
                title="Y Position"
                value={primary.y}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.y = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.y = v; }, true)}
              />
              <NumberField
                prefix="W"
                title="Width"
                min={1}
                value={primary.width}
                onChange={(v) => store.resizeNodesWithConstraints(selIds, Math.max(1, v), null, false)}
                onCommit={(v) => store.resizeNodesWithConstraints(selIds, Math.max(1, v), null, true)}
              />
              <NumberField
                prefix="H"
                title="Height"
                min={1}
                value={primary.height}
                onChange={(v) => store.resizeNodesWithConstraints(selIds, null, Math.max(1, v), false)}
                onCommit={(v) => store.resizeNodesWithConstraints(selIds, null, Math.max(1, v), true)}
              />
              <NumberField
                prefix={<IconRotate />}
                suffix="°"
                title="Rotation"
                min={-360}
                max={360}
                value={primary.rotation}
                onChange={(v) => store.updateNodes(selIds, (n) => { n.rotation = v; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.rotation = v; }, true)}
              />
              {(primary.type === 'rect' ||
                primary.type === 'frame' ||
                primary.type === 'component' ||
                primary.type === 'image') && (
                <NumberField
                  prefix={<IconCorner />}
                  title="Corner Radius"
                  min={0}
                  max={500}
                  value={primary.cornerRadius}
                  onChange={(v) => store.updateNodes(selIds, (n) => { n.cornerRadius = Math.max(0, v); }, false)}
                  onCommit={(v) => store.updateNodes(selIds, (n) => { n.cornerRadius = Math.max(0, v); }, true)}
                />
              )}
            </div>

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

            {(inAutoLayoutParent || isSelfAutoLayout) && (
              <div className="pt-1.5 grid grid-cols-2 gap-1.5">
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
            {primary.autoLayout && primary.autoLayout.mode !== 'none' && (
              <CustomSelect
                value={primary.autoLayout.primaryAlign}
                options={AL_ALIGN_OPTIONS}
                onChange={(val) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.autoLayout) {
                      n.autoLayout.primaryAlign = val as typeof n.autoLayout.primaryAlign;
                    }
                  })
                }
                title="Primary Alignment"
              />
            )}

            {primary.autoLayout && primary.autoLayout.mode !== 'none' && (
              <>
                <div className="grid grid-cols-3 gap-1">
                  <NumberField
                    prefix="G"
                    title="Gap"
                    min={0}
                    value={primary.autoLayout.gap}
                    onChange={(v) =>
                      store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.gap = v; }, false)
                    }
                    onCommit={(v) =>
                      store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.gap = v; }, true)
                    }
                  />
                  <NumberField
                    prefix="PX"
                    title="Horizontal Padding"
                    min={0}
                    value={primary.autoLayout.paddingLeft}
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
                    value={primary.autoLayout.paddingTop}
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
                <div className="grid grid-cols-2 gap-1.5">
                  <SlidingSegmentedControl<'start' | 'center' | 'end'>
                    size="sm"
                    value={primary.autoLayout.counterAlign}
                    options={[
                      { value: 'start', label: 'Start', title: 'Counter Align Start' },
                      { value: 'center', label: 'Mid', title: 'Counter Align Center' },
                      { value: 'end', label: 'End', title: 'Counter Align End' },
                    ]}
                    onChange={(val) =>
                      store.updateNodes(selIds, (n) => {
                        if (n.autoLayout) n.autoLayout.counterAlign = val;
                      })
                    }
                  />
                  {primary.autoLayout.wrap && (
                    <NumberField
                      prefix="RG"
                      title="Wrap Row/Col Gap"
                      min={0}
                      value={primary.autoLayout.counterGap ?? primary.autoLayout.gap}
                      onChange={(v) =>
                        store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.counterGap = v; }, false)
                      }
                      onCommit={(v) =>
                        store.updateNodes(selIds, (n) => { if (n.autoLayout) n.autoLayout.counterGap = v; }, true)
                      }
                    />
                  )}
                </div>
              </>
            )}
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
                onChange={(v) => store.updateNodes(selIds, (n) => { n.fontSize = v; n.textStyleId = null; }, false)}
                onCommit={(v) => store.updateNodes(selIds, (n) => { n.fontSize = v; n.textStyleId = null; }, true)}
              />
            </div>

            <NumberField
              prefix="LH"
              title="Line Height"
              min={0.8}
              max={3}
              step={0.05}
              value={primary.lineHeight || 1.35}
              onChange={(v) => store.updateNodes(selIds, (n) => { n.lineHeight = v; n.textStyleId = null; }, false)}
              onCommit={(v) => store.updateNodes(selIds, (n) => { n.lineHeight = v; n.textStyleId = null; }, true)}
            />

            {/* Horizontal + Vertical Text Alignment with Sliding Pill Animation */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <SlidingSegmentedControl
                size="sm"
                value={primary.textAlign || 'left'}
                options={[
                  { value: 'left', label: <IconTextAlignLeft />, title: 'Align Left' },
                  { value: 'center', label: <IconTextAlignCenter />, title: 'Align Center' },
                  { value: 'right', label: <IconTextAlignRight />, title: 'Align Right' },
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

      {/* Fill with Visual Color Picker Popover */}
      {primary && primary.type !== 'group' && primary.type !== 'line' && primary.type !== 'raster' && primary.type !== 'image' && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Fill</span>
              <div className="flex items-center gap-0.5">
                <IconBtn title="Eyedropper (I)" onClick={() => store.setTool('eyedropper')}>
                  <IconEyedropper />
                </IconBtn>
                <IconBtn
                  title={primary.fills.length > 0 ? 'Remove Fill' : 'Add Fill'}
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      if (n.fills.length > 0) n.fills = [];
                      else n.fills = [{ type: 'solid', color: '#C9CDD6', opacity: 1, visible: true }];
                    })
                  }
                >
                  {primary.fills.length > 0 ? <IconMinus /> : <IconPlus />}
                </IconBtn>
              </div>
            </div>

            {primary.fills[0] && (
              <>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Open Color Picker"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      openPop('fill', e.currentTarget);
                    }}
                    style={{
                      background:
                        primary.fills[0].type === 'linear' && primary.fills[0].gradientStops
                          ? `linear-gradient(${primary.fills[0].gradientAngle ?? 135}deg, ${primary.fills[0].gradientStops[0]?.color}, ${primary.fills[0].gradientStops[1]?.color})`
                          : primary.fills[0].color,
                    }}
                    className="w-7 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={primary.fills[0].color.toUpperCase()}
                    onChange={(e) => {
                      if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                        store.updateNodes(selIds, (n) => {
                          if (n.fills[0]) {
                            n.fills[0].color = e.target.value;
                            n.fills[0].colorStyleId = null;
                          }
                        });
                      }
                    }}
                    className="flex-1 min-w-0 h-7 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] font-mono-num text-[0.9167rem] outline-none"
                  />
                  <NumberField
                    min={0}
                    max={100}
                    suffix="%"
                    title="Fill Opacity"
                    value={Math.round(primary.fills[0].opacity * 100)}
                    onChange={(v) =>
                      store.updateNodes(selIds, (n) => { if (n.fills[0]) n.fills[0].opacity = v / 100; }, false)
                    }
                    onCommit={(v) =>
                      store.updateNodes(selIds, (n) => { if (n.fills[0]) n.fills[0].opacity = v / 100; }, true)
                    }
                    className="w-14 shrink-0"
                  />
                  <IconBtn
                    title="Toggle Fill Visibility"
                    onClick={() =>
                      store.updateNodes(selIds, (n) => {
                        if (n.fills[0]) n.fills[0].visible = !n.fills[0].visible;
                      })
                    }
                  >
                    {primary.fills[0].visible ? <IconEye /> : <IconEyeOff />}
                  </IconBtn>
                </div>

                {/* Color Style / Variable Link */}
                <div className="flex items-center gap-1">
                  <CustomSelect
                    value={primary.fills[0].colorStyleId || ''}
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
              </>
            )}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Multiple Strokes */}
      {primary && primary.type !== 'group' && primary.type !== 'text' && primary.type !== 'raster' && (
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

            {primary.strokes.map((st, idx) => (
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
                  className="w-[5.3333rem] shrink-0"
                />
                <IconBtn
                  title="Toggle Dashed"
                  active={st.dash.length > 0}
                  onClick={() =>
                    store.updateNodes(selIds, (n) => {
                      if (n.strokes[idx]) {
                        n.strokes[idx].dash = n.strokes[idx].dash.length > 0 ? [] : [6, 4];
                      }
                    })
                  }
                >
                  <span className="font-mono-num text-[0.8333rem]">--</span>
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
            ))}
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
              <span>Edit Image with AI</span>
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
              <span>Auto-Split Parts (Transparency)</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 1, 2);
                }}
                className="h-6 rounded-[0.3333em] bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                Split 1×2 (H)
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 2, 1);
                }}
                className="h-6 rounded-[0.3333em] bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                Split 2×1 (V)
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 2, 2);
                }}
                className="h-6 rounded-[0.3333em] bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                Grid 2×2
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 3, 3);
                }}
                className="h-6 rounded-[0.3333em] bg-[var(--surface-hover)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                Grid 3×3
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
              className="w-full h-7 rounded-[0.3333em] text-[0.9167rem] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
            >
              Reset Adjustments
            </button>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Inline Multiple Drop Shadows */}
      {primary && (() => {
        const shadows = getNodeShadows(primary);
        return (
          <>
            <div className="p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
                  Shadow{shadows.length > 1 ? ` (${shadows.length})` : ''}
                </span>
                <IconBtn
                  title="Add Drop Shadow"
                  onClick={() => {
                    const nextIdx = shadows.length;
                    store.updateNodes(selIds, (n) => {
                      mutateNodeShadows(n, (arr) => [
                        ...arr,
                        { visible: true, x: 0, y: 4, blur: 12, spread: 0, color: '#000000', opacity: 0.16 },
                      ]);
                    });
                    setExpandedShadowIdx(nextIdx);
                  }}
                >
                  <IconPlus />
                </IconBtn>
              </div>

              {shadows.map((sh, idx) => {
                const isExpanded = expandedShadowIdx === idx;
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
                        className={`flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] flex items-center justify-between gap-1 border text-[0.8333rem] ${
                          isExpanded
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                            : 'bg-[var(--bg-input)] border-transparent hover:border-[var(--border-hairline)] text-[var(--text-primary)]'
                        } ${!sh.visible ? 'opacity-50' : ''}`}
                      >
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <IconShadow className="shrink-0" />
                          <span className="font-mono-num truncate">
                            {sh.x},{sh.y} · {sh.blur}px
                          </span>
                        </span>
                        <span className="font-mono-num text-[var(--text-muted)] shrink-0">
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
                        title="Remove Shadow"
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
                    )}
                  </div>
                );
              })}
            </div>
            <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          </>
        );
      })()}

      {/* Component / Instance controls */}
      {primary && (primary.type === 'component' || primary.type === 'instance') && (
        <>
          <div className="p-2.5 flex items-center gap-1.5">
            {primary.type === 'component' ? (
              <button
                type="button"
                onClick={() => store.createInstanceOfComponent(primary.id)}
                className="flex-1 h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem]"
              >
                <IconInstance className="text-[#7B4CE2]" />
                <span>Create Instance</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => store.detachInstance(primary.id)}
                className="flex-1 h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem]"
              >
                <IconComponent className="text-[#7B4CE2]" />
                <span>Detach Instance</span>
              </button>
            )}
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

      {/* Quick Export for selection */}
      {primary && (
        <div className="p-2.5">
          <button
            type="button"
            onClick={onOpenExport}
            className="w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium"
          >
            <IconExport />
            <span>Export Selection</span>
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

          {popover.kind === 'fill' && primary?.fills[0] && (
            <ColorPickerPopover
              color={primary.fills[0].color}
              opacity={primary.fills[0].opacity}
              fill={primary.fills[0]}
              swatches={kitTokens}
              allowGradient
              onEyedropper={() => store.setTool('eyedropper')}
              onChangeColor={(hex) =>
                store.updateNodes(selIds, (n) => {
                  if (!n.fills[0]) return;
                  n.fills[0].color = hex;
                  n.fills[0].colorStyleId = null;
                  if (n.fills[0].gradientStops?.[0]) {
                    n.fills[0].gradientStops[0].color = hex;
                  }
                }, false)
              }
              onChangeOpacity={(op) =>
                store.updateNodes(selIds, (n) => {
                  if (n.fills[0]) n.fills[0].opacity = op;
                }, false)
              }
              onToggleFillType={() =>
                store.updateNodes(selIds, (n) => {
                  const f = n.fills[0];
                  if (!f) return;
                  if (f.type === 'solid') {
                    f.type = 'linear';
                    f.gradientAngle = 135;
                    f.gradientStops = [
                      { offset: 0, color: f.color },
                      { offset: 1, color: '#6750A4' },
                    ];
                  } else {
                    f.type = 'solid';
                  }
                })
              }
              onChangeGradientEnd={(hex) =>
                store.updateNodes(selIds, (n) => {
                  if (n.fills[0]?.gradientStops?.[1]) {
                    n.fills[0].gradientStops[1].color = hex;
                  }
                }, false)
              }
              onChangeGradientAngle={(deg) =>
                store.updateNodes(selIds, (n) => {
                  if (n.fills[0]) n.fills[0].gradientAngle = deg;
                }, false)
              }
              onClose={() => setPopover(null)}
            />
          )}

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
  onClick: () => void;
  children: React.ReactNode;
}> = ({ title, active, onClick, children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={`h-7 w-7 rounded-[0.3333em] flex items-center justify-center transition-colors duration-100 ${
      active
        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    }`}
  >
    {children}
  </button>
);
