import {
  AutoLayoutConfig,
  ColorStyle,
  DropShadowEffect,
  FillStyle,
  Page,
  ProjectDocument,
  SceneNode,
  TextStyle,
} from './types';
import { getPolygonVertices, getStarVertices } from './math';
import { hexToRgb } from './colorUtils';
import { getShapeTextBox, resolveShapeTextColor } from './renderer/textRenderer';

export type CodeExportFormat = 'tailwind' | 'css' | 'react';

export interface CodeGenOptions {
  format: CodeExportFormat;
  includeChildren: boolean;
}

function sanitizeClassName(name: string, fallback = 'element'): string {
  const slug = (name || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function toPascalCase(name: string, fallback = 'Component'): string {
  const parts = (name || fallback)
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  const joined = parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('');
  return /^[0-9]/.test(joined) ? `Component${joined}` : joined;
}

function hexToRgbaCss(hex: string, opacity: number): string {
  if (opacity >= 0.995) return hex.toUpperCase();
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Number(opacity.toFixed(2))})`;
}

function fillToCssValue(fill: FillStyle | undefined): string | null {
  if (!fill || !fill.visible) return null;
  if ((fill.type === 'linear' || fill.type === 'radial' || fill.type === 'conic') && fill.gradientStops && fill.gradientStops.length >= 2) {
    const stops = fill.gradientStops
      .map((s) => `${hexToRgbaCss(s.color, (s.opacity ?? 1) * fill.opacity)} ${Math.round(s.offset * 100)}%`)
      .join(', ');
    if (fill.type === 'radial') return `radial-gradient(circle, ${stops})`;
    if (fill.type === 'conic') return `conic-gradient(from ${fill.gradientAngle ?? 0}deg, ${stops})`;
    return `linear-gradient(${fill.gradientAngle ?? 135}deg, ${stops})`;
  }
  return hexToRgbaCss(fill.color, fill.opacity);
}

function getNodeShadows(node: SceneNode): DropShadowEffect[] {
  const raw = node.shadows !== undefined ? node.shadows : node.shadow ? [node.shadow] : [];
  return raw.filter((s) => s.visible);
}

function shadowToCssValue(shadows: DropShadowEffect[]): string | null {
  if (shadows.length === 0) return null;
  return shadows
    .map(
      (s) =>
        `${s.type === 'inner-shadow' ? 'inset ' : ''}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${hexToRgbaCss(s.color, s.opacity)}`
    )
    .join(', ');
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeJsxText(str: string): string {
  return str.replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
}

function buildInlineSvgString(
  node: SceneNode,
  parent: SceneNode | null,
  indent: string,
  forJsx: boolean
): string {
  const w = Math.max(1, Math.round(node.width));
  const h = Math.max(1, Math.round(node.height));
  const fill = node.fills.find((f) => f.visible);
  const fillAttr = fill ? hexToRgbaCss(fill.color, fill.opacity) : 'none';
  const stroke = node.strokes.find((s) => s.visible && s.width > 0);
  const strokeAttrs = stroke
    ? ` stroke="${stroke.color}" strokeWidth="${stroke.width}"`
    : '';
  const strokeHtmlAttrs = stroke
    ? ` stroke="${stroke.color}" stroke-width="${stroke.width}"`
    : '';
  const sAttr = forJsx ? strokeAttrs : strokeHtmlAttrs;
  const posClasses =
    parent && (!parent.autoLayout || parent.autoLayout.mode === 'none')
      ? tailwindConstraintClasses(node, parent)
      : ['shrink-0'];
  const clsProp = forJsx ? `className="${posClasses.join(' ')}"` : `class="${posClasses.join(' ')}"`;

  let inner = '';
  if (node.type === 'line') {
    inner = `<line x1="0" y1="0" x2="${w}" y2="${h}"${sAttr} />`;
  } else if (node.type === 'polygon' || node.type === 'star') {
    const pts =
      node.type === 'polygon'
        ? getPolygonVertices(w, h, node.sides || 3)
        : getStarVertices(w, h, node.sides || 5, node.innerRadius || 0.42);
    const ptsStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    inner = `<polygon points="${ptsStr}" fill="${fillAttr}"${sAttr} />`;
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
    inner = `<path d="${d}" fill="${fillAttr}"${sAttr} />`;
  }

  return `${indent}<svg ${clsProp} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">${inner}</svg>`;
}

function tailwindSizeClasses(node: SceneNode, parent: SceneNode | null): string[] {
  const classes: string[] = [];
  const inAutoLayout = Boolean(parent?.autoLayout && parent.autoLayout.mode !== 'none');
  const isRowParent = parent?.autoLayout?.mode === 'horizontal';
  const c = !inAutoLayout && parent ? node.constraints || { horizontal: 'left', vertical: 'top' } : null;

  if (c?.horizontal === 'left-right') {
    // Stretched by left-[...] right-[...]
  } else if (inAutoLayout && node.layoutSizingHorizontal === 'fill') {
    classes.push(isRowParent ? 'flex-1 min-w-0' : 'w-full');
  } else if (node.layoutSizingHorizontal === 'hug') {
    classes.push('w-fit');
  } else {
    classes.push(`w-[${Math.round(node.width)}px]`);
  }

  if (c?.vertical === 'top-bottom') {
    // Stretched by top-[...] bottom-[...]
  } else if (inAutoLayout && node.layoutSizingVertical === 'fill') {
    classes.push(!isRowParent ? 'flex-1 min-h-0' : 'h-full');
  } else if (node.layoutSizingVertical === 'hug') {
    classes.push('h-fit');
  } else {
    classes.push(`h-[${Math.round(node.height)}px]`);
  }

  return classes;
}

function tailwindAutoLayoutClasses(al: AutoLayoutConfig): string[] {
  const classes: string[] = ['flex'];
  classes.push(al.mode === 'horizontal' ? 'flex-row' : 'flex-col');
  if (al.wrap) classes.push('flex-wrap');

  const justifyMap = {
    start: 'justify-start',
    center: 'justify-center',
    end: 'justify-end',
    'space-between': 'justify-between',
    'space-around': 'justify-around',
    'space-evenly': 'justify-evenly',
  } as const;
  classes.push(justifyMap[al.primaryAlign]);

  const alignMap = {
    start: 'items-start',
    center: 'items-center',
    end: 'items-end',
  } as const;
  classes.push(alignMap[al.counterAlign]);

  if (al.wrap && al.counterGap !== undefined && al.counterGap !== al.gap) {
    classes.push(`gap-x-[${al.mode === 'horizontal' ? al.gap : al.counterGap}px]`);
    classes.push(`gap-y-[${al.mode === 'horizontal' ? al.counterGap : al.gap}px]`);
  } else if (al.gap > 0 && al.primaryAlign !== 'space-between' && al.primaryAlign !== 'space-around' && al.primaryAlign !== 'space-evenly') {
    classes.push(`gap-[${al.gap}px]`);
  }

  const { paddingTop: pt, paddingRight: pr, paddingBottom: pb, paddingLeft: pl } = al;
  if (pt === pr && pr === pb && pb === pl) {
    if (pt > 0) classes.push(`p-[${pt}px]`);
  } else if (pt === pb && pl === pr) {
    if (pl > 0) classes.push(`px-[${pl}px]`);
    if (pt > 0) classes.push(`py-[${pt}px]`);
  } else {
    if (pt > 0) classes.push(`pt-[${pt}px]`);
    if (pr > 0) classes.push(`pr-[${pr}px]`);
    if (pb > 0) classes.push(`pb-[${pb}px]`);
    if (pl > 0) classes.push(`pl-[${pl}px]`);
  }

  return classes;
}

function tailwindConstraintClasses(node: SceneNode, parent: SceneNode): string[] {
  const classes: string[] = ['absolute'];
  const c = node.constraints || { horizontal: 'left', vertical: 'top' };
  const right = Math.round(parent.width - (node.x + node.width));
  const bottom = Math.round(parent.height - (node.y + node.height));

  if (c.horizontal === 'right') {
    classes.push(`right-[${right}px]`);
  } else if (c.horizontal === 'left-right') {
    classes.push(`left-[${Math.round(node.x)}px]`, `right-[${right}px]`);
  } else if (c.horizontal === 'center') {
    classes.push('left-1/2', '-translate-x-1/2');
  } else if (c.horizontal === 'distribute') {
    const pct = Number((((node.x + node.width / 2) / Math.max(1, parent.width)) * 100).toFixed(2));
    classes.push(`left-[${pct}%]`, '-translate-x-1/2');
  } else {
    classes.push(`left-[${Math.round(node.x)}px]`);
  }

  if (c.vertical === 'bottom') {
    classes.push(`bottom-[${bottom}px]`);
  } else if (c.vertical === 'top-bottom') {
    classes.push(`top-[${Math.round(node.y)}px]`, `bottom-[${bottom}px]`);
  } else if (c.vertical === 'center') {
    classes.push('top-1/2', '-translate-y-1/2');
  } else if (c.vertical === 'distribute') {
    const pct = Number((((node.y + node.height / 2) / Math.max(1, parent.height)) * 100).toFixed(2));
    classes.push(`top-[${pct}%]`, '-translate-y-1/2');
  } else {
    classes.push(`top-[${Math.round(node.y)}px]`);
  }
  return classes;
}

function buildTailwindClasses(
  node: SceneNode,
  parent: SceneNode | null,
  colorStyles: ColorStyle[]
): string[] {
  const classes: string[] = [];
  const isContainer =
    node.type === 'frame' || node.type === 'group' || node.type === 'component' || node.type === 'instance';
  const hasAL = Boolean(node.autoLayout && node.autoLayout.mode !== 'none');

  if (parent && (!parent.autoLayout || parent.autoLayout.mode === 'none')) {
    classes.push(...tailwindConstraintClasses(node, parent));
  } else if (isContainer && !hasAL) {
    classes.push('relative');
  }

  if (hasAL && node.autoLayout) {
    classes.push(...tailwindAutoLayoutClasses(node.autoLayout));
  }

  // Size classes (unless constrained on both edges)
  const sizeCls = tailwindSizeClasses(node, parent);
  classes.push(...sizeCls);

  if (node.clipContent) classes.push('overflow-hidden');

  if (node.type === 'ellipse') {
    classes.push('rounded-full');
  } else if (node.cornerRadii && node.cornerRadii.some((r) => r > 0)) {
    const [tl, tr, br, bl] = node.cornerRadii.map((r) => Math.round(r));
    classes.push(`rounded-tl-[${tl}px]`, `rounded-tr-[${tr}px]`, `rounded-br-[${br}px]`, `rounded-bl-[${bl}px]`);
  } else if (node.cornerRadius > 0) {
    classes.push(`rounded-[${Math.round(node.cornerRadius)}px]`);
  }

  if (node.type === 'text') {
    const ff = (node.fontFamily || 'IBM Plex Sans').replace(/\s+/g, '_');
    classes.push(`font-['${ff}']`);
    classes.push(`text-[${Math.round(node.fontSize || 16)}px]`);
    const fw = node.fontWeight || 400;
    const fwClass =
      fw === 400 ? 'font-normal' : fw === 500 ? 'font-medium' : fw === 600 ? 'font-semibold' : fw === 700 ? 'font-bold' : `font-[${fw}]`;
    classes.push(fwClass);
    if (node.lineHeight) classes.push(`leading-[${node.lineHeight}]`);
    if (node.letterSpacing) classes.push(`tracking-[${node.letterSpacing}px]`);
    if (node.textAlign === 'center') classes.push('text-center');
    else if (node.textAlign === 'right') classes.push('text-right');
    else if (node.textAlign === 'justify') classes.push('text-justify');
    if (node.textDecoration === 'underline') classes.push('underline');
    else if (node.textDecoration === 'strikethrough') classes.push('line-through');
    if (node.textCase === 'uppercase') classes.push('uppercase');
    else if (node.textCase === 'lowercase') classes.push('lowercase');
    else if (node.textCase === 'capitalize') classes.push('capitalize');
    if (node.textTruncate) classes.push('truncate');
    const fill = node.fills.find((f) => f.visible);
    if (fill) {
      classes.push(`text-[${hexToRgbaCss(fill.color, fill.opacity).replace(/\s+/g, '')}]`);
    }
  } else if (node.type !== 'group') {
    const fill = node.fills.find((f) => f.visible);
    if (fill) {
      if ((fill.type === 'linear' || fill.type === 'radial' || fill.type === 'conic') && fill.gradientStops && fill.gradientStops.length >= 2) {
        const gVal = (fillToCssValue(fill) || fill.color)
          .replace(/,\s+/g, ',')
          .replace(/\s+/g, '_');
        classes.push(`bg-[${gVal}]`);
      } else {
        const hex = hexToRgbaCss(fill.color, fill.opacity).replace(/\s+/g, '');
        classes.push(`bg-[${hex}]`);
      }
    }
  }

  const stroke = node.strokes.find((s) => s.visible && s.width > 0);
  if (stroke && node.type !== 'text') {
    classes.push(`border-[${stroke.width}px]`);
    classes.push(`border-[${hexToRgbaCss(stroke.color, stroke.opacity).replace(/\s+/g, '')}]`);
    if (stroke.dash.length > 0) classes.push('border-dashed');
  }

  const shadows = getNodeShadows(node);
  if (shadows.length > 0) {
    const sh = shadows[0];
    classes.push(
      `shadow-[${sh.x}px_${sh.y}px_${sh.blur}px_${sh.spread}px_${hexToRgbaCss(sh.color, sh.opacity).replace(/\s+/g, '')}]`
    );
  }

  if (node.opacity < 0.995) {
    classes.push(`opacity-[${Number(node.opacity.toFixed(2))}]`);
  }

  if (node.rotation) {
    classes.push(`rotate-[${Math.round(node.rotation)}deg]`);
  }
  if (node.blur && node.blur > 0) {
    classes.push(`blur-[${Math.round(node.blur)}px]`);
  }
  if (node.backdropBlur && node.backdropBlur > 0) {
    classes.push(`backdrop-blur-[${Math.round(node.backdropBlur)}px]`);
  }

  const hasShapeText = (node.type === 'rect' || node.type === 'ellipse') && Boolean(node.text && node.text.length > 0);
  if (hasShapeText) {
    const box = getShapeTextBox(node);
    const vAlign = node.textVerticalAlign || 'middle';
    const hAlign = node.textAlign || 'center';
    classes.push(
      'flex',
      'flex-col',
      vAlign === 'middle' ? 'justify-center' : vAlign === 'bottom' ? 'justify-end' : 'justify-start',
      hAlign === 'right' ? 'text-right' : hAlign === 'left' ? 'text-left' : 'text-center',
      `px-[${box.x}px]`,
      `py-[${box.y}px]`,
      `text-[${Math.round(node.fontSize || 14)}px]`,
      `text-[${resolveShapeTextColor(node)}]`
    );
  }

  return classes;
}

function renderMarkupTree(
  page: Page,
  nodeId: string,
  parent: SceneNode | null,
  colorStyles: ColorStyle[],
  includeChildren: boolean,
  forJsx: boolean,
  depth = 0
): string {
  const node = page.nodes[nodeId];
  if (!node || !node.visible) return '';
  const indent = '  '.repeat(depth);

  if (node.type === 'line' || node.type === 'polygon' || node.type === 'star' || node.type === 'path') {
    return buildInlineSvgString(node, parent, indent, forJsx);
  }

  const classes = buildTailwindClasses(node, parent, colorStyles);
  const classAttr = forJsx ? `className="${classes.join(' ')}"` : `class="${classes.join(' ')}"`;

  if (node.type === 'text') {
    const tag = (node.fontSize || 16) >= 22 ? 'h2' : 'p';
    const raw = node.text || '';
    const content = forJsx ? escapeJsxText(raw) : escapeHtmlText(raw);
    return `${indent}<${tag} ${classAttr}>${content}</${tag}>`;
  }

  if (node.type === 'image' || node.type === 'raster') {
    const alt = node.name.replace(/"/g, '&quot;');
    const src = node.imageSrc && node.imageSrc.length < 180 ? node.imageSrc : '/asset.png';
    return `${indent}<img src="${src}" alt="${alt}" ${classAttr} />`;
  }

  const isButton = /btn|button/i.test(node.name);
  const tag = isButton ? 'button' : 'div';
  const typeAttr = isButton ? ' type="button"' : '';

  if (!includeChildren || node.children.length === 0) {
    if ((node.type === 'rect' || node.type === 'ellipse') && node.text && node.text.length > 0) {
      const content = forJsx ? escapeJsxText(node.text) : escapeHtmlText(node.text);
      return `${indent}<${tag}${typeAttr} ${classAttr}>${content}</${tag}>`;
    }
    return `${indent}<${tag}${typeAttr} ${classAttr} />`;
  }

  const childrenMarkup = node.children
    .map((cid) => renderMarkupTree(page, cid, node, colorStyles, true, forJsx, depth + 1))
    .filter(Boolean)
    .join('\n');

  if (!childrenMarkup) {
    return `${indent}<${tag}${typeAttr} ${classAttr} />`;
  }
  return `${indent}<${tag}${typeAttr} ${classAttr}>\n${childrenMarkup}\n${indent}</${tag}>`;
}

function buildCssOutput(
  doc: ProjectDocument,
  page: Page,
  rootNode: SceneNode,
  includeChildren: boolean
): string {
  const colorStyles = doc.colorStyles || [];
  const textStyles = doc.textStyles || [];
  const rules: string[] = [];
  const usedNames = new Map<string, number>();

  const uniqueClass = (name: string) => {
    const base = sanitizeClassName(name);
    const count = usedNames.get(base) || 0;
    usedNames.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  // Emit CSS custom properties if document has Local Color Styles
  if (colorStyles.length > 0) {
    const vars = colorStyles
      .map((cs) => `  --color-${sanitizeClassName(cs.name)}: ${cs.lightHex};`)
      .join('\n');
    const darkVars = colorStyles
      .map((cs) => `  --color-${sanitizeClassName(cs.name)}: ${cs.darkHex};`)
      .join('\n');
    rules.push(`:root {\n${vars}\n}`);
    rules.push(`[data-theme="dark"] {\n${darkVars}\n}`);
  }

  const visit = (node: SceneNode, parent: SceneNode | null) => {
    if (!node.visible) return;
    const cls = uniqueClass(node.name);
    const decls: string[] = [];

    const hasAL = Boolean(node.autoLayout && node.autoLayout.mode !== 'none');
    if (parent && (!parent.autoLayout || parent.autoLayout.mode === 'none')) {
      decls.push('position: absolute;');
      const c = node.constraints || { horizontal: 'left', vertical: 'top' };
      const right = Math.round(parent.width - (node.x + node.width));
      const bottom = Math.round(parent.height - (node.y + node.height));
      if (c.horizontal === 'right') decls.push(`right: ${right}px;`);
      else if (c.horizontal === 'left-right') {
        decls.push(`left: ${Math.round(node.x)}px;`);
        decls.push(`right: ${right}px;`);
      } else if (c.horizontal === 'center') {
        decls.push('left: 50%;');
      } else if (c.horizontal === 'distribute') {
        const pct = Number((((node.x + node.width / 2) / Math.max(1, parent.width)) * 100).toFixed(2));
        decls.push(`left: calc(${pct}% - ${Math.round(node.width / 2)}px);`);
      } else {
        decls.push(`left: ${Math.round(node.x)}px;`);
      }
      if (c.vertical === 'bottom') decls.push(`bottom: ${bottom}px;`);
      else if (c.vertical === 'top-bottom') {
        decls.push(`top: ${Math.round(node.y)}px;`);
        decls.push(`bottom: ${bottom}px;`);
      } else if (c.vertical === 'center') {
        decls.push('top: 50%;');
      } else if (c.vertical === 'distribute') {
        const pct = Number((((node.y + node.height / 2) / Math.max(1, parent.height)) * 100).toFixed(2));
        decls.push(`top: calc(${pct}% - ${Math.round(node.height / 2)}px);`);
      } else {
        decls.push(`top: ${Math.round(node.y)}px;`);
      }
    } else if (!hasAL && node.children.length > 0) {
      decls.push('position: relative;');
    }

    if (hasAL && node.autoLayout) {
      const al = node.autoLayout;
      decls.push('display: flex;');
      decls.push(`flex-direction: ${al.mode === 'horizontal' ? 'row' : 'column'};`);
      if (al.wrap) decls.push('flex-wrap: wrap;');
      const justify = al.primaryAlign === 'start' ? 'flex-start' : al.primaryAlign === 'end' ? 'flex-end' : al.primaryAlign;
      const align = al.counterAlign === 'start' ? 'flex-start' : al.counterAlign === 'end' ? 'flex-end' : 'center';
      decls.push(`justify-content: ${justify};`);
      decls.push(`align-items: ${align};`);
      if (al.wrap && al.counterGap !== undefined && al.counterGap !== al.gap) {
        decls.push(`gap: ${al.mode === 'horizontal' ? `${al.counterGap}px ${al.gap}px` : `${al.gap}px ${al.counterGap}px`};`);
      } else if (al.gap > 0) {
        decls.push(`gap: ${al.gap}px;`);
      }
      if (al.paddingTop || al.paddingRight || al.paddingBottom || al.paddingLeft) {
        decls.push(`padding: ${al.paddingTop}px ${al.paddingRight}px ${al.paddingBottom}px ${al.paddingLeft}px;`);
      }
    }

    const inAL = Boolean(parent?.autoLayout && parent.autoLayout.mode !== 'none');
    if (inAL && node.layoutSizingHorizontal === 'fill') {
      decls.push(parent?.autoLayout?.mode === 'horizontal' ? 'flex: 1 1 0%;' : 'width: 100%;');
    } else if (node.layoutSizingHorizontal === 'hug') {
      decls.push('width: fit-content;');
    } else {
      decls.push(`width: ${Math.round(node.width)}px;`);
    }

    if (inAL && node.layoutSizingVertical === 'fill') {
      decls.push(parent?.autoLayout?.mode === 'vertical' ? 'flex: 1 1 0%;' : 'height: 100%;');
    } else if (node.layoutSizingVertical === 'hug') {
      decls.push('height: fit-content;');
    } else {
      decls.push(`height: ${Math.round(node.height)}px;`);
    }

    if (node.clipContent) decls.push('overflow: hidden;');
    if (node.type === 'ellipse') decls.push('border-radius: 9999px;');
    else if (node.cornerRadii && node.cornerRadii.some((r) => r > 0)) {
      decls.push(`border-radius: ${node.cornerRadii.map((r) => `${Math.round(r)}px`).join(' ')};`);
    } else if (node.cornerRadius > 0) decls.push(`border-radius: ${Math.round(node.cornerRadius)}px;`);

    if (node.type === 'text') {
      const ts = node.textStyleId ? textStyles.find((t) => t.id === node.textStyleId) : null;
      if (ts) decls.push(`/* Text Style: ${ts.name} */`);
      decls.push(`font-family: "${node.fontFamily || 'IBM Plex Sans'}", system-ui, sans-serif;`);
      decls.push(`font-size: ${Math.round(node.fontSize || 16)}px;`);
      decls.push(`font-weight: ${node.fontWeight || 400};`);
      decls.push(`line-height: ${node.lineHeight || 1.35};`);
      if (node.letterSpacing) decls.push(`letter-spacing: ${node.letterSpacing}px;`);
      if (node.paragraphSpacing) decls.push(`/* paragraph-spacing: ${node.paragraphSpacing}px */`);
      if (node.textAlign && node.textAlign !== 'left') decls.push(`text-align: ${node.textAlign};`);
      if (node.textDecoration === 'underline') decls.push('text-decoration: underline;');
      else if (node.textDecoration === 'strikethrough') decls.push('text-decoration: line-through;');
      if (node.textCase && node.textCase !== 'none') decls.push(`text-transform: ${node.textCase};`);
      if (node.textTruncate) decls.push('overflow: hidden; text-overflow: ellipsis; white-space: nowrap;');
      const fill = node.fills.find((f) => f.visible);
      if (fill) {
        const cs = fill.colorStyleId ? colorStyles.find((c) => c.id === fill.colorStyleId) : null;
        decls.push(`color: ${cs ? `var(--color-${sanitizeClassName(cs.name)}, ${fill.color})` : hexToRgbaCss(fill.color, fill.opacity)};`);
      }
    } else if (node.type !== 'group') {
      const fill = node.fills.find((f) => f.visible);
      const bgVal = fillToCssValue(fill);
      if (bgVal && fill) {
        const cs = fill.type === 'solid' && fill.colorStyleId ? colorStyles.find((c) => c.id === fill.colorStyleId) : null;
        decls.push(`background: ${cs ? `var(--color-${sanitizeClassName(cs.name)}, ${bgVal})` : bgVal};`);
      }
    }

    const stroke = node.strokes.find((s) => s.visible && s.width > 0);
    if (stroke && node.type !== 'text') {
      const cs = stroke.colorStyleId ? colorStyles.find((c) => c.id === stroke.colorStyleId) : null;
      const col = cs ? `var(--color-${sanitizeClassName(cs.name)}, ${stroke.color})` : hexToRgbaCss(stroke.color, stroke.opacity);
      decls.push(`border: ${stroke.width}px ${stroke.dash.length > 0 ? 'dashed' : 'solid'} ${col};`);
    }

    const sh = shadowToCssValue(getNodeShadows(node));
    if (sh) decls.push(`box-shadow: ${sh};`);
    if (node.opacity < 0.995) decls.push(`opacity: ${Number(node.opacity.toFixed(2))};`);
    if (node.rotation) decls.push(`transform: rotate(${Math.round(node.rotation)}deg);`);
    if (node.blur && node.blur > 0) decls.push(`filter: blur(${Math.round(node.blur)}px);`);
    if (node.backdropBlur && node.backdropBlur > 0) decls.push(`backdrop-filter: blur(${Math.round(node.backdropBlur)}px);`);

    rules.push(`.${cls} {\n  ${decls.join('\n  ')}\n}`);

    if (includeChildren) {
      for (const cid of node.children) {
        const child = page.nodes[cid];
        if (child) visit(child, node);
      }
    }
  };

  visit(rootNode, rootNode.parentId ? page.nodes[rootNode.parentId] || null : null);

  // Build matching HTML markup with text content alongside CSS
  const usedHtmlCls = new Set<string>();
  const buildHtml = (node: SceneNode, indent = ''): string => {
    if (!node.visible) return '';
    let cls = sanitizeClassName(node.name, node.type);
    if (usedHtmlCls.has(cls)) cls = `${cls}-${node.id.slice(-4)}`;
    usedHtmlCls.add(cls);
    if (node.type === 'text') {
      const tag = (node.fontSize || 16) >= 20 ? 'h2' : 'p';
      return `${indent}<${tag} class="${cls}">${escapeHtmlText(node.text || '')}</${tag}>`;
    }
    if ((node.type === 'rect' || node.type === 'ellipse') && node.text && node.text.length > 0) {
      return `${indent}<div class="${cls}">${escapeHtmlText(node.text)}</div>`;
    }
    if (includeChildren && node.children.length > 0) {
      const inner = node.children
        .map((cid) => page.nodes[cid])
        .filter((c): c is SceneNode => Boolean(c))
        .map((c) => buildHtml(c, `${indent}  `))
        .filter(Boolean)
        .join('\n');
      return `${indent}<div class="${cls}">\n${inner}\n${indent}</div>`;
    }
    return `${indent}<div class="${cls}"></div>`;
  };

  const html = buildHtml(rootNode);
  return `<!-- HTML -->\n${html}\n\n/* CSS */\n${rules.join('\n\n')}`;
}

export function generateCodeForSelection(
  doc: ProjectDocument,
  page: Page,
  selectedIds: string[],
  options: CodeGenOptions
): string {
  if (selectedIds.length === 0) return '';
  const primary = page.nodes[selectedIds[0]];
  if (!primary) return '';

  const colorStyles = doc.colorStyles || [];
  const parent = primary.parentId ? page.nodes[primary.parentId] || null : null;

  if (options.format === 'css') {
    return buildCssOutput(doc, page, primary, options.includeChildren);
  }

  if (options.format === 'tailwind') {
    return selectedIds
      .map((id) => {
        const n = page.nodes[id];
        if (!n) return '';
        const p = n.parentId ? page.nodes[n.parentId] || null : null;
        return renderMarkupTree(page, id, p, colorStyles, options.includeChildren, false, 0);
      })
      .filter(Boolean)
      .join('\n');
  }

  // React JSX component
  const compName = toPascalCase(primary.name, 'DesignComponent');
  const body = renderMarkupTree(page, primary.id, parent, colorStyles, options.includeChildren, true, 2);
  return `import React from 'react';\n\nexport function ${compName}() {\n  return (\n${body}\n  );\n}`;
}
