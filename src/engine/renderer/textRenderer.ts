import { SceneNode } from '../types';
import { hexToRgb } from '../colorUtils';
import { resolveFillStyle } from './fillAndShape';

export function getShapeTextBox(node: SceneNode): { x: number; y: number; width: number; height: number } {
  if (node.type === 'text') {
    return { x: 0, y: 0, width: node.width, height: node.height };
  }
  const padX = Math.min(16, Math.max(4, Math.round(node.width * 0.1)));
  const padY = Math.min(12, Math.max(4, Math.round(node.height * 0.08)));
  return {
    x: padX,
    y: padY,
    width: Math.max(12, node.width - padX * 2),
    height: Math.max(12, node.height - padY * 2),
  };
}

export function resolveShapeTextColor(node: SceneNode): string {
  if (node.textColor) return node.textColor;
  const visibleFill = [...node.fills].reverse().find((f) => f.visible && f.opacity >= 0.35);
  if (visibleFill) {
    const hex =
      visibleFill.type === 'solid'
        ? visibleFill.color
        : visibleFill.gradientStops?.[0]?.color;
    if (hex) {
      const { r, g, b } = hexToRgb(hex);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 145) return '#FFFFFF';
    }
  }
  return '#141518';
}

export function applyTextCaseTransform(text: string, textCase?: SceneNode['textCase']): string {
  if (!textCase || textCase === 'none') return text;
  if (textCase === 'uppercase') return text.toUpperCase();
  if (textCase === 'lowercase') return text.toLowerCase();
  if (textCase === 'capitalize') {
    return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return text;
}

export interface TextLineInfo {
  text: string;
  isParaEnd: boolean;
}

export function wrapTextLinesRich(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  noWrap = false
): TextLineInfo[] {
  const paragraphs = (text || '').split('\n');
  const lines: TextLineInfo[] = [];
  const safeMaxW = Math.max(10, maxWidth);

  for (const para of paragraphs) {
    if (para === '') {
      lines.push({ text: '', isParaEnd: true });
      continue;
    }
    if (noWrap) {
      lines.push({ text: para, isParaEnd: true });
      continue;
    }
    const words = para.split(' ');
    let curLine = '';
    for (const word of words) {
      const test = curLine ? `${curLine} ${word}` : word;
      if (ctx.measureText(test).width <= safeMaxW || !curLine) {
        curLine = test;
      } else {
        lines.push({ text: curLine, isParaEnd: false });
        curLine = word;
      }
    }
    if (curLine) lines.push({ text: curLine, isParaEnd: true });
  }
  return lines.length > 0 ? lines : [{ text: '', isParaEnd: true }];
}

export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  return wrapTextLinesRich(ctx, text, maxWidth, false).map((l) => l.text);
}


export function drawTextNode(ctx: CanvasRenderingContext2D, node: SceneNode): void {
  const isShape = node.type !== 'text';
  const box = getShapeTextBox(node);
  const fontSize = node.fontSize || (isShape ? 14 : 16);
  const fontWeight = node.fontWeight || (isShape ? 500 : 400);
  const fontFamily = node.fontFamily || 'IBM Plex Sans';
  const lineHeightPx = fontSize * (node.lineHeight || 1.35);
  const paraSpacing = node.paragraphSpacing || 0;
  const letterSpacing = node.letterSpacing || 0;

  ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", system-ui, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  const ctxWithSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in ctx) {
    ctxWithSpacing.letterSpacing = `${letterSpacing}px`;
  }

  const rawText = applyTextCaseTransform(node.text || '', node.textCase);
  const noWrap = !isShape && node.textAutoResize === 'auto-width';
  let lines = wrapTextLinesRich(ctx, rawText, box.width, noWrap);

  // Measure font metrics for cross-browser vertical alignment
  const mFull = ctx.measureText('Hg');
  const fontAscent =
    typeof mFull.fontBoundingBoxAscent === 'number' && mFull.fontBoundingBoxAscent > 0
      ? mFull.fontBoundingBoxAscent
      : fontSize * 0.82;
  const fontDescent =
    typeof mFull.fontBoundingBoxDescent === 'number' && mFull.fontBoundingBoxDescent > 0
      ? mFull.fontBoundingBoxDescent
      : fontSize * 0.22;
  const mCap = ctx.measureText('H');
  const capHeight =
    typeof mCap.actualBoundingBoxAscent === 'number' && mCap.actualBoundingBoxAscent > 0
      ? mCap.actualBoundingBoxAscent
      : fontSize * 0.72;

  // Truncate overflowing lines with ellipsis when enabled
  if (node.textTruncate && box.height > 0) {
    const maxVisibleLines = Math.max(1, Math.floor((box.height + lineHeightPx * 0.15) / lineHeightPx));
    if (lines.length > maxVisibleLines) {
      lines = lines.slice(0, maxVisibleLines);
      const last = lines[lines.length - 1];
      let trimmed = last.text;
      while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > Math.max(8, box.width)) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[lines.length - 1] = { text: `${trimmed}…`, isParaEnd: true };
    }
  }

  // Compute y-offsets per line factoring paragraphSpacing
  const yOffsets: number[] = [];
  let accY = 0;
  for (let i = 0; i < lines.length; i++) {
    yOffsets.push(accY);
    accY += lineHeightPx + (lines[i].isParaEnd && i < lines.length - 1 ? paraSpacing : 0);
  }
  const multiLineSpan = yOffsets.length > 0 ? yOffsets[yOffsets.length - 1] : 0;
  const vAlign = node.textVerticalAlign || (isShape ? 'middle' : 'top');

  let firstBaselineY: number;
  if (vAlign === 'middle') {
    firstBaselineY = box.y + (box.height - multiLineSpan + capHeight) / 2;
  } else if (vAlign === 'bottom') {
    firstBaselineY = box.y + box.height - fontDescent - multiLineSpan;
  } else {
    firstBaselineY = box.y + fontAscent;
  }

  const hAlign = node.textAlign || (isShape ? 'center' : 'left');
  ctx.textAlign = hAlign === 'justify' ? 'left' : hAlign;
  const alignX =
    hAlign === 'center' ? box.x + box.width / 2 : hAlign === 'right' ? box.x + box.width : box.x;

  const visibleFills = !isShape ? node.fills.filter((f) => f.visible) : [];
  const visibleStrokes = !isShape ? node.strokes.filter((s) => s.visible && s.width > 0) : [];
  const fillsToDraw = isShape
    ? [{ type: 'solid' as const, color: resolveShapeTextColor(node), opacity: 1, visible: true }]
    : visibleFills.length > 0
      ? visibleFills
      : [{ type: 'solid' as const, color: '#141518', opacity: 1, visible: true }];

  const renderLine = (
    lineInfo: TextLineInfo,
    y: number,
    drawWord: (str: string, x: number, baselineY: number) => void
  ) => {
    if (hAlign === 'justify' && !lineInfo.isParaEnd) {
      const words = lineInfo.text.trim().split(/\s+/);
      if (words.length > 1) {
        const wordWidths = words.map((w) => ctx.measureText(w).width);
        const totalWordsW = wordWidths.reduce((s, v) => s + v, 0);
        const spaceW = Math.max(2, (box.width - totalWordsW) / (words.length - 1));
        let curX = box.x;
        for (let wi = 0; wi < words.length; wi++) {
          drawWord(words[wi], curX, y);
          curX += wordWidths[wi] + spaceW;
        }
        return;
      }
    }
    drawWord(lineInfo.text, alignX, y);
  };

  for (const fill of fillsToDraw) {
    ctx.save();
    ctx.globalAlpha *= fill.opacity;
    ctx.fillStyle = resolveFillStyle(ctx, fill, box.width, box.height);
    for (let i = 0; i < lines.length; i++) {
      const baselineY = firstBaselineY + yOffsets[i];
      renderLine(lines[i], baselineY, (s, x, y) => ctx.fillText(s, x, y));

      if (node.textDecoration && node.textDecoration !== 'none' && lines[i].text.length > 0) {
        const lw = ctx.measureText(lines[i].text).width;
        const lineStartX =
          hAlign === 'center'
            ? box.x + box.width / 2 - lw / 2
            : hAlign === 'right'
              ? box.x + box.width - lw
              : box.x;
        const decW = hAlign === 'justify' && !lines[i].isParaEnd ? box.width : lw;
        const decY =
          node.textDecoration === 'underline'
            ? baselineY + Math.max(1.5, fontSize * 0.1)
            : baselineY - capHeight * 0.42;
        ctx.fillRect(lineStartX, decY, decW, Math.max(1, fontSize * 0.07));
      }
    }
    ctx.restore();
  }

  for (const st of visibleStrokes) {
    ctx.save();
    ctx.globalAlpha *= st.opacity;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = st.width;
    ctx.lineCap = st.cap || 'round';
    ctx.lineJoin = st.join || 'round';
    if (st.dash && st.dash.length > 0) ctx.setLineDash(st.dash);
    for (let i = 0; i < lines.length; i++) {
      const baselineY = firstBaselineY + yOffsets[i];
      renderLine(lines[i], baselineY, (s, x, y) => ctx.strokeText(s, x, y));
    }
    ctx.restore();
  }

  if ('letterSpacing' in ctx) {
    ctxWithSpacing.letterSpacing = '0px';
  }
}

