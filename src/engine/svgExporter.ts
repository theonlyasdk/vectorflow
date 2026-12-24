import { FillStyle, isTextCapableShape, Page, Rect2D, SceneNode } from './types';
import { getPolygonVertices, getSelectionBounds, getStarVertices } from './math';
import { getShapeTextBox, resolveShapeTextColor } from './renderer/textRenderer';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getExportBoundsPure(
  page: Page,
  selectedIds: string[],
  scope: 'selection' | 'page'
): { ids: string[]; bounds: Rect2D } | null {
  const ids = scope === 'selection' && selectedIds.length > 0 ? selectedIds : page.rootIds;
  if (ids.length === 0) return null;
  const bounds = getSelectionBounds(page, ids);
  if (!bounds || bounds.width < 1 || bounds.height < 1) return null;
  return { ids, bounds };
}

/**
 * Pure, DOM-free SVG document builder for both browser export and Node.js MCP export.
 */
export function buildSvgDocument(
  page: Page,
  ids: string[],
  bounds: Rect2D,
  transparentBg: boolean,
  resolveRasterSrc?: (nodeId: string) => string | null | undefined,
  docFonts?: Array<{ family: string; dataUri: string; format?: string }>
): string {
  const defs: string[] = [];
  if (docFonts && docFonts.length > 0) {
    const fontCss = docFonts
      .map(
        (f) =>
          `@font-face { font-family: "${escapeXml(f.family)}"; src: url("${f.dataUri}")${f.format ? ` format("${escapeXml(f.format)}")` : ''}; }`
      )
      .join('\n');
    defs.push(`<style>${fontCss}</style>`);
  }
  let defIdx = 0;

  const roundedRectSvgPath = (w: number, h: number, radii: [number, number, number, number]): string => {
    const maxR = Math.min(w, h) / 2;
    const [tl, tr, br, bl] = radii.map((r) => Math.max(0, Math.min(r, maxR)));
    return [
      `M ${tl} 0`,
      `H ${w - tr}`,
      tr > 0 ? `A ${tr} ${tr} 0 0 1 ${w} ${tr}` : '',
      `V ${h - br}`,
      br > 0 ? `A ${br} ${br} 0 0 1 ${w - br} ${h}` : '',
      `H ${bl}`,
      bl > 0 ? `A ${bl} ${bl} 0 0 1 0 ${h - bl}` : '',
      `V ${tl}`,
      tl > 0 ? `A ${tl} ${tl} 0 0 1 ${tl} 0` : '',
      'Z',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const makeBoxElement = (
    w: number,
    h: number,
    cornerRadius: number,
    cornerRadii: [number, number, number, number] | undefined,
    extraAttrs: string
  ): string => {
    if (cornerRadii && cornerRadii.some((r) => r > 0)) {
      return `<path d="${roundedRectSvgPath(w, h, cornerRadii)}" ${extraAttrs} />`;
    }
    return `<rect width="${w}" height="${h}" rx="${cornerRadius || 0}" ${extraAttrs} />`;
  };

  const resolveSvgFill = (
    fill: FillStyle | undefined,
    w = 100,
    h = 100
  ): { attr: string; opacity: number } => {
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
        .map(
          (s) =>
            `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${s.color}"${s.opacity !== undefined && s.opacity < 1 ? ` stop-opacity="${s.opacity}"` : ''} />`
        )
        .join('');
      defs.push(`<linearGradient id="${gid}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient>`);
      return { attr: `url(#${gid})`, opacity: fill.opacity };
    }
    if ((fill.type === 'radial' || fill.type === 'conic') && fill.gradientStops && fill.gradientStops.length >= 2) {
      defIdx += 1;
      const gid = `rgrad_${defIdx}`;
      const stops = fill.gradientStops
        .map(
          (s) =>
            `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${s.color}"${s.opacity !== undefined && s.opacity < 1 ? ` stop-opacity="${s.opacity}"` : ''} />`
        )
        .join('');
      defs.push(`<radialGradient id="${gid}" cx="50%" cy="50%" r="50%">${stops}</radialGradient>`);
      return { attr: `url(#${gid})`, opacity: fill.opacity };
    }
    if (fill.type === 'image' && fill.imageSrc) {
      defIdx += 1;
      const pid = `imgpat_${defIdx}`;
      defs.push(
        `<pattern id="${pid}" patternUnits="objectBoundingBox" width="1" height="1"><image href="${escapeXml(fill.imageSrc)}" width="${Math.max(1, w)}" height="${Math.max(1, h)}" preserveAspectRatio="xMidYMid slice" /></pattern>`
      );
      return { attr: `url(#${pid})`, opacity: fill.opacity };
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
    const { attr: fillAttr, opacity: fillOp } = resolveSvgFill(fill, node.width, node.height);
    const visibleStrokes = node.strokes.filter((s) => s.visible && s.width > 0);
    const primaryStroke = visibleStrokes[0];
    const strokeAttrsFor = (st?: typeof primaryStroke) =>
      st
        ? `stroke="${st.color}" stroke-width="${st.width}" stroke-opacity="${st.opacity}" stroke-linecap="${st.cap || 'round'}" stroke-linejoin="${st.join || 'round'}"${st.dash?.length ? ` stroke-dasharray="${st.dash.join(' ')}"` : ''}`
        : 'stroke="none"';

    const rawShadows =
      node.shadows !== undefined ? node.shadows : node.shadow ? [node.shadow] : [];
    const visibleShadows = rawShadows.filter((sh) => sh.visible);
    const hasBlur = typeof node.blur === 'number' && node.blur > 0;
    let filterAttr = '';
    if (visibleShadows.length > 0 || hasBlur) {
      defIdx += 1;
      const fid = `fx_${defIdx}`;
      const blurChain = hasBlur
        ? `<feGaussianBlur in="SourceGraphic" stdDeviation="${((node.blur ?? 0) / 2).toFixed(2)}" result="blurred"/>`
        : '';
      const srcIn = hasBlur ? 'blurred' : 'SourceGraphic';
      if (visibleShadows.length > 0) {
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
          `<filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%">${blurChain}${shadowChains}<feMerge>${mergeNodes}<feMergeNode in="${srcIn}"/></feMerge></filter>`
        );
      } else {
        defs.push(
          `<filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%">${blurChain}</filter>`
        );
      }
      filterAttr = ` filter="url(#${fid})"`;
    }

    const strokeAttrs = strokeAttrsFor(primaryStroke);
    const opacityAttr = node.opacity < 1 ? ` opacity="${node.opacity}"` : '';
    const styleParts: string[] = [];
    if (node.blendMode && node.blendMode !== 'source-over') {
      styleParts.push(`mix-blend-mode:${node.blendMode}`);
    }
    if (node.backdropBlur && node.backdropBlur > 0) {
      styleParts.push(`backdrop-filter:blur(${node.backdropBlur}px)`);
    }
    const styleAttr = styleParts.length > 0 ? ` style="${styleParts.join(';')}"` : '';

    const extraStrokesSvg = (buildShape: (stAttr: string) => string): string =>
      visibleStrokes.length > 1
        ? visibleStrokes.slice(1).map((st) => buildShape(strokeAttrsFor(st))).join('')
        : '';

    if (node.type === 'frame' || node.type === 'group' || node.type === 'component' || node.type === 'instance') {
      let clipAttr = '';
      if (node.clipContent && node.type !== 'group') {
        defIdx += 1;
        const cid = `clip_${defIdx}`;
        defs.push(
          `<clipPath id="${cid}">${makeBoxElement(node.width, node.height, node.cornerRadius, node.cornerRadii, '')}</clipPath>`
        );
        clipAttr = ` clip-path="url(#${cid})"`;
      }
      const bgRect =
        node.type !== 'group' && (fill || primaryStroke)
          ? makeBoxElement(
              node.width,
              node.height,
              node.cornerRadius,
              node.cornerRadii,
              `fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}`
            )
          : '';
      const extraBgStrokes =
        node.type !== 'group'
          ? extraStrokesSvg((st) =>
              makeBoxElement(node.width, node.height, node.cornerRadius, node.cornerRadii, `fill="none" ${st}`)
            )
          : '';
      const childrenSvg = node.children.map((cid) => renderNodeSvg(cid, false)).join('');
      return `<g transform="${transform}"${opacityAttr}${styleAttr}>${bgRect}<g${clipAttr}>${childrenSvg}</g>${extraBgStrokes}</g>`;
    }

    const buildSvgTextElement = (
      textNode: SceneNode,
      tAttr: string,
      fAttr: string,
      oAttr: string,
      sAttr: string,
      tFillAttr: string,
      tFillOp: number
    ): string => {
      const isShape = textNode.type !== 'text';
      const box = getShapeTextBox(textNode);
      const fs = textNode.fontSize || (isShape ? 14 : 16);
      const fw = textNode.fontWeight || (isShape ? 500 : 400);
      const ff = textNode.fontFamily || 'IBM Plex Sans';
      const lh = fs * (textNode.lineHeight || 1.35);
      const hAlign = textNode.textAlign || (isShape ? 'center' : 'left');
      const anchor = hAlign === 'center' ? 'middle' : hAlign === 'right' ? 'end' : 'start';
      const ax = hAlign === 'center' ? box.x + box.width / 2 : hAlign === 'right' ? box.x + box.width : box.x;
      const lines = (textNode.text || '').split('\n');
      const multiLineSpan = Math.max(0, lines.length - 1) * lh;
      const vAlign = textNode.textVerticalAlign || (isShape ? 'middle' : 'top');
      const fontAscent = fs * 0.82;
      const fontDescent = fs * 0.22;
      const capHeight = fs * 0.72;
      const firstBaselineY =
        vAlign === 'middle'
          ? box.y + (box.height - multiLineSpan + capHeight) / 2
          : vAlign === 'bottom'
            ? box.y + box.height - fontDescent - multiLineSpan
            : box.y + fontAscent;
      const tspans = lines
        .map((line, i) => `<tspan x="${ax}" y="${(firstBaselineY + i * lh).toFixed(2)}">${escapeXml(line)}</tspan>`)
        .join('');
      const lsAttr = textNode.letterSpacing ? ` letter-spacing="${textNode.letterSpacing}px"` : '';
      return `<text transform="${tAttr}" font-family="${escapeXml(ff)}, sans-serif" font-size="${fs}" font-weight="${fw}"${lsAttr} text-anchor="${anchor}" fill="${tFillAttr}" fill-opacity="${tFillOp}"${fAttr}${oAttr}${sAttr}>${tspans}</text>`;
    };

    const shapeLabelSvg = (n: SceneNode): string =>
      isTextCapableShape(n.type) && n.text && n.text.length > 0
        ? buildSvgTextElement(n, transform, '', opacityAttr, '', resolveShapeTextColor(n), 1)
        : '';

    if (node.type === 'rect') {
      const base = makeBoxElement(
        node.width,
        node.height,
        node.cornerRadius,
        node.cornerRadii,
        `transform="${transform}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}${opacityAttr}${styleAttr}`
      );
      return (
        base +
        extraStrokesSvg((st) =>
          makeBoxElement(
            node.width,
            node.height,
            node.cornerRadius,
            node.cornerRadii,
            `transform="${transform}" fill="none" ${st}${opacityAttr}`
          )
        ) +
        shapeLabelSvg(node)
      );
    }

    if (node.type === 'ellipse') {
      const base = `<ellipse transform="${transform}" cx="${node.width / 2}" cy="${node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="${fillAttr}" fill-opacity="${fillOp}" ${strokeAttrs}${filterAttr}${opacityAttr} />`;
      return base + extraStrokesSvg((st) => `<ellipse transform="${transform}" cx="${node.width / 2}" cy="${node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="none" ${st}${opacityAttr} />`) + shapeLabelSvg(node);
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
      return base + extraStrokesSvg((st) => `<polygon transform="${transform}" points="${ptsStr}" fill="none" ${st}${opacityAttr} />`) + shapeLabelSvg(node);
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
      return buildSvgTextElement(node, transform, filterAttr, opacityAttr, styleAttr, fillAttr, fillOp);
    }

    if (node.type === 'image' || node.type === 'raster') {
      const href =
        node.type === 'raster'
          ? resolveRasterSrc?.(node.id) || node.imageSrc
          : node.imageSrc;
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
