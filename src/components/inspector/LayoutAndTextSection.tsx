import React, { useState } from 'react';
import { DesignStore } from '../../engine/store';
import { resolveShapeTextColor } from '../../engine/renderer';
import { DEFAULT_AUTO_LAYOUT, isTextCapableShape, LayoutConstraints, LayoutGrid, SceneNode, TextAutoResize, TextCase, TextDecoration, TextStyle } from '../../engine/types';
import { AL_ALIGN_OPTIONS, FONT_FAMILIES, FONT_WEIGHTS } from '../../engine/editorConstants';
import { NumberField } from '../NumberField';
import { CustomSelect, SlidingSegmentedControl } from '../Controls';
import { ConstraintsEditor } from './ConstraintsEditor';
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

import { ActivePopover, IconBtn, isMixedValue } from './inspectorShared';

export interface LayoutAndTextProps {
  store: DesignStore;
  selIds: string[];
  selectedNodes: SceneNode[];
  primary: SceneNode | null;
  inNonAutoLayoutFrame: boolean;
  textStyles: TextStyle[];
  openPop: (kind: NonNullable<ActivePopover>['kind'], el: HTMLElement, index?: number, hex?: string) => void;
}

export const LayoutAndTextSection: React.FC<LayoutAndTextProps> = ({
  store,
  selIds,
  selectedNodes,
  primary,
  inNonAutoLayoutFrame,
  textStyles,
  openPop,
}) => {
  const [showPerSidePadding, setShowPerSidePadding] = useState(false);

  return (
    <>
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
            {(!primary.autoLayout || primary.autoLayout.mode === 'none') && primary.children.length > 0 && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[0.8333rem] text-[var(--text-muted)]">
                    Child Resize
                  </span>
                  <span className="text-[0.75rem] text-[var(--text-muted)]">
                    Apply to {primary.children.length} items
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    title="Keep item sizes fixed and space them evenly horizontally when resizing"
                    onClick={() => {
                      const childIds = primary.children;
                      store.updateNodes(childIds, (child) => {
                        const prev = child.constraints || { horizontal: 'left', vertical: 'top' };
                        child.constraints = { ...prev, horizontal: 'distribute' };
                      });
                    }}
                    className="h-6.5 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.7917rem] text-[var(--text-primary)] truncate"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Space H</span>
                  </button>
                  <button
                    type="button"
                    title="Keep item sizes fixed and space them evenly vertically when resizing"
                    onClick={() => {
                      const childIds = primary.children;
                      store.updateNodes(childIds, (child) => {
                        const prev = child.constraints || { horizontal: 'left', vertical: 'top' };
                        child.constraints = { ...prev, vertical: 'distribute' };
                      });
                    }}
                    className="h-6.5 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.7917rem] text-[var(--text-primary)] truncate"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Space V</span>
                  </button>
                  <button
                    type="button"
                    title="Scale child items proportionally with container"
                    onClick={() => {
                      const childIds = primary.children;
                      store.updateNodes(childIds, (child) => {
                        child.constraints = { horizontal: 'scale', vertical: 'scale' };
                      });
                    }}
                    className="h-6.5 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.7917rem] text-[var(--text-primary)] truncate"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Scale All</span>
                  </button>
                </div>
              </div>
            )}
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

      {/* Typography (Text & Shapes with Text — with Text Styles + Horizontal & Vertical Alignment + Shape Text Color) */}
      {primary && (primary.type === 'text' || (isTextCapableShape(primary.type) && primary.text !== undefined)) && (() => {
        const isShapeText = primary.type !== 'text';
        const resolvedShapeTextColor = isShapeText ? resolveShapeTextColor(primary) : '#141518';
        return (
        <>
          <div className="p-2.5 space-y-1.5">
            {isShapeText && (
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Shape Text</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Shape Text Color"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      openPop('textColor', e.currentTarget);
                    }}
                    style={{ backgroundColor: resolvedShapeTextColor }}
                    className="w-6 h-6 rounded-[0.25em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                  />
                  <span className="font-mono-num text-[0.8333rem] text-[var(--text-secondary)]">
                    {resolvedShapeTextColor.toUpperCase()}
                  </span>
                </div>
              </div>
            )}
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
                value={primary.fontSize || (isShapeText ? 14 : 16)}
                mixed={isMixedValue(selectedNodes, (n) => n.fontSize || (n.type === 'text' ? 16 : 14))}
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

            {/* Text Resizing Mode (Auto Width / Auto Height / Fixed — Text nodes only) */}
            {!isShapeText && (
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
            )}

            {/* Horizontal (incl. Justify) + Vertical Text Alignment */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <SlidingSegmentedControl
                size="sm"
                value={primary.textAlign || (isShapeText ? 'center' : 'left')}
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
                value={primary.textVerticalAlign || (isShapeText ? 'middle' : 'top')}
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
        );
      })()}

    </>
  );
};
