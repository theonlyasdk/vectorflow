import React, { useState } from 'react';
import { DesignStore } from '../../engine/store';
import { FRAME_PRESETS, FrameThemeMode, LayoutSizing, Page, SceneNode } from '../../engine/types';
import { NumberField } from '../NumberField';
import { CustomCheckbox, CustomSelect, SlidingSegmentedControl } from '../Controls';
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

import { IconBtn, isMixedValue } from './inspectorShared';

export interface TransformSectionProps {
  store: DesignStore;
  page: Page;
  selIds: string[];
  selectedNodes: SceneNode[];
  primary: SceneNode | null;
  inAutoLayoutParent: boolean;
  isSelfAutoLayout: boolean;
  onModifyWithAi?: () => void;
}

export const TransformAndComponentSection: React.FC<TransformSectionProps> = ({
  store,
  page,
  selIds,
  selectedNodes,
  primary,
  inAutoLayoutParent,
  isSelfAutoLayout,
  onModifyWithAi,
}) => {
  const [showIndividualCorners, setShowIndividualCorners] = useState(false);
  const [showMinMax, setShowMinMax] = useState(false);
  const [newPropName, setNewPropName] = useState('');
  const [newPropType, setNewPropType] = useState<'text' | 'boolean'>('text');

  return (
    <>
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
                  ...[...FRAME_PRESETS]
                    .sort((a, b) => a.width * a.height - b.width * b.height || a.width - b.width || a.height - b.height)
                    .map((fp) => ({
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
                const corners = [
                  {
                    key: 'TL',
                    title: 'Top Left Radius',
                    icon: (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                        <path d="M1.5 8.5V4.5A3 3 0 0 1 4.5 1.5H8.5" />
                      </svg>
                    ),
                  },
                  {
                    key: 'TR',
                    title: 'Top Right Radius',
                    icon: (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                        <path d="M1.5 1.5H5.5A3 3 0 0 1 8.5 4.5V8.5" />
                      </svg>
                    ),
                  },
                  {
                    key: 'BR',
                    title: 'Bottom Right Radius',
                    icon: (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                        <path d="M8.5 1.5V5.5A3 3 0 0 1 5.5 8.5H1.5" />
                      </svg>
                    ),
                  },
                  {
                    key: 'BL',
                    title: 'Bottom Left Radius',
                    icon: (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                        <path d="M8.5 8.5H4.5A3 3 0 0 1 1.5 5.5V1.5" />
                      </svg>
                    ),
                  },
                ] as const;
                return (
                  <div className="grid grid-cols-4 gap-1 pt-0.5">
                    {corners.map((c, idx) => (
                      <NumberField
                        key={c.key}
                        prefix={c.icon}
                        title={c.title}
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
          </div>
          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
        </>
      )}

    </>
  );
};
