import React from 'react';
import { distToSegment, HandleHit, screenToWorld } from '../../engine/math';
import { DesignStore } from '../../engine/store';
import { importFileToCanvas, placeImageDataUrl } from '../../engine/exporter';
import { KitItemDefinition } from '../../engine/kits';
import { LayoutConstraints, PathPoint, Point2D, Rect2D, ToolType } from '../../engine/types';
import { fetchIconifySvg, IconifyDragPayload } from '../IconifyModal';

export type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startX: number; startY: number; camX: number; camY: number }
  | {
      kind: 'move';
      startWorld: Point2D;
      origins: Map<string, { x: number; y: number }>;
      duplicated: boolean;
    }
  | {
      kind: 'marquee';
      startWorld: Point2D;
    }
  | {
      kind: 'lasso';
      points: Point2D[];
    }
  | {
      kind: 'pencil';
      points: Point2D[];
    }
  | {
      kind: 'measure';
      start: Point2D;
      end: Point2D;
    }
  | {
      kind: 'create';
      tool: ToolType;
      startWorld: Point2D;
      nodeId: string;
    }
  | {
      kind: 'resize';
      handle: HandleHit;
      startWorld: Point2D;
      initBounds: Rect2D;
      initNodes: Map<string, { x: number; y: number; width: number; height: number; cornerRadius: number; sides?: number; innerRadius?: number; gap?: number; padX?: number; padY?: number; points?: PathPoint[] }>;
      initDescendants: Map<string, { rootId: string; isFrameChild: boolean; constraints?: LayoutConstraints; x: number; y: number; width: number; height: number; fontSize?: number; points?: PathPoint[] }>;
    }
  | {
      kind: 'protoNoodle';
      sourceId: string;
    }
  | {
      kind: 'rotate';
      nodeId: string;
      centerWorld: Point2D;
      startAngle: number;
      initRotation: number;
    }
  | {
      kind: 'paint';
      rasterId: string;
      lastLocal: Point2D;
      isEraser: boolean;
    }
  | {
      kind: 'pathPoint';
      nodeId: string;
      pointIdx: number;
    };

export interface CanvasPointerCtx {
  store: DesignStore;
  snapToGuides: boolean;
  snapThresholdPx: number;
  mainRef: React.RefObject<HTMLCanvasElement | null>;
  dragRef: React.MutableRefObject<DragMode>;
  pointerScreenRef: React.MutableRefObject<Point2D | null>;
  rulerLineRef: React.MutableRefObject<{ start: Point2D; end: Point2D } | null>;
  spaceHeldRef: React.MutableRefObject<boolean>;
  altHeldRef: React.MutableRefObject<boolean>;
  activePointersRef: React.MutableRefObject<Map<number, Point2D>>;
  pinchStartRef: React.MutableRefObject<{ dist: number; zoom: number; mid: Point2D; camX: number; camY: number } | null>;
  getLocalScreenPt: (clientX: number, clientY: number) => Point2D;
  setCursorStyle: React.Dispatch<React.SetStateAction<string>>;
  commitTextEdit: () => void;
  updateAltMeasure: () => void;
  onSampledColor?: (hex: string) => void;
}

export function cursorForTool(tool: ToolType): string {
  switch (tool) {
    case 'hand':
      return 'grab';
    case 'zoom':
      return 'zoom-in';
    case 'text':
      return 'text';
    case 'lasso':
    case 'eyedropper':
    case 'pen':
    case 'pencil':
    case 'measure':
    case 'frame':
    case 'rect':
    case 'ellipse':
    case 'line':
    case 'arrow':
    case 'polygon':
    case 'star':
      return 'crosshair';
    case 'brush':
    case 'eraser':
      return 'none';
    default:
      return 'default';
  }
}

export function cursorForHandle(type: HandleHit['type']): string {
  switch (type) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    case 'rotate-nw':
    case 'rotate-ne':
    case 'rotate-se':
    case 'rotate-sw':
      return 'grab';
    default:
      return 'pointer';
  }
}

export function isTypingInInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function snapAngle45(origin: Point2D, pt: Point2D): Point2D {
  const dx = pt.x - origin.x;
  const dy = pt.y - origin.y;
  const len = Math.hypot(dx, dy);
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: origin.x + Math.cos(angle) * len,
    y: origin.y + Math.sin(angle) * len,
  };
}

export function buildArrowGeometry(
  start: Point2D,
  end: Point2D
): { x: number; y: number; width: number; height: number; points: PathPoint[] } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(22, Math.max(8, len * 0.24));
  const spread = Math.PI / 6;
  const w1 = {
    x: end.x - Math.cos(angle - spread) * headLen,
    y: end.y - Math.sin(angle - spread) * headLen,
  };
  const w2 = {
    x: end.x - Math.cos(angle + spread) * headLen,
    y: end.y - Math.sin(angle + spread) * headLen,
  };
  const raw = [start, end, w1, end, w2];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(1, Math.round(maxX - minX)),
    height: Math.max(1, Math.round(maxY - minY)),
    points: raw.map((p) => ({
      x: Number((p.x - minX).toFixed(1)),
      y: Number((p.y - minY).toFixed(1)),
      cornerType: 'sharp',
    })),
  };
}


export function rdpSimplify(pts: Point2D[], eps: number): Point2D[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSegment(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, idx + 1), eps);
    const right = rdpSimplify(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function smoothPathPoints(pts: Point2D[]): PathPoint[] {
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) {
      return { x: p.x, y: p.y, cornerType: 'sharp' };
    }
    const prev = pts[i - 1];
    const next = pts[i + 1];
    const tx = (next.x - prev.x) * 0.2;
    const ty = (next.y - prev.y) * 0.2;
    return {
      x: p.x,
      y: p.y,
      inX: Number((-tx).toFixed(2)),
      inY: Number((-ty).toFixed(2)),
      outX: Number(tx.toFixed(2)),
      outY: Number(ty.toFixed(2)),
      cornerType: 'mirror',
    };
  });
}

export const BrushSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  widthClass?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, unit, widthClass = 'w-20', onChange }) => {
  const span = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  return (
    <div className="flex items-center gap-2">
      <span className="text-[0.9167rem] font-medium text-[var(--text-secondary)] shrink-0">
        {label}
      </span>
      <div className={`relative h-5 ${widthClass} flex items-center group`}>
        <div className="relative w-full h-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-hairline)] overflow-hidden">
          <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-[var(--accent)]" />
        </div>
        <div
          aria-hidden="true"
          style={{ left: `${pct}%` }}
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[var(--accent)] shadow-xs pointer-events-none transition-transform duration-100 group-hover:scale-110"
        />
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
        />
      </div>
      <span className="font-mono-num text-[0.9167rem] font-medium text-[var(--text-primary)] w-9 text-right shrink-0">
        {value}
        {unit}
      </span>
    </div>
  );
};


export function handleCanvasDrop(
  e: React.DragEvent<HTMLDivElement>,
  screenPt: Point2D,
  store: DesignStore,
  activeColorMap: Record<string, string> | undefined,
  onDragKitItemEnd: () => void,
  onImportError?: (message: string) => void
): void {
    const worldPt = screenToWorld(screenPt.x, screenPt.y, store.getActivePage().camera);

    const iconifyJson = e.dataTransfer.getData('application/x-vecta-iconify');
    if (iconifyJson) {
      try {
        const payload = JSON.parse(iconifyJson) as IconifyDragPayload;
        void fetchIconifySvg(payload.icon, payload.size, payload.color)
          .then((svg) => {
            const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            placeImageDataUrl(dataUrl, payload.icon, store, worldPt.x, worldPt.y);
          })
          .catch((err) => {
            onImportError?.(err instanceof Error ? err.message : 'Failed to load Iconify icon.');
          });
      } catch {
        onImportError?.('Invalid Iconify icon data.');
      }
      return;
    }

    const kitJson = e.dataTransfer.getData('application/x-vecta-kit-item');
    if (kitJson) {
      try {
        const parsed = JSON.parse(kitJson) as KitItemDefinition;
        store.insertKitItem(parsed, worldPt.x, worldPt.y, activeColorMap);
      } catch {
        onImportError?.('Invalid kit item data.');
      }
      onDragKitItemEnd();
      return;
    }

    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      const supported =
        file.type.startsWith('image/') ||
        file.name.toLowerCase().endsWith('.svg') ||
        file.name.toLowerCase().endsWith('.json');
      if (!supported) {
        onImportError?.(`Unsupported file type: ${file.name}`);
        continue;
      }
      void importFileToCanvas(file, store, worldPt.x, worldPt.y);
    }
}
