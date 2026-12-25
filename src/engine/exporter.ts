import { FillStyle, Page, ProjectDocument, Rect2D, SceneNode } from './types';
import { getPolygonVertices, getSelectionBounds, getStarVertices, getWorldBounds } from './math';
import { renderNodeTree, serializeRasterCanvas } from './renderer';
import { createUid, DesignStore } from './store';
import { buildSvgDocument } from './svgExporter';
import { buildHtmlDocument } from './htmlExporter';

export interface ExportOptions {
  format: 'png' | 'jpg' | 'svg' | 'html' | 'json';
  scale: number;
  scope: 'selection' | 'page';
  transparentBg: boolean;
  jpgQuality?: number;
}

export function getExportBounds(page: Page, selectedIds: string[], scope: 'selection' | 'page'): { ids: string[]; bounds: Rect2D } | null {
  const ids = scope === 'selection' && selectedIds.length > 0 ? selectedIds : page.rootIds;
  if (ids.length === 0) return null;
  const bounds = getSelectionBounds(page, ids);
  if (!bounds || bounds.width < 1 || bounds.height < 1) return null;
  return { ids, bounds };
}

export function exportProject(
  doc: ProjectDocument,
  page: Page,
  selectedIds: string[],
  options: ExportOptions
): boolean {
  const safeName = (doc.name || 'vectorflow-design').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();

  if (options.format === 'json') {
    // Ensure latest raster data URLs are embedded before JSON download
    const exportDoc: ProjectDocument = JSON.parse(JSON.stringify(doc));
    for (const pg of exportDoc.pages) {
      for (const n of Object.values(pg.nodes)) {
        if (n.type === 'raster') {
          const dataUrl = serializeRasterCanvas(n.id);
          if (dataUrl) n.imageSrc = dataUrl;
        }
      }
    }
    const blob = new Blob([JSON.stringify(exportDoc, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${safeName}.vectorflow.json`);
    return true;
  }

  const target = getExportBounds(page, selectedIds, options.scope);
  if (!target) return false;
  const { ids, bounds } = target;

  if (options.format === 'svg') {
    const svgText = buildSvgDocument(page, ids, bounds, options.transparentBg, serializeRasterCanvas);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${safeName}.svg`);
    return true;
  }

  if (options.format === 'html') {
    const htmlText = buildHtmlDocument(doc, page, ids, bounds, options.transparentBg, serializeRasterCanvas);
    const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, `${safeName}.html`);
    return true;
  }

  // High-resolution PNG or JPG raster export using full-res offscreen canvas
  const scale = Math.max(1, Math.min(4, options.scale || 1));
  const outW = Math.min(8192, Math.max(1, Math.ceil(bounds.width * scale)));
  const outH = Math.min(8192, Math.max(1, Math.ceil(bounds.height * scale)));
  const actualScale = Math.min(outW / bounds.width, outH / bounds.height);

  const off = document.createElement('canvas');
  off.width = outW;
  off.height = outH;
  const ctx = off.getContext('2d');
  if (!ctx) return false;

  if (!options.transparentBg || options.format === 'jpg') {
    ctx.fillStyle = options.format === 'jpg' && options.transparentBg ? '#FFFFFF' : page.background || '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.save();
  ctx.scale(actualScale, actualScale);
  ctx.translate(-bounds.x, -bounds.y);
  for (const id of ids) {
    renderNodeTree(ctx, page, id, null, { forExport: true });
  }
  ctx.restore();

  const mime = options.format === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = options.format === 'jpg' ? (options.jpgQuality ?? 0.92) : undefined;
  off.toBlob(
    (blob) => {
      if (blob) {
        const suffix = scale > 1 ? `@${scale}x` : '';
        triggerDownload(blob, `${safeName}${suffix}.${options.format}`);
      }
    },
    mime,
    quality
  );
  return true;
}

/**
 * Render the current selection or active page into a PNG data URL for AI image editing.
 */
export function renderNodesToPngDataUrl(
  page: Page,
  selectedIds: string[],
  scope: 'selection' | 'page',
  maxDim = 1536
): { dataUrl: string; width: number; height: number } | null {
  const target = getExportBounds(page, selectedIds, scope);
  if (!target) return null;
  const { ids, bounds } = target;
  const largest = Math.max(bounds.width, bounds.height, 1);
  const scale = largest > maxDim ? maxDim / largest : Math.min(2, maxDim / largest);
  const outW = Math.max(1, Math.round(bounds.width * scale));
  const outH = Math.max(1, Math.round(bounds.height * scale));
  const actualScale = Math.min(outW / bounds.width, outH / bounds.height);

  const off = document.createElement('canvas');
  off.width = outW;
  off.height = outH;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = page.background || '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);

  ctx.save();
  ctx.scale(actualScale, actualScale);
  ctx.translate(-bounds.x, -bounds.y);
  for (const id of ids) {
    renderNodeTree(ctx, page, id, null, { forExport: true });
  }
  ctx.restore();

  return {
    dataUrl: off.toDataURL('image/png'),
    width: outW,
    height: outH,
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Import an image, SVG, or VectorFlow JSON project dropped or pasted onto the canvas.
 */
export async function importFileToCanvas(
  file: File,
  store: DesignStore,
  worldX: number,
  worldY: number
): Promise<void> {
  if (file.name.endsWith('.json') || file.type === 'application/json') {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text) as ProjectDocument;
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        store.loadProject(parsed);
      }
    } catch {
      // Ignore malformed JSON
    }
    return;
  }

  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const svgText = await file.text();
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
    placeImageDataUrl(dataUrl, file.name.replace(/\.svg$/i, '') || 'SVG Graphic', store, worldX, worldY);
    return;
  }

  if (file.type.startsWith('image/')) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        placeImageDataUrl(reader.result, file.name.replace(/\.[^.]+$/, '') || 'Image', store, worldX, worldY);
      }
    };
    reader.readAsDataURL(file);
  }
}

export function placeImageDataUrl(
  dataUrl: string,
  name: string,
  store: DesignStore,
  worldX: number,
  worldY: number,
  options?: { lockAspectRatio?: boolean }
): void {
  const img = new Image();
  img.onload = () => {
    const nw = img.naturalWidth || 320;
    const nh = img.naturalHeight || 240;
    const maxPlace = 560;
    const scale = nw > maxPlace || nh > maxPlace ? maxPlace / Math.max(nw, nh) : 1;
    const w = Math.max(16, Math.round(nw * scale));
    const h = Math.max(16, Math.round(nh * scale));
    const id = store.createNode('image', Math.round(worldX - w / 2), Math.round(worldY - h / 2), w, h, {
      name,
      imageSrc: dataUrl,
      naturalWidth: nw,
      naturalHeight: nh,
      fills: [],
      ...(options?.lockAspectRatio ? { lockAspectRatio: true } : {}),
    });
    store.setSelection([id]);
  };
  img.src = dataUrl;
}

export function importSvgMarkupString(svgMarkup: string, store: DesignStore, worldX: number, worldY: number): void {
  const trimmed = svgMarkup.trim();
  if (!trimmed.startsWith('<svg')) return;
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
  placeImageDataUrl(dataUrl, 'Pasted SVG', store, worldX, worldY);
}

export function computePageContentBounds(page: Page): Rect2D | null {
  if (page.rootIds.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  for (const id of page.rootIds) {
    const n = page.nodes[id];
    if (!n || !n.visible) continue;
    const b = getWorldBounds(page, id);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
    found = true;
  }
  return found ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : null;
}

export function countNodesByType(nodes: Record<string, SceneNode>): number {
  return Object.keys(nodes).length;
}
