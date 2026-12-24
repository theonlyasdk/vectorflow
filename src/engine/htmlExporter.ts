import { DropShadowEffect, FillStyle, isTextCapableShape, Page, ProjectDocument, Rect2D, SceneNode } from './types';
import { getPolygonVertices, getStarVertices, getWorldBounds } from './math';
import { hexToRgb } from './colorUtils';
import { getShapeTextBox, resolveShapeTextColor } from './renderer/textRenderer';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugifyClass(name: string, fallback = 'layer'): string {
  const slug = (name || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function hexRgba(hex: string, opacity: number): string {
  if (opacity >= 0.995) return hex.toUpperCase();
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Number(opacity.toFixed(3))})`;
}

function fillCss(fill: FillStyle | undefined): string | null {
  if (!fill || !fill.visible) return null;
  if (
    (fill.type === 'linear' || fill.type === 'radial' || fill.type === 'conic') &&
    fill.gradientStops &&
    fill.gradientStops.length >= 2
  ) {
    const stops = fill.gradientStops
      .map((s) => `${hexRgba(s.color, (s.opacity ?? 1) * fill.opacity)} ${Math.round(s.offset * 100)}%`)
      .join(', ');
    if (fill.type === 'radial') return `radial-gradient(circle, ${stops})`;
    if (fill.type === 'conic') return `conic-gradient(from ${fill.gradientAngle ?? 0}deg, ${stops})`;
    return `linear-gradient(${fill.gradientAngle ?? 135}deg, ${stops})`;
  }
  if (fill.type === 'image' && fill.imageSrc) {
    return `url("${escapeHtml(fill.imageSrc)}") center/cover no-repeat`;
  }
  return hexRgba(fill.color, fill.opacity);
}

function shadowsCss(node: SceneNode): string | null {
  const raw: DropShadowEffect[] =
    node.shadows !== undefined ? node.shadows : node.shadow ? [node.shadow] : [];
  const visible = raw.filter((s) => s.visible);
  if (visible.length === 0) return null;
  return visible
    .map(
      (s) =>
        `${s.type === 'inner-shadow' ? 'inset ' : ''}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${hexRgba(s.color, s.opacity)}`
    )
    .join(', ');
}

function imageFilterCss(node: SceneNode): string | null {
  const parts: string[] = [];
  if (node.blur && node.blur > 0) parts.push(`blur(${Math.round(node.blur)}px)`);
  const adj = node.adjustments;
  if (adj) {
    if (adj.brightness) parts.push(`brightness(${(1 + adj.brightness / 100).toFixed(2)})`);
    if (adj.contrast) parts.push(`contrast(${(1 + adj.contrast / 100).toFixed(2)})`);
    if (adj.saturation) parts.push(`saturate(${(1 + adj.saturation / 100).toFixed(2)})`);
    if (adj.hue) parts.push(`hue-rotate(${Math.round(adj.hue)}deg)`);
    if (adj.blur && adj.blur > 0) parts.push(`blur(${Math.round(adj.blur)}px)`);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

function buildVectorSvgElement(
  node: SceneNode,
  cls: string,
  indent: string
): string {
  const w = Math.max(1, Math.round(node.width));
  const h = Math.max(1, Math.round(node.height));
  const fill = node.fills.find((f) => f.visible);
  const fillAttr = fill ? hexRgba(fill.color, fill.opacity) : 'none';
  const stroke = node.strokes.find((s) => s.visible && s.width > 0);
  const strokeAttrs = stroke
    ? ` stroke="${escapeHtml(hexRgba(stroke.color, stroke.opacity))}" stroke-width="${stroke.width}" stroke-linecap="${stroke.cap}" stroke-linejoin="${stroke.join}"${stroke.dash.length ? ` stroke-dasharray="${stroke.dash.join(' ')}"` : ''}`
    : '';

  let inner = '';
  if (node.type === 'line') {
    inner = `<line x1="0" y1="0" x2="${w}" y2="${h}"${strokeAttrs} />`;
  } else if (node.type === 'polygon' || node.type === 'star') {
    const pts =
      node.type === 'polygon'
        ? getPolygonVertices(w, h, node.sides || 3)
        : getStarVertices(w, h, node.sides || 5, node.innerRadius || 0.42);
    const ptsStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    inner = `<polygon points="${ptsStr}" fill="${fillAttr}"${strokeAttrs} />`;
  } else if (node.type === 'path' && node.points && node.points.length > 0) {
    const pts = node.points;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    const segs = node.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      if (p0.outX || p0.outY || p1.inX || p1.inY) {
        d += ` C ${(p0.x + (p0.outX || 0)).toFixed(1)} ${(p0.y + (p0.outY || 0)).toFixed(1)}, ${(p1.x + (p1.inX || 0)).toFixed(1)} ${(p1.y + (p1.inY || 0)).toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      } else {
        d += ` L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      }
    }
    if (node.closed) d += ' Z';
    inner = `<path d="${d}" fill="${fillAttr}"${strokeAttrs} />`;
  }

  return `${indent}<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">${inner}</svg>`;
}

/**
 * Generates a self-contained HTML5 document for the exported selection or page.
 */
export function buildHtmlDocument(
  doc: ProjectDocument,
  page: Page,
  ids: string[],
  bounds: Rect2D,
  transparentBg: boolean,
  resolveRasterSrc?: (nodeId: string) => string | null | undefined
): string {
  const rules: string[] = [];
  const usedClasses = new Map<string, number>();

  const nextClass = (node: SceneNode) => {
    const base = slugifyClass(node.name, node.type);
    const n = usedClasses.get(base) || 0;
    usedClasses.set(base, n + 1);
    return n === 0 ? `vf-${base}` : `vf-${base}-${n + 1}`;
  };

  const renderNode = (
    node: SceneNode,
    parent: SceneNode | null,
    isRoot: boolean,
    indent: string
  ): string => {
    if (!node.visible) return '';
    const cls = nextClass(node);
    const decls: string[] = [];
    const parentHasAL = Boolean(parent?.autoLayout && parent.autoLayout.mode !== 'none');
    const hasAL = Boolean(node.autoLayout && node.autoLayout.mode !== 'none');

    if (isRoot) {
      const wb = getWorldBounds(page, node.id);
      decls.push('position: absolute;');
      decls.push(`left: ${Math.round(wb.x - bounds.x)}px;`);
      decls.push(`top: ${Math.round(wb.y - bounds.y)}px;`);
    } else if (!parentHasAL) {
      decls.push('position: absolute;');
      decls.push(`left: ${Math.round(node.x)}px;`);
      decls.push(`top: ${Math.round(node.y)}px;`);
    }

    if (hasAL && node.autoLayout) {
      const al = node.autoLayout;
      decls.push('display: flex;');
      decls.push(`flex-direction: ${al.mode === 'horizontal' ? 'row' : 'column'};`);
      if (al.wrap) decls.push('flex-wrap: wrap;');
      const justify =
        al.primaryAlign === 'start'
          ? 'flex-start'
          : al.primaryAlign === 'end'
            ? 'flex-end'
            : al.primaryAlign;
      const align =
        al.counterAlign === 'start'
          ? 'flex-start'
          : al.counterAlign === 'end'
            ? 'flex-end'
            : 'center';
      decls.push(`justify-content: ${justify};`);
      decls.push(`align-items: ${align};`);
      if (al.gap > 0 && al.primaryAlign !== 'space-between' && al.primaryAlign !== 'space-around' && al.primaryAlign !== 'space-evenly') decls.push(`gap: ${al.gap}px;`);
      if (al.paddingTop || al.paddingRight || al.paddingBottom || al.paddingLeft) {
        decls.push(
          `padding: ${al.paddingTop}px ${al.paddingRight}px ${al.paddingBottom}px ${al.paddingLeft}px;`
        );
      }
    }

    if (parentHasAL && node.layoutSizingHorizontal === 'fill') {
      decls.push(parent?.autoLayout?.mode === 'horizontal' ? 'flex: 1 1 0%;' : 'width: 100%;');
    } else if (node.layoutSizingHorizontal === 'hug' && node.type !== 'text') {
      decls.push('width: fit-content;');
    } else {
      decls.push(`width: ${Math.round(node.width)}px;`);
    }

    if (parentHasAL && node.layoutSizingVertical === 'fill') {
      decls.push(parent?.autoLayout?.mode === 'vertical' ? 'flex: 1 1 0%;' : 'height: 100%;');
    } else if (node.layoutSizingVertical === 'hug' && node.type !== 'text') {
      decls.push('height: fit-content;');
    } else if (node.type !== 'text' || node.textAutoResize === 'fixed') {
      decls.push(`height: ${Math.round(node.height)}px;`);
    } else {
      decls.push(`min-height: ${Math.round(node.height)}px;`);
    }

    const transforms: string[] = [];
    if (node.rotation) transforms.push(`rotate(${Number(node.rotation.toFixed(2))}deg)`);
    if (node.flipX) transforms.push('scaleX(-1)');
    if (node.flipY) transforms.push('scaleY(-1)');
    if (transforms.length > 0) decls.push(`transform: ${transforms.join(' ')};`);
    if (node.opacity < 0.995) decls.push(`opacity: ${Number(node.opacity.toFixed(3))};`);
    if (node.blendMode && node.blendMode !== 'source-over') {
      decls.push(`mix-blend-mode: ${node.blendMode};`);
    }

    if (node.type === 'line' || node.type === 'polygon' || node.type === 'star' || node.type === 'path') {
      decls.push('overflow: visible;');
      const filter = imageFilterCss(node);
      if (filter) decls.push(`filter: ${filter};`);
      rules.push(`.${cls} {\n  ${decls.join('\n  ')}\n}`);
      const svgEl = buildVectorSvgElement(node, cls, indent);
      if (isTextCapableShape(node.type) && node.text && node.text.length > 0) {
        const box = getShapeTextBox(node);
        const fs = Math.round(node.fontSize || 14);
        const fw = node.fontWeight || 500;
        const col = resolveShapeTextColor(node);
        const vAlign = node.textVerticalAlign || 'middle';
        const hAlign = node.textAlign || 'center';
        const jc = vAlign === 'middle' ? 'center' : vAlign === 'bottom' ? 'flex-end' : 'flex-start';
        return `${indent}<div style="position:relative;display:inline-flex;">\n${svgEl}\n${indent}  <span style="position:absolute;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;display:flex;flex-direction:column;justify-content:${jc};text-align:${hAlign};font-family:'${escapeHtml(node.fontFamily || 'IBM Plex Sans')}',sans-serif;font-size:${fs}px;font-weight:${fw};line-height:${node.lineHeight || 1.35};color:${col};white-space:pre-wrap;pointer-events:none;">${escapeHtml(node.text)}</span>\n${indent}</div>`;
      }
      return svgEl;
    }

    if (node.type === 'image' || node.type === 'raster') {
      const src =
        (node.type === 'raster' && resolveRasterSrc ? resolveRasterSrc(node.id) : null) ||
        node.imageSrc ||
        '';
      if (node.cornerRadii && node.cornerRadii.some((r) => r > 0)) {
        decls.push(`border-radius: ${node.cornerRadii.map((r) => `${Math.round(r)}px`).join(' ')};`);
      } else if (node.cornerRadius > 0) {
        decls.push(`border-radius: ${Math.round(node.cornerRadius)}px;`);
      }
      decls.push('object-fit: cover;');
      decls.push('display: block;');
      const filter = imageFilterCss(node);
      if (filter) decls.push(`filter: ${filter};`);
      rules.push(`.${cls} {\n  ${decls.join('\n  ')}\n}`);
      return src
        ? `${indent}<img class="${cls}" src="${escapeHtml(src)}" alt="${escapeHtml(node.name)}" />`
        : `${indent}<div class="${cls}"></div>`;
    }

    if (node.type === 'text') {
      decls.push('margin: 0;');
      decls.push('white-space: pre-wrap;');
      decls.push('word-break: break-word;');
      if (node.textVerticalAlign === 'middle' || node.textVerticalAlign === 'bottom') {
        decls.push('display: flex;');
        decls.push('flex-direction: column;');
        decls.push(`justify-content: ${node.textVerticalAlign === 'middle' ? 'center' : 'flex-end'};`);
      }
      decls.push(`font-family: "${escapeHtml(node.fontFamily || 'Inter')}", system-ui, -apple-system, sans-serif;`);
      decls.push(`font-size: ${Math.round(node.fontSize || 16)}px;`);
      decls.push(`font-weight: ${node.fontWeight || 400};`);
      decls.push(`line-height: ${node.lineHeight || 1.35};`);
      if (node.letterSpacing) decls.push(`letter-spacing: ${node.letterSpacing}px;`);
      if (node.textAlign && node.textAlign !== 'left') decls.push(`text-align: ${node.textAlign};`);
      if (node.textDecoration === 'underline') decls.push('text-decoration: underline;');
      else if (node.textDecoration === 'strikethrough') decls.push('text-decoration: line-through;');
      if (node.textCase && node.textCase !== 'none') decls.push(`text-transform: ${node.textCase};`);
      if (node.textTruncate) {
        decls.push('overflow: hidden;');
        decls.push('text-overflow: ellipsis;');
        decls.push('white-space: nowrap;');
      }
      const fill = node.fills.find((f) => f.visible);
      if (fill) {
        if (fill.type === 'linear' || fill.type === 'radial' || fill.type === 'conic') {
          const grad = fillCss(fill);
          if (grad) {
            decls.push(`background: ${grad};`);
            decls.push('-webkit-background-clip: text;');
            decls.push('-webkit-text-fill-color: transparent;');
          }
        } else {
          decls.push(`color: ${hexRgba(fill.color, fill.opacity)};`);
        }
      }
      const filter = imageFilterCss(node);
      if (filter) decls.push(`filter: ${filter};`);
      rules.push(`.${cls} {\n  ${decls.join('\n  ')}\n}`);
      const tag = (node.fontSize || 16) >= 22 ? 'h2' : 'p';
      return `${indent}<${tag} class="${cls}">${escapeHtml(node.text || '')}</${tag}>`;
    }

    // Frame, Group, Rect, Ellipse, Component, Instance
    if (node.clipContent) decls.push('overflow: hidden;');
    if (node.type === 'ellipse') {
      decls.push('border-radius: 9999px;');
    } else if (node.cornerRadii && node.cornerRadii.some((r) => r > 0)) {
      decls.push(`border-radius: ${node.cornerRadii.map((r) => `${Math.round(r)}px`).join(' ')};`);
    } else if (node.cornerRadius > 0) {
      decls.push(`border-radius: ${Math.round(node.cornerRadius)}px;`);
    }

    if (node.type !== 'group') {
      const visibleFills = node.fills.filter((f) => f.visible);
      if (visibleFills.length > 0) {
        const layers = [...visibleFills].reverse().map(fillCss).filter(Boolean) as string[];
        if (layers.length > 0) {
          if (layers.length === 1) {
            decls.push(`background: ${layers[0]};`);
          } else {
            const normalized = layers.map((l) =>
              l.startsWith('linear-gradient') || l.startsWith('radial-gradient') || l.startsWith('conic-gradient') || l.startsWith('url(')
                ? l
                : `linear-gradient(${l}, ${l})`
            );
            decls.push(`background: ${normalized.join(', ')};`);
          }
        }
      }
    }

    const stroke = node.strokes.find((s) => s.visible && s.width > 0);
    if (stroke) {
      const col = hexRgba(stroke.color, stroke.opacity);
      decls.push(`border: ${stroke.width}px ${stroke.dash.length > 0 ? 'dashed' : 'solid'} ${col};`);
      if (stroke.align === 'outside') {
        decls.push(`outline: ${stroke.width}px ${stroke.dash.length > 0 ? 'dashed' : 'solid'} ${col};`);
        decls.pop();
      }
    }

    const sh = shadowsCss(node);
    if (sh) decls.push(`box-shadow: ${sh};`);
    const filter = imageFilterCss(node);
    if (filter) decls.push(`filter: ${filter};`);
    if (node.backdropBlur && node.backdropBlur > 0) {
      decls.push(`backdrop-filter: blur(${Math.round(node.backdropBlur)}px);`);
    }

    const hasShapeText = (node.type === 'rect' || node.type === 'ellipse') && Boolean(node.text && node.text.length > 0);
    if (hasShapeText) {
      const box = getShapeTextBox(node);
      const vAlign = node.textVerticalAlign || 'middle';
      const hAlign = node.textAlign || 'center';
      decls.push('display: flex;');
      decls.push('flex-direction: column;');
      decls.push(`justify-content: ${vAlign === 'middle' ? 'center' : vAlign === 'bottom' ? 'flex-end' : 'flex-start'};`);
      decls.push(`padding: ${box.y}px ${box.x}px;`);
      decls.push(`text-align: ${hAlign};`);
      decls.push(`font-family: "${escapeHtml(node.fontFamily || 'IBM Plex Sans')}", system-ui, -apple-system, sans-serif;`);
      decls.push(`font-size: ${Math.round(node.fontSize || 14)}px;`);
      decls.push(`font-weight: ${node.fontWeight || 500};`);
      decls.push(`line-height: ${node.lineHeight || 1.35};`);
      decls.push(`color: ${resolveShapeTextColor(node)};`);
      decls.push('white-space: pre-wrap;');
    }

    rules.push(`.${cls} {\n  ${decls.join('\n  ')}\n}`);

    const childrenMarkup = node.children
      .map((cid) => page.nodes[cid])
      .filter((c): c is SceneNode => Boolean(c))
      .map((child) => renderNode(child, node, false, `${indent}  `))
      .filter(Boolean)
      .join('\n');

    if (childrenMarkup) {
      return `${indent}<div class="${cls}">\n${childrenMarkup}\n${indent}</div>`;
    }
    if (hasShapeText) {
      return `${indent}<div class="${cls}">${escapeHtml(node.text || '')}</div>`;
    }
    return `${indent}<div class="${cls}"></div>`;
  };

  const bodyMarkup = ids
    .map((id) => page.nodes[id])
    .filter((n): n is SceneNode => Boolean(n))
    .map((n) => renderNode(n, null, true, '      '))
    .filter(Boolean)
    .join('\n');

  const fontFaces = (doc.fonts || [])
    .map(
      (f) =>
        `@font-face {\n  font-family: "${escapeHtml(f.family)}";\n  src: url("${f.dataUri}")${f.format ? ` format("${escapeHtml(f.format)}")` : ''};\n}`
    )
    .join('\n');

  const stageW = Math.max(1, Math.ceil(bounds.width));
  const stageH = Math.max(1, Math.ceil(bounds.height));
  const bgCss = transparentBg ? 'transparent' : page.background || '#FFFFFF';
  const title = escapeHtml(doc.name || 'VectorFlow Export');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        min-height: 100vh;
        background: ${transparentBg ? '#f3f4f6' : bgCss};
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: "Inter", "IBM Plex Sans", system-ui, -apple-system, sans-serif;
      }
      .vf-stage {
        position: relative;
        width: ${stageW}px;
        height: ${stageH}px;
        background: ${bgCss};
        overflow: hidden;
        flex-shrink: 0;
      }
${fontFaces ? `      ${fontFaces.split('\n').join('\n      ')}\n` : ''}${rules
    .map((r) => `      ${r.split('\n').join('\n      ')}`)
    .join('\n\n')}
    </style>
  </head>
  <body>
    <main class="vf-stage">
${bodyMarkup}
    </main>
  </body>
</html>
`;
}
