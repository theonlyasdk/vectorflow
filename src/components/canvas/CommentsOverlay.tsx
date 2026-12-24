import React, { useEffect, useRef, useState } from 'react';
import { Check, MessageSquare, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { worldToScreen } from '../../engine/math';
import { DesignStore } from '../../engine/store';
import { CanvasComment, Page } from '../../engine/types';

interface CommentsOverlayProps {
  store: DesignStore;
  page: Page;
  pendingPin: { x: number; y: number; nodeId: string | null } | null;
  onCancelPending: () => void;
  activeCommentId: string | null;
  onSelectComment: (id: string | null) => void;
}

/** Interactive on-canvas comment pins, draft composer, and threaded resolution popover. */
export const CommentsOverlay: React.FC<CommentsOverlayProps> = ({
  store,
  page,
  pendingPin,
  onCancelPending,
  activeCommentId,
  onSelectComment,
}) => {
  const [draftText, setDraftText] = useState('');
  const [replyText, setReplyText] = useState('');
  const draftInputRef = useRef<HTMLInputElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  const comments: CanvasComment[] = page.comments || [];

  useEffect(() => {
    if (pendingPin) {
      setDraftText('');
      window.requestAnimationFrame(() => draftInputRef.current?.focus());
    }
  }, [pendingPin]);

  useEffect(() => {
    setReplyText('');
    if (activeCommentId) {
      window.requestAnimationFrame(() => replyInputRef.current?.focus());
    }
  }, [activeCommentId]);

  const activeComment = activeCommentId
    ? comments.find((c) => c.id === activeCommentId) || null
    : null;

  const submitDraft = () => {
    const trimmed = draftText.trim();
    if (!pendingPin || !trimmed) return;
    const id = store.addComment(pendingPin.x, pendingPin.y, trimmed, pendingPin.nodeId);
    onCancelPending();
    onSelectComment(id);
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-22 overflow-hidden">
      {/* Existing comment pins */}
      {comments.map((c, idx) => {
        const sp = worldToScreen(c.x, c.y, page.camera);
        const isOpen = c.id === activeCommentId;
        return (
          <button
            key={c.id}
            type="button"
            title={`${c.author}: ${c.text}${c.resolved ? ' (Resolved)' : ''}`}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectComment(isOpen ? null : c.id);
            }}
            style={{ left: Math.round(sp.x), top: Math.round(sp.y) }}
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-full w-7 h-7 rounded-full rounded-bl-sm flex items-center justify-center shadow-[var(--shadow-float)] border text-[0.7917rem] font-semibold transition-transform ${
              c.resolved
                ? 'bg-emerald-600 text-white border-white/80 opacity-75 hover:opacity-100'
                : isOpen
                  ? 'bg-[var(--accent)] text-white border-white scale-110'
                  : 'bg-[var(--bg-panel)] text-[var(--accent)] border-[var(--accent)] hover:scale-105'
            }`}
          >
            {c.resolved ? <Check size={13} strokeWidth={2.5} /> : idx + 1}
          </button>
        );
      })}

      {/* Pending new comment composer */}
      {pendingPin && (() => {
        const sp = worldToScreen(pendingPin.x, pendingPin.y, page.camera);
        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.max(12, Math.round(sp.x + 14)),
              top: Math.max(24, Math.round(sp.y - 16)),
            }}
            className="pointer-events-auto absolute w-64 rounded-[0.6667em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] p-2 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[0.875rem] font-medium text-[var(--text-primary)]">
                <MessageSquare size={13} className="text-[var(--accent)]" />
                <span>Add Comment</span>
              </span>
              <button
                type="button"
                aria-label="Cancel comment"
                onClick={onCancelPending}
                className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X size={12} />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={draftInputRef}
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitDraft();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onCancelPending();
                  }
                }}
                placeholder="Write a review note..."
                className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem]"
              />
              <button
                type="button"
                disabled={!draftText.trim()}
                onClick={submitDraft}
                title="Post Comment"
                className="w-7 h-7 rounded-[0.3333em] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                <Send size={13} />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Active thread popover */}
      {activeComment && (() => {
        const sp = worldToScreen(activeComment.x, activeComment.y, page.camera);
        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.max(12, Math.round(sp.x + 16)),
              top: Math.max(24, Math.round(sp.y - 24)),
            }}
            className="pointer-events-auto absolute w-72 rounded-[0.6667em] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden"
          >
            <div className="px-2.5 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[0.875rem] font-semibold text-[var(--text-primary)] truncate">
                  {activeComment.author}
                </span>
                {activeComment.resolved && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[0.7083rem] font-medium">
                    Resolved
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  title={activeComment.resolved ? 'Reopen Comment' : 'Resolve Comment'}
                  onClick={() => store.toggleCommentResolved(activeComment.id)}
                  className={`w-6 h-6 rounded flex items-center justify-center ${
                    activeComment.resolved
                      ? 'text-emerald-500 hover:bg-[var(--bg-hover)]'
                      : 'text-[var(--text-secondary)] hover:text-emerald-500 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {activeComment.resolved ? <RotateCcw size={13} /> : <Check size={13} />}
                </button>
                <button
                  type="button"
                  title="Delete Comment"
                  onClick={() => {
                    store.deleteComment(activeComment.id);
                    onSelectComment(null);
                  }}
                  className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] hover:bg-[var(--bg-hover)]"
                >
                  <Trash2 size={13} />
                </button>
                <button
                  type="button"
                  title="Close"
                  onClick={() => onSelectComment(null)}
                  className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto panel-scroll p-2.5 space-y-2">
              <div className="text-[0.9167rem] text-[var(--text-primary)] leading-[1.45] break-words">
                {activeComment.text}
              </div>
              {(activeComment.replies || []).map((rep) => (
                <div
                  key={rep.id}
                  className="pl-2 border-l-2 border-[var(--border-strong)] space-y-0.5"
                >
                  <div className="text-[0.75rem] font-medium text-[var(--text-secondary)]">
                    {rep.author}
                  </div>
                  <div className="text-[0.875rem] text-[var(--text-primary)] leading-[1.4] break-words">
                    {rep.text}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-2 border-t border-[var(--border-hairline)] flex items-center gap-1.5">
              <input
                ref={replyInputRef}
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && replyText.trim()) {
                    e.preventDefault();
                    store.replyToComment(activeComment.id, replyText);
                    setReplyText('');
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onSelectComment(null);
                  }
                }}
                placeholder="Reply..."
                className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.875rem]"
              />
              <button
                type="button"
                disabled={!replyText.trim()}
                onClick={() => {
                  if (!replyText.trim()) return;
                  store.replyToComment(activeComment.id, replyText);
                  setReplyText('');
                }}
                title="Send Reply"
                className="w-7 h-7 rounded-[0.3333em] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                <Send size={13} />
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
