import React, { useState } from 'react';
import { Droplets, Layers2, Sparkles, SquareDashed } from 'lucide-react';
import { DesignStore } from '../../engine/store';
import { ColorStyle, DEFAULT_IMAGE_ADJUSTMENTS, FillStyle, Page, SceneNode } from '../../engine/types';
import { BLEND_MODES, STROKE_ALIGNS } from '../../engine/editorConstants';
import { splitImageByGrid, splitImageByTransparency } from '../../engine/imageSplitter';
import { NumberField } from '../NumberField';
import { Slider } from '../ui';
import { CustomSelect, InlineShadowEditor, SlidingSegmentedControl } from '../Controls';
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
} from '../Icons';

import { ActivePopover, collectSelectionColors, ColorStyleSelect, getNodeShadows, IconBtn, isMixedValue, mutateNodeShadows } from './inspectorShared';

export interface AppearanceSectionProps {
  store: DesignStore;
  page: Page;
  selIds: string[];
  selectedNodes: SceneNode[];
  primary: SceneNode | null;
  colorStyles: ColorStyle[];
  popover: ActivePopover;
  setPopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  openPop: (kind: NonNullable<ActivePopover>['kind'], el: HTMLElement, index?: number, hex?: string) => void;
  onOpenExport: () => void;
  onEditImageWithAi?: () => void;
}

export const AppearanceSection: React.FC<AppearanceSectionProps> = ({
  store,
  page,
  selIds,
  selectedNodes,
  primary,
  colorStyles,
  popover,
  setPopover,
  openPop,
  onOpenExport,
  onEditImageWithAi,
}) => {
  const [expandedShadowIdx, setExpandedShadowIdx] = useState<number | null>(null);
  const [expandedStrokeIdx, setExpandedStrokeIdx] = useState<number | null>(null);
  const [showEffectMenu, setShowEffectMenu] = useState(false);

  return (
    <>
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
                      <ColorStyleSelect
                        value={f.colorStyleId}
                        colorStyles={colorStyles}
                        emptyLabel="Custom Fill"
                        title="Link Fill to Local Color Style"
                        className="flex-1 min-w-0"
                        onChange={(id) => store.linkFillColorStyle(selIds, id, 0)}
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
                <ColorStyleSelect
                  value={st.colorStyleId}
                  colorStyles={colorStyles}
                  emptyLabel="Custom Stroke"
                  title="Link Stroke to Color Style"
                  onChange={(id) => store.linkStrokeColorStyle(selIds, id, idx)}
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

      {/* Non-destructive Image Adjustments & Split/Slice */}
      {primary && primary.type === 'image' && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Split &amp; Slice PNG</div>
            <button
              type="button"
              onClick={() => {
                void splitImageByTransparency(primary, store);
              }}
              className="w-full h-7 px-2.5 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] text-[0.875rem] font-medium transition-colors duration-100"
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
                className="h-7 px-2 rounded-[0.3333em] flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Split 1×2 (H)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 2, 1);
                }}
                className="h-7 px-2 rounded-[0.3333em] flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Split 2×1 (V)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 2, 2);
                }}
                className="h-7 px-2 rounded-[0.3333em] flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Grid 2×2</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void splitImageByGrid(primary, store, 3, 3);
                }}
                className="h-7 px-2 rounded-[0.3333em] flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] text-[0.8333rem] font-medium transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Grid 3×3</span>
              </button>
            </div>
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
          <div className="p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Adjustments</span>
              <button
                type="button"
                onClick={() =>
                  store.updateNodes(selIds, (n) => {
                    n.adjustments = { ...DEFAULT_IMAGE_ADJUSTMENTS };
                  })
                }
                className="h-6 px-2 rounded-[0.3333em] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-hairline)] text-[0.7917rem] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-100"
              >
                <span className="[text-box:trim-both_cap_alphabetic]">Reset</span>
              </button>
            </div>
            {(['brightness', 'contrast', 'saturation', 'hue', 'blur'] as const).map((key) => {
              const adj = primary.adjustments || DEFAULT_IMAGE_ADJUSTMENTS;
              const min = key === 'blur' ? 0 : key === 'hue' ? -180 : -100;
              const max = key === 'blur' ? 30 : key === 'hue' ? 180 : 100;
              return (
                <div key={key} className="flex items-center gap-2.5">
                  <span className="w-[4.75rem] shrink-0 text-[0.875rem] text-[var(--text-secondary)] capitalize truncate">
                    {key}
                  </span>
                  <div
                    className="flex-1 min-w-0"
                    onPointerDown={() => store.beginBatch()}
                  >
                    <Slider
                      compact
                      ariaLabel={key}
                      min={min}
                      max={max}
                      value={adj[key]}
                      onChange={(val) => {
                        store.updateNodes(
                          selIds,
                          (n) => {
                            n.adjustments = { ...(n.adjustments || DEFAULT_IMAGE_ADJUSTMENTS), [key]: val };
                          },
                          false
                        );
                      }}
                      onCommit={() => store.commitBatch()}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono-num text-[0.8333rem] text-[var(--text-muted)]">
                    {adj[key]}
                  </span>
                </div>
              );
            })}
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
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      setShowEffectMenu((v) => !v);
                    }}
                  >
                    <IconPlus />
                  </IconBtn>
                  {showEffectMenu && (
                    <div className="absolute right-0 top-[calc(100%+4px)] w-44 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.4167em] py-1 z-30 menu-open">
                      {(
                        [
                          { id: 'drop', label: 'Drop Shadow', icon: <Layers2 size={14} className="text-[var(--text-secondary)] shrink-0" /> },
                          { id: 'inner', label: 'Inner Shadow', icon: <SquareDashed size={14} className="text-[var(--text-secondary)] shrink-0" /> },
                          { id: 'layer-blur', label: 'Layer Blur', icon: <Droplets size={14} className="text-[var(--text-secondary)] shrink-0" /> },
                          { id: 'bg-blur', label: 'Background Blur', icon: <Sparkles size={14} className="text-[var(--text-secondary)] shrink-0" /> },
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
                          className="w-full h-7 px-2.5 flex items-center gap-2 text-[0.875rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          {opt.icon}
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
  );
};
