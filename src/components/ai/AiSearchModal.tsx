import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AiProviderConfig } from '../../engine/preferences';
import { ServerHealthStatus } from '../../engine/serverHealth';
import { LerpHeightBox, SlidingSegmentedControl } from '../Controls';
import {
  IconAlert,
  IconCheck,
  IconClose,
  IconCopy,
  IconGlobeSearch,
  IconSparkles,
} from '../Icons';
import { GroundingData, GroundingSource } from './aiTypes';
import { GroundingSourcesPanel } from './GroundingSourcesPanel';

const SEARCH_STARTER_QUERIES: { label: string; query: string }[] = [
  {
    label: 'M3 color tokens',
    query: 'Latest Material Design 3 color roles, elevation tokens, and shape scale guidelines',
  },
  {
    label: 'Top tech market cap',
    query: 'Current top 5 global tech companies by market cap for a finance dashboard mockup',
  },
  {
    label: 'WCAG 2.2 contrast',
    query: 'WCAG 2.2 AA & AAA contrast ratio requirements for UI text and interactive components',
  },
  {
    label: '2026 phone viewports',
    query: '2026 flagship smartphone screen resolutions and viewport breakpoints for mobile design',
  },
];

function renderGroundedLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[1rem] leading-[1.55] text-[var(--text-primary)] select-text">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (/^#{1,3}\s+/.test(line)) {
          const cleanHeading = line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
          return (
            <div key={idx} className="text-[1rem] font-semibold text-[var(--text-primary)] pt-1">
              {cleanHeading}
            </div>
          );
        }

        if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
          const bulletText = line.replace(/^([-*•]|\d+\.)\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1 h-1 rounded-full bg-[var(--accent)] mt-2 shrink-0" />
              <span className="min-w-0 break-words">{formatInlineBold(bulletText)}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="m-0 break-words">
            {formatInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

function formatInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const AiSearchModal: React.FC<{
  aiConfig?: AiProviderConfig;
  serverHealth?: ServerHealthStatus;

  onInsertResearchCard: (title: string, summary: string, sources: GroundingSource[]) => void;
  onDesignFromSearch: (designPrompt: string) => void;
  onClose: () => void;
}> = ({ aiConfig, serverHealth, onInsertResearchCard, onDesignFromSearch, onClose }) => {
  const serverOffline = Boolean(serverHealth?.checked && !serverHealth.online);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<{ message: string; retryable?: boolean } | null>(null);
  const [result, setResult] = useState<{
    queryUsed: string;
    answer: string;
    sources: GroundingSource[];
    queries: string[];
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 150);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (loading) {
          abortRef.current?.abort();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loading, onClose]);

  const handleSearch = async (overrideQuery?: string) => {
    const clean = (overrideQuery ?? query).trim();
    if (!clean) {
      setError({ message: 'Enter a topic or question to research with Google Search.', retryable: false });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), 65000);

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          query: clean,
          providerConfig: aiConfig,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        answer?: string;
        sources?: GroundingSource[];
        queries?: string[];
        error?: string;
        retryable?: boolean;
      } | null;

      if (!res.ok || !payload?.ok || !payload.answer) {
        setError({
          message: payload?.error || `Search grounding failed (HTTP ${res.status}).`,
          retryable: payload?.retryable ?? res.status >= 500,
        });
        return;
      }

      setResult({
        queryUsed: clean,
        answer: payload.answer,
        sources: Array.isArray(payload.sources) ? payload.sources : [],
        queries: Array.isArray(payload.queries) ? payload.queries : [],
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setError({
          message:
            controller.signal.reason === 'timeout'
              ? 'Search request timed out. Please retry.'
              : 'Search cancelled.',
          retryable: true,
        });
        return;
      }
      setError({
        message: err instanceof Error ? err.message : 'Could not reach the search server.',
        retryable: true,
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    const sourcesText =
      result.sources.length > 0
        ? `\n\nSources:\n${result.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`
        : '';
    void navigator.clipboard?.writeText(`${result.answer}${sourcesText}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const elapsedSec = Math.floor(elapsedMs / 1000);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={() => {
        if (!loading) onClose();
      }}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[38rem] max-w-full rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between h-11 px-4">
          <span className="text-[1rem] font-medium truncate">Web Research</span>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-7 h-7 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <IconClose />
          </button>
        </div>

        <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

        <LerpHeightBox maxHeight={680}>
          <div className="p-4 space-y-3.5">
            {/* Search Input */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={query}
                  disabled={loading}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !loading) {
                      e.preventDefault();
                      void handleSearch();
                    }
                  }}
                  placeholder="Ask for live facts, design specs, real metrics, or up-to-date copy..."
                  className="flex-1 h-8 px-2.5 rounded-[0.5em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[1rem] disabled:opacity-70"
                />
                <button
                  type="button"
                  disabled={loading || serverOffline}
                  onClick={() => void handleSearch()}
                  className={`h-8 pl-2.5 pr-3 rounded-[0.5em] flex items-center gap-1.5 text-[0.9583rem] font-medium shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                    loading
                      ? 'ai-shimmer-btn bg-[var(--accent)] text-white cursor-wait'
                      : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
                  }`}
                >
                  <IconGlobeSearch className={loading ? 'animate-pulse' : ''} />
                  <span className="[text-box:trim-both_cap_alphabetic]">{loading ? `Searching (${elapsedSec}s)` : 'Search'}</span>
                </button>
                {loading && (
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      abortRef.current = null;
                      setLoading(false);
                    }}
                    className="h-8 px-2.5 rounded-[0.5em] inline-flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[#DC2626] hover:text-[#DC2626] text-[0.9167rem] font-medium shrink-0"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Cancel</span>
                  </button>
                )}
              </div>

              {serverOffline && (
                <div className="flex items-start gap-2.5 px-3 py-2 rounded-[0.5em] bg-[#D97706]/10 border border-[#D97706]/30 text-[#D97706] text-[0.9167rem]">
                  <IconAlert className="shrink-0 mt-0.5" />
                  <span className="leading-[1.45]">
                    Backend AI server is not running. Built-in Web Research is disabled on static hosting—run <code className="font-mono-num">npm run dev</code> locally to enable it.
                  </span>
                </div>
              )}

              {/* Compact Starter Queries */}
              <div className="flex flex-wrap gap-1.5">
                {SEARCH_STARTER_QUERIES.map((starter, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setQuery(starter.query);
                      void handleSearch(starter.query);
                    }}
                    className="h-6 px-2.5 rounded-full inline-flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[0.875rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-45"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">{starter.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Loading State */}
            {loading && (
              <div className="p-3 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between text-[0.9167rem]">
                  <span className="flex items-center gap-1.5 text-[var(--text-primary)] font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                    <span>Querying Google Search &amp; grounding response...</span>
                  </span>
                  <span className="font-mono-num text-[0.875rem] text-[var(--text-muted)]">{elapsedSec}s</span>
                </div>
                <div className="space-y-1.5">
                  <div className="h-3.5 w-3/4 rounded-[0.25em] ai-skeleton" />
                  <div className="h-3.5 w-full rounded-[0.25em] ai-skeleton" />
                  <div className="h-3.5 w-5/6 rounded-[0.25em] ai-skeleton" />
                </div>
              </div>
            )}

            {/* Error State */}
            {!loading && error && (
              <div className="flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-[0.5em] bg-[#DC2626]/10 border border-[#DC2626]/30 text-[#DC2626] text-[0.9167rem]">
                <div className="flex items-start gap-2 min-w-0">
                  <IconAlert className="shrink-0 mt-0.5" />
                  <span className="leading-[1.45] break-words">{error.message}</span>
                </div>
                {error.retryable && (
                  <button
                    type="button"
                    onClick={() => void handleSearch()}
                    className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[0.875rem] font-medium shrink-0"
                  >
                    <span className="[text-box:trim-both_cap_alphabetic]">Retry</span>
                  </button>
                )}
              </div>
            )}

            {/* Grounded Answer + Sources */}
            {!loading && result && (
              <div className="p-3 rounded-[0.5em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.9167rem] font-medium text-[var(--text-secondary)] truncate">
                    Grounded Answer
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`h-6 ${copied ? 'pl-[5px]' : 'pl-1.5'} pr-2 rounded-[0.3333em] flex items-center gap-1 bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.875rem]`}
                  >
                    {copied ? <IconCheck className="text-[var(--accent)]" /> : <IconCopy />}
                    <span className="[text-box:trim-both_cap_alphabetic]">{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="max-h-[20rem] overflow-y-auto panel-scroll pr-1">
                  {renderGroundedLines(result.answer)}
                </div>

                <GroundingSourcesPanel sources={result.sources} queries={result.queries} />

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const cleanTitle =
                        result.queryUsed.length > 48
                          ? `${result.queryUsed.slice(0, 45)}...`
                          : result.queryUsed;
                      const plainSummary = result.answer.replace(/\*\*/g, '').replace(/^#{1,3}\s+/gm, '');
                      onInsertResearchCard(cleanTitle, plainSummary, result.sources);
                      onClose();
                    }}
                    className="flex-1 min-w-[13.3333rem] h-8 px-3 rounded-[0.5em] flex items-center justify-center gap-1.5 bg-[var(--bg-panel)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9583rem] font-medium text-[var(--text-primary)]"
                  >
                    <IconCheck />
                    <span className="[text-box:trim-both_cap_alphabetic]">Insert Card on Canvas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const trimmedFacts = result.answer.replace(/\*\*/g, '').slice(0, 1400);
                      onDesignFromSearch(
                        `Design a polished UI screen presenting these up-to-date facts about "${result.queryUsed}":\n\n${trimmedFacts}`
                      );
                    }}
                    className="flex-1 min-w-[14.1667rem] h-8 px-3 rounded-[0.5em] flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[0.9583rem] font-medium transition-colors"
                  >
                    <IconSparkles />
                    <span className="[text-box:trim-both_cap_alphabetic]">Design Page from Data</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </LerpHeightBox>
      </div>
    </div>
  );
};
