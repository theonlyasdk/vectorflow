import React, { useMemo, useState } from 'react';
import { Code2 } from 'lucide-react';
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
      <EmptyState
        icon={<Code2 size={32} strokeWidth={1.5} />}
        title="No layer selected"
        description="Select any layer to inspect box metrics, styles, and generated code."
        className="flex-1"
      />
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
          <span className="px-1.5 h-5 inline-flex items-center rounded-[0.25em] bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[0.75rem] font-medium uppercase text-[var(--text-secondary)] shrink-0">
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
              <span className="text-[var(--text-primary)] truncate">
                {primary.fontFamily || 'IBM Plex Sans'} ·{' '}
                <span className="font-mono-num">{primary.fontWeight || 400}</span>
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
                    <span
                      className={`${
                        linked && copiedKey !== k ? '' : 'font-mono-num'
                      } truncate py-0.5 [text-box:trim-both_cap_alphabetic]`}
                    >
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

