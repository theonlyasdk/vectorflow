import React, { useMemo, useState } from 'react';
import { MousePointerClick, Play, Zap } from 'lucide-react';
import { DesignStore } from '../../engine/store';
import { EmptyState } from '../ui';
import { CodeExportFormat, generateCodeForSelection } from '../../engine/codeGen';
import {
  ColorStyle,
  DEFAULT_CONSTRAINTS,
  DesignVariable,
  HorizontalConstraint,
  LayoutConstraints,
  PrototypeActionType,
  PrototypeInteraction,
  PrototypeTransition,
  PrototypeTrigger,
  SceneNode,
  TextStyle,
  VerticalConstraint,
} from '../../engine/types';
import { CustomCheckbox, CustomSelect, SlidingSegmentedControl } from '../Controls';
import { NumberField } from '../NumberField';
import {
  IconCheck,
  IconCode,
  IconCopy,
  IconMinus,
  IconPlay,
  IconPlus,
  IconTrash,
  IconVariable,
} from '../Icons';

const TRIGGER_OPTIONS: { value: PrototypeTrigger; label: string }[] = [
  { value: 'click', label: 'On Click' },
  { value: 'hover', label: 'On Hover' },
];

const ACTION_OPTIONS: { value: PrototypeActionType; label: string }[] = [
  { value: 'navigate', label: 'Go to Screen' },
  { value: 'overlay', label: 'Open Overlay' },
  { value: 'back', label: 'Go Back' },
  { value: 'close-overlay', label: 'Close Overlay' },
  { value: 'url', label: 'Open Link' },
];

const TRANSITION_OPTIONS: { value: PrototypeTransition; label: string }[] = [
  { value: 'instant', label: 'Instant' },
  { value: 'dissolve', label: 'Dissolve' },
  { value: 'smart-animate', label: 'Smart Animate' },
  { value: 'slide-left', label: 'Slide Left' },
  { value: 'slide-right', label: 'Slide Right' },
  { value: 'slide-up', label: 'Slide Up' },
];

const SCROLL_DIRECTION_OPTIONS: { value: NonNullable<SceneNode['scrollDirection']>; label: string }[] = [
  { value: 'none', label: 'No Scrolling' },
  { value: 'vertical', label: 'Vertical Scroll' },
  { value: 'horizontal', label: 'Horizontal Scroll' },
  { value: 'both', label: 'Both Axes' },
];

export const PrototypeInspector: React.FC<{
  store: DesignStore;
  primary: SceneNode | null;
  onPlayPrototype: () => void;
}> = ({ store, primary, onPlayPrototype }) => {
  const doc = store.state.doc;
  const page = store.getActivePage();
  const pages = doc.pages;
  const topFrames = page.rootIds
    .map((id) => page.nodes[id])
    .filter((n): n is SceneNode => Boolean(n && (n.type === 'frame' || n.type === 'component')));

  const pageFlows = useMemo(() => {
    const out: Array<{ node: SceneNode; interaction: PrototypeInteraction }> = [];
    for (const node of Object.values(page.nodes)) {
      if (node.interactions && node.interactions.length > 0) {
        for (const inter of node.interactions) {
          out.push({ node, interaction: inter });
        }
      }
    }
    return out;
  }, [page]);

  const interactions = primary?.interactions || [];

  return (
    <div className="divide-y divide-[var(--border-hairline)]">
      {/* Flow Playback & Starting Frame */}
      <div className="p-2.5 space-y-2">
        <button
          type="button"
          onClick={onPlayPrototype}
          disabled={topFrames.length === 0}
          className={`w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 text-[0.9167rem] font-medium transition-colors ${
            topFrames.length > 0
              ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
              : 'bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border-hairline)] cursor-not-allowed'
          }`}
        >
          <IconPlay />
          <span className="[text-box:trim-both_cap_alphabetic]">Present Flow</span>
        </button>

        {topFrames.length > 0 ? (
          <div className="space-y-1">
            <span className="text-[0.8333rem] font-medium text-[var(--text-secondary)]">
              Starting Frame
            </span>
            <CustomSelect
              value={page.prototypeStartFrameId || topFrames[0]?.id || ''}
              options={topFrames.map((f) => ({ value: f.id, label: f.name }))}
              onChange={(fid) => store.setPrototypeStartFrame(fid)}
              title="Starting Frame"
            />
          </div>
        ) : (
          <EmptyState
            compact
            icon={<Play size={24} strokeWidth={1.5} />}
            title="No frames on page"
            description="Add a Frame on this page to preview a prototype flow."
            className="py-4 px-2"
          />
        )}
      </div>

      {/* Interactions on Selected Layer */}
      <div className="p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
            Interactions
          </span>
          {primary && (
            <button
              type="button"
              title="Add Interaction"
              onClick={() => {
                const defaultTarget =
                  topFrames.find((f) => f.id !== primary.id && f.id !== primary.parentId)?.id ||
                  topFrames[0]?.id ||
                  null;
                store.addInteraction(primary.id, {
                  trigger: 'click',
                  action: defaultTarget ? 'navigate' : 'back',
                  targetFrameId: defaultTarget,
                  transition: 'dissolve',
                  durationMs: 240,
                });
              }}
              className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <IconPlus />
            </button>
          )}
        </div>

        {!primary ? (
          <EmptyState
            compact
            icon={<MousePointerClick size={24} strokeWidth={1.5} />}
            title="No layer selected"
            description="Select any layer to attach a click or hover trigger."
            className="py-4 px-2"
          />
        ) : interactions.length === 0 ? (
          <EmptyState
            compact
            icon={<Zap size={22} strokeWidth={1.5} />}
            title="No interactions yet"
            description={
              <>
                Click + above to attach a trigger to{' '}
                <span className="text-[var(--text-primary)]">{primary.name}</span>.
              </>
            }
            className="py-3 px-2"
          />
        ) : (
          <div className="space-y-2">
            {interactions.map((inter: PrototypeInteraction) => {
              const needsTarget = inter.action === 'navigate' || inter.action === 'overlay';
              const needsTransition = inter.action === 'navigate' || inter.action === 'back';
              return (
                <div
                  key={inter.id}
                  className="rounded-[0.4167em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-2 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <CustomSelect
                      value={inter.trigger}
                      options={TRIGGER_OPTIONS}
                      onChange={(val) =>
                        store.updateInteraction(primary.id, inter.id, { trigger: val })
                      }
                      className="w-[44%]"
                    />
                    <CustomSelect
                      value={inter.action}
                      options={ACTION_OPTIONS}
                      onChange={(val) =>
                        store.updateInteraction(primary.id, inter.id, { action: val })
                      }
                      className="flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      title="Remove Interaction"
                      onClick={() => store.removeInteraction(primary.id, inter.id)}
                      className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] hover:bg-[var(--bg-hover)] shrink-0"
                    >
                      <IconTrash />
                    </button>
                  </div>

                  {needsTarget && (
                    <CustomSelect
                      value={inter.targetFrameId || ''}
                      options={
                        topFrames.length > 0
                          ? topFrames.map((f) => ({ value: f.id, label: f.name }))
                          : [{ value: '', label: 'No frames on page' }]
                      }
                      onChange={(val) =>
                        store.updateInteraction(primary.id, inter.id, { targetFrameId: val })
                      }
                      title="Destination Frame"
                    />
                  )}

                  {inter.action === 'url' && (
                    <input
                      type="url"
                      value={inter.url || ''}
                      onChange={(e) =>
                        store.updateInteraction(primary.id, inter.id, { url: e.target.value })
                      }
                      placeholder="https://example.com"
                      className="w-full h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.9167rem] outline-none focus:border-[var(--accent)]"
                    />
                  )}

                  {needsTransition && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <CustomSelect
                        value={inter.transition}
                        options={TRANSITION_OPTIONS}
                        onChange={(val) =>
                          store.updateInteraction(primary.id, inter.id, { transition: val })
                        }
                        title="Transition"
                      />
                      <NumberField
                        suffix="ms"
                        min={0}
                        max={2000}
                        step={20}
                        value={inter.durationMs ?? 240}
                        onChange={(v) =>
                          store.updateInteraction(primary.id, inter.id, { durationMs: v })
                        }
                        onCommit={(v) =>
                          store.updateInteraction(primary.id, inter.id, { durationMs: v })
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Scroll Behavior & Sticky Pinning */}
      {primary && (
        <div className="p-2.5 space-y-2">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
            Scroll Behavior
          </span>
          {(primary.type === 'frame' || primary.type === 'component') && (
            <div className="space-y-1">
              <span className="text-[0.8333rem] text-[var(--text-muted)]">Overflow Scrolling</span>
              <CustomSelect<NonNullable<SceneNode['scrollDirection']>>
                value={primary.scrollDirection || 'none'}
                options={SCROLL_DIRECTION_OPTIONS}
                onChange={(val) =>
                  store.updateNodes([primary.id], (n) => {
                    n.scrollDirection = val;
                    if (val !== 'none') n.clipContent = true;
                  })
                }
                title="Overflow Scrolling"
              />
            </div>
          )}
          {primary.parentId && page.nodes[primary.parentId] && (
            <CustomCheckbox
              checked={Boolean(primary.fixedWhenScrolling)}
              onChange={(checked) =>
                store.updateNodes([primary.id], (n) => {
                  n.fixedWhenScrolling = checked;
                })
              }
              label="Fix position when scrolling"
            />
          )}
        </div>
      )}

      {/* Active Page Flows Overview */}
      {pageFlows.length > 0 && (
        <div className="p-2.5 space-y-1.5">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
            Connections ({pageFlows.length})
          </span>
          <div className="space-y-0.5">
            {pageFlows.map(({ node, interaction }) => {
              const targetName =
                interaction.targetFrameId && page.nodes[interaction.targetFrameId]?.name;
              const destLabel =
                interaction.action === 'navigate' || interaction.action === 'overlay'
                  ? targetName || 'Unlinked'
                  : interaction.action === 'back'
                    ? 'Back'
                    : interaction.action === 'close-overlay'
                      ? 'Close Overlay'
                      : interaction.url || 'Link';
              return (
                <button
                  key={`${node.id}-${interaction.id}`}
                  type="button"
                  onClick={() => store.setSelection([node.id])}
                  className={`w-full h-6.5 px-1.5 rounded-[0.3333em] flex items-center justify-between gap-1.5 text-[0.8333rem] transition-colors ${
                    primary?.id === node.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="truncate py-0.5 [text-box:trim-both_cap_alphabetic]">
                    {node.name}
                  </span>
                  <span className="text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">
                    → {destLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Pages in Document */}
      {pages.length > 1 && (
        <div className="p-2.5 space-y-1.5">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
            Pages ({pages.length})
          </span>
          <div className="space-y-0.5">
            {pages.map((p, idx) => {
              const isActive = p.id === page.id;
              const frameCount = p.rootIds.filter((id) => {
                const n = p.nodes[id];
                return n && (n.type === 'frame' || n.type === 'component');
              }).length;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => store.switchPage(p.id)}
                  className={`w-full h-7 px-2 rounded-[0.4167em] flex items-center justify-between gap-2 text-[0.875rem] transition-colors ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                    {idx + 1}. {p.name}
                  </span>
                  <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">
                    {frameCount} {frameCount === 1 ? 'frame' : 'frames'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

