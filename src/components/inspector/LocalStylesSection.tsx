import React, { useMemo, useState } from 'react';
import { Palette, Type, Variable } from 'lucide-react';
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
import { FONT_FAMILIES, FONT_WEIGHTS } from '../../engine/editorConstants';


/* -------------------------------------------------------------------------- */
/* 1. LOCAL COLOR & TEXT STYLES MANAGER (when no layer is selected)           */
/* -------------------------------------------------------------------------- */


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
          <EmptyState
            compact
            icon={<Palette size={22} strokeWidth={1.5} />}
            title="No color styles yet"
            description="Create reusable light and dark fills"
            className="py-3 px-2"
          />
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
          <EmptyState
            compact
            icon={<Type size={22} strokeWidth={1.5} />}
            title="No text styles yet"
            description="Save typography presets for reuse"
            className="py-3 px-2"
          />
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
                        options={FONT_FAMILIES}
                        onChange={(val) => store.updateTextStyle(ts.id, { fontFamily: val })}
                        title="Font Family"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <CustomSelect
                          value={ts.fontWeight}
                          options={FONT_WEIGHTS}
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
          <EmptyState
            compact
            icon={<Variable size={22} strokeWidth={1.5} />}
            title="No variables yet"
            description="Add tokens for reusable numbers or colors"
            className="py-3 px-2"
          />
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
