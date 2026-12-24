import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesignStore } from '../engine/store';
import { applyMatrix, hitTestNodeLocal, invertMatrix, getLocalMatrix, multiplyMatrices, identityMatrix, Matrix2D } from '../engine/math';
import { renderNodeTree } from '../engine/renderer';
import {
  buildScrolledPage,
  buildSmartAnimatePage,
  findScrollableContainerAtPoint,
  getScrollMaxBounds,
} from '../engine/prototypeEngine';
import { Page, Point2D, PrototypeInteraction, PrototypeTransition, SceneNode } from '../engine/types';
import { CustomSelect } from './Controls';
import { IconClose } from './Icons';

interface PrototypePlayerProps {
  store: DesignStore;
  onClose: () => void;
}

function findInteractiveNodeAtPoint(
  page: Page,
  frameId: string,
  frameLocalPt: Point2D,
  trigger: 'click' | 'hover'
): { node: SceneNode; interaction: PrototypeInteraction } | null {
  const frame = page.nodes[frameId];
  if (!frame || !frame.visible) return null;

  const walk = (nodeId: string, parentMat: Matrix2D): { node: SceneNode; interaction: PrototypeInteraction } | null => {
    const node = page.nodes[nodeId];
    if (!node || !node.visible) return null;
    const localMat = nodeId === frameId ? identityMatrix() : getLocalMatrix(node);
    const mat = multiplyMatrices(parentMat, localMat);
    const inv = invertMatrix(mat);
    const pt = applyMatrix(inv, frameLocalPt);

    if (node.clipContent && node.type !== 'group' && nodeId !== frameId) {
      if (pt.x < 0 || pt.y < 0 || pt.x > node.width || pt.y > node.height) {
        return null;
      }
    }

    for (let i = node.children.length - 1; i >= 0; i--) {
      const hit = walk(node.children[i], mat);
      if (hit) return hit;
    }

    if (hitTestNodeLocal(node, pt, 1)) {
      const match = node.interactions?.find((inter) => inter.trigger === trigger);
      if (match) return { node, interaction: match };
    }
    return null;
  };

  return walk(frameId, identityMatrix());
}

function collectHotspotRects(
  page: Page,
  frameId: string
): { id: string; x: number; y: number; width: number; height: number }[] {
  const rects: { id: string; x: number; y: number; width: number; height: number }[] = [];
  const walk = (nodeId: string, parentMat: Matrix2D) => {
    const node = page.nodes[nodeId];
    if (!node || !node.visible) return;
    const mat = nodeId === frameId ? identityMatrix() : multiplyMatrices(parentMat, getLocalMatrix(node));
    if (nodeId !== frameId && node.interactions && node.interactions.some((i) => i.trigger === 'click')) {
      const p0 = applyMatrix(mat, { x: 0, y: 0 });
      const p2 = applyMatrix(mat, { x: node.width, y: node.height });
      rects.push({
        id: node.id,
        x: Math.min(p0.x, p2.x),
        y: Math.min(p0.y, p2.y),
        width: Math.abs(p2.x - p0.x),
        height: Math.abs(p2.y - p0.y),
      });
    }
    for (const cid of node.children) walk(cid, mat);
  };
  walk(frameId, identityMatrix());
  return rects;
}

export const PrototypePlayer: React.FC<PrototypePlayerProps> = ({ store, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageAreaRef = useRef<HTMLDivElement>(null);
  const frameCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  const pages = store.state.doc.pages;
  const [activePageId, setActivePageId] = useState<string>(() => store.getActivePage().id);
  const page = useMemo(
    () => pages.find((p) => p.id === activePageId) || pages[0] || store.getActivePage(),
    [pages, activePageId, store]
  );
  const topFrames = useMemo(
    () =>
      page.rootIds
        .map((id) => page.nodes[id])
        .filter((n): n is SceneNode => Boolean(n && n.visible && (n.type === 'frame' || n.type === 'component'))),
    [page]
  );

  const getStartFrameId = useCallback(
    (p: Page) => {
      const frames = p.rootIds
        .map((id) => p.nodes[id])
        .filter((n): n is SceneNode => Boolean(n && n.visible && (n.type === 'frame' || n.type === 'component')));
      if (p.prototypeStartFrameId && frames.some((f) => f.id === p.prototypeStartFrameId)) {
        return p.prototypeStartFrameId;
      }
      return frames[0]?.id || null;
    },
    []
  );

  const startId = useMemo(() => getStartFrameId(page), [getStartFrameId, page]);

  const [currentFrameId, setCurrentFrameId] = useState<string | null>(startId);
  const [history, setHistory] = useState<string[]>([]);
  const [overlayFrameId, setOverlayFrameId] = useState<string | null>(null);
  const [fitMode, setFitMode] = useState<'fit' | 'actual'>('fit');
  const [showHotspots, setShowHotspots] = useState(false);
  const [hotspotFlash, setHotspotFlash] = useState(false);
  const [hoveredInteractive, setHoveredInteractive] = useState(false);
  const [transitionAnim, setTransitionAnim] = useState<{
    kind: PrototypeTransition;
    phase: 'enter' | 'idle';
    durationMs: number;
  }>({ kind: 'instant', phase: 'idle', durationMs: 0 });
  const [stageSize, setStageSize] = useState({ width: 800, height: 560 });
  const [scrollOffsets, setScrollOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const lastHoverTriggerIdRef = useRef<string | null>(null);
  const smartAnimRef = useRef<{
    fromId: string;
    toId: string;
    startTime: number;
    durationMs: number;
  } | null>(null);
  const smartRafRef = useRef<number | null>(null);

  // Open native modal dialog cleanly
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (!dlg.open) {
      dlg.showModal();
    }
    const onCloseEvt = () => onClose();
    dlg.addEventListener('close', onCloseEvt);

    // Fallback light-dismiss for browsers without closedby="any"
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPtrDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPtrUp = (e: PointerEvent) => {
      if (!('closedBy' in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) {
        dlg.close();
      }
    };
    dlg.addEventListener('pointerdown', onPtrDown);
    dlg.addEventListener('pointerup', onPtrUp);

    return () => {
      dlg.removeEventListener('close', onCloseEvt);
      dlg.removeEventListener('pointerdown', onPtrDown);
      dlg.removeEventListener('pointerup', onPtrUp);
    };
  }, [onClose]);

  useEffect(() => {
    const el = stageAreaRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const currentFrame = currentFrameId ? page.nodes[currentFrameId] || null : null;
  const overlayFrame = overlayFrameId ? page.nodes[overlayFrameId] || null : null;

  const scrolledPage = useMemo(
    () => buildScrolledPage(page, scrollOffsets),
    [page, scrollOffsets]
  );

  const scale = useMemo(() => {
    if (!currentFrame) return 1;
    if (fitMode === 'actual') return 1;
    const pad = 48;
    const availW = Math.max(100, stageSize.width - pad * 2);
    const availH = Math.max(100, stageSize.height - pad * 2);
    return Math.min(2, Math.min(availW / Math.max(1, currentFrame.width), availH / Math.max(1, currentFrame.height)));
  }, [currentFrame, fitMode, stageSize]);

  // Render active frame (or Smart Animate interpolation) onto high-DPI canvas
  useEffect(() => {
    const canvas = frameCanvasRef.current;
    if (!canvas || !currentFrame) return;

    const paintFrame = (renderPage: Page, rootId: string) => {
      const rootNode = renderPage.nodes[rootId];
      if (!rootNode) return;
      const dpr = window.devicePixelRatio || 1;
      const cssW = Math.max(1, Math.round(rootNode.width * scale));
      const cssH = Math.max(1, Math.round(rootNode.height * scale));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.scale(scale, scale);
      ctx.translate(-rootNode.x, -rootNode.y);
      renderNodeTree(ctx, renderPage, rootId, null, { forExport: true });
      ctx.restore();
    };

    const anim = smartAnimRef.current;
    if (anim && anim.toId === currentFrame.id && anim.durationMs > 0) {
      if (smartRafRef.current !== null) cancelAnimationFrame(smartRafRef.current);
      const tick = (now: number) => {
        const progress = Math.min(1, (now - anim.startTime) / anim.durationMs);
        const built = buildSmartAnimatePage(scrolledPage, anim.fromId, anim.toId, progress);
        if (built) {
          paintFrame(built.page, built.rootId);
        }
        if (progress < 1) {
          smartRafRef.current = requestAnimationFrame(tick);
        } else {
          smartAnimRef.current = null;
          smartRafRef.current = null;
          paintFrame(scrolledPage, currentFrame.id);
        }
      };
      smartRafRef.current = requestAnimationFrame(tick);
      return () => {
        if (smartRafRef.current !== null) {
          cancelAnimationFrame(smartRafRef.current);
          smartRafRef.current = null;
        }
      };
    }

    paintFrame(scrolledPage, currentFrame.id);
  }, [scrolledPage, currentFrame, scale]);

  // Render overlay frame if open
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !overlayFrame) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, Math.round(overlayFrame.width * scale));
    const cssH = Math.max(1, Math.round(overlayFrame.height * scale));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.scale(scale, scale);
    ctx.translate(-overlayFrame.x, -overlayFrame.y);
    renderNodeTree(ctx, scrolledPage, overlayFrame.id, null, { forExport: true });
    ctx.restore();
  }, [scrolledPage, overlayFrame, scale]);

  const triggerTransition = useCallback(
    (kind: PrototypeTransition, durationMs: number, fromFrameId?: string | null, toFrameId?: string | null) => {
      if (kind === 'smart-animate' && fromFrameId && toFrameId && durationMs > 0) {
        smartAnimRef.current = {
          fromId: fromFrameId,
          toId: toFrameId,
          startTime: performance.now(),
          durationMs,
        };
        setTransitionAnim({ kind: 'instant', phase: 'idle', durationMs: 0 });
        return;
      }
      smartAnimRef.current = null;
      if (kind === 'instant' || durationMs <= 0) {
        setTransitionAnim({ kind: 'instant', phase: 'idle', durationMs: 0 });
        return;
      }
      setTransitionAnim({ kind, phase: 'enter', durationMs });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTransitionAnim({ kind, phase: 'idle', durationMs });
        });
      });
    },
    []
  );

  const executeInteraction = useCallback(
    (inter: PrototypeInteraction) => {
      const duration = inter.durationMs ?? 240;
      if (inter.action === 'navigate' && inter.targetFrameId && page.nodes[inter.targetFrameId]) {
        setOverlayFrameId(null);
        setScrollOffsets({});
        if (currentFrameId) setHistory((h) => [...h, currentFrameId]);
        setCurrentFrameId(inter.targetFrameId);
        triggerTransition(inter.transition, duration, currentFrameId, inter.targetFrameId);
      } else if (inter.action === 'back') {
        if (overlayFrameId) {
          setOverlayFrameId(null);
        } else if (history.length > 0) {
          const prev = history[history.length - 1];
          setHistory((h) => h.slice(0, -1));
          setScrollOffsets({});
          setCurrentFrameId(prev);
          triggerTransition(
            inter.transition === 'slide-left' ? 'slide-right' : inter.transition,
            duration,
            currentFrameId,
            prev
          );
        }
      } else if (inter.action === 'overlay' && inter.targetFrameId && page.nodes[inter.targetFrameId]) {
        setOverlayFrameId(inter.targetFrameId);
      } else if (inter.action === 'close-overlay') {
        setOverlayFrameId(null);
      } else if (inter.action === 'url' && inter.url) {
        try {
          const parsed = new URL(inter.url, window.location.href);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
          }
        } catch {
          // Ignore malformed URL
        }
      }
    },
    [currentFrameId, history, overlayFrameId, page.nodes, triggerTransition]
  );

  const switchToPage = useCallback(
    (targetPageId: string) => {
      const targetPage = pages.find((p) => p.id === targetPageId);
      if (!targetPage) return;
      setActivePageId(targetPage.id);
      setOverlayFrameId(null);
      setHistory([]);
      setCurrentFrameId(getStartFrameId(targetPage));
      lastHoverTriggerIdRef.current = null;
    },
    [pages, getStartFrameId]
  );

  const restartFlow = useCallback(() => {
    const initialPage = store.getActivePage();
    setActivePageId(initialPage.id);
    setHistory([]);
    setOverlayFrameId(null);
    setCurrentFrameId(getStartFrameId(initialPage));
    lastHoverTriggerIdRef.current = null;
  }, [store, getStartFrameId]);

  const currentIdx = currentFrame ? topFrames.findIndex((f) => f.id === currentFrame.id) : -1;
  const pageIdx = pages.findIndex((p) => p.id === page.id);

  const goPrev = useCallback(() => {
    if (currentIdx > 0) {
      setOverlayFrameId(null);
      setCurrentFrameId(topFrames[currentIdx - 1].id);
    } else if (pageIdx > 0) {
      const prevPage = pages[pageIdx - 1];
      const prevFrames = prevPage.rootIds
        .map((id) => prevPage.nodes[id])
        .filter((n): n is SceneNode => Boolean(n && n.visible && (n.type === 'frame' || n.type === 'component')));
      setActivePageId(prevPage.id);
      setOverlayFrameId(null);
      setHistory([]);
      setCurrentFrameId(prevFrames[prevFrames.length - 1]?.id || null);
    }
  }, [currentIdx, pageIdx, pages, topFrames]);

  const goNext = useCallback(() => {
    if (currentIdx >= 0 && currentIdx < topFrames.length - 1) {
      setOverlayFrameId(null);
      setCurrentFrameId(topFrames[currentIdx + 1].id);
    } else if (pageIdx >= 0 && pageIdx < pages.length - 1) {
      switchToPage(pages[pageIdx + 1].id);
    }
  }, [currentIdx, pageIdx, pages, topFrames, switchToPage]);

  const canGoPrev = currentIdx > 0 || pageIdx > 0;
  const canGoNext =
    (currentIdx >= 0 && currentIdx < topFrames.length - 1) ||
    (pageIdx >= 0 && pageIdx < pages.length - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        restartFlow();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'Backspace' && history.length > 0) {
        e.preventDefault();
        const prev = history[history.length - 1];
        setHistory((h) => h.slice(0, -1));
        setCurrentFrameId(prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history, restartFlow, goPrev, goNext]);

  const toFramePt = (canvas: HTMLCanvasElement, clientX: number, clientY: number): Point2D => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale,
    };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>, frameId: string) => {
    const pt = toFramePt(e.currentTarget, e.clientX, e.clientY);
    const clickHit = findInteractiveNodeAtPoint(scrolledPage, frameId, pt, 'click');
    setHoveredInteractive(Boolean(clickHit));

    const hoverHit = findInteractiveNodeAtPoint(scrolledPage, frameId, pt, 'hover');
    if (hoverHit && hoverHit.node.id !== lastHoverTriggerIdRef.current) {
      lastHoverTriggerIdRef.current = hoverHit.node.id;
      executeInteraction(hoverHit.interaction);
    } else if (!hoverHit) {
      lastHoverTriggerIdRef.current = null;
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>, frameId: string) => {
    const pt = toFramePt(e.currentTarget, e.clientX, e.clientY);
    const hit = findInteractiveNodeAtPoint(scrolledPage, frameId, pt, 'click');
    if (hit) {
      executeInteraction(hit.interaction);
    } else {
      setHotspotFlash(true);
      window.setTimeout(() => setHotspotFlash(false), 550);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>, frameId: string) => {
    const pt = toFramePt(e.currentTarget, e.clientX, e.clientY);
    const scrollTargetId = findScrollableContainerAtPoint(scrolledPage, frameId, pt);
    if (!scrollTargetId) return;
    const targetNode = page.nodes[scrollTargetId];
    if (!targetNode || !targetNode.scrollDirection || targetNode.scrollDirection === 'none') return;
    e.preventDefault();
    e.stopPropagation();
    const { maxX, maxY } = getScrollMaxBounds(page, scrollTargetId);
    const dir = targetNode.scrollDirection;
    setScrollOffsets((prev) => {
      const cur = prev[scrollTargetId] || { x: 0, y: 0 };
      const nx =
        dir === 'horizontal' || dir === 'both'
          ? Math.max(0, Math.min(maxX, cur.x + e.deltaX))
          : cur.x;
      const ny =
        dir === 'vertical' || dir === 'both'
          ? Math.max(0, Math.min(maxY, cur.y + e.deltaY))
          : cur.y;
      if (nx === cur.x && ny === cur.y) return prev;
      return { ...prev, [scrollTargetId]: { x: nx, y: ny } };
    });
  };

  const activeFrameForHotspots = overlayFrame || currentFrame;
  const hotspotRects = useMemo(() => {
    if (!activeFrameForHotspots || (!showHotspots && !hotspotFlash)) return [];
    return collectHotspotRects(scrolledPage, activeFrameForHotspots.id);
  }, [scrolledPage, activeFrameForHotspots, showHotspots, hotspotFlash]);

  const getTransitionStyle = (): React.CSSProperties => {
    if (transitionAnim.kind === 'instant' || transitionAnim.durationMs === 0) {
      return {};
    }
    if (transitionAnim.phase === 'enter') {
      if (transitionAnim.kind === 'dissolve') return { opacity: 0 };
      if (transitionAnim.kind === 'slide-left') return { transform: 'translateX(48px)', opacity: 0.2 };
      if (transitionAnim.kind === 'slide-right') return { transform: 'translateX(-48px)', opacity: 0.2 };
      if (transitionAnim.kind === 'slide-up') return { transform: 'translateY(48px)', opacity: 0.2 };
    }
    return {
      opacity: 1,
      transform: 'translate(0, 0)',
      transition: `transform ${transitionAnim.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${transitionAnim.durationMs}ms ease-out`,
    };
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="proto-player-title"
      className="m-auto w-[92vw] max-w-[1160px] h-[88vh] max-h-[860px] p-0 rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] text-[var(--text-primary)] overflow-hidden open:flex open:flex-col backdrop:bg-black/65 backdrop:backdrop-blur-[2px]"
    >
      {/* Titlebar: text only on left (per AGENTS.md), right-aligned controls */}
      <div className="h-10 px-3.5 flex items-center justify-between border-b border-[var(--border-hairline)] shrink-0">
        <h1 id="proto-player-title" className="text-[1rem] font-medium text-[var(--text-primary)] truncate">
          Demo Preview — {page.name}
        </h1>
        <div className="flex items-center gap-1.5">
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const prev = history[history.length - 1];
                setHistory((h) => h.slice(0, -1));
                setCurrentFrameId(prev);
                setOverlayFrameId(null);
              }}
              className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem]"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Back</span>
            </button>
          )}
          <button
            type="button"
            title="Restart Flow (R)"
            onClick={restartFlow}
            className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem]"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Restart</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center border text-[0.9167rem] transition-colors ${
              showHotspots
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                : 'border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <span className="[text-box:trim-both_cap_alphabetic]">Hotspots</span>
          </button>
          <button
            type="button"
            onClick={() => setFitMode((m) => (m === 'fit' ? 'actual' : 'fit'))}
            className="h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] font-mono-num text-[0.9167rem]"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">{fitMode === 'fit' ? 'Fit' : '100%'}</span>
          </button>
          <button
            type="button"
            aria-label="Close Preview"
            onClick={() => dialogRef.current?.close()}
            className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center hover:bg-[var(--bg-hover)]"
          >
            <IconClose />
          </button>
        </div>
      </div>

      {/* Interactive Stage */}
      <div
        ref={stageAreaRef}
        className="relative flex-1 min-h-0 overflow-auto bg-[#141518] flex items-center justify-center p-6"
      >
        {!currentFrame ? (
          <div className="text-center text-[#A2A7B5] space-y-1.5">
            <div className="text-[1.0833rem] font-medium text-white">No frames on this page</div>
            <div className="text-[0.9167rem]">Add at least one Frame on the canvas to preview your prototype.</div>
          </div>
        ) : (
          <div
            style={{
              width: Math.round(currentFrame.width * scale),
              height: Math.round(currentFrame.height * scale),
              ...getTransitionStyle(),
            }}
            className="relative shadow-[0_24px_60px_rgba(0,0,0,0.55)] rounded-[0.3333em] overflow-hidden shrink-0"
          >
            <canvas
              ref={frameCanvasRef}
              onPointerMove={(e) => handleCanvasMove(e, currentFrame.id)}
              onPointerLeave={() => setHoveredInteractive(false)}
              onClick={(e) => handleCanvasClick(e, currentFrame.id)}
              onWheel={(e) => handleCanvasWheel(e, currentFrame.id)}
              style={{
                width: Math.round(currentFrame.width * scale),
                height: Math.round(currentFrame.height * scale),
                cursor: hoveredInteractive ? 'pointer' : 'default',
              }}
              className="block"
            />

            {/* Hotspot highlight boxes */}
            {!overlayFrame &&
              hotspotRects.map((hr) => (
                <div
                  key={hr.id}
                  style={{
                    left: hr.x * scale,
                    top: hr.y * scale,
                    width: hr.width * scale,
                    height: hr.height * scale,
                  }}
                  className="absolute pointer-events-none border-2 border-[#0B63F6] bg-[#0B63F6]/15 rounded-[0.3333em] transition-opacity duration-200"
                />
              ))}

            {/* Modal Overlay Frame */}
            {overlayFrame && (
              <div
                onClick={() => setOverlayFrameId(null)}
                className="absolute inset-0 bg-black/45 flex items-center justify-center"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative shadow-[0_16px_44px_rgba(0,0,0,0.5)]"
                >
                  <canvas
                    ref={overlayCanvasRef}
                    onPointerMove={(e) => handleCanvasMove(e, overlayFrame.id)}
                    onClick={(e) => handleCanvasClick(e, overlayFrame.id)}
                    onWheel={(e) => handleCanvasWheel(e, overlayFrame.id)}
                    style={{
                      width: Math.round(overlayFrame.width * scale),
                      height: Math.round(overlayFrame.height * scale),
                      cursor: hoveredInteractive ? 'pointer' : 'default',
                    }}
                    className="block"
                  />
                  {hotspotRects.map((hr) => (
                    <div
                      key={hr.id}
                      style={{
                        left: hr.x * scale,
                        top: hr.y * scale,
                        width: hr.width * scale,
                        height: hr.height * scale,
                      }}
                      className="absolute pointer-events-none border-2 border-[#0B63F6] bg-[#0B63F6]/15 rounded-[0.3333em]"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Flow Navigation Bar */}
      {(topFrames.length > 0 || pages.length > 1) && (
        <div className="h-10 px-3 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] flex items-center justify-between gap-2 shrink-0 text-[0.9167rem]">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={goPrev}
              className="h-7 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Prev</span>
            </button>
            {pages.length > 1 && (
              <CustomSelect
                value={page.id}
                options={pages.map((p, idx) => ({
                  value: p.id,
                  label: p.name,
                  meta: `Page ${idx + 1}/${pages.length}`,
                }))}
                onChange={switchToPage}
                className="w-40"
              />
            )}
            {topFrames.length > 0 && (
              <CustomSelect
                value={currentFrame?.id || ''}
                options={topFrames.map((f, idx) => ({
                  value: f.id,
                  label: f.name,
                  meta: `${idx + 1}/${topFrames.length}`,
                }))}
                onChange={(fid) => {
                  setOverlayFrameId(null);
                  setCurrentFrameId(fid);
                }}
                className="w-44"
              />
            )}
            <button
              type="button"
              disabled={!canGoNext}
              onClick={goNext}
              className="h-7 px-2.5 rounded-[0.3333em] inline-flex items-center justify-center border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
            >
              <span className="[text-box:trim-both_cap_alphabetic]">Next</span>
            </button>
          </div>
          <span className="font-mono-num text-[0.8333rem] text-[var(--text-muted)] hidden sm:inline">
            ←/→ to step · Click hotspots · R to restart · Esc to exit
          </span>
        </div>
      )}
    </dialog>
  );
};
