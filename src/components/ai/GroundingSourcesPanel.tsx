import React, { useMemo, useState } from 'react';
import { GroundingData, GroundingSource } from './aiTypes';
import { IconChevronDown, IconExternalLink, IconGlobeSearch } from '../Icons';

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function getHostnameLabel(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return raw;
  }
}
/* -------------------------------------------------------------------------- */
/* Shared Grounding Sources Strip                                             */
/* -------------------------------------------------------------------------- */
export const GroundingSourcesPanel: React.FC<{
  sources: GroundingSource[];
  queries?: string[];
  compact?: boolean;
}> = ({ sources, queries = [], compact = false }) => {
  const safeSources = useMemo(
    () => sources.filter((s) => isSafeHttpUrl(s.uri)),
    [sources]
  );

  if (safeSources.length === 0 && queries.length === 0) return null;

  return (
    <div
      className={`rounded-[0.5em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] ${
        compact ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[0.875rem] font-medium text-[var(--text-secondary)]">
          <IconGlobeSearch className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Google Search Sources ({safeSources.length})</span>
        </span>
        {queries.length > 0 && (
          <span className="text-[0.8333rem] text-[var(--text-muted)] truncate max-w-[20rem]">
            Query: {queries[0]}
          </span>
        )}
      </div>

      {safeSources.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {safeSources.slice(0, 8).map((src, idx) => (
            <a
              key={`${src.uri}-${idx}`}
              href={src.uri}
              target="_blank"
              rel="noopener noreferrer"
              title={`${src.title} — ${src.uri}`}
              className="inline-flex items-center gap-1 max-w-[18.3333rem] h-6 pl-2 pr-1.5 rounded-[0.3333em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
            >
              <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
                {src.title || getHostnameLabel(src.uri)}
              </span>
              <IconExternalLink className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. AI IMAGE STUDIO MODAL (Create & Edit Images via gemini-nano-banana-2.1) */
/* -------------------------------------------------------------------------- */
