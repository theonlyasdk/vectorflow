import React from 'react';
import { IconSearch } from './Icons';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white border border-transparent',
  secondary:
    'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)]',
  ghost:
    'bg-transparent hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
  danger:
    'bg-transparent hover:bg-red-500/12 text-red-500 border border-[var(--border-hairline)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-[0.9167rem] rounded-[0.4167em]',
  md: 'h-8 px-3 text-[1rem] rounded-[0.5em]',
};

/** Uniform action button used across modals, toolbars, and panels. */
export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className = '',
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
    {...rest}
  >
    {icon && <span className="shrink-0 flex items-center">{icon}</span>}
    {children !== undefined && children !== null && (
      <span className="[text-box:trim-both_cap_alphabetic]">{children}</span>
    )}
  </button>
);

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: ButtonSize;
  active?: boolean;
}

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'w-7 h-7 rounded-[0.4167em]',
  md: 'w-8 h-8 rounded-[0.4167em]',
};

/** Uniform square icon button for titlebars, headers, and compact toolbars. */
export const IconButton: React.FC<IconButtonProps> = ({
  size = 'sm',
  active = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 disabled:pointer-events-none ${ICON_SIZE_CLASSES[size]} ${
      active
        ? 'bg-[var(--accent)] text-white'
        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

/** Uniform search input with crisp hairline border and leading search icon. */
export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
}) => (
  <div
    className={`flex items-center h-8 px-2.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)] transition-colors ${className}`}
  >
    <IconSearch className="text-[var(--text-muted)] mr-2 shrink-0" />
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full bg-transparent outline-none text-[0.9167rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
    />
  </div>
);

/** Crisp 1px hairline divider. */
export const PanelDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <hr className={`border-0 border-t border-[var(--border-hairline)] m-0 shrink-0 ${className}`} />
);

interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
}

/** Unified slider with consistent track, accent fill, thumb, and pointer drag behavior. */
export const Slider: React.FC<SliderProps> = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  ariaLabel,
  compact = false,
  className = '',
  onChange,
  onCommit,
}) => {
  const span = Math.max(1e-6, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));

  return (
    <div
      className={`relative ${compact ? 'h-5' : 'h-7'} flex items-center group ${
        disabled ? 'opacity-45 pointer-events-none' : ''
      } ${className}`}
    >
      <div className="relative w-full h-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-hidden">
        <div
          style={{ width: `calc(7px + (100% - 14px) * ${pct / 100})` }}
          className="h-full rounded-full bg-[var(--accent)]"
        />
      </div>

      <div
        aria-hidden="true"
        style={{ left: `calc(7px + (100% - 14px) * ${pct / 100})` }}
        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white ring-2 ring-[var(--accent)] pointer-events-none transition-[filter] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-active:brightness-80 group-active:duration-0"
      />

      <input
        type="range"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onPointerUp={() => onCommit?.(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
      />
    </div>
  );
};
