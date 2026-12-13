import React, { useMemo, useState } from 'react';
import { DesignStore } from '../engine/store';
import { CodeExportFormat, generateCodeForSelection } from '../engine/codeGen';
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
} from '../engine/types';
import { CustomCheckbox, CustomSelect, SlidingSegmentedControl } from './Controls';
import { NumberField } from './NumberField';
import {
  IconCheck,
  IconCode,
  IconCopy,
  IconMinus,
  IconPlay,
  IconPlus,
  IconTrash,
  IconVariable,
} from './Icons';

/* -------------------------------------------------------------------------- */
/* 1. LOCAL COLOR & TEXT STYLES MANAGER (when no layer is selected)           */
/* -------------------------------------------------------------------------- */
const FONT_FAMILY_OPTIONS = [
  { value: 'IBM Plex Sans', label: 'IBM Plex Sans' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'system-ui', label: 'System UI' },
];

const FONT_WEIGHT_OPTIONS = [
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 600, label: 'SemiBold' },
  { value: 700, label: 'Bold' },
];

export const LocalStylesSection: React.FC<{ store: DesignStore }> = ({ store }) => {
  const doc = store.state.doc;
  const colorStyles = doc.colorStyles || [];
  const textStyles = doc.textStyles || [];
  const variables = doc.variables || [];
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingVarId, setEditingVarId] = useState<string | null>(null);

  return (
    <>
      {/* Local Color Styles (Light & Dark Variable Modes) */}
      <div className="p-2.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">
            Color Styles
          </span>
          <button
            type="button"
            title="Add Local Color Style"
            onClick={() => {
              const id = store.addColorStyle(`Style ${colorStyles.length + 1}`, '#0B63F6', '#60A5FA');
              setEditingColorId(id);
            }}
            className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <IconPlus />
          </button>
        </div>

        {colorStyles.length === 0 ? (
          <div className="text-[0.9167rem] text-[var(--text-muted)] py-1">No color styles yet.</div>
        ) : (
          <div className="space-y-0.5">
            {colorStyles.map((cs: ColorStyle) => {
              const isOpen = editingColorId === cs.id;
              return (
                <div
                  key={cs.id}
                  className={`rounded-[0.4167em] overflow-hidden ${
                    isOpen ? 'bg-[var(--bg-surface)] border border-[var(--border-hairline)]' : ''
                  }`}
                >
                  <div className="group h-7 px-1.5 rounded-[0.4167em] flex items-center justify-between gap-1.5 hover:bg-[var(--bg-hover)]">
                    <button
                      type="button"
                      onClick={() => setEditingColorId(isOpen ? null : cs.id)}
                      className="flex items-center gap-2 min-w-0 min-h-[1.222rem] flex-1 text-left"
                    >
                      <span
                        title={`Light: ${cs.lightHex} · Dark: ${cs.darkHex}`}
                        style={{ backgroundColor: cs.lightHex }}
                        className="w-3.5 h-3.5 rounded-full border border-[var(--border-hairline)] shrink-0"
                      />
                      <span className="min-w-0 truncate py-1 text-[0.9167rem] text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]">
                        {cs.name}
                      </span>
                    </button>
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0">
                      {cs.lightHex}
                    </span>
                    <button
                      type="button"
                      title="Delete Color Style"
                      onClick={() => {
                        if (isOpen) setEditingColorId(null);
                        store.deleteColorStyle(cs.id);
                      }}
                      className="w-5 h-5 rounded-[0.25em] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--text-muted)] hover:text-[#DC2626] hover:bg-[var(--bg-active)] shrink-0 transition-opacity"
                    >
                      <IconMinus />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="p-2 pt-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] space-y-1.5">
                      <input
                        type="text"
                        value={cs.name}
                        onChange={(e) => store.updateColorStyle(cs.id, { name: e.target.value })}
                        placeholder="Style name"
                        className="w-full h-6 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.9167rem] outline-none focus:border-[var(--accent)]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="flex items-center gap-1.5 h-6 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] cursor-pointer">
                          <input
                            type="color"
                            value={cs.lightHex}
                            onChange={(e) => store.updateColorStyle(cs.id, { lightHex: e.target.value })}
                            className="w-4 h-4 rounded-[0.1667em] border-0 p-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <span className="text-[0.8333rem] text-[var(--text-secondary)]">Light</span>
                        </label>
                        <label className="flex items-center gap-1.5 h-6 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] cursor-pointer">
                          <input
                            type="color"
                            value={cs.darkHex}
                            onChange={(e) => store.updateColorStyle(cs.id, { darkHex: e.target.value })}
                            className="w-4 h-4 rounded-[0.1667em] border-0 p-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <span className="text-[0.8333rem] text-[var(--text-secondary)]">Dark</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

      {/* Local Text Styles */}
      <div className="p-2.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Text Styles</span>
          <button
            type="button"
            title="Add Local Text Style"
            onClick={() => {
              const id = store.addTextStyle({
                name: `Text ${textStyles.length + 1}`,
                fontFamily: 'IBM Plex Sans',
                fontSize: 16,
                fontWeight: 500,
                lineHeight: 1.4,
              });
              setEditingTextId(id);
            }}
            className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <IconPlus />
          </button>
        </div>

        {textStyles.length === 0 ? (
          <div className="text-[0.9167rem] text-[var(--text-muted)] py-1">No text styles yet.</div>
        ) : (
          <div className="space-y-0.5">
            {textStyles.map((ts: TextStyle) => {
              const isOpen = editingTextId === ts.id;
              return (
                <div
                  key={ts.id}
                  className={`rounded-[0.4167em] overflow-hidden ${
                    isOpen ? 'bg-[var(--bg-surface)] border border-[var(--border-hairline)]' : ''
                  }`}
                >
                  <div className="group h-7 px-1.5 rounded-[0.4167em] flex items-center justify-between gap-1.5 hover:bg-[var(--bg-hover)]">
                    <button
                      type="button"
                      onClick={() => setEditingTextId(isOpen ? null : ts.id)}
                      className="flex items-center gap-2 min-w-0 min-h-[1.222rem] flex-1 text-left"
                    >
                      <span className="text-[0.8333rem] font-medium text-[var(--text-muted)] w-4 shrink-0 [text-box:trim-both_cap_alphabetic]">
                        Ag
                      </span>
                      <span className="min-w-0 truncate py-1 text-[0.9167rem] text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]">
                        {ts.name}
                      </span>
                    </button>
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0">
                      {ts.fontSize}/{ts.lineHeight}
                    </span>
                    <button
                      type="button"
                      title="Delete Text Style"
                      onClick={() => {
                        if (isOpen) setEditingTextId(null);
                        store.deleteTextStyle(ts.id);
                      }}
                      className="w-5 h-5 rounded-[0.25em] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--text-muted)] hover:text-[#DC2626] hover:bg-[var(--bg-active)] shrink-0 transition-opacity"
                    >
                      <IconMinus />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="p-2 pt-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] space-y-1.5">
                      <input
                        type="text"
                        value={ts.name}
                        onChange={(e) => store.updateTextStyle(ts.id, { name: e.target.value })}
                        placeholder="Style name"
                        className="w-full h-6 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.9167rem] outline-none focus:border-[var(--accent)]"
                      />
                      <CustomSelect
                        value={ts.fontFamily}
                        options={FONT_FAMILY_OPTIONS}
                        onChange={(val) => store.updateTextStyle(ts.id, { fontFamily: val })}
                        title="Font Family"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <CustomSelect
                          value={ts.fontWeight}
                          options={FONT_WEIGHT_OPTIONS}
                          onChange={(val) => store.updateTextStyle(ts.id, { fontWeight: val })}
                          title="Font Weight"
                        />
                        <NumberField
                          prefix="S"
                          min={8}
                          max={200}
                          value={ts.fontSize}
                          onChange={(v) => store.updateTextStyle(ts.id, { fontSize: v }, false)}
                          onCommit={(v) => store.updateTextStyle(ts.id, { fontSize: v }, true)}
                        />
                      </div>
                      <NumberField
                        prefix="LH"
                        min={0.8}
                        max={3}
                        step={0.05}
                        value={ts.lineHeight}
                        onChange={(v) => store.updateTextStyle(ts.id, { lineHeight: v }, false)}
                        onCommit={(v) => store.updateTextStyle(ts.id, { lineHeight: v }, true)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

      {/* Local Design Variables (Number / String / Boolean / Color) */}
      <div className="p-2.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Variables</span>
          <button
            type="button"
            title="Add Design Variable"
            onClick={() => {
              const id = store.addVariable({
                name: `token-${variables.length + 1}`,
                type: 'number',
                value: 16,
              });
              setEditingVarId(id);
            }}
            className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <IconPlus />
          </button>
        </div>

        {variables.length === 0 ? (
          <div className="text-[0.9167rem] text-[var(--text-muted)] py-1">No variables yet.</div>
        ) : (
          <div className="space-y-0.5">
            {variables.map((v: DesignVariable) => {
              const isOpen = editingVarId === v.id;
              return (
                <div
                  key={v.id}
                  className={`rounded-[0.4167em] overflow-hidden ${
                    isOpen ? 'bg-[var(--bg-surface)] border border-[var(--border-hairline)]' : ''
                  }`}
                >
                  <div className="group h-7 px-1.5 rounded-[0.4167em] flex items-center justify-between gap-1.5 hover:bg-[var(--bg-hover)]">
                    <button
                      type="button"
                      onClick={() => setEditingVarId(isOpen ? null : v.id)}
                      className="flex items-center gap-2 min-w-0 min-h-[1.222rem] flex-1 text-left"
                    >
                      <IconVariable className="text-[var(--text-muted)] shrink-0" />
                      <span className="min-w-0 truncate py-1 text-[0.9167rem] text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]">
                        {v.name}
                      </span>
                    </button>
                    <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] shrink-0 max-w-[5.5rem] truncate">
                      {String(v.value)}
                    </span>
                    <button
                      type="button"
                      title="Delete Variable"
                      onClick={() => {
                        if (isOpen) setEditingVarId(null);
                        store.deleteVariable(v.id);
                      }}
                      className="w-5 h-5 rounded-[0.25em] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--text-muted)] hover:text-[#DC2626] hover:bg-[var(--bg-active)] shrink-0 transition-opacity"
                    >
                      <IconMinus />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="p-2 pt-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] space-y-1.5">
                      <input
                        type="text"
                        value={v.name}
                        onChange={(e) => store.updateVariable(v.id, { name: e.target.value })}
                        placeholder="Variable name"
                        className="w-full h-6 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.9167rem] outline-none focus:border-[var(--accent)]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <CustomSelect
                          value={v.type}
                          options={[
                            { value: 'number', label: 'Number' },
                            { value: 'string', label: 'String' },
                            { value: 'boolean', label: 'Boolean' },
                            { value: 'color', label: 'Color' },
                          ]}
                          onChange={(t) =>
                            store.updateVariable(v.id, {
                              type: t,
                              value:
                                t === 'number'
                                  ? 16
                                  : t === 'boolean'
                                    ? true
                                    : t === 'color'
                                      ? '#0B63F6'
                                      : 'value',
                            })
                          }
                        />
                        {v.type === 'number' ? (
                          <NumberField
                            value={Number(v.value) || 0}
                            onChange={(num) => store.updateVariable(v.id, { value: num }, false)}
                            onCommit={(num) => store.updateVariable(v.id, { value: num }, true)}
                          />
                        ) : v.type === 'boolean' ? (
                          <CustomSelect
                            value={String(Boolean(v.value))}
                            options={[
                              { value: 'true', label: 'true' },
                              { value: 'false', label: 'false' },
                            ]}
                            onChange={(val) => store.updateVariable(v.id, { value: val === 'true' })}
                          />
                        ) : v.type === 'color' ? (
                          <label className="flex items-center gap-1.5 h-7 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] cursor-pointer">
                            <input
                              type="color"
                              value={typeof v.value === 'string' && v.value.startsWith('#') ? v.value : '#0B63F6'}
                              onChange={(e) => store.updateVariable(v.id, { value: e.target.value.toUpperCase() })}
                              className="w-4 h-4 rounded-[0.1667em] border-0 p-0 bg-transparent cursor-pointer shrink-0"
                            />
                            <span className="font-mono-num text-[0.8333rem] truncate">{String(v.value)}</span>
                          </label>
                        ) : (
                          <input
                            type="text"
                            value={String(v.value)}
                            onChange={(e) => store.updateVariable(v.id, { value: e.target.value })}
                            className="w-full h-7 px-1.5 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.9167rem] outline-none focus:border-[var(--accent)]"
                          />
                        )}
                      </div>
                    </div>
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
};

/* -------------------------------------------------------------------------- */
/* 2. FRAME CONSTRAINTS EDITOR (Interactive Cross Diagram + Dropdowns)        */
/* -------------------------------------------------------------------------- */
const H_CONSTRAINTS: { value: HorizontalConstraint; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'left-right', label: 'Left & Right' },
  { value: 'center', label: 'Center' },
  { value: 'scale', label: 'Scale' },
];

const V_CONSTRAINTS: { value: VerticalConstraint; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'top-bottom', label: 'Top & Bottom' },
  { value: 'center', label: 'Center' },
  { value: 'scale', label: 'Scale' },
];

export const ConstraintsEditor: React.FC<{
  constraints?: LayoutConstraints;
  onChange: (next: LayoutConstraints) => void;
}> = ({ constraints, onChange }) => {
  const cur: LayoutConstraints = constraints || DEFAULT_CONSTRAINTS;

  const toggleHPin = (edge: 'left' | 'right') => {
    let next: HorizontalConstraint = cur.horizontal;
    if (edge === 'left') {
      if (cur.horizontal === 'left') next = 'center';
      else if (cur.horizontal === 'right') next = 'left-right';
      else if (cur.horizontal === 'left-right') next = 'right';
      else next = 'left';
    } else {
      if (cur.horizontal === 'right') next = 'center';
      else if (cur.horizontal === 'left') next = 'left-right';
      else if (cur.horizontal === 'left-right') next = 'left';
      else next = 'right';
    }
    onChange({ ...cur, horizontal: next });
  };

  const toggleVPin = (edge: 'top' | 'bottom') => {
    let next: VerticalConstraint = cur.vertical;
    if (edge === 'top') {
      if (cur.vertical === 'top') next = 'center';
      else if (cur.vertical === 'bottom') next = 'top-bottom';
      else if (cur.vertical === 'top-bottom') next = 'bottom';
      else next = 'top';
    } else {
      if (cur.vertical === 'bottom') next = 'center';
      else if (cur.vertical === 'top') next = 'top-bottom';
      else if (cur.vertical === 'top-bottom') next = 'top';
      else next = 'bottom';
    }
    onChange({ ...cur, vertical: next });
  };

  const pinLeft = cur.horizontal === 'left' || cur.horizontal === 'left-right';
  const pinRight = cur.horizontal === 'right' || cur.horizontal === 'left-right';
  const pinTop = cur.vertical === 'top' || cur.vertical === 'top-bottom';
  const pinBottom = cur.vertical === 'bottom' || cur.vertical === 'top-bottom';

  return (
    <div className="p-2.5 space-y-2">
      <div className="text-[0.9167rem] font-medium text-[var(--text-secondary)]">Constraints</div>
      <div className="flex items-center gap-2.5">
        {/* Visual Figma-style pin cross */}
        <div className="relative w-14 h-14 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] shrink-0">
          {/* Inner box */}
          <div className="absolute left-4 top-4 right-4 bottom-4 border border-dashed border-[var(--border-strong)] rounded-[0.1667em]" />

          {/* Top pin */}
          <button
            type="button"
            title="Pin Top"
            onClick={() => toggleVPin('top')}
            className="absolute top-0 left-1/2 -translate-x-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`w-[2px] h-2.5 rounded-full ${
                pinTop ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          {/* Bottom pin */}
          <button
            type="button"
            title="Pin Bottom"
            onClick={() => toggleVPin('bottom')}
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`w-[2px] h-2.5 rounded-full ${
                pinBottom ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          {/* Left pin */}
          <button
            type="button"
            title="Pin Left"
            onClick={() => toggleHPin('left')}
            className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`h-[2px] w-2.5 rounded-full ${
                pinLeft ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          {/* Right pin */}
          <button
            type="button"
            title="Pin Right"
            onClick={() => toggleHPin('right')}
            className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`h-[2px] w-2.5 rounded-full ${
                pinRight ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <CustomSelect
            value={cur.horizontal}
            options={H_CONSTRAINTS}
            onChange={(val) => onChange({ ...cur, horizontal: val })}
            title="Horizontal Constraint"
          />
          <CustomSelect
            value={cur.vertical}
            options={V_CONSTRAINTS}
            onChange={(val) => onChange({ ...cur, vertical: val })}
            title="Vertical Constraint"
          />
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. PROTOTYPE INSPECTOR PANEL                                               */
/* -------------------------------------------------------------------------- */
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
  { value: 'slide-left', label: 'Slide Left' },
  { value: 'slide-right', label: 'Slide Right' },
  { value: 'slide-up', label: 'Slide Up' },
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
          <div className="text-[0.8333rem] text-[var(--text-muted)]">
            Add a Frame on this page to preview a prototype flow.
          </div>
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
          <div className="text-[0.8333rem] text-[var(--text-muted)]">
            Select any layer to attach a click or hover trigger.
          </div>
        ) : interactions.length === 0 ? (
          <div className="text-[0.8333rem] text-[var(--text-muted)]">
            No interactions on <span className="text-[var(--text-primary)]">{primary.name}</span>.
          </div>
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

/* -------------------------------------------------------------------------- */
/* 4. DEV MODE / INSPECT CODE PANEL (CSS, Tailwind CSS, React JSX)            */
/* -------------------------------------------------------------------------- */
export const DevInspectPanel: React.FC<{
  store: DesignStore;
  version: number;
  primary: SceneNode | null;
}> = ({ store, version, primary }) => {
  const [format, setFormat] = useState<CodeExportFormat>('tailwind');
  const [includeChildren, setIncludeChildren] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const doc = store.state.doc;
  const page = store.getActivePage();
  const selIds = store.state.selectedIds;

  const code = useMemo(() => {
    void version;
    if (!primary || selIds.length === 0) return '';
    return generateCodeForSelection(doc, page, selIds, { format, includeChildren });
  }, [doc, page, selIds, primary, format, includeChildren, version]);

  if (!primary) {
    return (
      <div className="p-3 text-[0.875rem] text-[var(--text-muted)]">
        Select any layer to inspect box metrics, styles, and generated code.
      </div>
    );
  }

  const copyToken = (key: string, val: string) => {
    void navigator.clipboard?.writeText(val).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1200);
    });
  };

  const handleCopy = () => {
    if (!code) return;
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  const hasContainerChildren = primary.children.length > 0;
  const visibleFills = primary.fills.filter((f) => f.visible);
  const visibleStrokes = primary.strokes.filter((s) => s.visible);
  const linkedTextStyle =
    primary.type === 'text' && primary.textStyleId
      ? (doc.textStyles || []).find((t) => t.id === primary.textStyleId)
      : null;

  const radiusSummary =
    primary.cornerRadii && primary.cornerRadii.some((r) => r > 0)
      ? primary.cornerRadii.map((r) => Math.round(r)).join(' ')
      : primary.cornerRadius > 0
        ? `${Math.round(primary.cornerRadius)}px`
        : null;

  return (
    <div className="flex-1 flex flex-col min-h-0 divide-y divide-[var(--border-hairline)]">
      {/* Header & Layout Box */}
      <div className="p-2.5 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[0.9167rem] font-medium text-[var(--text-primary)] truncate">
            {primary.name}
          </span>
          <span className="px-1.5 h-5 inline-flex items-center rounded-[0.25em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.75rem] font-mono-num uppercase text-[var(--text-secondary)] shrink-0">
            <span className="[text-box:trim-both_cap_alphabetic]">{primary.type}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[0.8333rem]">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Width</span>
            <span className="font-mono-num text-[var(--text-primary)]">{Math.round(primary.width)}px</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Height</span>
            <span className="font-mono-num text-[var(--text-primary)]">{Math.round(primary.height)}px</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">X / Y</span>
            <span className="font-mono-num text-[var(--text-primary)]">
              {Math.round(primary.x)}, {Math.round(primary.y)}
            </span>
          </div>
          {radiusSummary ? (
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Radius</span>
              <span className="font-mono-num text-[var(--text-primary)]">{radiusSummary}</span>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Opacity</span>
              <span className="font-mono-num text-[var(--text-primary)]">
                {Math.round(primary.opacity * 100)}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Typography Details */}
      {primary.type === 'text' && (
        <div className="p-2.5 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[0.8333rem] font-medium text-[var(--text-secondary)]">Typography</span>
            {linkedTextStyle && (
              <span className="text-[0.75rem] text-[var(--accent)] font-medium truncate max-w-[10rem]">
                {linkedTextStyle.name}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[0.8333rem]">
            <div className="flex items-center justify-between col-span-2">
              <span className="text-[var(--text-muted)]">Font</span>
              <span className="font-mono-num text-[var(--text-primary)] truncate">
                {primary.fontFamily || 'IBM Plex Sans'} · {primary.fontWeight || 400}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Size</span>
              <span className="font-mono-num text-[var(--text-primary)]">{primary.fontSize || 16}px</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Line</span>
              <span className="font-mono-num text-[var(--text-primary)]">{primary.lineHeight || 1.35}</span>
            </div>
          </div>
        </div>
      )}

      {/* Colors (Fills & Strokes) */}
      {(visibleFills.length > 0 || visibleStrokes.length > 0) && (
        <div className="p-2.5 space-y-1.5 shrink-0">
          <span className="text-[0.8333rem] font-medium text-[var(--text-secondary)]">Colors</span>
          <div className="space-y-1">
            {visibleFills.map((fill, idx) => {
              const linked = fill.colorStyleId
                ? (doc.colorStyles || []).find((c) => c.id === fill.colorStyleId)
                : null;
              const hex = fill.color.toUpperCase();
              const k = `fill-${idx}`;
              return (
                <div key={k} className="flex items-center justify-between gap-2 text-[0.8333rem]">
                  <span className="text-[var(--text-muted)] shrink-0">
                    {fill.type === 'solid' ? 'Fill' : fill.type}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToken(k, hex)}
                    className="inline-flex items-center gap-1.5 min-w-0 min-h-[1.25rem] hover:text-[var(--accent)]"
                  >
                    <span
                      style={{ backgroundColor: fill.color }}
                      className="w-2.5 h-2.5 rounded-[0.1667em] border border-[var(--border-hairline)] shrink-0"
                    />
                    <span className="font-mono-num truncate py-0.5 [text-box:trim-both_cap_alphabetic]">
                      {copiedKey === k ? 'Copied' : linked ? linked.name : hex}
                    </span>
                  </button>
                </div>
              );
            })}
            {visibleStrokes.map((st, idx) => {
              const hex = st.color.toUpperCase();
              const k = `stroke-${idx}`;
              return (
                <div key={k} className="flex items-center justify-between gap-2 text-[0.8333rem]">
                  <span className="text-[var(--text-muted)] shrink-0">Stroke {st.width}px</span>
                  <button
                    type="button"
                    onClick={() => copyToken(k, hex)}
                    className="inline-flex items-center gap-1.5 min-w-0 min-h-[1.25rem] hover:text-[var(--accent)]"
                  >
                    <span
                      style={{ backgroundColor: st.color }}
                      className="w-2.5 h-2.5 rounded-[0.1667em] border border-[var(--border-hairline)] shrink-0"
                    />
                    <span className="font-mono-num truncate py-0.5 [text-box:trim-both_cap_alphabetic]">
                      {copiedKey === k ? 'Copied' : hex}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Code Generator */}
      <div className="p-2.5 space-y-2 flex-1 flex flex-col min-h-0">
        <div className="shrink-0 space-y-2">
          <SlidingSegmentedControl
            size="sm"
            variant="accent"
            value={format}
            options={[
              { value: 'tailwind', label: 'Tailwind' },
              { value: 'css', label: 'CSS' },
              { value: 'react', label: 'React JSX' },
            ]}
            onChange={setFormat}
          />
          {hasContainerChildren && (
            <CustomCheckbox
              checked={includeChildren}
              onChange={setIncludeChildren}
              label={`Include children (${primary.children.length})`}
            />
          )}
        </div>

        <div className="relative flex-1 min-h-[12rem] flex flex-col rounded-[0.4167em] border border-[var(--border-hairline)] bg-[var(--bg-input)] overflow-hidden">
          <div className="h-7 px-2.5 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shrink-0">
            <span className="font-mono-num text-[0.8333rem] text-[var(--text-secondary)]">
              {format === 'tailwind' ? 'HTML + Tailwind' : format === 'css' ? 'styles.css' : 'Component.tsx'}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className={`h-5.5 ${copied ? 'pl-[5px]' : 'pl-1.5'} pr-2 rounded-[0.3333em] flex items-center gap-1 text-[0.8333rem] font-medium transition-colors ${
                copied
                  ? 'bg-[#16A34A] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {copied ? <IconCheck /> : <IconCopy />}
              <span className="[text-box:trim-both_cap_alphabetic]">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="flex-1 m-0 p-2.5 overflow-auto panel-scroll font-mono-num text-[0.8333rem] leading-[1.45] text-[var(--text-primary)] select-text whitespace-pre-wrap break-words">
            <code>{code}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
