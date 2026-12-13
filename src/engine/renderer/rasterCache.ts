import { BrushConfig, ENGINE_CONSTANTS, ImageAdjustments, Point2D, SceneNode } from '../types';
import { hexToRgb } from '../colorUtils';

interface CachedImage {
  full: HTMLImageElement;
  display: HTMLCanvasElement | HTMLImageElement;
  loaded: boolean;
}

const imageCache = new Map<string, CachedImage>();
const rasterCanvasCache = new Map<string, HTMLCanvasElement>();

export function getOrCreateRasterCanvas(
  node: SceneNode,
  onReady?: () => void
): HTMLCanvasElement {
  let canvas = rasterCanvasCache.get(node.id);
  const targetW = Math.max(1, Math.round(node.width));
  const targetH = Math.max(1, Math.round(node.height));
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    rasterCanvasCache.set(node.id, canvas);
    if (node.imageSrc) {
      const img = new Image();
      img.onload = () => {
        const ctx = canvas!.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas!.width, canvas!.height);
          ctx.drawImage(img, 0, 0, canvas!.width, canvas!.height);
          onReady?.();
        }
      };
      img.src = node.imageSrc;
    }
  }
  return canvas;
}

export function paintRasterStroke(
  node: SceneNode,
  fromLocal: Point2D,
  toLocal: Point2D,
  brush: BrushConfig,
  isEraser: boolean
): void {
  const canvas = getOrCreateRasterCanvas(node);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
  ctx.globalAlpha = brush.opacity;

  const dist = Math.hypot(toLocal.x - fromLocal.x, toLocal.y - fromLocal.y);
  const radius = Math.max(0.5, brush.size / 2);

  if (brush.hardness >= 0.92) {
    // Crisp, continuous anti-aliased stroke for hard brushes
    const color = isEraser ? '#000000' : brush.color;
    if (dist < 0.25) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(toLocal.x, toLocal.y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = brush.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(fromLocal.x, fromLocal.y);
      ctx.lineTo(toLocal.x, toLocal.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Soft airbrush: use matching RGB at alpha 0 so there is never a dark outline
  const rgb = isEraser ? { r: 0, g: 0, b: 0 } : hexToRgb(brush.color);
  const step = Math.max(0.5, brush.size * 0.08);
  const steps = Math.max(1, Math.ceil(dist / step));
  const innerR = radius * Math.max(0.05, brush.hardness);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = fromLocal.x + (toLocal.x - fromLocal.x) * t;
    const y = fromLocal.y + (toLocal.y - fromLocal.y) * t;
    const grad = ctx.createRadialGradient(x, y, innerR, x, y, radius);
    grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1)`);
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function serializeRasterCanvas(nodeId: string): string | undefined {
  const canvas = rasterCanvasCache.get(nodeId);
  if (!canvas) return undefined;
  return canvas.toDataURL('image/png');
}

export function getCachedImage(src: string, onLoad: () => void): CachedImage {
  const existing = imageCache.get(src);
  if (existing) return existing;

  const img = new Image();
  const entry: CachedImage = { full: img, display: img, loaded: false };
  imageCache.set(src, entry);

  img.onload = () => {
    entry.loaded = true;
    const maxDim = ENGINE_CONSTANTS.MAX_DISPLAY_IMAGE_DIM;
    if (img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
      const scale = maxDim / Math.max(img.naturalWidth, img.naturalHeight);
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(img.naturalWidth * scale));
      off.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(img, 0, 0, off.width, off.height);
        entry.display = off;
      }
    }
    onLoad();
  };
  img.src = src;
  return entry;
}

export function buildImageFilterString(adj?: ImageAdjustments): string {
  if (!adj) return 'none';
  const parts: string[] = [];
  if (adj.brightness !== 0) parts.push(`brightness(${100 + adj.brightness}%)`);
  if (adj.contrast !== 0) parts.push(`contrast(${100 + adj.contrast}%)`);
  if (adj.saturation !== 0) parts.push(`saturate(${100 + adj.saturation}%)`);
  if (adj.hue !== 0) parts.push(`hue-rotate(${adj.hue}deg)`);
  if (adj.blur > 0) parts.push(`blur(${adj.blur}px)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

