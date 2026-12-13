import { DesignStore } from './store';
import { SceneNode } from './types';

export interface SplitImageResult {
  createdIds: string[];
  partCount: number;
}

interface PixelBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  pixelCount: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for splitting.'));
    img.src = src;
  });
}

function createCroppedImageDataUrl(
  sourceCanvas: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number
): string {
  const partCanvas = document.createElement('canvas');
  partCanvas.width = Math.max(1, w);
  partCanvas.height = Math.max(1, h);
  const ctx = partCanvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(sourceCanvas, x, y, w, h, 0, 0, w, h);
  return partCanvas.toDataURL('image/png');
}

/**
 * Automatically detects disconnected non-transparent regions (islands) in a PNG
 * and splits each region into its own independent `image` SceneNode.
 */
export async function splitImageByTransparency(
  node: SceneNode,
  store: DesignStore,
  options?: {
    alphaThreshold?: number;
    minPixels?: number;
    removeOriginal?: boolean;
  }
): Promise<SplitImageResult> {
  if (!node.imageSrc) {
    throw new Error('Selected node has no image data.');
  }

  const alphaThreshold = options?.alphaThreshold ?? 12;
  const minPixels = options?.minPixels ?? 12;
  const removeOriginal = options?.removeOriginal ?? true;

  const img = await loadImageElement(node.imageSrc);
  const imgW = img.naturalWidth || Math.max(1, Math.round(node.width));
  const imgH = img.naturalHeight || Math.max(1, Math.round(node.height));

  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }
  ctx.drawImage(img, 0, 0, imgW, imgH);

  const { data } = ctx.getImageData(0, 0, imgW, imgH);
  const totalPixels = imgW * imgH;
  const visited = new Uint8Array(totalPixels);
  const boxes: PixelBox[] = [];

  // Pre-allocate BFS queue for fast connected-component discovery
  const queue = new Int32Array(totalPixels);

  for (let startIdx = 0; startIdx < totalPixels; startIdx++) {
    if (visited[startIdx]) continue;
    if (data[startIdx * 4 + 3] <= alphaThreshold) {
      visited[startIdx] = 1;
      continue;
    }

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    const startX = startIdx % imgW;
    const startY = (startIdx - startX) / imgW;
    let minX = startX;
    let maxX = startX;
    let minY = startY;
    let maxY = startY;
    let pixelCount = 0;

    while (head < tail) {
      const idx = queue[head++];
      pixelCount++;

      const x = idx % imgW;
      const y = (idx - x) / imgW;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      // 8-connected neighbors so diagonal strokes stay together
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= imgH) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= imgW) continue;
          const nIdx = ny * imgW + nx;
          if (visited[nIdx]) continue;
          visited[nIdx] = 1;
          if (data[nIdx * 4 + 3] > alphaThreshold) {
            queue[tail++] = nIdx;
          }
        }
      }
    }

    if (pixelCount >= minPixels) {
      boxes.push({ minX, minY, maxX, maxY, pixelCount });
    }
  }

  if (boxes.length === 0) {
    return { createdIds: [], partCount: 0 };
  }

  // Sort top-to-bottom, left-to-right for predictable layer order
  boxes.sort((a, b) => (a.minY !== b.minY ? a.minY - b.minY : a.minX - b.minX));

  const scaleX = node.width / imgW;
  const scaleY = node.height / imgH;

  store.beginBatch();
  const createdIds: string[] = [];

  boxes.forEach((box, idx) => {
    const cropW = box.maxX - box.minX + 1;
    const cropH = box.maxY - box.minY + 1;
    const partDataUrl = createCroppedImageDataUrl(canvas, box.minX, box.minY, cropW, cropH);
    if (!partDataUrl) return;

    const id = store.createNode(
      'image',
      node.x + box.minX * scaleX,
      node.y + box.minY * scaleY,
      Math.max(1, cropW * scaleX),
      Math.max(1, cropH * scaleY),
      {
        name: `${node.name || 'Image'} Part ${idx + 1}`,
        rotation: node.rotation,
        opacity: node.opacity,
        blendMode: node.blendMode,
        imageSrc: partDataUrl,
        naturalWidth: cropW,
        naturalHeight: cropH,
        adjustments: node.adjustments ? { ...node.adjustments } : undefined,
      },
      node.parentId
    );
    createdIds.push(id);
  });

  if (removeOriginal && createdIds.length > 0) {
    store.deleteNodes([node.id]);
  }

  if (createdIds.length > 0) {
    store.setSelection(createdIds);
  }
  store.commitBatch();

  return { createdIds, partCount: createdIds.length };
}

/**
 * Slices an image node into a uniform `rows × cols` grid of separate `image` nodes,
 * skipping completely transparent cells.
 */
export async function splitImageByGrid(
  node: SceneNode,
  store: DesignStore,
  rows: number,
  cols: number,
  removeOriginal = true
): Promise<SplitImageResult> {
  if (!node.imageSrc) {
    throw new Error('Selected node has no image data.');
  }

  const safeRows = Math.max(1, Math.min(16, Math.round(rows)));
  const safeCols = Math.max(1, Math.min(16, Math.round(cols)));

  const img = await loadImageElement(node.imageSrc);
  const imgW = img.naturalWidth || Math.max(1, Math.round(node.width));
  const imgH = img.naturalHeight || Math.max(1, Math.round(node.height));

  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }
  ctx.drawImage(img, 0, 0, imgW, imgH);

  const scaleX = node.width / imgW;
  const scaleY = node.height / imgH;

  store.beginBatch();
  const createdIds: string[] = [];
  let partIdx = 0;

  for (let r = 0; r < safeRows; r++) {
    const y0 = Math.floor((r * imgH) / safeRows);
    const y1 = Math.floor(((r + 1) * imgH) / safeRows);
    const cellH = y1 - y0;
    if (cellH <= 0) continue;

    for (let c = 0; c < safeCols; c++) {
      const x0 = Math.floor((c * imgW) / safeCols);
      const x1 = Math.floor(((c + 1) * imgW) / safeCols);
      const cellW = x1 - x0;
      if (cellW <= 0) continue;

      const cellData = ctx.getImageData(x0, y0, cellW, cellH).data;
      let hasOpaque = false;
      for (let i = 3; i < cellData.length; i += 4) {
        if (cellData[i] > 10) {
          hasOpaque = true;
          break;
        }
      }
      if (!hasOpaque) continue;

      partIdx++;
      const partDataUrl = createCroppedImageDataUrl(canvas, x0, y0, cellW, cellH);
      if (!partDataUrl) continue;

      const id = store.createNode(
        'image',
        node.x + x0 * scaleX,
        node.y + y0 * scaleY,
        Math.max(1, cellW * scaleX),
        Math.max(1, cellH * scaleY),
        {
          name: `${node.name || 'Image'} Slice ${partIdx}`,
          rotation: node.rotation,
          opacity: node.opacity,
          blendMode: node.blendMode,
          imageSrc: partDataUrl,
          naturalWidth: cellW,
          naturalHeight: cellH,
          adjustments: node.adjustments ? { ...node.adjustments } : undefined,
        },
        node.parentId
      );
      createdIds.push(id);
    }
  }

  if (removeOriginal && createdIds.length > 0) {
    store.deleteNodes([node.id]);
  }

  if (createdIds.length > 0) {
    store.setSelection(createdIds);
  }
  store.commitBatch();

  return { createdIds, partCount: createdIds.length };
}
