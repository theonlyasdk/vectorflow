import React, { useEffect, useRef, useState } from 'react';
import { evalMathExpression } from '../engine/math';

interface NumberFieldProps {
  value: number;
  mixed?: boolean;
  onChange: (next: number) => void;
  onCommit?: (next: number) => void;
  prefix?: React.ReactNode;
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  title?: string;
  className?: string;
}

export const NumberField: React.FC<NumberFieldProps> = ({
  value,
  mixed = false,
  onChange,
  onCommit,
  prefix,
  suffix,
  min = -100000,
  max = 100000,
  step = 1,
  title,
  className = '',
}) => {
  const [text, setText] = useState(() => (mixed ? 'Mixed' : formatNum(value)));
  const [focused, setFocused] = useState(false);
  const [dirty, setDirty] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focused) {
      setText(mixed ? 'Mixed' : formatNum(value));
      setDirty(false);
    }
  }, [value, mixed, focused]);

  const clamp = (v: number) => Math.max(min, Math.min(max, v));

  const commitText = () => {
    if (mixed && !dirty && text.trim().toLowerCase() === 'mixed') {
      setText('Mixed');
      return;
    }
    const evaluated = clamp(evalMathExpression(text, value));
    const rounded = step < 1 ? Number(evaluated.toFixed(2)) : Math.round(evaluated);
    setText(formatNum(rounded));
    setDirty(false);
    onChange(rounded);
    onCommit?.(rounded);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitText();
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      setText(mixed ? 'Mixed' : formatNum(value));
      setDirty(false);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = (e.shiftKey ? 10 : 1) * step * (e.key === 'ArrowUp' ? 1 : -1);
      const next = clamp(value + delta);
      const rounded = step < 1 ? Number(next.toFixed(2)) : Math.round(next);
      setDirty(false);
      onChange(rounded);
      onCommit?.(rounded);
      setText(formatNum(rounded));
    }
  };

  const handleScrubDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startVal = value;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const mult = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      const next = clamp(startVal + dx * step * mult);
      const rounded = step < 1 ? Number(next.toFixed(2)) : Math.round(next);
      onChange(rounded);
    };

    const onUp = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const mult = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      const next = clamp(startVal + dx * step * mult);
      const rounded = step < 1 ? Number(next.toFixed(2)) : Math.round(next);
      onCommit?.(rounded);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      title={title}
      className={`group flex h-7 items-center bg-[var(--bg-input)] border border-transparent hover:border-[var(--border-hairline)] focus-within:border-[var(--accent)] rounded-[0.3333em] px-1.5 transition-colors duration-100 ${className}`}
    >
      {prefix && (
        <div
          onPointerDown={handleScrubDown}
          className="flex items-center justify-center min-w-[1rem] h-full mr-1 pr-0.5 text-[var(--text-muted)] group-hover:text-[var(--text-secondary)] cursor-ew-resize shrink-0 text-[0.875rem] font-medium select-none"
        >
          {prefix}
        </div>
      )}
      <input
        ref={inputRef}
        type="text"
        value={text}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          commitText();
        }}
        onChange={(e) => {
          setDirty(true);
          setText(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        className={`w-full min-w-0 bg-transparent outline-none font-mono-num text-[0.9167rem] ${
          mixed && !focused ? 'text-[var(--text-muted)] italic' : 'text-[var(--text-primary)]'
        }`}
      />
      {suffix && (
        <span className="ml-0.5 text-[0.8333rem] text-[var(--text-muted)] shrink-0">{suffix}</span>
      )}
    </div>
  );
};

function formatNum(v: number): string {
  if (!Number.isFinite(v)) return '0';
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2)));
}
