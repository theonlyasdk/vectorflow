import React, { useEffect, useMemo, useRef } from 'react';
import {
  buildKitColorRemap,
  instantiateKitItem,
  KitColorToken,
  KitItemDefinition,
} from '../engine/kits';
import { renderNodeTree } from '../engine/renderer';
import { Page, SceneNode } from '../engine/types';

export function renderKitItemToCanvas(
  canvas: HTMLCanvasElement,
  item: KitItemDefinition,
  cssW: number,
  cssH: number,
  pad = 10,
  colorMap?: Record<string, string>
): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  let seq = 0;
  const built = instantiateKitItem(
    item,
    item.width / 2,
    item.height / 2,
    () => `p_${++seq}`,
    colorMap
  );
  const nodes: Record<string, SceneNode> = {};
  for (const n of built.nodes) {
    nodes[n.id] = n;
  }

  const fakePage: Page = {
    id: 'preview',
    name: 'Preview',
    background: 'transparent',
    rootIds: [built.rootId],
    nodes,
    camera: { x: 0, y: 0, zoom: 1 },
  };

  const availW = Math.max(8, cssW - pad * 2);
  const availH = Math.max(8, cssH - pad * 2);
  const scale = Math.min(1, availW / Math.max(1, item.width), availH / Math.max(1, item.height));
  const ox = (cssW - item.width * scale) / 2;
  const oy = (cssH - item.height * scale) / 2;

  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  renderNodeTree(ctx, fakePage, built.rootId, null, { forExport: true });
  ctx.restore();
}

export const KitItemThumbnail: React.FC<{
  item: KitItemDefinition;
  width?: number;
  height?: number;
  tokens?: KitColorToken[];
  baseTokens?: KitColorToken[];
  colorMap?: Record<string, string>;
  className?: string;
}> = ({ item, width = 200, height = 68, tokens, baseTokens, colorMap, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const resolvedMap = useMemo(
    () => colorMap ?? buildKitColorRemap(tokens, baseTokens),
    [colorMap, tokens, baseTokens]
  );

  useEffect(() => {
    if (canvasRef.current) {
      renderKitItemToCanvas(canvasRef.current, item, width, height, 10, resolvedMap);
    }
  }, [item, width, height, resolvedMap]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className={`block pointer-events-none ${className}`}
    />
  );
};
