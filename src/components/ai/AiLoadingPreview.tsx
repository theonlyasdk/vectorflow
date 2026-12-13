import React from 'react';
import { IconCheck } from '../Icons';
import { AiTargetMode, ModifyElementsPayload } from './aiDesignerPresets';

interface AiLoadingPreviewProps {
  mode: AiTargetMode;
  prompt: string;
  phaseIdx: number;
  phaseLabel: string;
  progressPct: number;
  elapsedSec: number;
  modelLabel: string;
  isSearchGrounding: boolean;
  paletteAccentHex: string;
  paletteSecondaryHex: string;
  optimisticSteps: string[];
  targetElements?: ModifyElementsPayload | null;
}

export const AiLoadingPreview: React.FC<AiLoadingPreviewProps> = ({
  mode,
  prompt,
  phaseIdx,
  phaseLabel,
  progressPct,
  elapsedSec,
  modelLabel,
  isSearchGrounding,
  paletteAccentHex,
  paletteSecondaryHex,
  optimisticSteps,
  targetElements,
}) => (
  <div className="p-3 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2.5">
    <div className="flex items-center justify-between gap-2 text-[0.9167rem]">
      <span className="flex items-center gap-1.5 text-[var(--text-primary)] font-medium truncate">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse shrink-0" />
        <span className="truncate">
          {isSearchGrounding ? 'Searching Google & composing layout...' : phaseLabel}
        </span>
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="inline-flex items-center min-h-[24px] font-mono-num text-[0.8333rem] text-[var(--text-secondary)] px-1.5 rounded-[0.3333em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] max-w-[11.6667rem]">
          <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
            {modelLabel}
          </span>
        </span>
        <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)]">
          {elapsedSec}s
        </span>
      </div>
    </div>

    <div className="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
      <div
        style={{ width: `${progressPct}%` }}
        className="h-full rounded-full bg-[var(--accent)] ai-shimmer-btn transition-[width] duration-300 ease-out"
      />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-0.5">
      <div className="sm:col-span-7 p-2.5 rounded-[0.4167em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[0.8333rem] font-medium text-[var(--text-secondary)] truncate">
            {prompt.trim().slice(0, 48) || 'Drafting layout'}
            {prompt.trim().length > 48 ? '...' : ''}
          </span>
          <span className="font-mono-num text-[0.7917rem] text-[var(--accent)] shrink-0">
            {mode.toUpperCase()}
          </span>
        </div>

        {mode === 'kit' ? (
          <div className="grid grid-cols-3 gap-1.5">
            {['Button', 'KPI Card', 'Badge', 'Input', 'Nav Tile', 'Alert'].map((label, idx) => {
              const ready = phaseIdx > Math.floor(idx / 2);
              return (
                <div
                  key={label}
                  className={`p-1.5 rounded-[0.3333em] border transition-colors ${
                    ready
                      ? 'border-[var(--accent)]/40 bg-[var(--bg-surface)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-input)]'
                  } space-y-1`}
                >
                  <div
                    className={`h-4 rounded-[0.25em] ${ready ? '' : 'ai-skeleton'}`}
                    style={
                      ready
                        ? { backgroundColor: idx % 2 === 0 ? paletteAccentHex : paletteSecondaryHex, opacity: 0.25 }
                        : undefined
                    }
                  />
                  <div className="text-[0.7917rem] text-[var(--text-muted)] truncate">{label}</div>
                </div>
              );
            })}
          </div>
        ) : mode === 'project' ? (
          <div className="grid grid-cols-2 gap-1.5">
            {['Screen 1', 'Screen 2'].map((screen, idx) => {
              const active = phaseIdx >= idx + 1;
              return (
                <div
                  key={screen}
                  className={`p-2 rounded-[0.3333em] border space-y-1.5 transition-colors ${
                    active
                      ? 'border-[var(--accent)]/40 bg-[var(--bg-surface)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-input)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[0.7917rem] font-medium text-[var(--text-secondary)]">{screen}</span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: active ? paletteAccentHex : 'var(--border-strong)' }}
                    />
                  </div>
                  <div className={`h-7 rounded-[0.25em] ${active ? 'bg-[var(--accent-soft)]' : 'ai-skeleton'}`} />
                  <div className="grid grid-cols-2 gap-1">
                    <div className="h-3.5 rounded-[0.1667em] ai-skeleton" />
                    <div className="h-3.5 rounded-[0.1667em] ai-skeleton" />
                  </div>
                </div>
              );
            })}
          </div>
        ) : mode === 'modify' ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 p-1.5 rounded-[0.3333em] bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
              <div
                className="w-8 h-8 rounded-[0.3333em] shrink-0 ai-shimmer-surface border border-[var(--accent)]/40"
                style={{ backgroundColor: paletteAccentHex, opacity: 0.25 }}
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-[0.875rem] font-medium text-[var(--text-primary)] truncate">
                  {targetElements?.summaryLabel || 'Selected Layer'}
                </div>
                <div className="h-2 w-2/3 rounded-[0.1667em] ai-skeleton" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <div className="h-5 rounded-[0.25em] ai-skeleton" />
              <div className="h-5 rounded-[0.25em] ai-skeleton" />
              <div className="h-5 rounded-[0.25em] ai-skeleton" />
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div
              className={`h-9 rounded-[0.3333em] border flex items-center px-2 justify-between transition-colors ${
                phaseIdx >= 1 ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]' : 'border-[var(--border-hairline)] ai-skeleton'
              }`}
            >
              <span className="h-2.5 w-20 rounded-[0.1667em] bg-[var(--bg-panel)]/80" />
              <span
                className="h-4 w-12 rounded-[0.25em]"
                style={{ backgroundColor: paletteAccentHex, opacity: phaseIdx >= 1 ? 0.8 : 0.2 }}
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className={`h-8 rounded-[0.3333em] border transition-colors ${
                    phaseIdx >= 2
                      ? 'border-[var(--accent)]/30 bg-[var(--bg-surface)]'
                      : 'border-[var(--border-hairline)] ai-skeleton'
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="sm:col-span-5 p-2.5 rounded-[0.4167em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex flex-col justify-between gap-1.5">
        <div className="text-[0.8333rem] font-medium text-[var(--text-muted)] uppercase tracking-wide">
          Synthesis Queue
        </div>
        <div className="space-y-1.5">
          {optimisticSteps.map((stepLabel, idx) => {
            const done = idx < phaseIdx;
            const active = idx === phaseIdx;
            return (
              <div key={stepLabel} className="flex items-center gap-1.5 text-[0.875rem]">
                <span
                  className={`w-3.5 h-3.5 rounded-[0.25em] flex items-center justify-center shrink-0 ${
                    done
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : active
                        ? 'bg-[var(--accent)] text-white animate-pulse'
                        : 'bg-[var(--bg-input)] border border-[var(--border-hairline)]'
                  }`}
                >
                  {done && <IconCheck className="w-2.5 h-2.5" />}
                </span>
                <span
                  className={`truncate ${
                    done ? 'text-[var(--text-primary)]' : active ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {stepLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  </div>
);
