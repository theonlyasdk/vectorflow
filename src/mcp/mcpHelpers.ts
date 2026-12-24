import { z } from 'zod';
import type { Page, ProjectDocument, SceneNode } from '../engine/types.ts';

export function jsonResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function textResult(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
  };
}

export function errorResult(message: string) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}

export function getPageOrActive(doc: ProjectDocument, pageId?: string): Page {
  if (pageId) {
    const found = doc.pages.find((p) => p.id === pageId);
    if (found) return found;
  }
  return doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0];
}

export function summarizeNodeTree(
  page: Page,
  nodeId: string,
  depth = 0,
  maxDepth = 6
): Record<string, unknown> | null {
  const n = page.nodes[nodeId];
  if (!n) return null;
  const summary: Record<string, unknown> = {
    id: n.id,
    type: n.type,
    name: n.name,
    x: n.x,
    y: n.y,
    width: n.width,
    height: n.height,
    visible: n.visible,
  };
  if (n.type === 'text' && n.text !== undefined) summary.text = n.text;
  if (n.autoLayout && n.autoLayout.mode !== 'none') summary.autoLayout = n.autoLayout.mode;
  if (n.layoutSizingHorizontal) summary.sizingH = n.layoutSizingHorizontal;
  if (n.layoutSizingVertical) summary.sizingV = n.layoutSizingVertical;
  if (n.children.length > 0 && depth < maxDepth) {
    summary.children = n.children
      .map((cid) => summarizeNodeTree(page, cid, depth + 1, maxDepth))
      .filter(Boolean);
  } else if (n.children.length > 0) {
    summary.childCount = n.children.length;
  }
  return summary;
}

/**
 * Flattens nested `children: [{ ... }]` objects into a flat array of node records
 * with string `children` IDs and `parentId` links, so AI agents can pass either
 * flat or nested JSON to `apply_layout_json`.
 */
export function flattenLayoutNodes(
  inputNodes: Record<string, unknown>[],
  defaultParentId: string | null = null
): Record<string, unknown>[] {
  const flat: Record<string, unknown>[] = [];
  let seq = 0;

  const visit = (raw: Record<string, unknown>, parentId: string | null) => {
    if (!raw || typeof raw !== 'object') return;
    seq += 1;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `tmp_${seq}`;
    const childIds: string[] = [];
    const nestedToVisit: Record<string, unknown>[] = [];

    if (Array.isArray(raw.children)) {
      for (const ch of raw.children) {
        if (typeof ch === 'string') {
          childIds.push(ch);
        } else if (ch && typeof ch === 'object') {
          const chObj = ch as Record<string, unknown>;
          const chId =
            typeof chObj.id === 'string' && chObj.id.trim()
              ? chObj.id.trim()
              : `tmp_${++seq}`;
          childIds.push(chId);
          nestedToVisit.push({ ...chObj, id: chId });
        }
      }
    }

    flat.push({
      ...raw,
      id,
      parentId: typeof raw.parentId === 'string' ? raw.parentId : parentId,
      children: childIds,
    });

    for (const childObj of nestedToVisit) {
      visit(childObj, id);
    }
  };

  for (const item of inputNodes) {
    visit(item, defaultParentId);
  }
  return flat;
}

export const blendModeSchema = z.enum([
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
]);

export const layoutSizingSchema = z.enum(['fixed', 'hug', 'fill']);

export const fillSchema = z.object({
  type: z.enum(['solid', 'linear', 'radial', 'conic', 'image']).default('solid'),
  color: z.string().default('#FFFFFF'),
  opacity: z.number().min(0).max(1).default(1),
  visible: z.boolean().default(true),
  gradientAngle: z.number().optional(),
  gradientStops: z
    .array(
      z.object({
        offset: z.number().min(0).max(1),
        color: z.string(),
        opacity: z.number().min(0).max(1).optional(),
      })
    )
    .optional(),
  imageSrc: z.string().optional(),
  colorStyleId: z.string().nullable().optional(),
});

export const effectSchema = z.object({
  type: z.enum(['layer-blur', 'background-blur', 'drop-shadow']),
  visible: z.boolean().default(true),
  radius: z.number().min(0).optional(),
  blur: z.number().min(0).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  spread: z.number().optional(),
  color: z.string().optional(),
  opacity: z.number().min(0).max(1).optional(),
});

export const pathPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  inX: z.number().optional(),
  inY: z.number().optional(),
  outX: z.number().optional(),
  outY: z.number().optional(),
  cornerType: z.enum(['sharp', 'mirror', 'asymmetric']).optional(),
});

export const constraintsSchema = z.object({
  horizontal: z.enum(['left', 'right', 'left-right', 'center', 'scale', 'distribute']),
  vertical: z.enum(['top', 'bottom', 'top-bottom', 'center', 'scale', 'distribute']),
});

export const strokeSchema = z.object({
  color: z.string(),
  width: z.number().min(0).default(1),
  opacity: z.number().min(0).max(1).default(1),
  visible: z.boolean().default(true),
  align: z.enum(['center', 'inside', 'outside']).default('center'),
  dash: z.array(z.number()).default([]),
  cap: z.enum(['butt', 'round', 'square']).default('round'),
  join: z.enum(['miter', 'round', 'bevel']).default('round'),
  colorStyleId: z.string().nullable().optional(),
});

export const shadowSchema = z.object({
  visible: z.boolean().default(true),
  x: z.number().default(0),
  y: z.number().default(4),
  blur: z.number().min(0).default(12),
  spread: z.number().default(0),
  color: z.string().default('#000000'),
  opacity: z.number().min(0).max(1).default(0.15),
});

export const autoLayoutSchema = z.object({
  mode: z.enum(['none', 'horizontal', 'vertical']),
  gap: z.number().default(12),
  counterGap: z.number().optional(),
  paddingTop: z.number().default(16),
  paddingRight: z.number().default(16),
  paddingBottom: z.number().default(16),
  paddingLeft: z.number().default(16),
  primaryAlign: z.enum(['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly']).default('start'),
  counterAlign: z.enum(['start', 'center', 'end']).default('start'),
  wrap: z.boolean().optional(),
});

