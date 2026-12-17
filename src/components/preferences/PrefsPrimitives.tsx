import React, { useState } from 'react';
import { Slider } from '../ui';
import { IconEye, IconEyeOff } from '../Icons';

export const SectionHeading: React.FC<{ title: string }> = ({ title }) => (
  <h3 className="text-[1.1667rem] font-semibold text-[var(--text-primary)] m-0 px-8 pb-2">
    {title}
  </h3>
);

export const SettingRow: React.FC<{
  label: string;
  description?: string;
  monoDescription?: boolean;
  onRowClick?: () => void;
  children: React.ReactNode;
}> = ({ label, description, monoDescription, onRowClick, children }) => (
  <div
    onClick={onRowClick}
    className={`px-8 py-3.5 flex items-center justify-between gap-6 ${
      onRowClick ? 'cursor-pointer hover:bg-[var(--bg-hover)]/45 transition-colors' : ''
    }`}
  >
    <div className="min-w-0">
      <div className="text-[1rem] font-medium text-[var(--text-primary)]">{label}</div>
      {description && (
        <div
          className={`text-[0.9167rem] text-[var(--text-secondary)] mt-0.5 ${
            monoDescription ? 'font-mono-num' : ''
          }`}
        >
          {description}
        </div>
      )}
    </div>
    <div
      className="shrink-0"
      onClick={onRowClick ? (e) => e.stopPropagation() : undefined}
    >
      {children}
    </div>
  </div>
);

export const ToggleSwitch: React.FC<{
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}> = ({ checked, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex items-center w-10 h-5.5 rounded-full transition-colors duration-150 cursor-pointer ${
      checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
    }`}
  >
    <span
      aria-hidden="true"
      className={`inline-block w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
        checked ? 'translate-x-[1.35rem]' : 'translate-x-[0.2rem]'
      }`}
    />
  </button>
);

export const SliderField: React.FC<{
  label?: string;
  kbdHint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  ticks?: number[];
  disabled?: boolean;
  className?: string;
  onChange: (val: number) => void;
}> = ({ label, kbdHint, value, min, max, step = 1, unit, disabled, className, onChange }) => (
  <div className={`${label ? 'space-y-2' : 'flex items-center gap-3'} ${disabled ? 'opacity-45 pointer-events-none' : ''} ${className ?? ''}`}>
    {label ? (
      <div className="flex items-center justify-between gap-2 text-[0.9167rem]">
        <span className="text-[var(--text-secondary)] font-medium truncate">
          {label}
          {kbdHint && (
            <span className="text-[var(--text-muted)] font-normal ml-1.5">· {kbdHint}</span>
          )}
        </span>
        <span className="text-[0.9167rem] font-mono-num font-medium text-[var(--text-primary)] shrink-0">
          {value} {unit}
        </span>
      </div>
    ) : null}

    <Slider
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      ariaLabel={kbdHint ? `${label} (${kbdHint})` : label}
      onChange={onChange}
      className={label ? '' : 'flex-1 min-w-0'}
    />

    {!label && (
      <span className="text-[0.9167rem] font-mono-num font-medium text-[var(--text-primary)] shrink-0 min-w-[3.5rem] text-right">
        {value} {unit}
      </span>
    )}
  </div>
);

export const NudgeVisualPreview: React.FC<{
  nudgeSmall: number;
  nudgeLarge: number;
}> = ({ nudgeSmall, nudgeLarge }) => {
  const [offset, setOffset] = useState(0);
  const [lastMode, setLastMode] = useState<'small' | 'large' | null>(null);

  const nudgeBy = (delta: number, mode: 'small' | 'large') => {
    setLastMode(mode);
    setOffset((prev) => Math.max(-40, Math.min(80, prev + delta)));
  };

  // Visual scale so 1px steps are clearly visible inside the preview
  const scale = 2;
  const statusLabel =
    offset === 0
      ? 'At starting position'
      : `Moved ${Math.abs(offset)} px ${offset > 0 ? 'right' : 'left'}`;

  return (
    <div className="rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[0.9167rem] font-medium text-[var(--text-primary)]">
          Try It Out
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => nudgeBy(-nudgeSmall, 'small')}
            className="h-6.5 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem] text-[var(--text-primary)] transition-colors"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Step Left ({nudgeSmall} px)</span>
          </button>
          <button
            type="button"
            onClick={() => nudgeBy(nudgeSmall, 'small')}
            className="h-6.5 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem] text-[var(--text-primary)] transition-colors"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Step Right ({nudgeSmall} px)</span>
          </button>
          <button
            type="button"
            onClick={() => nudgeBy(nudgeLarge, 'large')}
            className="h-6.5 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center bg-[var(--accent-soft)] border border-[var(--accent)]/30 hover:bg-[var(--accent)] hover:text-white text-[0.875rem] font-medium text-[var(--accent)] transition-colors"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Big Jump (+{nudgeLarge} px)</span>
          </button>
          {offset !== 0 && (
            <button
              type="button"
              onClick={() => {
                setOffset(0);
                setLastMode(null);
              }}
              className="h-6.5 px-2 rounded-[0.3333em] inline-flex items-center justify-center hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-muted)]"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive mini-canvas */}
      <div
        style={{
          backgroundImage:
            'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
        className="relative h-14 rounded-[0.4167em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-10"
      >
        {/* Starting position ghost */}
        <div
          title="Starting position"
          className="w-7 h-7 rounded-[0.3333em] border border-dashed border-[var(--border-strong)] pointer-events-none"
        />

        {/* Movable layer */}
        <div
          style={{ transform: `translateX(${offset * scale}px)` }}
          className={`absolute left-10 w-7 h-7 rounded-[0.3333em] border-2 shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            lastMode === 'large'
              ? 'bg-[var(--accent)] border-[var(--accent)]'
              : 'bg-[var(--accent-soft)] border-[var(--accent)]'
          }`}
        />

        <span className="ml-auto text-[0.875rem] text-[var(--text-secondary)] bg-[var(--bg-panel)]/95 px-2 py-0.5 rounded-[0.3333em] border border-[var(--border-hairline)]">
          {statusLabel}
        </span>
      </div>

      {/* Simple step comparison */}
      <div className="grid grid-cols-2 gap-3 pt-0.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[0.875rem]">
            <span className="text-[var(--text-secondary)]">Arrow Key</span>
            <span className="text-[var(--text-primary)] font-medium">{nudgeSmall} px</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-0.5">
            <div
              style={{ width: `${Math.min(100, Math.max(6, nudgeSmall * 4))}%` }}
              className="h-1 rounded-full bg-[var(--text-secondary)] transition-[width] duration-150"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[0.875rem]">
            <span className="text-[var(--text-secondary)]">Shift + Arrow</span>
            <span className="text-[var(--accent)] font-medium">{nudgeLarge} px</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] overflow-hidden flex items-center px-0.5">
            <div
              style={{ width: `${Math.min(100, Math.max(10, nudgeLarge * 4))}%` }}
              className="h-1 rounded-full bg-[var(--accent)] transition-[width] duration-150"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
