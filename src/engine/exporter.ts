import { FillStyle, Page, ProjectDocument, Rect2D, SceneNode } from './types';
import { getPolygonVertices, getSelectionBounds, getStarVertices, getWorldBounds } from './math';
import { renderNodeTree, serializeRasterCanvas } from './renderer';
import { createUid, DesignStore } from './store';

export interface ExportOptions {
  format: 'png' | 'jpg' | 'svg' | 'json';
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
    const svgText = buildSvgDocument(page, ids, bounds, options.transparentBg);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${safeName}.svg`);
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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSvgDocument(
  page: Page,
  ids: string[],
  bounds: Rect2D,
  transparentBg: boolean
): string {
  const defs: string[] = [];
  let defIdx = 0;

  const resolveSvgFill = (fill: FillStyle | undefined): { attr: string; opacity: number } => {
    if (!fill || !fill.visible) return { attr: 'none', opacity: 1 };
    if (fill.type === 'linear' && fill.gradientStops && fill.gradientStops.length >= 2) {
      defIdx += 1;
      const gid = `grad_${defIdx}`;
      const angle = ((fill.gradientAngle ?? 135) - 90) * (Math.PI / 180);
      const x1 = (50 - Math.cos(angle) * 50).toFixed(1);
      const y1 = (50 - Math.sin(angle) * 50).toFixed(1);
      const x2 = (50 + Math.cos(angle) * 50).toFixed(1);
      const y2 = (50 + Math.sin(angle) * 50).toFixed(1);
      const stops = fill.gradientStops
        .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${s.color}" />`)
        .join('');
      defs.push(`<linearGradient id="${gid}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient>`);
      return { attr: `url(#${gid})`, opacity: fill.opacity };
    }
    return { attr: fill.color, opacity: fill.opacity };
  };

  const renderNodeSvg = (id: string, isRoot: boolean): string => {
    const node = page.nodes[id];
    if (!node || !node.visible) return '';

    const tx = isRoot ? node.x - bounds.x : node.x;
    const ty = isRoot ? node.y - bounds.y : node.y;
    const cx = node.width / 2;
    const cy = node.height / 2;
    const rotStr = node.rotation ? ` rotate(${node.rotation} ${cx} ${cy})` : '';
    const transform = `translate(${tx.toFixed(2)} ${ty.toFixed(2)})${rotStr}`;

    const fill = node.fills.find((f) => f.visible);
    const { attr: fillAttr, opacity: fillOp } = resolveSvgFill(fill);
    const visibleStrokes = node.strokes.filter((s) => s.visible && s.width > 0);
    const primaryStroke = visibleStrokes[0];
    const strokeAttrsFor = (st?: typeof primaryStroke) =>
      st
        ? `stroke="${st.color}" stroke-width="${st.width}" stroke-opacity="${st.opacity}" stroke-linecap="${st.cap || 'round'}" stroke-linejoin="${st.join || 'round'}"${st.dash?.length ? ` stroke-dasharray="${st.dash.join(' ')}"` : ''}`
        : 'stroke="none"';

    const rawShadows =
      node.shadows !== undefined ? node.shadows : node.shadow ? [node.shadow] : [];
    const visibleShadows = rawShadows.filter((sh) => sh.visible);
    let filterAttr = '';
    if (visibleShadows.length > 0) {
      defIdx += 1;
      const fid = `sh_${defIdx}`;
      const shadowChains = visibleShadows
        .map((sh, i) => {
          const blurStd = (sh.blur / 2).toFixed(2);
          const nodeTag = `s${i}`;
          return `<feGaussianBlur in="SourceAlpha" stdDeviation="${blurStd}" result="b${i}"/><feOffset in="b${i}" dx="${sh.x}" dy="${sh.y}" result="o${i}"/><feFlood flood-color="${sh.color}" flood-opacity="${sh.opacity}" result="c${i}"/><feComposite in="c${i}" in2="o${i}" operator="in" result="${nodeTag}"/>`;
        })
        .join('');
      const mergeNodes = visibleShadows
        .slice()
        .reverse()
        .map((_, idx) => `<feMergeNode in="s${visibleShadows.length - 1 - idx}"/>`)
        .join('');
      defs.push(
        `<filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%">${shadowChains}<feMerge>${mergeNodes}<feMergeNode in="SourceGraphic"/></feMerge></filter>`
      );
      filterAttr = ` filter="url(#${fid})"`;
    }

    const strokeAttrs = strokeAttrsFor(primaryStroke);
    const opacityAttr = node.opacity < 1 ? ` opacity="${node.opacity}"` : '';

    const extraStrokesSvg = (buildShape: (stAttr: string) => string): string =>
      visibleStrokes.length > 1
        ? visibleStrokes.slice(1).map((st) => buildShape(strokeAttrsFor(st))).join('')
        : '';

    if (node.type === 'frame' || node.type === 'group' || node.type === 'component' || node.type === 'instance') {
      let clipAttr = '';
      if (node.clipContent && node.type !== 'group') {
        defIdx += 1;
        const cid = `clip_${defIdx}`;
        defs.push(`<clipPath id="${cid}"><rect width="${node.width}" height="${node.height}" rx="${node.cornerRadius || 0}" /></clipPath>`);
        clipAttr = ` clip-path="url(#${cid})"`;
      }
      const bgRect =
        node.type !== 'group' && (fill || primaryStroke)
          ? `<rect width="${node.width}" height="${node.height}" rx="${node.cornerRadius || 0}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr} />`
          : '';
      const extraBgStrokes =
        node.type !== 'group'
          ? extraStrokesSvg(
              (st) =>
                `<rect width="${node.width}" height="${node.height}" rx="${node.cornerRadius || 0}" fill="none" ${st} />`
            )
          : '';
      const childrenSvg = node.children.map((cid) => renderNodeSvg(cid, false)).join('');
      return `<g transform="${transform}"${opacityAttr}>${bgRect}<g${clipAttr}>${childrenSvg}</g>${extraBgStrokes}</g>`;
    }

    if (node.type === 'rect') {
      const base = `<rect transform="${transform}" width="${node.width}" height="${node.height}" rx="${node.cornerRadius || 0}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}${opacityAttr} />`;
      return base + extraStrokesSvg((st) => `<rect transform="${transform}" width="${node.width}" height="${node.height}" rx="${node.cornerRadius || 0}" fill="none" ${st}${opacityAttr} />`);
    }

    if (node.type === 'ellipse') {
      const base = `<ellipse transform="${transform}" cx="${node.width / 2}" cy="${node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}${opacityAttr} />`;
      return base + extraStrokesSvg((st) => `<ellipse transform="${transform}" cx="${node.width / 2}" cy="${node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="none" ${st}${opacityAttr} />`);
    }

    if (node.type === 'line') {
      const base = `<line transform="${transform}" x1="0" y1="0" x2="${node.width}" y2="${node.height}" ${strokeAttrs}${filterAttr}${opacityAttr} />`;
      return base + extraStrokesSvg((st) => `<line transform="${transform}" x1="0" y1="0" x2="${node.width}" y2="${node.height}" ${st}${opacityAttr} />`);
    }

    if (node.type === 'polygon' || node.type === 'star') {
      const pts =
        node.type === 'polygon'
          ? getPolygonVertices(node.width, node.height, node.sides || 3)
          : getStarVertices(node.width, node.height, node.sides || 5, node.innerRadius || 0.42);
      const ptsStr = pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
      const base = `<polygon transform="${transform}" points="${ptsStr}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}${opacityAttr} />`;
      return base + extraStrokesSvg((st) => `<polygon transform="${transform}" points="${ptsStr}" fill="none" ${st}${opacityAttr} />`);
    }

    if (node.type === 'path' && node.points && node.points.length > 0) {
      const pts = node.points;
      let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
      const segs = node.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        if (p0.outX || p0.outY || p1.inX || p1.inY) {
          d += ` C ${(p0.x + (p0.outX || 0)).toFixed(2)} ${(p0.y + (p0.outY || 0)).toFixed(2)}, ${(p1.x + (p1.inX || 0)).toFixed(2)} ${(p1.y + (p1.inY || 0)).toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
        } else {
          d += ` L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
        }
      }
      if (node.closed) d += ' Z';
      const base = `<path transform="${transform}" d="${d}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}${opacityAttr} />`;
      return base + extraStrokesSvg((st) => `<path transform="${transform}" d="${d}" fill="none" ${st}${opacityAttr} />`);
    }

    if (node.type === 'text') {
      const fs = node.fontSize || 16;
      const fw = node.fontWeight || 400;
      const ff = node.fontFamily || 'IBM Plex Sans';
      const lh = fs * (node.lineHeight || 1.35);
      const anchor = node.textAlign === 'center' ? 'middle' : node.textAlign === 'right' ? 'end' : 'start';
      const ax = node.textAlign === 'center' ? node.width / 2 : node.textAlign === 'right' ? node.width : 0;
      const lines = (node.text || '').split('\n');
      const multiLineSpan = Math.max(0, lines.length - 1) * lh;
      const vAlign = node.textVerticalAlign || 'top';
      const fontAscent = fs * 0.82;
      const fontDescent = fs * 0.22;
      const capHeight = fs * 0.72;
      const firstBaselineY =
        vAlign === 'middle'
          ? (node.height - multiLineSpan + capHeight) / 2
          : vAlign === 'bottom'
            ? node.height - fontDescent - multiLineSpan
            : fontAscent;
      const tspans = lines
        .map((line, i) => `<tspan x="${ax}" y="${(firstBaselineY + i * lh).toFixed(2)}">${escapeXml(line)}</tspan>`)
        .join('');
      return `<text transform="${transform}" font-family="${escapeXml(ff)}, sans-serif" font-size="${fs}" font-weight="${fw}" text-anchor="${anchor}" fill="${fillAttr}" fill-opacity="${fillOp}"${filterAttr}${opacityAttr}>${tspans}</text>`;
    }

    if (node.type === 'image' || node.type === 'raster') {
      const href = node.type === 'raster' ? serializeRasterCanvas(node.id) || node.imageSrc : node.imageSrc;
      if (!href) return '';
      return `<image transform="${transform}" width="${node.width}" height="${node.height}" href="${href}" preserveAspectRatio="none"${filterAttr}${opacityAttr} />`;
    }

    return '';
  };

  const body = ids.map((id) => renderNodeSvg(id, true)).join('');
  const bg = !transparentBg
    ? `<rect width="${bounds.width}" height="${bounds.height}" fill="${page.background || '#FFFFFF'}" />`
    : '';
  const defsTag = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(bounds.width)}" height="${Math.ceil(bounds.height)}" viewBox="0 0 ${bounds.width.toFixed(2)} ${bounds.height.toFixed(2)}">${defsTag}${bg}${body}</svg>`;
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
  worldY: number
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
