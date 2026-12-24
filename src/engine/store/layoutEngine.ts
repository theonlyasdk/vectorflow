import {
  AutoLayoutConfig,
  DEFAULT_CONSTRAINTS,
  LayoutConstraints,
  Page,
  SceneNode,
} from '../types';

export function reflowAutoLayoutInPage(
    page: Page,
    frameId: string,
    visited: Set<string> = new Set<string>()
  ): void {
    if (visited.has(frameId)) return;
    visited.add(frameId);

    const frame = page.nodes[frameId];
    if (!frame || !frame.autoLayout || frame.autoLayout.mode === 'none') return;
    const al: AutoLayoutConfig = frame.autoLayout;
    const visibleChildren = frame.children
      .map((cid) => page.nodes[cid])
      .filter((n): n is SceneNode => Boolean(n && n.visible));

    const isRow = al.mode === 'horizontal';
    const gap = Math.max(0, al.gap ?? 0);
    const counterGap = Math.max(0, al.counterGap ?? gap);
    const frameHugH = frame.layoutSizingHorizontal === 'hug';
    const frameHugV = frame.layoutSizingVertical === 'hug';

    if (visibleChildren.length === 0) {
      if (frameHugH) frame.width = Math.max(1, Math.round(al.paddingLeft + al.paddingRight));
      if (frameHugV) frame.height = Math.max(1, Math.round(al.paddingTop + al.paddingBottom));
      return;
    }

    // First, let hug-sized children compute their intrinsic dimensions
    for (const c of visibleChildren) {
      if (c.type === 'text' && (c.layoutSizingHorizontal === 'hug' || c.layoutSizingVertical === 'hug')) {
        const measured = measureTextHugSize(c);
        if (c.layoutSizingHorizontal === 'hug') c.width = measured.width;
        if (c.layoutSizingVertical === 'hug') c.height = measured.height;
      } else if (
        c.autoLayout &&
        c.autoLayout.mode !== 'none' &&
        (c.layoutSizingHorizontal === 'hug' || c.layoutSizingVertical === 'hug')
      ) {
        reflowAutoLayoutInPage(page, c.id, visited);
      }
    }

    const mainSizingOf = (n: SceneNode) => (isRow ? n.layoutSizingHorizontal : n.layoutSizingVertical) || 'fixed';
    const crossSizingOf = (n: SceneNode) => (isRow ? n.layoutSizingVertical : n.layoutSizingHorizontal) || 'fixed';

    // Update hug size along main axis when not wrapping (or before layout)
    if (!al.wrap) {
      const frameHugMain = isRow ? frameHugH : frameHugV;
      const frameHugCross = isRow ? frameHugV : frameHugH;

      if (frameHugMain) {
        let mainSum = 0;
        for (const c of visibleChildren) {
          mainSum += isRow ? c.width : c.height;
        }
        mainSum += gap * Math.max(0, visibleChildren.length - 1);
        const padMain = isRow ? al.paddingLeft + al.paddingRight : al.paddingTop + al.paddingBottom;
        if (isRow) frame.width = Math.max(1, Math.round(mainSum + padMain));
        else frame.height = Math.max(1, Math.round(mainSum + padMain));
      }

      if (frameHugCross) {
        let maxCross = 0;
        for (const c of visibleChildren) {
          maxCross = Math.max(maxCross, isRow ? c.height : c.width);
        }
        const padCross = isRow ? al.paddingTop + al.paddingBottom : al.paddingLeft + al.paddingRight;
        if (isRow) frame.height = Math.max(1, Math.round(maxCross + padCross));
        else frame.width = Math.max(1, Math.round(maxCross + padCross));
      }

      const contentW = Math.max(0, frame.width - al.paddingLeft - al.paddingRight);
      const contentH = Math.max(0, frame.height - al.paddingTop - al.paddingBottom);
      const availMain = isRow ? contentW : contentH;
      const availCross = isRow ? contentH : contentW;

      // Distribute Fill children along main & cross axes
      const fillMainChildren = frameHugMain
        ? []
        : visibleChildren.filter((c) => mainSizingOf(c) === 'fill');
      if (fillMainChildren.length > 0) {
        let nonFillMain = 0;
        for (const c of visibleChildren) {
          if (mainSizingOf(c) !== 'fill') {
            nonFillMain += isRow ? c.width : c.height;
          }
        }
        const totalGaps = gap * Math.max(0, visibleChildren.length - 1);
        const eachFill = Math.max(1, (availMain - nonFillMain - totalGaps) / fillMainChildren.length);
        for (const c of fillMainChildren) {
          const prevW = c.width;
          const prevH = c.height;
          if (isRow) c.width = Math.round(eachFill);
          else c.height = Math.round(eachFill);
          onChildResizedByLayout(page, c, prevW, prevH, visited);
        }
      }

      if (!frameHugCross) {
        for (const c of visibleChildren) {
          if (crossSizingOf(c) === 'fill') {
            const prevW = c.width;
            const prevH = c.height;
            if (isRow) c.height = Math.max(1, Math.round(availCross));
            else c.width = Math.max(1, Math.round(availCross));
            onChildResizedByLayout(page, c, prevW, prevH, visited);
          }
        }
      }

      // Position children
      let totalMain = 0;
      for (const c of visibleChildren) {
        totalMain += isRow ? c.width : c.height;
      }

      const nChildren = visibleChildren.length;
      let effectiveGap = gap;
      let cursor = isRow ? al.paddingLeft : al.paddingTop;
      if (al.primaryAlign === 'space-between') {
        if (nChildren > 1) {
          effectiveGap = Math.max(0, (availMain - totalMain) / (nChildren - 1));
        } else {
          cursor += (availMain - totalMain) / 2;
        }
      } else if (al.primaryAlign === 'space-around') {
        const slot = Math.max(0, (availMain - totalMain) / nChildren);
        effectiveGap = slot;
        cursor += slot / 2;
      } else if (al.primaryAlign === 'space-evenly') {
        effectiveGap = Math.max(0, (availMain - totalMain) / (nChildren + 1));
        cursor += effectiveGap;
      } else {
        const totalWithGaps = totalMain + effectiveGap * Math.max(0, nChildren - 1);
        if (al.primaryAlign === 'center') {
          cursor += (availMain - totalWithGaps) / 2;
        } else if (al.primaryAlign === 'end') {
          cursor += availMain - totalWithGaps;
        }
      }

      for (const c of visibleChildren) {
        if (isRow) {
          c.x = Math.round(cursor);
          if (al.counterAlign === 'center') {
            c.y = Math.round(al.paddingTop + (contentH - c.height) / 2);
          } else if (al.counterAlign === 'end') {
            c.y = Math.round(frame.height - al.paddingBottom - c.height);
          } else {
            c.y = Math.round(al.paddingTop);
          }
          cursor += c.width + effectiveGap;
        } else {
          c.y = Math.round(cursor);
          if (al.counterAlign === 'center') {
            c.x = Math.round(al.paddingLeft + (contentW - c.width) / 2);
          } else if (al.counterAlign === 'end') {
            c.x = Math.round(frame.width - al.paddingRight - c.width);
          } else {
            c.x = Math.round(al.paddingLeft);
          }
          cursor += c.height + effectiveGap;
        }
      }
    } else {
      // Wrap mode (flex-wrap: wrap)
      const contentW = Math.max(1, frame.width - al.paddingLeft - al.paddingRight);
      const contentH = Math.max(1, frame.height - al.paddingTop - al.paddingBottom);
      const availMain = isRow ? contentW : contentH;

      const lines: SceneNode[][] = [];
      let curLine: SceneNode[] = [];
      let curLineMain = 0;

      for (const c of visibleChildren) {
        const mSize = isRow ? c.width : c.height;
        if (curLine.length > 0 && curLineMain + gap + mSize > availMain + 0.5) {
          lines.push(curLine);
          curLine = [c];
          curLineMain = mSize;
        } else {
          curLineMain += (curLine.length > 0 ? gap : 0) + mSize;
          curLine.push(c);
        }
      }
      if (curLine.length > 0) lines.push(curLine);

      const lineCrossSizes: number[] = [];
      for (const line of lines) {
        const fillMain = line.filter((c) => mainSizingOf(c) === 'fill');
        if (fillMain.length > 0) {
          let nonFill = 0;
          for (const c of line) {
            if (mainSizingOf(c) !== 'fill') nonFill += isRow ? c.width : c.height;
          }
          const lineGaps = gap * Math.max(0, line.length - 1);
          const eachFill = Math.max(1, (availMain - nonFill - lineGaps) / fillMain.length);
          for (const c of fillMain) {
            const prevW = c.width;
            const prevH = c.height;
            if (isRow) c.width = Math.round(eachFill);
            else c.height = Math.round(eachFill);
            onChildResizedByLayout(page, c, prevW, prevH, visited);
          }
        }
        let maxCross = 0;
        for (const c of line) {
          maxCross = Math.max(maxCross, isRow ? c.height : c.width);
        }
        for (const c of line) {
          if (crossSizingOf(c) === 'fill') {
            const prevW = c.width;
            const prevH = c.height;
            if (isRow) c.height = Math.max(1, Math.round(maxCross));
            else c.width = Math.max(1, Math.round(maxCross));
            onChildResizedByLayout(page, c, prevW, prevH, visited);
          }
        }
        lineCrossSizes.push(maxCross);
      }

      const totalCross =
        lineCrossSizes.reduce((s, v) => s + v, 0) + counterGap * Math.max(0, lines.length - 1);

      if ((isRow && frameHugV) || (!isRow && frameHugH)) {
        const padCross = isRow ? al.paddingTop + al.paddingBottom : al.paddingLeft + al.paddingRight;
        if (isRow) frame.height = Math.max(1, Math.round(totalCross + padCross));
        else frame.width = Math.max(1, Math.round(totalCross + padCross));
      }

      let crossCursor = isRow ? al.paddingTop : al.paddingLeft;
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineCross = lineCrossSizes[li];
        let lineMain = 0;
        for (const c of line) lineMain += isRow ? c.width : c.height;

        const nLine = line.length;
        let lineGap = gap;
        let mainCursor = isRow ? al.paddingLeft : al.paddingTop;
        if (al.primaryAlign === 'space-between') {
          if (nLine > 1) {
            lineGap = Math.max(0, (availMain - lineMain) / (nLine - 1));
          } else {
            mainCursor += (availMain - lineMain) / 2;
          }
        } else if (al.primaryAlign === 'space-around') {
          const slot = Math.max(0, (availMain - lineMain) / nLine);
          lineGap = slot;
          mainCursor += slot / 2;
        } else if (al.primaryAlign === 'space-evenly') {
          lineGap = Math.max(0, (availMain - lineMain) / (nLine + 1));
          mainCursor += lineGap;
        } else {
          const totalWithGaps = lineMain + lineGap * Math.max(0, nLine - 1);
          if (al.primaryAlign === 'center') {
            mainCursor += (availMain - totalWithGaps) / 2;
          } else if (al.primaryAlign === 'end') {
            mainCursor += availMain - totalWithGaps;
          }
        }

        for (const c of line) {
          if (isRow) {
            c.x = Math.round(mainCursor);
            if (al.counterAlign === 'center') {
              c.y = Math.round(crossCursor + (lineCross - c.height) / 2);
            } else if (al.counterAlign === 'end') {
              c.y = Math.round(crossCursor + lineCross - c.height);
            } else {
              c.y = Math.round(crossCursor);
            }
            mainCursor += c.width + lineGap;
          } else {
            c.y = Math.round(mainCursor);
            if (al.counterAlign === 'center') {
              c.x = Math.round(crossCursor + (lineCross - c.width) / 2);
            } else if (al.counterAlign === 'end') {
              c.x = Math.round(crossCursor + lineCross - c.width);
            } else {
              c.x = Math.round(crossCursor);
            }
            mainCursor += c.height + lineGap;
          }
        }
        crossCursor += lineCross + counterGap;
      }
    }

    // Propagate hug size changes up to parent auto-layout
    if (frame.parentId && page.nodes[frame.parentId]?.autoLayout?.mode !== 'none' && !visited.has(frame.parentId)) {
      reflowAutoLayoutInPage(page, frame.parentId, visited);
    }
  }
function onChildResizedByLayout(
    page: Page,
    child: SceneNode,
    prevW: number,
    prevH: number,
    visited: Set<string>
  ): void {
    if (child.width === prevW && child.height === prevH) return;
    if (child.type === 'text' && child.layoutSizingVertical === 'hug') {
      const measured = measureTextHugSize(child, child.width);
      child.height = measured.height;
    }
    if (child.autoLayout && child.autoLayout.mode !== 'none') {
      reflowAutoLayoutInPage(page, child.id, visited);
    } else if ((child.type === 'frame' || child.type === 'component' || child.type === 'instance') && child.children.length > 0) {
      applyConstraintsToChildrenInPage(page, child.id, prevW, prevH, child.width, child.height);
    }
  }
export function applyConstraintsToChildrenInPage(
    page: Page,
    parentId: string,
    oldW: number,
    oldH: number,
    newW: number,
    newH: number
  ): void {
    const parent = page.nodes[parentId];
    if (!parent || (parent.autoLayout && parent.autoLayout.mode !== 'none')) return;
    if (oldW <= 0 || oldH <= 0) return;

    for (const cid of parent.children) {
      const child = page.nodes[cid];
      if (!child) continue;
      const c: LayoutConstraints = child.constraints || DEFAULT_CONSTRAINTS;
      const prevCW = child.width;
      const prevCH = child.height;

      const hRes = applyAxisConstraint(c.horizontal, child.x, child.width, oldW, newW);
      const vRes = applyAxisConstraint(c.vertical, child.y, child.height, oldH, newH);
      let nextW = child.type === 'line' && prevCW === 0 ? 0 : Math.max(1, Math.round(hRes.size));
      let nextH = child.type === 'line' && prevCH === 0 ? 0 : Math.max(1, Math.round(vRes.size));
      let nextX = Math.round(hRes.pos);
      let nextY = Math.round(vRes.pos);
      if (child.lockAspectRatio && prevCW > 0 && prevCH > 0 && (nextW !== prevCW || nextH !== prevCH)) {
        const aspect = prevCW / prevCH;
        const uniform = Math.min(nextW / prevCW, nextH / prevCH);
        const fixedW = Math.max(1, Math.round(prevCW * uniform));
        const fixedH = Math.max(1, Math.round(fixedW / aspect));
        nextX += Math.round((nextW - fixedW) / 2);
        nextY += Math.round((nextH - fixedH) / 2);
        nextW = fixedW;
        nextH = fixedH;
      }
      child.x = nextX;
      child.width = nextW;
      child.y = nextY;
      child.height = nextH;

      if (child.type === 'path' && child.points && (child.width !== prevCW || child.height !== prevCH)) {
        const psx = child.width / Math.max(1, prevCW);
        const psy = child.height / Math.max(1, prevCH);
        child.points = child.points.map((pt) => ({
          ...pt,
          x: Number((pt.x * psx).toFixed(2)),
          y: Number((pt.y * psy).toFixed(2)),
          inX: pt.inX !== undefined ? Number((pt.inX * psx).toFixed(2)) : undefined,
          inY: pt.inY !== undefined ? Number((pt.inY * psy).toFixed(2)) : undefined,
          outX: pt.outX !== undefined ? Number((pt.outX * psx).toFixed(2)) : undefined,
          outY: pt.outY !== undefined ? Number((pt.outY * psy).toFixed(2)) : undefined,
        }));
      }

      if ((child.width !== prevCW || child.height !== prevCH) && child.children.length > 0) {
        if (child.autoLayout && child.autoLayout.mode !== 'none') {
          reflowAutoLayoutInPage(page, child.id);
        } else if (child.type === 'frame' || child.type === 'component' || child.type === 'instance') {
          applyConstraintsToChildrenInPage(page, child.id, prevCW, prevCH, child.width, child.height);
        }
      }
    }
  }


export function applyAxisConstraint(
  mode: 'left' | 'right' | 'left-right' | 'top' | 'bottom' | 'top-bottom' | 'center' | 'scale' | 'distribute',
  origPos: number,
  origSize: number,
  oldParentSize: number,
  newParentSize: number
): { pos: number; size: number } {
  const safeOld = Math.max(1, oldParentSize);
  switch (mode) {
    case 'right':
    case 'bottom': {
      const trailing = safeOld - (origPos + origSize);
      return { pos: newParentSize - trailing - origSize, size: origSize };
    }
    case 'left-right':
    case 'top-bottom': {
      const trailing = safeOld - (origPos + origSize);
      return { pos: origPos, size: Math.max(1, newParentSize - origPos - trailing) };
    }
    case 'center': {
      const centerOffset = origPos + origSize / 2 - safeOld / 2;
      return { pos: newParentSize / 2 + centerOffset - origSize / 2, size: origSize };
    }
    case 'distribute': {
      const centerRatio = (origPos + origSize / 2) / safeOld;
      return { pos: newParentSize * centerRatio - origSize / 2, size: origSize };
    }
    case 'scale': {
      const ratio = newParentSize / safeOld;
      return { pos: origPos * ratio, size: Math.max(1, origSize * ratio) };
    }
    case 'left':
    case 'top':
    default:
      return { pos: origPos, size: origSize };
  }
}

export function clampNodeMinMax(node: SceneNode): void {
  if (typeof node.minWidth === 'number') node.width = Math.max(node.minWidth, node.width);
  if (typeof node.maxWidth === 'number') node.width = Math.min(node.maxWidth, node.width);
  if (typeof node.minHeight === 'number') node.height = Math.max(node.minHeight, node.height);
  if (typeof node.maxHeight === 'number') node.height = Math.min(node.maxHeight, node.height);
}

let measureCanvasCtx: CanvasRenderingContext2D | null = null;
export function measureTextHugSize(
  node: SceneNode,
  wrapWidth?: number
): { width: number; height: number } {
  const fontSize = node.fontSize || 16;
  const fontWeight = node.fontWeight || 400;
  const fontFamily = node.fontFamily || 'IBM Plex Sans';
  const lineHeight = node.lineHeight || 1.35;
  const lineHeightPx = fontSize * lineHeight;
  const paraSpacing = node.paragraphSpacing || 0;
  let text = node.text || '';
  if (node.textCase === 'uppercase') text = text.toUpperCase();
  else if (node.textCase === 'lowercase') text = text.toLowerCase();
  else if (node.textCase === 'capitalize') text = text.replace(/\b\w/g, (c) => c.toUpperCase());

  if (typeof document !== 'undefined' && !measureCanvasCtx) {
    const c = document.createElement('canvas');
    measureCanvasCtx = c.getContext('2d');
  }
  const ctx = measureCanvasCtx;
  if (!ctx) {
    const approxLines = Math.max(1, text.split('\n').length);
    return {
      width: Math.max(20, Math.round(text.length * fontSize * 0.58)),
      height: Math.max(fontSize, Math.round(approxLines * lineHeightPx + Math.max(0, approxLines - 1) * paraSpacing)),
    };
  }
  ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", system-ui, sans-serif`;
  const ctxWithSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in ctx) {
    ctxWithSpacing.letterSpacing = `${node.letterSpacing || 0}px`;
  }

  if ((node.layoutSizingHorizontal === 'hug' || node.textAutoResize === 'auto-width') && wrapWidth === undefined) {
    const paragraphs = text.split('\n');
    let maxW = 0;
    for (const p of paragraphs) {
      maxW = Math.max(maxW, ctx.measureText(p || ' ').width);
    }
    const paraExtra = Math.max(0, paragraphs.length - 1) * paraSpacing;
    return {
      width: Math.max(8, Math.ceil(maxW) + 2),
      height: Math.max(Math.ceil(lineHeightPx), Math.ceil(paragraphs.length * lineHeightPx + paraExtra)),
    };
  }

  const maxW = Math.max(10, wrapWidth ?? node.width);
  const paragraphs = text.split('\n');
  let lineCount = 0;
  let widest = 0;
  for (const para of paragraphs) {
    if (para === '') {
      lineCount += 1;
      continue;
    }
    const words = para.split(' ');
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      const tw = ctx.measureText(test).width;
      if (tw <= maxW || !cur) {
        cur = test;
        widest = Math.max(widest, tw);
      } else {
        lineCount += 1;
        cur = w;
        widest = Math.max(widest, ctx.measureText(w).width);
      }
    }
    if (cur) lineCount += 1;
  }
  lineCount = Math.max(1, lineCount);
  const paraExtra = Math.max(0, paragraphs.length - 1) * paraSpacing;
  return {
    width: Math.max(8, Math.ceil(widest) + 2),
    height: Math.max(Math.ceil(lineHeightPx), Math.ceil(lineCount * lineHeightPx + paraExtra)),
  };
}

