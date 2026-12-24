import { ENGINE_CONSTANTS, GuideLine, Page, Rect2D } from './types';
import { getWorldBounds, rectsIntersect } from './geom';

function collectSmartGuideTargetRects(page: Page, excludedIds: Set<string>): Rect2D[] {
  const targetRects: Rect2D[] = [];
  for (const id of Object.keys(page.nodes)) {
    if (excludedIds.has(id)) continue;
    const node = page.nodes[id];
    if (!node.visible) continue;
    // Skip descendants of excluded nodes
    let isDesc = false;
    let cur = node.parentId;
    while (cur) {
      if (excludedIds.has(cur)) {
        isDesc = true;
        break;
      }
      cur = page.nodes[cur]?.parentId ?? null;
    }
    if (isDesc) continue;
    targetRects.push(getWorldBounds(page, id));
  }
  return targetRects;
}

export interface ResizeSnapEdges {
  left: boolean;
  right: boolean;
  top: boolean;
  bottom: boolean;
}

export function computeResizeSmartGuides(
  page: Page,
  resizingIds: Set<string>,
  bounds: Rect2D,
  edges: ResizeSnapEdges,
  zoom: number,
  thresholdPx: number = ENGINE_CONSTANTS.SNAP_THRESHOLD_PX
): { dxLeft: number; dxRight: number; dyTop: number; dyBottom: number; guides: GuideLine[] } {
  const threshold = thresholdPx / zoom;
  const targetRects = collectSmartGuideTargetRects(page, resizingIds);

  const mLeft = bounds.x;
  const mRight = bounds.x + bounds.width;
  const mTop = bounds.y;
  const mBottom = bounds.y + bounds.height;

  let bestDx = 0;
  let bestDxAbs = threshold + 1;
  let bestXTarget: { pos: number; rTop: number; rBottom: number } | null = null;

  let bestDy = 0;
  let bestDyAbs = threshold + 1;
  let bestYTarget: { pos: number; rLeft: number; rRight: number } | null = null;

  for (const r of targetRects) {
    const rLeft = r.x;
    const rCx = r.x + r.width / 2;
    const rRight = r.x + r.width;
    const rTop = r.y;
    const rCy = r.y + r.height / 2;
    const rBottom = r.y + r.height;

    if (edges.left || edges.right) {
      const mVal = edges.left ? mLeft : mRight;
      for (const rVal of [rLeft, rRight, rCx]) {
        const diff = rVal - mVal;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && absDiff < bestDxAbs) {
          bestDxAbs = absDiff;
          bestDx = diff;
          bestXTarget = { pos: rVal, rTop, rBottom };
        }
      }
    }

    if (edges.top || edges.bottom) {
      const mVal = edges.top ? mTop : mBottom;
      for (const rVal of [rTop, rBottom, rCy]) {
        const diff = rVal - mVal;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && absDiff < bestDyAbs) {
          bestDyAbs = absDiff;
          bestDy = diff;
          bestYTarget = { pos: rVal, rLeft, rRight };
        }
      }
    }
  }

  for (const mg of page.guides || []) {
    if (mg.orientation === 'v' && (edges.left || edges.right)) {
      const mVal = edges.left ? mLeft : mRight;
      const diff = mg.position - mVal;
      const absDiff = Math.abs(diff);
      if (absDiff <= threshold && absDiff < bestDxAbs) {
        bestDxAbs = absDiff;
        bestDx = diff;
        bestXTarget = { pos: mg.position, rTop: mTop, rBottom: mBottom };
      }
    } else if (mg.orientation === 'h' && (edges.top || edges.bottom)) {
      const mVal = edges.top ? mTop : mBottom;
      const diff = mg.position - mVal;
      const absDiff = Math.abs(diff);
      if (absDiff <= threshold && absDiff < bestDyAbs) {
        bestDyAbs = absDiff;
        bestDy = diff;
        bestYTarget = { pos: mg.position, rLeft: mLeft, rRight: mRight };
      }
    }
  }

  const dxLeft = edges.left ? bestDx : 0;
  const dxRight = edges.right ? bestDx : 0;
  const dyTop = edges.top ? bestDy : 0;
  const dyBottom = edges.bottom ? bestDy : 0;

  const snappedLeft = mLeft + dxLeft;
  const snappedRight = mRight + dxRight;
  const snappedTop = mTop + dyTop;
  const snappedBottom = mBottom + dyBottom;

  const guides: GuideLine[] = [];
  if (bestXTarget) {
    guides.push({
      orientation: 'v',
      position: bestXTarget.pos,
      start: Math.min(snappedTop, bestXTarget.rTop),
      end: Math.max(snappedBottom, bestXTarget.rBottom),
      kind: 'align',
    });
  }
  if (bestYTarget) {
    guides.push({
      orientation: 'h',
      position: bestYTarget.pos,
      start: Math.min(snappedLeft, bestYTarget.rLeft),
      end: Math.max(snappedRight, bestYTarget.rRight),
      kind: 'align',
    });
  }

  return { dxLeft, dxRight, dyTop, dyBottom, guides };
}

export function computeSmartGuides(
  page: Page,
  movingIds: Set<string>,
  movingBounds: Rect2D,
  zoom: number,
  thresholdPx: number = ENGINE_CONSTANTS.SNAP_THRESHOLD_PX
): { dx: number; dy: number; guides: GuideLine[] } {
  const threshold = thresholdPx / zoom;
  const guides: GuideLine[] = [];

  const targetRects = collectSmartGuideTargetRects(page, movingIds);

  const mLeft = movingBounds.x;
  const mCx = movingBounds.x + movingBounds.width / 2;
  const mRight = movingBounds.x + movingBounds.width;
  const mTop = movingBounds.y;
  const mCy = movingBounds.y + movingBounds.height / 2;
  const mBottom = movingBounds.y + movingBounds.height;

  let bestDx = 0;
  let bestDxAbs = threshold + 1;
  let bestXGuide: GuideLine | null = null;

  let bestDy = 0;
  let bestDyAbs = threshold + 1;
  let bestYGuide: GuideLine | null = null;

  for (const r of targetRects) {
    const rLeft = r.x;
    const rCx = r.x + r.width / 2;
    const rRight = r.x + r.width;
    const rTop = r.y;
    const rCy = r.y + r.height / 2;
    const rBottom = r.y + r.height;

    const xPairs: [number, number][] = [
      [mLeft, rLeft],
      [mLeft, rRight],
      [mRight, rLeft],
      [mRight, rRight],
      [mCx, rCx],
    ];

    for (const [mVal, rVal] of xPairs) {
      const diff = rVal - mVal;
      const absDiff = Math.abs(diff);
      if (absDiff <= threshold && absDiff < bestDxAbs) {
        bestDxAbs = absDiff;
        bestDx = diff;
        bestXGuide = {
          orientation: 'v',
          position: rVal,
          start: Math.min(mTop, rTop),
          end: Math.max(mBottom, rBottom),
          kind: 'align',
        };
      }
    }

    const yPairs: [number, number][] = [
      [mTop, rTop],
      [mTop, rBottom],
      [mBottom, rTop],
      [mBottom, rBottom],
      [mCy, rCy],
    ];

    for (const [mVal, rVal] of yPairs) {
      const diff = rVal - mVal;
      const absDiff = Math.abs(diff);
      if (absDiff <= threshold && absDiff < bestDyAbs) {
        bestDyAbs = absDiff;
        bestDy = diff;
        bestYGuide = {
          orientation: 'h',
          position: rVal,
          start: Math.min(mLeft, rLeft),
          end: Math.max(mRight, rRight),
          kind: 'align',
        };
      }
    }
  }

  for (const mg of page.guides || []) {
    if (mg.orientation === 'v') {
      for (const mVal of [mLeft, mRight, mCx]) {
        const diff = mg.position - mVal;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && absDiff < bestDxAbs) {
          bestDxAbs = absDiff;
          bestDx = diff;
          bestXGuide = {
            orientation: 'v',
            position: mg.position,
            start: mTop,
            end: mBottom,
            kind: 'align',
          };
        }
      }
    } else {
      for (const mVal of [mTop, mBottom, mCy]) {
        const diff = mg.position - mVal;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && absDiff < bestDyAbs) {
          bestDyAbs = absDiff;
          bestDy = diff;
          bestYGuide = {
            orientation: 'h',
            position: mg.position,
            start: mLeft,
            end: mRight,
            kind: 'align',
          };
        }
      }
    }
  }

  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  // Equal-spacing horizontal detection
  const snappedRect: Rect2D = {
    x: movingBounds.x + bestDx,
    y: movingBounds.y + bestDy,
    width: movingBounds.width,
    height: movingBounds.height,
  };

  // Find nearest left and right neighbors overlapping vertically
  let nearestLeft: Rect2D | null = null;
  let nearestRight: Rect2D | null = null;
  let leftGap = Infinity;
  let rightGap = Infinity;

  for (const r of targetRects) {
    const vOverlap = r.y < snappedRect.y + snappedRect.height && r.y + r.height > snappedRect.y;
    if (!vOverlap) continue;
    if (r.x + r.width <= snappedRect.x) {
      const g = snappedRect.x - (r.x + r.width);
      if (g < leftGap) {
        leftGap = g;
        nearestLeft = r;
      }
    } else if (r.x >= snappedRect.x + snappedRect.width) {
      const g = r.x - (snappedRect.x + snappedRect.width);
      if (g < rightGap) {
        rightGap = g;
        nearestRight = r;
      }
    }
  }

  if (nearestLeft && nearestRight && leftGap < 600 && rightGap < 600) {
    const diff = (rightGap - leftGap) / 2;
    if (Math.abs(diff) <= threshold && !bestXGuide) {
      bestDx += diff;
      const avgGap = Math.round((leftGap + rightGap) / 2);
      const midY = snappedRect.y + snappedRect.height / 2;
      guides.push({
        orientation: 'h',
        position: midY,
        start: nearestLeft.x + nearestLeft.width,
        end: snappedRect.x + diff,
        distance: avgGap,
        kind: 'spacing',
      });
      guides.push({
        orientation: 'h',
        position: midY,
        start: snappedRect.x + diff + snappedRect.width,
        end: nearestRight.x,
        distance: avgGap,
        kind: 'spacing',
      });
    }
  }

  return { dx: bestDx, dy: bestDy, guides };
}

export function computeMeasureGuides(a: Rect2D, b: Rect2D): GuideLine[] {
  const guides: GuideLine[] = [];
  const aRight = a.x + a.width;
  const aBottom = a.y + a.height;
  const bRight = b.x + b.width;
  const bBottom = b.y + b.height;
  const aMidX = a.x + a.width / 2;
  const aMidY = a.y + a.height / 2;
  const bMidX = b.x + b.width / 2;
  const bMidY = b.y + b.height / 2;

  const aInsideB = a.x >= b.x && aRight <= bRight && a.y >= b.y && aBottom <= bBottom;
  const bInsideA = b.x >= a.x && bRight <= aRight && b.y >= a.y && bBottom <= aBottom;

  // Containment (e.g., child selected, hovering parent frame): show all 4 edge distances
  if (aInsideB || bInsideA) {
    const inner = aInsideB ? a : b;
    const outer = aInsideB ? b : a;
    const iRight = inner.x + inner.width;
    const iBottom = inner.y + inner.height;
    const oRight = outer.x + outer.width;
    const oBottom = outer.y + outer.height;
    const midX = inner.x + inner.width / 2;
    const midY = inner.y + inner.height / 2;

    const leftDist = Math.round(inner.x - outer.x);
    const rightDist = Math.round(oRight - iRight);
    const topDist = Math.round(inner.y - outer.y);
    const bottomDist = Math.round(oBottom - iBottom);

    if (leftDist > 0) {
      guides.push({ orientation: 'h', position: midY, start: outer.x, end: inner.x, distance: leftDist, kind: 'measure' });
    }
    if (rightDist > 0) {
      guides.push({ orientation: 'h', position: midY, start: iRight, end: oRight, distance: rightDist, kind: 'measure' });
    }
    if (topDist > 0) {
      guides.push({ orientation: 'v', position: midX, start: outer.y, end: inner.y, distance: topDist, kind: 'measure' });
    }
    if (bottomDist > 0) {
      guides.push({ orientation: 'v', position: midX, start: iBottom, end: oBottom, distance: bottomDist, kind: 'measure' });
    }
    return guides;
  }

  // Overlap band midpoints when elements share an axis span
  const vOverlapStart = Math.max(a.y, b.y);
  const vOverlapEnd = Math.min(aBottom, bBottom);
  const hasVOverlap = vOverlapEnd > vOverlapStart;
  const hLineY = hasVOverlap ? (vOverlapStart + vOverlapEnd) / 2 : aMidY;

  const hOverlapStart = Math.max(a.x, b.x);
  const hOverlapEnd = Math.min(aRight, bRight);
  const hasHOverlap = hOverlapEnd > hOverlapStart;
  const vLineX = hasHOverlap ? (hOverlapStart + hOverlapEnd) / 2 : aMidX;

  // Horizontal distance
  if (b.x >= aRight) {
    const d = Math.round(b.x - aRight);
    guides.push({
      orientation: 'h',
      position: hLineY,
      start: aRight,
      end: b.x,
      distance: d,
      kind: 'measure',
    });
    if (!hasVOverlap) {
      guides.push({
        orientation: 'v',
        position: b.x,
        start: Math.min(hLineY, bMidY < hLineY ? bBottom : b.y),
        end: Math.max(hLineY, bMidY < hLineY ? bBottom : b.y),
        kind: 'measure-ext',
      });
    }
  } else if (a.x >= bRight) {
    const d = Math.round(a.x - bRight);
    guides.push({
      orientation: 'h',
      position: hLineY,
      start: bRight,
      end: a.x,
      distance: d,
      kind: 'measure',
    });
    if (!hasVOverlap) {
      guides.push({
        orientation: 'v',
        position: bRight,
        start: Math.min(hLineY, bMidY < hLineY ? bBottom : b.y),
        end: Math.max(hLineY, bMidY < hLineY ? bBottom : b.y),
        kind: 'measure-ext',
      });
    }
  } else {
    // Overlapping horizontally: measure left edge alignment diff
    const dLeft = Math.round(Math.abs(a.x - b.x));
    if (dLeft > 0) {
      guides.push({
        orientation: 'h',
        position: hLineY,
        start: Math.min(a.x, b.x),
        end: Math.max(a.x, b.x),
        distance: dLeft,
        kind: 'measure',
      });
    }
  }

  // Vertical distance
  if (b.y >= aBottom) {
    const d = Math.round(b.y - aBottom);
    guides.push({
      orientation: 'v',
      position: vLineX,
      start: aBottom,
      end: b.y,
      distance: d,
      kind: 'measure',
    });
    if (!hasHOverlap) {
      guides.push({
        orientation: 'h',
        position: b.y,
        start: Math.min(vLineX, bMidX < vLineX ? bRight : b.x),
        end: Math.max(vLineX, bMidX < vLineX ? bRight : b.x),
        kind: 'measure-ext',
      });
    }
  } else if (a.y >= bBottom) {
    const d = Math.round(a.y - bBottom);
    guides.push({
      orientation: 'v',
      position: vLineX,
      start: bBottom,
      end: a.y,
      distance: d,
      kind: 'measure',
    });
    if (!hasHOverlap) {
      guides.push({
        orientation: 'h',
        position: bBottom,
        start: Math.min(vLineX, bMidX < vLineX ? bRight : b.x),
        end: Math.max(vLineX, bMidX < vLineX ? bRight : b.x),
        kind: 'measure-ext',
      });
    }
  } else {
    const dTop = Math.round(Math.abs(a.y - b.y));
    if (dTop > 0) {
      guides.push({
        orientation: 'v',
        position: vLineX,
        start: Math.min(a.y, b.y),
        end: Math.max(a.y, b.y),
        distance: dTop,
        kind: 'measure',
      });
    }
  }
  return guides;
}

