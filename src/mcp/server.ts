import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Resvg } from '@resvg/resvg-js';
import { z } from 'zod';
import { generateCodeForSelection } from '../engine/codeGen.ts';
import {
  buildKitColorRemap,
  BUILTIN_KITS,
  COLOR_PALETTE_PRESETS,
  type KitColorToken,
  type KitDefinition,
  type KitItemDefinition,
  type KitNodeBlueprint,
} from '../engine/kits/index.ts';
import { getPolygonVertices, getSelectionBounds, getStarVertices } from '../engine/math.ts';
import { buildLucideIconSvg, listAvailableIcons } from './iconCatalog.ts';
import {
  assertNoUnknownNodeKeys,
  KIT_SCHEMA_TS,
  normalizeFills,
  normalizeGeneratedKit,
  normalizeGeneratedPage,
  normalizeModifiedNodes,
  normalizePoints,
  normalizeShadows,
  normalizeStrokes,
  PROJECT_SCHEMA_TS,
} from '../engine/schemaDoc.ts';
import { createUid } from '../engine/store.ts';
import { buildSvgDocument, getExportBoundsPure } from '../engine/svgExporter.ts';
import { parseSvgPathToPoints, parseSvgToNodes } from '../engine/svgPathParser.ts';
import type {
  AutoLayoutConfig,
  LayoutConstraints,
  NodeEffect,
  Page,
  PathPoint,
  ProjectDocument,
  SceneNode,
} from '../engine/types.ts';
import type { VectorFlowBridge } from './bridge.ts';
import { generateComposeCode, generateSwiftUiCode } from './mobileCodeGen.ts';

function jsonResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function textResult(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
  };
}

function errorResult(message: string) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}

function getPageOrActive(doc: ProjectDocument, pageId?: string): Page {
  if (pageId) {
    const found = doc.pages.find((p) => p.id === pageId);
    if (found) return found;
  }
  return doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0];
}

function summarizeNodeTree(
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
function flattenLayoutNodes(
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

const blendModeSchema = z.enum([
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

const layoutSizingSchema = z.enum(['fixed', 'hug', 'fill']);

const fillSchema = z.object({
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

const effectSchema = z.object({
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

const pathPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  inX: z.number().optional(),
  inY: z.number().optional(),
  outX: z.number().optional(),
  outY: z.number().optional(),
  cornerType: z.enum(['sharp', 'mirror', 'asymmetric']).optional(),
});

const constraintsSchema = z.object({
  horizontal: z.enum(['left', 'right', 'left-right', 'center', 'scale']),
  vertical: z.enum(['top', 'bottom', 'top-bottom', 'center', 'scale']),
});

const strokeSchema = z.object({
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

const shadowSchema = z.object({
  visible: z.boolean().default(true),
  x: z.number().default(0),
  y: z.number().default(4),
  blur: z.number().min(0).default(12),
  spread: z.number().default(0),
  color: z.string().default('#000000'),
  opacity: z.number().min(0).max(1).default(0.15),
});

const autoLayoutSchema = z.object({
  mode: z.enum(['none', 'horizontal', 'vertical']),
  gap: z.number().default(12),
  counterGap: z.number().optional(),
  paddingTop: z.number().default(16),
  paddingRight: z.number().default(16),
  paddingBottom: z.number().default(16),
  paddingLeft: z.number().default(16),
  primaryAlign: z.enum(['start', 'center', 'end', 'space-between']).default('start'),
  counterAlign: z.enum(['start', 'center', 'end']).default('start'),
  wrap: z.boolean().optional(),
});

export function createVectorFlowMcpServer(bridge: VectorFlowBridge): McpServer {
  const server = new McpServer({
    name: 'vectorflow',
    version: '1.1.0',
  });

  /* ---------------------------------------------------------------------- */
  /* 1. Visual Render & Inspection Tools                                    */
  /* ---------------------------------------------------------------------- */

  server.registerTool(
    'render',
    {
      description:
        'Render the active page or specific node IDs to a PNG image so you can visually inspect your layout.',
      inputSchema: {
        pageId: z.string().optional(),
        nodeIds: z.array(z.string()).optional(),
        scale: z.number().min(0.5).max(4).default(1),
        transparentBg: z.boolean().default(false),
      },
    },
    async ({ pageId, nodeIds, scale, transparentBg }) => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const target = getExportBoundsPure(
        page,
        nodeIds || [],
        nodeIds && nodeIds.length > 0 ? 'selection' : 'page'
      );
      if (!target) {
        return errorResult('Nothing to render (page is empty or selected nodes have zero bounds).');
      }
      const svg = buildSvgDocument(page, target.ids, target.bounds, transparentBg, undefined, doc.fonts);
      const fontFiles: string[] = [];
      if (doc.fonts && doc.fonts.length > 0) {
        const fontDir = path.join(process.cwd(), '.vectorflow', 'fonts');
        if (!fs.existsSync(fontDir)) fs.mkdirSync(fontDir, { recursive: true });
        for (const f of doc.fonts) {
          const m = f.dataUri.match(/^data:[^;]+;base64,(.+)$/);
          if (!m) continue;
          const ext = f.format === 'truetype' ? 'ttf' : f.format === 'opentype' ? 'otf' : f.format === 'woff' ? 'woff' : 'woff2';
          const safeName = f.family.replace(/[^a-zA-Z0-9_-]+/g, '_');
          const outPath = path.join(fontDir, `${safeName}.${ext}`);
          if (!fs.existsSync(outPath)) {
            fs.writeFileSync(outPath, Buffer.from(m[1], 'base64'));
          }
          fontFiles.push(outPath);
        }
      }
      const resvg = new Resvg(svg, {
        fitTo: { mode: 'zoom', value: scale },
        ...(fontFiles.length > 0 ? { font: { fontFiles, loadSystemFonts: true } } : {}),
      });
      const rendered = resvg.render();
      const pngBuffer = rendered.asPng();
      return {
        content: [
          {
            type: 'image' as const,
            data: Buffer.from(pngBuffer).toString('base64'),
            mimeType: 'image/png',
          },
          {
            type: 'text' as const,
            text: JSON.stringify({
              pageId: page.id,
              width: rendered.width,
              height: rendered.height,
              scale,
              nodeIds: target.ids,
            }),
          },
        ],
      };
    }
  );

  server.registerTool(
    'get_document_overview',
    {
      description:
        'Get an overview of the active VectorFlow project: document name, pages, active page ID, selection, node counts, color/text styles, and sync mode.',
      inputSchema: {},
    },
    async () => {
      const { doc, rev, selectedIds, mode } = await bridge.readDoc();
      return jsonResult({
        syncMode: mode,
        rev,
        name: doc.name,
        activePageId: doc.activePageId,
        selectedIds,
        updatedAt: doc.updatedAt,
        pages: doc.pages.map((p) => ({
          id: p.id,
          name: p.name,
          background: p.background,
          camera: p.camera,
          rootCount: p.rootIds.length,
          totalNodes: Object.keys(p.nodes).length,
          prototypeStartFrameId: p.prototypeStartFrameId ?? null,
        })),
        colorStyles: doc.colorStyles ?? [],
        textStyles: doc.textStyles ?? [],
      });
    }
  );

  server.registerTool(
    'get_page_json',
    {
      description:
        'Return the full Page JSON (rootIds, nodes, background, camera) for a single page, matching the shape accepted by apply_layout_json.',
      inputSchema: {
        pageId: z.string().optional().describe('Target page ID; defaults to activePageId'),
      },
    },
    async ({ pageId }) => {
      const { doc, rev, mode } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      return jsonResult({ syncMode: mode, rev, page });
    }
  );

  server.registerTool(
    'get_page_tree',
    {
      description:
        'Inspect the hierarchical layer tree of a VectorFlow page (defaults to the active page).',
      inputSchema: {
        pageId: z.string().optional().describe('Target page ID; defaults to activePageId'),
        parentId: z
          .string()
          .optional()
          .describe('Optional parent node ID to inspect a subtree instead of the full page'),
        maxDepth: z.number().int().min(1).max(12).default(6),
      },
    },
    async ({ pageId, parentId, maxDepth }) => {
      const { doc, rev, mode } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const roots = parentId
        ? page.nodes[parentId]
          ? [parentId]
          : []
        : page.rootIds;
      if (parentId && roots.length === 0) {
        return errorResult(`Parent node "${parentId}" not found on page "${page.id}".`);
      }
      return jsonResult({
        syncMode: mode,
        rev,
        pageId: page.id,
        pageName: page.name,
        background: page.background,
        camera: page.camera,
        tree: roots.map((id) => summarizeNodeTree(page, id, 0, maxDepth)).filter(Boolean),
      });
    }
  );

  server.registerTool(
    'get_node_details',
    {
      description: 'Get full JSON properties for one or more node IDs.',
      inputSchema: {
        nodeIds: z.array(z.string()).min(1),
        pageId: z.string().optional(),
      },
    },
    async ({ nodeIds, pageId }) => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const nodes: Record<string, SceneNode> = {};
      const missing: string[] = [];
      for (const id of nodeIds) {
        if (page.nodes[id]) nodes[id] = page.nodes[id];
        else missing.push(id);
      }
      return jsonResult({ pageId: page.id, nodes, missing });
    }
  );

  server.registerTool(
    'get_changes',
    {
      description:
        'Get a feed of document changes (added, updated, deleted node IDs and source: browser | mcp) since a given revision.',
      inputSchema: {
        sinceRev: z.number().int().min(0).default(0),
      },
    },
    async ({ sinceRev }) => {
      const feed = await bridge.getChanges(sinceRev);
      return jsonResult(feed);
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 2. Selection & Viewport Tools                                          */
  /* ---------------------------------------------------------------------- */

  server.registerTool(
    'get_selection',
    {
      description: 'Get the currently selected node IDs, their summaries, and the active page camera.',
      inputSchema: {},
    },
    async () => {
      const { doc, rev, selectedIds, mode } = await bridge.readDoc();
      const page = getPageOrActive(doc);
      return jsonResult({
        syncMode: mode,
        rev,
        pageId: page.id,
        camera: page.camera,
        selectedIds,
        nodes: selectedIds
          .map((id) => summarizeNodeTree(page, id, 0, 1))
          .filter(Boolean),
      });
    }
  );

  server.registerTool(
    'set_selection',
    {
      description: 'Set the active canvas selection to specific node IDs (or [] to clear).',
      inputSchema: {
        nodeIds: z.array(z.string()),
      },
    },
    async ({ nodeIds }) => {
      const { selectedIds, rev, mode } = await bridge.mutate((store) => {
        const page = store.getActivePage();
        const missing = nodeIds.filter((id) => !page.nodes[id]);
        if (missing.length > 0) {
          throw new Error(`Node ID(s) not found on active page: ${missing.join(', ')}`);
        }
        store.setSelection(nodeIds);
        return store.state.selectedIds;
      });
      return jsonResult({ syncMode: mode, rev, selectedIds });
    }
  );

  server.registerTool(
    'zoom_to_fit',
    {
      description:
        'Pan and zoom the live canvas camera to frame specific nodeIds, the current selection, or the entire active page.',
      inputSchema: {
        nodeIds: z.array(z.string()).optional(),
        viewportWidth: z.number().min(100).default(1280),
        viewportHeight: z.number().min(100).default(800),
      },
    },
    async ({ nodeIds, viewportWidth, viewportHeight }) => {
      const { doc, rev, mode } = await bridge.mutate((store) => {
        const page = store.getActivePage();
        const targetIds =
          nodeIds && nodeIds.length > 0
            ? nodeIds
            : store.state.selectedIds.length > 0
              ? store.state.selectedIds
              : page.rootIds;
        const bounds = getSelectionBounds(page, targetIds);
        if (!bounds) {
          throw new Error('No bounds available to zoom to.');
        }
        store.zoomToBounds(bounds, viewportWidth, viewportHeight);
      });
      const page = getPageOrActive(doc);
      return jsonResult({ syncMode: mode, rev, camera: page.camera });
    }
  );

  server.registerTool(
    'move_cursor',
    {
      description:
        'Move or hide the live virtual agent cursor on the VectorFlow canvas (computer-use style). Note: node creation/edits also move the cursor automatically.',
      inputSchema: {
        x: z.number().default(0),
        y: z.number().default(0),
        label: z.string().optional(),
        action: z.enum(['move', 'click', 'create', 'edit', 'delete', 'select']).default('move'),
        visible: z.boolean().default(true),
      },
    },
    async ({ x, y, label, action, visible }) => {
      const cursor = await bridge.setCursor({ x, y, label, action, visible });
      return jsonResult({ cursor });
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 3. Page & History Management                                           */
  /* ---------------------------------------------------------------------- */

  server.registerTool(
    'manage_page',
    {
      description: 'Create, switch, rename, duplicate, delete, or change background of pages.',
      inputSchema: {
        action: z.enum(['add', 'switch', 'rename', 'duplicate', 'delete', 'set_background']),
        pageId: z.string().optional(),
        id: z.string().optional().describe('Optional deterministic client ID (honored if not already in use)'),
        name: z.string().optional(),
        background: z.string().optional(),
      },
    },
    async ({ action, pageId, id: clientId, name, background }) => {
      const { doc, rev, mode } = await bridge.mutate((store) => {
        const targetId = pageId || store.state.doc.activePageId;
        switch (action) {
          case 'add':
            store.addPage(background);
            if (clientId && clientId.trim()) {
              const desired = clientId.trim();
              if (store.state.doc.pages.some((p) => p.id === desired)) {
                throw new Error(`Page ID "${desired}" already exists.`);
              }
              store.mutateDoc((d) => {
                const pg = d.pages.find((p) => p.id === d.activePageId);
                if (pg) {
                  pg.id = desired;
                  d.activePageId = desired;
                }
              });
            }
            if (name) store.renamePage(store.state.doc.activePageId, name);
            break;
          case 'switch':
            store.switchPage(targetId);
            break;
          case 'rename':
            if (!name) throw new Error('name is required for rename');
            store.renamePage(targetId, name);
            break;
          case 'duplicate':
            store.duplicatePage(targetId);
            break;
          case 'delete':
            store.deletePage(targetId);
            break;
          case 'set_background':
            if (!background) throw new Error('background is required for set_background');
            store.mutateDoc((_d, page) => {
              const pg = pageId ? _d.pages.find((p) => p.id === pageId) || page : page;
              pg.background = background;
            });
            break;
        }
        return store.state.doc.activePageId;
      });
      return jsonResult({
        syncMode: mode,
        rev,
        activePageId: doc.activePageId,
        pages: doc.pages.map((p) => ({ id: p.id, name: p.name, background: p.background })),
      });
    }
  );

  server.registerTool(
    'undo',
    { description: 'Undo the last change in VectorFlow history.', inputSchema: {} },
    async () => {
      const { doc, rev, mode } = await bridge.undo();
      return jsonResult({ syncMode: mode, rev, activePageId: doc.activePageId });
    }
  );

  server.registerTool(
    'redo',
    { description: 'Redo the last undone change in VectorFlow history.', inputSchema: {} },
    async () => {
      const { doc, rev, mode } = await bridge.redo();
      return jsonResult({ syncMode: mode, rev, activePageId: doc.activePageId });
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 4. Node CRUD, Images & Layout Tools                                    */
  /* ---------------------------------------------------------------------- */

  server.registerTool(
    'create_node',
    {
      description:
        'Create a new SceneNode (frame, group, rect, ellipse, line, polygon, star, path, text, image, component, instance) on the active page.',
      inputSchema: {
        type: z.enum([
          'frame',
          'group',
          'rect',
          'ellipse',
          'line',
          'polygon',
          'star',
          'path',
          'text',
          'image',
          'component',
          'instance',
        ]),
        id: z.string().optional().describe('Optional deterministic client ID (honored if not already in use)'),
        name: z.string().optional(),
        x: z.number().default(0),
        y: z.number().default(0),
        width: z.number().min(0).default(200),
        height: z.number().min(0).default(120),
        parentId: z.string().nullable().optional(),
        rotation: z.number().optional(),
        visible: z.boolean().optional(),
        locked: z.boolean().optional(),
        cornerRadius: z.number().min(0).optional(),
        cornerRadii: z.tuple([z.number().min(0), z.number().min(0), z.number().min(0), z.number().min(0)]).optional(),
        cornerSmoothing: z.number().min(0).max(1).optional(),
        opacity: z.number().min(0).max(1).optional(),
        blur: z.number().min(0).optional(),
        backdropBlur: z.number().min(0).optional(),
        blendMode: blendModeSchema.optional(),
        clipContent: z.boolean().optional(),
        isMask: z.boolean().optional(),
        fills: z.array(fillSchema).optional(),
        strokes: z.array(strokeSchema).optional(),
        shadows: z.array(shadowSchema).optional(),
        effects: z.array(effectSchema).optional(),
        text: z.string().optional(),
        fontFamily: z.string().optional(),
        fontSize: z.number().optional(),
        fontWeight: z.number().optional(),
        lineHeight: z.number().optional(),
        letterSpacing: z.number().optional(),
        textAlign: z.enum(['left', 'center', 'right']).optional(),
        textVerticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
        sides: z.number().int().min(3).optional(),
        innerRadius: z.number().min(0.05).max(0.95).optional(),
        points: z.array(pathPointSchema).optional(),
        closed: z.boolean().optional(),
        svgPath: z.string().optional().describe('SVG path `d` string for type="path" (auto-parsed into PathPoint[])'),
        pathData: z.string().optional().describe('Alias for svgPath'),
        imageSrc: z.string().optional(),
        autoLayout: autoLayoutSchema.optional(),
        layoutSizingHorizontal: layoutSizingSchema.optional(),
        layoutSizingVertical: layoutSizingSchema.optional(),
        constraints: constraintsSchema.optional(),
        themeMode: z.enum(['auto', 'light', 'dark']).optional(),
      },
    },
    async (input) => {
      const { result: nodeId, rev, mode } = await bridge.mutate((store) => {
        const extra: Partial<SceneNode> = {};
        if (input.name !== undefined) extra.name = input.name;
        if (input.rotation !== undefined) extra.rotation = input.rotation;
        if (input.visible !== undefined) extra.visible = input.visible;
        if (input.locked !== undefined) extra.locked = input.locked;
        if (input.cornerRadius !== undefined) extra.cornerRadius = input.cornerRadius;
        if (input.cornerRadii !== undefined) extra.cornerRadii = input.cornerRadii;
        if (input.cornerSmoothing !== undefined) extra.cornerSmoothing = input.cornerSmoothing;
        if (input.opacity !== undefined) extra.opacity = input.opacity;
        if (input.blur !== undefined) extra.blur = input.blur;
        if (input.backdropBlur !== undefined) extra.backdropBlur = input.backdropBlur;
        if (input.blendMode !== undefined) extra.blendMode = input.blendMode;
        if (input.clipContent !== undefined) extra.clipContent = input.clipContent;
        if (input.isMask !== undefined) extra.isMask = input.isMask;
        if (input.fills !== undefined) extra.fills = normalizeFills(input.fills, input.type);
        if (input.strokes !== undefined) extra.strokes = normalizeStrokes(input.strokes);
        if (input.shadows !== undefined) extra.shadows = normalizeShadows(input.shadows);
        if (input.effects !== undefined) {
          extra.effects = input.effects as NodeEffect[];
          for (const ef of input.effects) {
            if (ef.visible === false) continue;
            if (ef.type === 'layer-blur') extra.blur = ef.radius ?? ef.blur ?? extra.blur ?? 0;
            if (ef.type === 'background-blur') extra.backdropBlur = ef.radius ?? ef.blur ?? extra.backdropBlur ?? 0;
          }
        }
        if (input.text !== undefined) extra.text = input.text;
        if (input.fontFamily !== undefined) extra.fontFamily = input.fontFamily;
        if (input.fontSize !== undefined) extra.fontSize = input.fontSize;
        if (input.fontWeight !== undefined) extra.fontWeight = input.fontWeight;
        if (input.lineHeight !== undefined) extra.lineHeight = input.lineHeight;
        if (input.letterSpacing !== undefined) extra.letterSpacing = input.letterSpacing;
        if (input.textAlign !== undefined) extra.textAlign = input.textAlign;
        if (input.textVerticalAlign !== undefined) extra.textVerticalAlign = input.textVerticalAlign;
        if (input.sides !== undefined) extra.sides = input.sides;
        if (input.innerRadius !== undefined) extra.innerRadius = input.innerRadius;
        let width = input.width;
        let height = input.height;
        const dStr = input.svgPath ?? input.pathData;
        if (input.type === 'path' && !input.points && dStr) {
          const parsed = parseSvgPathToPoints(dStr, true);
          extra.points = parsed.points;
          extra.closed = input.closed ?? parsed.closed;
          if (parsed.width > 0) width = parsed.width;
          if (parsed.height > 0) height = parsed.height;
        } else {
          if (input.points !== undefined) extra.points = input.points as PathPoint[];
          if (input.closed !== undefined) extra.closed = input.closed;
        }
        if (input.imageSrc !== undefined) extra.imageSrc = input.imageSrc;
        if (input.autoLayout !== undefined) extra.autoLayout = input.autoLayout as AutoLayoutConfig;
        if (input.layoutSizingHorizontal !== undefined) {
          extra.layoutSizingHorizontal = input.layoutSizingHorizontal;
        }
        if (input.layoutSizingVertical !== undefined) {
          extra.layoutSizingVertical = input.layoutSizingVertical;
        }
        if (input.constraints !== undefined) {
          extra.constraints = input.constraints as LayoutConstraints;
        }
        if (input.themeMode !== undefined) {
          extra.themeMode = input.themeMode;
        }

        const createdId = store.createNode(
          input.type,
          input.x,
          input.y,
          width,
          height,
          extra,
          input.parentId ?? null
        );
        if (input.id && input.id.trim()) {
          const desiredId = input.id.trim();
          const page = store.getActivePage();
          if (page.nodes[desiredId]) {
            throw new Error(`Node ID "${desiredId}" already exists on the active page.`);
          }
          store.mutateDoc((_doc, p) => {
            const node = p.nodes[createdId];
            if (!node) return;
            delete p.nodes[createdId];
            node.id = desiredId;
            p.nodes[desiredId] = node;
            if (node.parentId && p.nodes[node.parentId]) {
              p.nodes[node.parentId].children = p.nodes[node.parentId].children.map((c) =>
                c === createdId ? desiredId : c
              );
            } else {
              p.rootIds = p.rootIds.map((r) => (r === createdId ? desiredId : r));
            }
          });
          return desiredId;
        }
        return createdId;
      });
      return jsonResult({ syncMode: mode, rev, nodeId });
    }
  );

  server.registerTool(
    'update_nodes',
    {
      description: 'Batch-update properties on one or more existing nodes by ID.',
      inputSchema: {
        nodeIds: z.array(z.string()).min(1),
        patch: z.object({
          id: z.string().optional().describe('Optional deterministic client ID (honored if not already in use)'),
        name: z.string().optional(),
          x: z.number().optional(),
          y: z.number().optional(),
          width: z.number().min(0).optional(),
          height: z.number().min(0).optional(),
          rotation: z.number().optional(),
          opacity: z.number().min(0).max(1).optional(),
          blur: z.number().min(0).optional(),
          backdropBlur: z.number().min(0).optional(),
          blendMode: blendModeSchema.optional(),
          visible: z.boolean().optional(),
          locked: z.boolean().optional(),
          cornerRadius: z.number().min(0).optional(),
          cornerRadii: z.tuple([z.number().min(0), z.number().min(0), z.number().min(0), z.number().min(0)]).optional(),
          cornerSmoothing: z.number().min(0).max(1).optional(),
          clipContent: z.boolean().optional(),
          isMask: z.boolean().optional(),
          fills: z.array(fillSchema).optional(),
          strokes: z.array(strokeSchema).optional(),
          shadows: z.array(shadowSchema).optional(),
          effects: z.array(effectSchema).optional(),
          points: z.array(pathPointSchema).optional(),
          closed: z.boolean().optional(),
          svgPath: z.string().optional(),
          pathData: z.string().optional(),
          text: z.string().optional(),
          fontFamily: z.string().optional(),
          fontSize: z.number().optional(),
          fontWeight: z.number().optional(),
          lineHeight: z.number().optional(),
          letterSpacing: z.number().optional(),
          textAlign: z.enum(['left', 'center', 'right']).optional(),
          textVerticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
          imageSrc: z.string().optional(),
          autoLayout: autoLayoutSchema.optional(),
          layoutSizingHorizontal: layoutSizingSchema.optional(),
          layoutSizingVertical: layoutSizingSchema.optional(),
          constraints: constraintsSchema.optional(),
          themeMode: z.enum(['auto', 'light', 'dark']).optional(),
        }),
      },
    },
    async ({ nodeIds, patch }) => {
      const { rev, mode } = await bridge.mutate((store) => {
        const page = store.getActivePage();
        const missing = nodeIds.filter((id) => !page.nodes[id]);
        if (missing.length > 0) {
          throw new Error(`Node ID(s) not found on active page: ${missing.join(', ')}`);
        }
        const { svgPath, pathData, fills: rawFills, strokes: rawStrokes, shadows: rawShadows, points: rawPoints, ...restPatch } = patch;
        const dStr = svgPath ?? pathData;
        const parsed = dStr ? parseSvgPathToPoints(dStr, true) : null;
        store.updateNodes(nodeIds, (node) => {
          Object.assign(node, restPatch);
          if (rawFills !== undefined) {
            node.fills = normalizeFills(rawFills, node.type);
          }
          if (rawStrokes !== undefined) {
            node.strokes = normalizeStrokes(rawStrokes);
          }
          if (rawShadows !== undefined) {
            node.shadows = normalizeShadows(rawShadows);
          }
          if (rawPoints !== undefined) {
            node.points = normalizePoints(rawPoints);
          }
          if (patch.effects) {
            for (const ef of patch.effects) {
              if (ef.visible === false) continue;
              if (ef.type === 'layer-blur') node.blur = ef.radius ?? ef.blur ?? node.blur ?? 0;
              if (ef.type === 'background-blur') node.backdropBlur = ef.radius ?? ef.blur ?? node.backdropBlur ?? 0;
            }
          }
          if (parsed) {
            node.points = parsed.points;
            if (patch.closed === undefined) node.closed = parsed.closed;
            if (patch.width === undefined && parsed.width > 0) node.width = parsed.width;
            if (patch.height === undefined && parsed.height > 0) node.height = parsed.height;
          }
        });
      });
      return jsonResult({ syncMode: mode, rev, updatedIds: nodeIds });
    }
  );

  server.registerTool(
    'delete_nodes',
    {
      description: 'Delete one or more nodes (and their descendants) from the active page.',
      inputSchema: {
        nodeIds: z.array(z.string()).min(1),
      },
    },
    async ({ nodeIds }) => {
      const { rev, mode } = await bridge.mutate((store) => {
        store.deleteNodes(nodeIds);
      });
      return jsonResult({ syncMode: mode, rev, deletedIds: nodeIds });
    }
  );

  server.registerTool(
    'arrange_nodes',
    {
      description:
        'Perform structural or layout arrangement on nodes: group, ungroup, duplicate, reparent, reorder_z, reorder_child, flatten_to_path, align, distribute, flip, or boolean_op.',
      inputSchema: {
        action: z.enum([
          'group',
          'ungroup',
          'duplicate',
          'reparent',
          'reorder_z',
          'reorder_child',
          'flatten_to_path',
          'align',
          'distribute',
          'flip',
          'boolean_op',
        ]),
        nodeIds: z.array(z.string()).min(1),
        targetId: z.string().nullable().optional().describe('Used by reparent'),
        position: z.enum(['inside', 'before', 'after']).optional().describe('Used by reparent'),
        childIndex: z.number().int().min(0).optional().describe('Target index for reorder_child'),
        zDirection: z.enum(['front', 'back', 'forward', 'backward']).optional(),
        alignMode: z.enum(['left', 'centerX', 'right', 'top', 'centerY', 'bottom']).optional(),
        axis: z.enum(['horizontal', 'vertical', 'h', 'v']).optional(),
        booleanOp: z.enum(['union', 'subtract', 'intersect', 'exclude']).optional(),
        offsetX: z.number().optional(),
        offsetY: z.number().optional(),
      },
    },
    async (input) => {
      const { result, rev, mode } = await bridge.mutate((store) => {
        store.setSelection(input.nodeIds);
        switch (input.action) {
          case 'group':
            store.groupSelection();
            return store.state.selectedIds;
          case 'ungroup':
            store.ungroupSelection();
            return store.state.selectedIds;
          case 'duplicate':
            return store.duplicateSelection(input.offsetX ?? 16, input.offsetY ?? 16);
          case 'reparent':
            for (const id of input.nodeIds) {
              store.reparentNode(id, input.targetId ?? null, input.position ?? 'inside');
            }
            return input.nodeIds;
          case 'reorder_z':
            store.reorderZ(input.zDirection ?? 'front');
            return input.nodeIds;
          case 'align':
            store.alignSelection(input.alignMode ?? 'left');
            return input.nodeIds;
          case 'distribute':
            store.distributeSelection(
              input.axis === 'vertical' || input.axis === 'v' ? 'vertical' : 'horizontal'
            );
            return input.nodeIds;
          case 'flip':
            store.flipSelection(input.axis === 'vertical' || input.axis === 'v' ? 'v' : 'h');
            return input.nodeIds;
          case 'boolean_op':
            store.applyBooleanOp(input.booleanOp ?? 'union');
            return store.state.selectedIds;
          case 'reorder_child': {
            const idxTarget = input.childIndex ?? 0;
            store.mutateDoc((_doc, page) => {
              for (const id of input.nodeIds) {
                const n = page.nodes[id];
                if (!n) continue;
                const list = n.parentId && page.nodes[n.parentId] ? page.nodes[n.parentId].children : page.rootIds;
                const curIdx = list.indexOf(id);
                if (curIdx >= 0) {
                  list.splice(curIdx, 1);
                  const clamped = Math.max(0, Math.min(idxTarget, list.length));
                  list.splice(clamped, 0, id);
                }
                if (n.parentId) store.reflowAutoLayout(page, n.parentId);
              }
            });
            return input.nodeIds;
          }
          case 'flatten_to_path': {
            store.mutateDoc((_doc, page) => {
              for (const id of input.nodeIds) {
                const n = page.nodes[id];
                if (!n) continue;
                const w = Math.max(1, n.width);
                const h = Math.max(1, n.height);
                let pts: PathPoint[] | null = null;
                if (n.type === 'rect' || n.type === 'frame') {
                  pts = [
                    { x: 0, y: 0, cornerType: 'sharp' },
                    { x: w, y: 0, cornerType: 'sharp' },
                    { x: w, y: h, cornerType: 'sharp' },
                    { x: 0, y: h, cornerType: 'sharp' },
                  ];
                } else if (n.type === 'ellipse') {
                  const rx = w / 2;
                  const ry = h / 2;
                  const k = 0.5522847498;
                  pts = [
                    { x: rx, y: 0, inX: -rx * k, inY: 0, outX: rx * k, outY: 0, cornerType: 'mirror' },
                    { x: w, y: ry, inX: 0, inY: -ry * k, outX: 0, outY: ry * k, cornerType: 'mirror' },
                    { x: rx, y: h, inX: rx * k, inY: 0, outX: -rx * k, outY: 0, cornerType: 'mirror' },
                    { x: 0, y: ry, inX: 0, inY: ry * k, outX: 0, outY: -ry * k, cornerType: 'mirror' },
                  ];
                } else if (n.type === 'polygon' || n.type === 'star') {
                  const verts =
                    n.type === 'polygon'
                      ? getPolygonVertices(w, h, n.sides || 3)
                      : getStarVertices(w, h, n.sides || 5, n.innerRadius || 0.42);
                  pts = verts.map((v) => ({ x: v.x, y: v.y, cornerType: 'sharp' as const }));
                }
                if (pts) {
                  n.type = 'path';
                  n.points = pts;
                  n.closed = true;
                }
              }
            });
            return input.nodeIds;
          }
        }
      });
      return jsonResult({ syncMode: mode, rev, resultIds: result });
    }
  );

  server.registerTool(
    'set_auto_layout',
    {
      description:
        'Configure Auto Layout on a frame/component (plus optional hug/fill/fixed sizing) and immediately reflow its children.',
      inputSchema: {
        frameId: z.string(),
        config: autoLayoutSchema,
        layoutSizingHorizontal: layoutSizingSchema.optional(),
        layoutSizingVertical: layoutSizingSchema.optional(),
      },
    },
    async ({ frameId, config, layoutSizingHorizontal, layoutSizingVertical }) => {
      const { rev, mode } = await bridge.mutate((store) => {
        const page = store.getActivePage();
        if (!page.nodes[frameId]) {
          throw new Error(`Frame "${frameId}" not found on active page.`);
        }
        store.updateNodes([frameId], (node) => {
          node.autoLayout = config as AutoLayoutConfig;
          if (layoutSizingHorizontal !== undefined) {
            node.layoutSizingHorizontal = layoutSizingHorizontal;
          }
          if (layoutSizingVertical !== undefined) {
            node.layoutSizingVertical = layoutSizingVertical;
          }
        });
        store.reflowAutoLayout(store.getActivePage(), frameId);
      });
      return jsonResult({ syncMode: mode, rev, frameId, autoLayout: config });
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 5. Batch AI / Structured Layout Application                            */
  /* ---------------------------------------------------------------------- */

  server.registerTool(
    'apply_layout_json',
    {
      description:
        'Apply a full VectorFlow Page JSON (replaces the active page in-place) or an array of SceneNode JSON objects (supports both flat and nested children arrays). Rejects loudly on invalid input.',
      inputSchema: {
        mode: z.enum(['replace_page', 'insert_nodes']).default('insert_nodes'),
        pageJson: z.record(z.string(), z.unknown()).optional(),
        nodesJson: z.array(z.record(z.string(), z.unknown())).optional(),
        parentId: z.string().nullable().optional(),
      },
    },
    async ({ mode: applyMode, pageJson, nodesJson, parentId }) => {
      const { result, rev, mode } = await bridge.mutate((store) => {
        if (applyMode === 'replace_page') {
          if (!pageJson) {
            throw new Error('pageJson is required when mode is "replace_page".');
          }
          const targetPageId = store.state.doc.activePageId;
          const normalized = normalizeGeneratedPage(pageJson, targetPageId);
          normalized.id = targetPageId;
          store.mutateDoc((doc) => {
            const idx = doc.pages.findIndex((p) => p.id === targetPageId);
            if (idx < 0) {
              throw new Error(`Active page "${targetPageId}" not found.`);
            }
            doc.pages[idx] = normalized;
            doc.activePageId = targetPageId;
          });
          return { pageId: normalized.id, rootIds: normalized.rootIds };
        }

        if (!nodesJson || nodesJson.length === 0) {
          throw new Error('nodesJson must be a non-empty array when mode is "insert_nodes".');
        }
        const activePage = store.getActivePage();
        if (parentId && !activePage.nodes[parentId]) {
          throw new Error(`Parent node "${parentId}" not found on active page.`);
        }

        const flattened = flattenLayoutNodes(nodesJson, parentId ?? null);
        if (flattened.length === 0) {
          throw new Error('nodesJson contained no valid node objects.');
        }
        for (const item of flattened) {
          assertNoUnknownNodeKeys(item, `node "${String(item.name || item.id)}"`);
        }

        // Convert flattened array into { nodes: Record, rootIds } for normalizeModifiedNodes
        const stagedNodes: Record<string, unknown> = {};
        const stagedRoots = [...activePage.rootIds];
        for (const item of flattened) {
          const id = String(item.id);
          stagedNodes[id] = item;
          if (!item.parentId && !stagedRoots.includes(id)) {
            stagedRoots.push(id);
          }
        }

        const normalized = normalizeModifiedNodes(
          { nodes: stagedNodes, rootIds: stagedRoots },
          activePage.rootIds,
          activePage.nodes
        );

        const insertedIds: string[] = [];
        const newNodes = Object.values(normalized.nodes).filter((n) => !activePage.nodes[n.id]);
        if (newNodes.length === 0) {
          throw new Error(
            'No nodes could be normalized from nodesJson. Ensure each node has a valid "type" (frame, rect, text, etc.) and dimensions.'
          );
        }

        store.mutateDoc((_doc, page) => {
          for (const raw of newNodes) {
            const targetParent =
              raw.parentId && (page.nodes[raw.parentId] || newNodes.some((n) => n.id === raw.parentId))
                ? raw.parentId
                : parentId ?? null;
            const node: SceneNode = {
              ...raw,
              parentId: targetParent,
            };
            page.nodes[node.id] = node;
            if (targetParent && page.nodes[targetParent]) {
              if (!page.nodes[targetParent].children.includes(node.id)) {
                page.nodes[targetParent].children.push(node.id);
              }
            } else if (!targetParent && !page.rootIds.includes(node.id)) {
              page.rootIds.push(node.id);
            }
            insertedIds.push(node.id);
          }
        });

        if (insertedIds.length === 0) {
          throw new Error('Failed to insert any nodes from nodesJson.');
        }
        const idMap: Record<string, string> = {};
        if (flattened.length === insertedIds.length) {
          for (let i = 0; i < flattened.length; i++) {
            const origId = String(flattened[i].id);
            if (!origId.startsWith('tmp_')) {
              idMap[origId] = insertedIds[i];
            }
          }
        }
        return { insertedIds, idMap };
      });
      return jsonResult({ syncMode: mode, rev, ...result });
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 6. Design Kits, Styles, Components & Prototyping                       */
  /* ---------------------------------------------------------------------- */

  const getAllKits = async (): Promise<KitDefinition[]> => {
    const custom = await bridge.listCustomKits();
    const byId = new Map<string, KitDefinition>();
    for (const k of BUILTIN_KITS) byId.set(k.id, k);
    for (const k of custom) byId.set(k.id, k);
    return Array.from(byId.values());
  };

  const sceneNodeToBlueprint = (page: Page, nodeId: string, isRoot = false): KitNodeBlueprint => {
    const n = page.nodes[nodeId];
    if (!n) throw new Error(`Node "${nodeId}" not found on active page.`);
    const bp: KitNodeBlueprint = {
      type: n.type,
      name: n.name,
      x: isRoot ? 0 : n.x,
      y: isRoot ? 0 : n.y,
      width: n.width,
      height: n.height,
      ...(n.rotation ? { rotation: n.rotation } : {}),
      ...(n.opacity < 1 ? { opacity: n.opacity } : {}),
      ...(n.cornerRadius ? { cornerRadius: n.cornerRadius } : {}),
      ...(n.cornerRadii ? { cornerRadii: n.cornerRadii } : {}),
      ...(n.clipContent !== undefined ? { clipContent: n.clipContent } : {}),
      ...(n.backdropBlur !== undefined ? { backdropBlur: n.backdropBlur } : {}),
      ...(n.fills?.length ? { fills: n.fills } : {}),
      ...(n.strokes?.length ? { strokes: n.strokes } : {}),
      ...(n.shadow ? { shadow: n.shadow } : {}),
      ...(n.shadows ? { shadows: n.shadows } : {}),
      ...(n.sides !== undefined ? { sides: n.sides } : {}),
      ...(n.innerRadius !== undefined ? { innerRadius: n.innerRadius } : {}),
      ...(n.points ? { points: n.points } : {}),
      ...(n.closed !== undefined ? { closed: n.closed } : {}),
      ...(n.text !== undefined ? { text: n.text } : {}),
      ...(n.fontFamily !== undefined ? { fontFamily: n.fontFamily } : {}),
      ...(n.fontSize !== undefined ? { fontSize: n.fontSize } : {}),
      ...(n.fontWeight !== undefined ? { fontWeight: n.fontWeight } : {}),
      ...(n.lineHeight !== undefined ? { lineHeight: n.lineHeight } : {}),
      ...(n.letterSpacing !== undefined ? { letterSpacing: n.letterSpacing } : {}),
      ...(n.textAlign !== undefined ? { textAlign: n.textAlign } : {}),
      ...(n.textVerticalAlign !== undefined ? { textVerticalAlign: n.textVerticalAlign } : {}),
      ...(n.autoLayout ? { autoLayout: n.autoLayout } : {}),
    };
    if (n.children.length > 0) {
      bp.children = n.children
        .filter((cid) => Boolean(page.nodes[cid]))
        .map((cid) => sceneNodeToBlueprint(page, cid, false));
    }
    return bp;
  };

  server.registerTool(
    'list_kits_and_palettes',
    {
      description:
        'List all VectorFlow design kits (built-in and custom), their items, and color palette presets.',
      inputSchema: {
        kitId: z.string().optional().describe('Optional kit ID to filter items'),
      },
    },
    async ({ kitId }) => {
      const allKits = await getAllKits();
      const kits = (kitId ? allKits.filter((k) => k.id === kitId) : allKits).map(
        (k) => ({
          id: k.id,
          name: k.name,
          description: k.description,
          builtin: BUILTIN_KITS.some((b) => b.id === k.id),
          tokens: k.tokens,
          items: k.items.map((item) => ({
            id: item.id,
            name: item.name,
            category: item.category,
            width: item.width,
            height: item.height,
          })),
        })
      );
      return jsonResult({ kits, palettes: COLOR_PALETTE_PRESETS });
    }
  );

  server.registerTool(
    'get_kit_item_details',
    {
      description: 'Inspect the full blueprint tree and properties of a specific design kit item.',
      inputSchema: {
        kitId: z.string().default('material-3'),
        itemId: z.string(),
      },
    },
    async ({ kitId, itemId }) => {
      const allKits = await getAllKits();
      const kit = allKits.find((k) => k.id === kitId);
      if (!kit) return errorResult(`Kit "${kitId}" not found.`);
      const item = kit.items.find((i) => i.id === itemId);
      if (!item) return errorResult(`Item "${itemId}" not found in kit "${kitId}".`);
      return jsonResult({ kitId: kit.id, tokens: kit.tokens, item });
    }
  );

  server.registerTool(
    'insert_kit_item',
    {
      description:
        'Instantiate a component from any design kit (built-in or custom) onto the active page, optionally remapped to a palette preset.',
      inputSchema: {
        kitId: z.string().default('material-3'),
        itemId: z.string(),
        x: z.number().default(100),
        y: z.number().default(100),
        paletteId: z.string().optional().describe('Optional palette preset ID to remap kit colors'),
      },
    },
    async ({ kitId, itemId, x, y, paletteId }) => {
      const allKits = await getAllKits();
      const kit = allKits.find((k) => k.id === kitId);
      if (!kit) return errorResult(`Kit "${kitId}" not found.`);
      const item = kit.items.find((i) => i.id === itemId);
      if (!item) return errorResult(`Item "${itemId}" not found in kit "${kitId}".`);

      let colorMap: Record<string, string> | undefined;
      if (paletteId) {
        const preset = COLOR_PALETTE_PRESETS.find((p) => p.id === paletteId);
        if (preset) {
          colorMap = buildKitColorRemap(preset.tokens, kit.tokens);
        }
      }

      const { result: rootId, rev, mode } = await bridge.mutate((store) =>
        store.insertKitItem(item, x, y, colorMap)
      );
      return jsonResult({ syncMode: mode, rev, rootId, kitId, itemId });
    }
  );

  server.registerTool(
    'manage_kits',
    {
      description:
        'View, create, edit, or delete custom design kits and kit items (including capturing a live canvas node into a kit item).',
      inputSchema: {
        action: z.enum([
          'get_kit',
          'create_kit',
          'update_kit',
          'delete_kit',
          'upsert_kit_item',
          'delete_kit_item',
          'create_item_from_node',
        ]),
        kitId: z.string().optional(),
        name: z.string().optional(),
        description: z.string().optional(),
        tokens: z
          .array(
            z.object({
              name: z.string(),
              role: z.string(),
              hex: z.string(),
              onHex: z.string(),
            })
          )
          .optional(),
        items: z.array(z.record(z.string(), z.unknown())).optional(),
        kitJson: z.record(z.string(), z.unknown()).optional().describe('Full KitDefinition JSON for create_kit'),
        itemId: z.string().optional(),
        itemName: z.string().optional(),
        category: z.string().optional(),
        itemJson: z.record(z.string(), z.unknown()).optional().describe('KitItemDefinition JSON for upsert_kit_item'),
        nodeId: z.string().optional().describe('Source node ID on active page for create_item_from_node'),
      },
    },
    async (input) => {
      const allKits = await getAllKits();

      if (input.action === 'get_kit') {
        if (!input.kitId) throw new Error('kitId is required for get_kit');
        const kit = allKits.find((k) => k.id === input.kitId);
        if (!kit) throw new Error(`Kit "${input.kitId}" not found.`);
        return jsonResult({ kit });
      }

      if (input.action === 'create_kit') {
        let kit: KitDefinition;
        if (input.kitJson) {
          kit = normalizeGeneratedKit(input.kitJson);
          if (input.kitId) kit.id = input.kitId;
          if (input.name) kit.name = input.name;
          if (input.description !== undefined) kit.description = input.description;
        } else {
          if (!input.name) throw new Error('name or kitJson is required for create_kit');
          const desiredId = input.kitId?.trim() || `kit_${createUid('k')}`;
          kit = normalizeGeneratedKit({
            version: 1,
            id: desiredId,
            name: input.name,
            description: input.description || '',
            tokens: input.tokens || [],
            items: input.items || [],
          });
          kit.id = desiredId;
        }
        if (allKits.some((k) => k.id === kit.id)) {
          throw new Error(`Kit ID "${kit.id}" already exists. Use update_kit to modify it.`);
        }
        await bridge.saveCustomKit(kit);
        return jsonResult({ created: true, kit });
      }

      if (input.action === 'delete_kit') {
        if (!input.kitId) throw new Error('kitId is required for delete_kit');
        if (BUILTIN_KITS.some((b) => b.id === input.kitId)) {
          throw new Error(`Cannot delete built-in kit "${input.kitId}".`);
        }
        const custom = await bridge.listCustomKits();
        if (!custom.some((k) => k.id === input.kitId)) {
          throw new Error(`Custom kit "${input.kitId}" not found.`);
        }
        await bridge.deleteCustomKit(input.kitId);
        return jsonResult({ deleted: true, kitId: input.kitId });
      }

      if (!input.kitId) throw new Error('kitId is required');
      const existing = allKits.find((k) => k.id === input.kitId);
      if (!existing) throw new Error(`Kit "${input.kitId}" not found.`);
      const kitCopy: KitDefinition = JSON.parse(JSON.stringify(existing)) as KitDefinition;

      if (input.action === 'update_kit') {
        if (input.name !== undefined) kitCopy.name = input.name;
        if (input.description !== undefined) kitCopy.description = input.description;
        if (input.tokens !== undefined) kitCopy.tokens = input.tokens as KitColorToken[];
        if (input.items !== undefined) {
          const norm = normalizeGeneratedKit({ ...kitCopy, items: input.items });
          kitCopy.items = norm.items;
        }
        await bridge.saveCustomKit(kitCopy);
        return jsonResult({ updated: true, kit: kitCopy });
      }

      if (input.action === 'upsert_kit_item') {
        if (!input.itemJson) throw new Error('itemJson is required for upsert_kit_item');
        const norm = normalizeGeneratedKit({
          version: 1,
          id: kitCopy.id,
          name: kitCopy.name,
          description: kitCopy.description,
          tokens: kitCopy.tokens,
          items: [input.itemJson],
        });
        const newItem = norm.items[0];
        if (!newItem) throw new Error('itemJson could not be normalized into a valid KitItemDefinition.');
        if (input.itemId) newItem.id = input.itemId;
        const idx = kitCopy.items.findIndex((i) => i.id === newItem.id);
        if (idx >= 0) kitCopy.items[idx] = newItem;
        else kitCopy.items.push(newItem);
        await bridge.saveCustomKit(kitCopy);
        return jsonResult({ upserted: true, kitId: kitCopy.id, item: newItem });
      }

      if (input.action === 'delete_kit_item') {
        if (!input.itemId) throw new Error('itemId is required for delete_kit_item');
        const before = kitCopy.items.length;
        kitCopy.items = kitCopy.items.filter((i) => i.id !== input.itemId);
        if (kitCopy.items.length === before) {
          throw new Error(`Item "${input.itemId}" not found in kit "${kitCopy.id}".`);
        }
        await bridge.saveCustomKit(kitCopy);
        return jsonResult({ deleted: true, kitId: kitCopy.id, itemId: input.itemId });
      }

      // create_item_from_node
      if (!input.nodeId) throw new Error('nodeId is required for create_item_from_node');
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc);
      const srcNode = page.nodes[input.nodeId];
      if (!srcNode) throw new Error(`Node "${input.nodeId}" not found on active page.`);
      const rootBp = sceneNodeToBlueprint(page, input.nodeId, true);
      const newItem: KitItemDefinition = {
        id: input.itemId?.trim() || `item_${createUid('ki')}`,
        name: input.itemName || srcNode.name || 'Kit Item',
        category: input.category || 'Custom',
        width: Math.max(1, srcNode.width),
        height: Math.max(1, srcNode.height),
        root: rootBp,
      };
      const idx = kitCopy.items.findIndex((i) => i.id === newItem.id);
      if (idx >= 0) kitCopy.items[idx] = newItem;
      else kitCopy.items.push(newItem);
      await bridge.saveCustomKit(kitCopy);
      return jsonResult({ created: true, kitId: kitCopy.id, item: newItem });
    }
  );

  server.registerTool(
    'manage_styles',
    {
      description:
        'List, add, update, or delete color styles (light/dark tokens) and text styles, link them to nodes, or set frameThemeMode.',
      inputSchema: {
        action: z.enum([
          'list_styles',
          'add_color_style',
          'update_color_style',
          'delete_color_style',
          'link_fill_color_style',
          'add_text_style',
          'update_text_style',
          'delete_text_style',
          'apply_text_style',
          'set_frame_theme_mode',
        ]),
        id: z.string().optional().describe('Optional deterministic client ID (honored if not already in use)'),
        name: z.string().optional(),
        lightHex: z.string().optional(),
        darkHex: z.string().optional(),
        styleId: z.string().nullable().optional(),
        nodeIds: z.array(z.string()).optional(),
        fontFamily: z.string().optional(),
        fontSize: z.number().optional(),
        fontWeight: z.number().optional(),
        lineHeight: z.number().optional(),
        letterSpacing: z.number().optional(),
        themeMode: z.enum(['auto', 'light', 'dark']).optional(),
      },
    },
    async (input) => {
      if (input.action === 'list_styles') {
        const { doc, rev, mode } = await bridge.readDoc();
        return jsonResult({
          syncMode: mode,
          rev,
          colorStyles: doc.colorStyles ?? [],
          textStyles: doc.textStyles ?? [],
        });
      }

      const { result, rev, mode } = await bridge.mutate((store) => {
        switch (input.action) {
          case 'add_color_style': {
            const newStyleId = store.addColorStyle(
              input.name || 'Color Token',
              input.lightHex || '#4F46E5',
              input.darkHex
            );
            if (input.id && input.id.trim()) {
              const desired = input.id.trim();
              store.mutateDoc((d) => {
                if (d.colorStyles?.some((s) => s.id === desired)) {
                  throw new Error(`Color style ID "${desired}" already exists.`);
                }
                const st = d.colorStyles?.find((s) => s.id === newStyleId);
                if (st) st.id = desired;
              });
              return desired;
            }
            return newStyleId;
          }
          case 'update_color_style':
            if (!input.styleId) throw new Error('styleId is required');
            store.updateColorStyle(input.styleId, {
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.lightHex !== undefined ? { lightHex: input.lightHex } : {}),
              ...(input.darkHex !== undefined ? { darkHex: input.darkHex } : {}),
            });
            return input.styleId;
          case 'delete_color_style':
            if (!input.styleId) throw new Error('styleId is required');
            store.deleteColorStyle(input.styleId);
            return input.styleId;
          case 'link_fill_color_style':
            store.linkFillColorStyle(input.nodeIds || [], input.styleId ?? null, 0);
            return input.styleId ?? null;
          case 'add_text_style': {
            const newStyleId = store.addTextStyle({
              name: input.name || 'Text Style',
              fontFamily: input.fontFamily || 'IBM Plex Sans',
              fontSize: input.fontSize || 16,
              fontWeight: input.fontWeight || 500,
              lineHeight: input.lineHeight || 1.4,
              letterSpacing: input.letterSpacing,
            });
            if (input.id && input.id.trim()) {
              const desired = input.id.trim();
              store.mutateDoc((d) => {
                if (d.textStyles?.some((s) => s.id === desired)) {
                  throw new Error(`Text style ID "${desired}" already exists.`);
                }
                const st = d.textStyles?.find((s) => s.id === newStyleId);
                if (st) st.id = desired;
              });
              return desired;
            }
            return newStyleId;
          }
          case 'update_text_style':
            if (!input.styleId) throw new Error('styleId is required');
            store.updateTextStyle(input.styleId, {
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.fontFamily !== undefined ? { fontFamily: input.fontFamily } : {}),
              ...(input.fontSize !== undefined ? { fontSize: input.fontSize } : {}),
              ...(input.fontWeight !== undefined ? { fontWeight: input.fontWeight } : {}),
              ...(input.lineHeight !== undefined ? { lineHeight: input.lineHeight } : {}),
              ...(input.letterSpacing !== undefined ? { letterSpacing: input.letterSpacing } : {}),
            });
            return input.styleId;
          case 'delete_text_style':
            if (!input.styleId) throw new Error('styleId is required');
            store.deleteTextStyle(input.styleId);
            return input.styleId;
          case 'apply_text_style':
            store.applyTextStyleToNodes(input.nodeIds || [], input.styleId ?? null);
            return input.styleId ?? null;
          case 'set_frame_theme_mode':
            store.setFrameThemeMode(input.nodeIds || [], input.themeMode || 'auto');
            return input.themeMode || 'auto';
        }
      });
      return jsonResult({ syncMode: mode, rev, result });
    }
  );

  server.registerTool(
    'manage_components',
    {
      description:
        'List components on the active page, create a component from nodes, instantiate a component, detach an instance, set instance overrides, or update a component.',
      inputSchema: {
        action: z.enum([
          'list_components',
          'create_component',
          'create_instance',
          'detach_instance',
          'set_instance_overrides',
          'update_component',
        ]),
        nodeIds: z.array(z.string()).optional(),
        componentId: z.string().optional(),
        instanceId: z.string().optional(),
        overrides: z.record(z.string(), z.unknown()).optional().describe('Overrides map for set_instance_overrides'),
        name: z.string().optional(),
      },
    },
    async ({ action, nodeIds, componentId, instanceId, overrides, name }) => {
      if (action === 'list_components') {
        const { doc, rev, mode } = await bridge.readDoc();
        const page = getPageOrActive(doc);
        const components = Object.values(page.nodes)
          .filter((n) => n.type === 'component')
          .map((c) => ({
            id: c.id,
            name: c.name,
            width: c.width,
            height: c.height,
            childCount: c.children.length,
          }));
        return jsonResult({ syncMode: mode, rev, pageId: page.id, components });
      }

      const { result, rev, mode } = await bridge.mutate((store) => {
        if (action === 'create_component') {
          if (nodeIds?.length) store.setSelection(nodeIds);
          store.createComponentFromSelection();
          return store.state.selectedIds;
        }
        if (action === 'create_instance') {
          if (!componentId) throw new Error('componentId is required');
          store.createInstanceOfComponent(componentId);
          return store.state.selectedIds;
        }
        if (action === 'set_instance_overrides') {
          if (!instanceId) throw new Error('instanceId is required');
          store.updateNodes([instanceId], (n) => {
            n.overrides = { ...(n.overrides || {}), ...(overrides || {}) };
          });
          return [instanceId];
        }
        if (action === 'update_component') {
          if (!componentId) throw new Error('componentId is required');
          store.updateNodes([componentId], (n) => {
            if (name !== undefined) n.name = name;
          });
          return [componentId];
        }
        if (!instanceId) throw new Error('instanceId is required');
        store.detachInstance(instanceId);
        return [instanceId];
      });
      return jsonResult({ syncMode: mode, rev, resultIds: result });
    }
  );

  server.registerTool(
    'manage_interactions',
    {
      description: 'Configure prototype start frame or add/remove prototype interactions on nodes.',
      inputSchema: {
        action: z.enum(['set_start_frame', 'add_interaction', 'remove_interaction']),
        nodeId: z.string().optional(),
        frameId: z.string().nullable().optional(),
        interactionId: z.string().optional(),
        trigger: z.enum(['click', 'hover']).optional(),
        interactionAction: z
          .enum(['navigate', 'back', 'overlay', 'close-overlay', 'url'])
          .optional(),
        targetFrameId: z.string().nullable().optional(),
        transition: z
          .enum(['instant', 'dissolve', 'slide-left', 'slide-right', 'slide-up'])
          .optional(),
        durationMs: z.number().optional(),
        url: z.string().optional(),
      },
    },
    async (input) => {
      const { result, rev, mode } = await bridge.mutate((store) => {
        if (input.action === 'set_start_frame') {
          store.setPrototypeStartFrame(input.frameId ?? null);
          return input.frameId ?? null;
        }
        if (input.action === 'add_interaction') {
          if (!input.nodeId) throw new Error('nodeId is required');
          return store.addInteraction(input.nodeId, {
            trigger: input.trigger || 'click',
            action: input.interactionAction || 'navigate',
            targetFrameId: input.targetFrameId ?? null,
            transition: input.transition || 'dissolve',
            durationMs: input.durationMs ?? 250,
            url: input.url,
          });
        }
        if (!input.nodeId || !input.interactionId) {
          throw new Error('nodeId and interactionId are required');
        }
        store.removeInteraction(input.nodeId, input.interactionId);
        return input.interactionId;
      });
      return jsonResult({ syncMode: mode, rev, result });
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 7. Export & Codegen Tools                                              */
  /* ---------------------------------------------------------------------- */

  server.registerTool(
    'export_svg',
    {
      description: 'Export the active page or specific node IDs as clean SVG markup.',
      inputSchema: {
        pageId: z.string().optional(),
        nodeIds: z.array(z.string()).optional(),
        transparentBg: z.boolean().default(false),
      },
    },
    async ({ pageId, nodeIds, transparentBg }) => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const target = getExportBoundsPure(
        page,
        nodeIds || [],
        nodeIds && nodeIds.length > 0 ? 'selection' : 'page'
      );
      if (!target) {
        return errorResult('Nothing to export (page is empty or selected nodes have zero bounds).');
      }
      const svg = buildSvgDocument(page, target.ids, target.bounds, transparentBg, undefined, doc.fonts);
      return textResult(svg);
    }
  );

  server.registerTool(
    'generate_code',
    {
      description:
        'Generate React, Tailwind CSS, plain CSS, Jetpack Compose, or SwiftUI code from the active page or specific node IDs.',
      inputSchema: {
        format: z.enum(['react', 'tailwind', 'css', 'compose', 'swiftui']).default('react'),
        nodeIds: z.array(z.string()).optional(),
        pageId: z.string().optional(),
        includeChildren: z.boolean().default(true),
      },
    },
    async ({ format, nodeIds, pageId, includeChildren }) => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const targetIds = nodeIds && nodeIds.length > 0 ? nodeIds : page.rootIds;
      if (targetIds.length === 0) {
        return errorResult('No nodes found to generate code from.');
      }
      if (format === 'compose') {
        return textResult(generateComposeCode(page, targetIds));
      }
      if (format === 'swiftui') {
        return textResult(generateSwiftUiCode(page, targetIds));
      }
      const code = generateCodeForSelection(doc, page, targetIds, {
        format,
        includeChildren,
      });
      return textResult(code);
    }
  );

  server.registerTool(
    'export_project_json',
    {
      description: 'Export the full ProjectDocument JSON.',
      inputSchema: {},
    },
    async () => {
      const { doc } = await bridge.readDoc();
      return jsonResult(doc);
    }
  );

  server.registerTool(
    'import_project_json',
    {
      description: 'Replace the active VectorFlow project with a full ProjectDocument JSON.',
      inputSchema: {
        project: z.record(z.string(), z.unknown()),
      },
    },
    async ({ project }) => {
      if (!project || !Array.isArray(project.pages) || project.pages.length === 0) {
        return errorResult('Invalid ProjectDocument: expected non-empty pages[] array.');
      }
      const { doc, rev, mode } = await bridge.replaceDoc(project as unknown as ProjectDocument);
      return jsonResult({ syncMode: mode, rev, name: doc.name, pages: doc.pages.length });
    }
  );

  /* ---------------------------------------------------------------------- */
  /* 8. Resources & Prompts                                                 */
  /* ---------------------------------------------------------------------- */

  /* ---------------------------------------------------------------------- */
  /* 8. Search, Layout Inspection & Asset Import (SVG / Images)             */
  /* ---------------------------------------------------------------------- */

  const computeAbsBounds = (page: Page) => {
    const abs: Record<string, { x: number; y: number; width: number; height: number }> = {};
    const visit = (id: string, ox: number, oy: number) => {
      const n = page.nodes[id];
      if (!n) return;
      const ax = ox + n.x;
      const ay = oy + n.y;
      abs[id] = { x: ax, y: ay, width: n.width, height: n.height };
      for (const cid of n.children) visit(cid, ax, ay);
    };
    for (const rid of page.rootIds) visit(rid, 0, 0);
    return abs;
  };

  server.registerTool(
    'find_nodes',
    {
      description:
        'Find nodes on a page by name substring/regex, node type, parentId, or hit-test a world coordinate (x, y). Returns IDs and absolute world bounds.',
      inputSchema: {
        pageId: z.string().optional(),
        name: z.string().optional().describe('Case-insensitive substring (or /regex/) to match node name'),
        type: z.string().optional().describe('Filter by SceneNode type (frame, rect, text, path, etc.)'),
        parentId: z.string().optional(),
        x: z.number().optional().describe('World X coordinate for hit-testing'),
        y: z.number().optional().describe('World Y coordinate for hit-testing'),
        limit: z.number().int().min(1).max(200).default(50),
      },
    },
    async ({ pageId, name, type, parentId, x, y, limit }) => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const abs = computeAbsBounds(page);
      const nameLower = name?.toLowerCase();
      const hitTest = typeof x === 'number' && typeof y === 'number';

      const matches: Array<{
        id: string;
        name: string;
        type: string;
        parentId: string | null;
        x: number;
        y: number;
        absX: number;
        absY: number;
        width: number;
        height: number;
        text?: string;
      }> = [];

      for (const n of Object.values(page.nodes)) {
        if (type && n.type !== type) continue;
        if (parentId !== undefined && n.parentId !== parentId) continue;
        if (nameLower && !n.name.toLowerCase().includes(nameLower)) continue;
        const b = abs[n.id] ?? { x: n.x, y: n.y, width: n.width, height: n.height };
        if (hitTest) {
          if (x! < b.x || x! > b.x + b.width || y! < b.y || y! > b.y + b.height) continue;
        }
        matches.push({
          id: n.id,
          name: n.name,
          type: n.type,
          parentId: n.parentId,
          x: n.x,
          y: n.y,
          absX: b.x,
          absY: b.y,
          width: n.width,
          height: n.height,
          ...(n.type === 'text' && n.text !== undefined ? { text: n.text } : {}),
        });
        if (matches.length >= limit) break;
      }

      return jsonResult({ pageId: page.id, count: matches.length, matches });
    }
  );

  server.registerTool(
    'inspect_layout',
    {
      description:
        'Measure absolute world bounds, detect overlapping siblings, check WCAG text contrast ratios, and list fonts used on a page or frame.',
      inputSchema: {
        pageId: z.string().optional(),
        rootId: z.string().optional().describe('Optional frame/group ID to scope inspection'),
      },
    },
    async ({ pageId, rootId }) => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc, pageId);
      const abs = computeAbsBounds(page);

      const relLum = (hex: string): number => {
        const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
        const [r, g, b] = [0, 2, 4].map((idx) => {
          const c = parseInt(clean.slice(idx, idx + 2), 16) / 255;
          return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contrastRatio = (c1: string, c2: string): number => {
        const l1 = relLum(c1);
        const l2 = relLum(c2);
        const hi = Math.max(l1, l2);
        const lo = Math.min(l1, l2);
        return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
      };

      const scopeIds = new Set<string>();
      const collect = (id: string) => {
        const n = page.nodes[id];
        if (!n) return;
        scopeIds.add(id);
        for (const cid of n.children) collect(cid);
      };
      if (rootId) {
        if (!page.nodes[rootId]) throw new Error(`Node "${rootId}" not found on page "${page.id}".`);
        collect(rootId);
      } else {
        for (const rid of page.rootIds) collect(rid);
      }

      const fonts = new Set<string>();
      const contrastIssues: Array<{ nodeId: string; name: string; textColor: string; bgColor: string; ratio: number }> = [];
      const overlaps: Array<{ parentId: string | null; aId: string; bId: string; aName: string; bName: string }> = [];

      const byParent = new Map<string | null, SceneNode[]>();
      for (const id of scopeIds) {
        const n = page.nodes[id];
        if (!n || !n.visible) continue;
        if (n.type === 'text' && n.fontFamily) fonts.add(n.fontFamily);
        const list = byParent.get(n.parentId) ?? [];
        list.push(n);
        byParent.set(n.parentId, list);

        if (n.type === 'text') {
          const fg = n.fills.find((f) => f.visible)?.color;
          let bg = page.background || '#FFFFFF';
          let cur: string | null = n.parentId;
          while (cur) {
            const p = page.nodes[cur];
            const pFill = p?.fills.find((f) => f.visible && f.opacity > 0.5 && f.type === 'solid');
            if (pFill) {
              bg = pFill.color;
              break;
            }
            cur = p?.parentId ?? null;
          }
          if (fg && /^#[0-9a-fA-F]{6}$/.test(fg) && /^#[0-9a-fA-F]{6}$/.test(bg)) {
            const ratio = contrastRatio(fg, bg);
            if (ratio < 4.5) {
              contrastIssues.push({ nodeId: n.id, name: n.name, textColor: fg, bgColor: bg, ratio });
            }
          }
        }
      }

      for (const [pid, siblings] of byParent.entries()) {
        for (let i = 0; i < siblings.length; i++) {
          for (let j = i + 1; j < siblings.length; j++) {
            const a = abs[siblings[i].id];
            const b = abs[siblings[j].id];
            if (!a || !b) continue;
            const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
            const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
            if (ix > 1 && iy > 1) {
              overlaps.push({
                parentId: pid,
                aId: siblings[i].id,
                bId: siblings[j].id,
                aName: siblings[i].name,
                bName: siblings[j].name,
              });
            }
          }
        }
      }

      return jsonResult({
        pageId: page.id,
        inspectedCount: scopeIds.size,
        fontsUsed: Array.from(fonts),
        availableSystemFonts: ['Inter', 'IBM Plex Sans', 'SF Pro Display', 'Roboto', 'JetBrains Mono', 'Georgia'],
        overlapCount: overlaps.length,
        overlaps: overlaps.slice(0, 40),
        contrastIssueCount: contrastIssues.length,
        contrastIssues: contrastIssues.slice(0, 40),
      });
    }
  );

  server.registerTool(
    'import_svg',
    {
      description:
        'Import an SVG markup string or local .svg file as editable VectorFlow vector nodes (frames, paths, rects, ellipses, lines).',
      inputSchema: {
        svg: z.string().optional().describe('Raw <svg>...</svg> markup'),
        filePath: z.string().optional().describe('Local path to an .svg file'),
        name: z.string().default('Imported SVG'),
        x: z.number().default(0),
        y: z.number().default(0),
        parentId: z.string().nullable().optional(),
      },
    },
    async ({ svg, filePath, name, x, y, parentId }) => {
      let markup = svg ?? '';
      if (!markup && filePath) {
        if (!fs.existsSync(filePath)) {
          throw new Error(`SVG file not found: ${filePath}`);
        }
        markup = fs.readFileSync(filePath, 'utf8');
      }
      if (!markup.trim()) {
        throw new Error('Provide either "svg" markup or a valid "filePath".');
      }
      const parsed = parseSvgToNodes(markup, x, y, name);
      const { result, rev, mode } = await bridge.mutate((store) => {
        const frameId = store.createNode(
          'frame',
          parsed.frame.x,
          parsed.frame.y,
          parsed.frame.width,
          parsed.frame.height,
          parsed.frame,
          parentId ?? null
        );
        const childIds: string[] = [];
        for (const ch of parsed.children) {
          const cid = store.createNode(ch.type, ch.x, ch.y, ch.width, ch.height, ch, frameId);
          childIds.push(cid);
        }
        return { frameId, childIds, width: parsed.frame.width, height: parsed.frame.height };
      });
      return jsonResult({ syncMode: mode, rev, ...result });
    }
  );

  server.registerTool(
    'import_image',
    {
      description:
        'Ingest a local image file, data URI, or HTTP(S) image URL as a base64 asset and create an image node or apply it as an image fill to an existing node.',
      inputSchema: {
        source: z.string().describe('Local file path, data:image/... URI, or http(s):// image URL'),
        nodeId: z.string().optional().describe('Optional existing node ID to update with this image'),
        asFill: z.boolean().default(false).describe('When nodeId is set, apply as an image fill instead of node.imageSrc'),
        name: z.string().default('Image'),
        x: z.number().default(0),
        y: z.number().default(0),
        width: z.number().min(1).default(240),
        height: z.number().min(1).default(180),
        parentId: z.string().nullable().optional(),
      },
    },
    async ({ source, nodeId, asFill, name, x, y, width, height, parentId }) => {
      let dataUri = source;
      if (!source.startsWith('data:')) {
        if (/^https?:\/\//i.test(source)) {
          const resp = await fetch(source);
          if (!resp.ok) throw new Error(`Failed to fetch image (${resp.status}): ${source}`);
          const ct = resp.headers.get('content-type') || 'image/png';
          const buf = Buffer.from(await resp.arrayBuffer());
          dataUri = `data:${ct};base64,${buf.toString('base64')}`;
        } else {
          if (!fs.existsSync(source)) throw new Error(`Image file not found: ${source}`);
          const ext = path.extname(source).toLowerCase();
          const mime =
            ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.webp'
                ? 'image/webp'
                : ext === '.gif'
                  ? 'image/gif'
                  : ext === '.svg'
                    ? 'image/svg+xml'
                    : 'image/png';
          const buf = fs.readFileSync(source);
          dataUri = `data:${mime};base64,${buf.toString('base64')}`;
        }
      }

      const { result, rev, mode } = await bridge.mutate((store) => {
        if (nodeId) {
          const page = store.getActivePage();
          if (!page.nodes[nodeId]) throw new Error(`Node "${nodeId}" not found on active page.`);
          store.updateNodes([nodeId], (n) => {
            if (asFill || n.type !== 'image') {
              n.fills = [{ type: 'image', color: '#FFFFFF', opacity: 1, visible: true, imageSrc: dataUri }];
            } else {
              n.imageSrc = dataUri;
            }
          });
          return { nodeId, updated: true };
        }
        const createdId = store.createNode(
          'image',
          x,
          y,
          width,
          height,
          { name, imageSrc: dataUri, fills: [] },
          parentId ?? null
        );
        return { nodeId: createdId, created: true };
      });
      return jsonResult({ syncMode: mode, rev, ...result });
    }
  );

  server.registerTool(
    'list_fonts',
    {
      description: 'List available system fonts, uploaded custom fonts, and fonts currently used in the document.',
      inputSchema: {},
    },
    async () => {
      const { doc } = await bridge.readDoc();
      const used = new Set<string>();
      for (const p of doc.pages) {
        for (const n of Object.values(p.nodes)) {
          if (n.type === 'text' && n.fontFamily) used.add(n.fontFamily);
        }
      }
      return jsonResult({
        systemFonts: ['Inter', 'IBM Plex Sans', 'SF Pro Display', 'SF Pro Text', 'Roboto', 'JetBrains Mono', 'Georgia'],
        uploadedFonts: (doc.fonts ?? []).map((f) => ({ family: f.family, format: f.format })),
        usedInDocument: Array.from(used),
      });
    }
  );

  server.registerTool(
    'upload_font',
    {
      description: 'Upload and register a custom font (.ttf, .otf, .woff2, .woff) from a local file path or data URI for use in the document.',
      inputSchema: {
        family: z.string().describe('Font family name (e.g. "SF Pro Display")'),
        source: z.string().describe('Local font file path or data:font/... URI'),
      },
    },
    async ({ family, source }) => {
      let dataUri = source;
      let format = 'woff2';
      if (!source.startsWith('data:')) {
        if (!fs.existsSync(source)) throw new Error(`Font file not found: ${source}`);
        const ext = path.extname(source).toLowerCase();
        format = ext === '.ttf' ? 'truetype' : ext === '.otf' ? 'opentype' : ext === '.woff' ? 'woff' : 'woff2';
        const mime = ext === '.ttf' ? 'font/ttf' : ext === '.otf' ? 'font/otf' : ext === '.woff' ? 'font/woff' : 'font/woff2';
        const buf = fs.readFileSync(source);
        dataUri = `data:${mime};base64,${buf.toString('base64')}`;
      }
      const { rev, mode } = await bridge.mutate((store) => {
        store.mutateDoc((doc) => {
          const fonts = doc.fonts ? [...doc.fonts] : [];
          const idx = fonts.findIndex((f) => f.family.toLowerCase() === family.toLowerCase());
          const entry = { family, dataUri, format };
          if (idx >= 0) fonts[idx] = entry;
          else fonts.push(entry);
          doc.fonts = fonts;
        });
      });
      return jsonResult({ syncMode: mode, rev, family, format });
    }
  );

  server.registerResource(
    'project-schema',
    'vectorflow://schema/project',
    {
      description: 'TypeScript schema definitions for VectorFlow ProjectDocument and KitDefinition.',
      mimeType: 'text/plain',
    },
    async () => ({
      contents: [
        {
          uri: 'vectorflow://schema/project',
          mimeType: 'text/plain',
          text: `${PROJECT_SCHEMA_TS}\n\n${KIT_SCHEMA_TS}`,
        },
      ],
    })
  );

  server.registerTool(
    'batch_mutate',
    {
      description:
        'Execute multiple create_node, update_nodes, delete_nodes, and set_auto_layout operations atomically in a single undo step and single SSE broadcast.',
      inputSchema: {
        operations: z
          .array(
            z.object({
              op: z.enum(['create_node', 'update_nodes', 'delete_nodes', 'set_auto_layout']),
              args: z.record(z.string(), z.unknown()),
            })
          )
          .min(1)
          .max(100),
      },
    },
    async ({ operations }) => {
      const { result, rev, mode } = await bridge.mutate((store) => {
        const results: Array<{ op: string; result: unknown }> = [];
        const idMap: Record<string, string> = {};
        for (const step of operations) {
          const a = step.args;
          if (step.op === 'create_node') {
            const type = (typeof a.type === 'string' ? a.type : 'rect') as SceneNode['type'];
            const extra: Partial<SceneNode> = {};
            if (typeof a.name === 'string') extra.name = a.name;
            if (typeof a.cornerRadius === 'number') extra.cornerRadius = a.cornerRadius;
            if (Array.isArray(a.cornerRadii) && a.cornerRadii.length === 4) {
              extra.cornerRadii = a.cornerRadii as [number, number, number, number];
            }
            if (typeof a.cornerSmoothing === 'number') extra.cornerSmoothing = a.cornerSmoothing;
            if (typeof a.opacity === 'number') extra.opacity = a.opacity;
            if (typeof a.rotation === 'number') extra.rotation = a.rotation;
            if (typeof a.blur === 'number') extra.blur = a.blur;
            if (typeof a.backdropBlur === 'number') extra.backdropBlur = a.backdropBlur;
            if (typeof a.blendMode === 'string') extra.blendMode = a.blendMode as SceneNode['blendMode'];
            if (typeof a.clipContent === 'boolean') extra.clipContent = a.clipContent;
            if (typeof a.isMask === 'boolean') extra.isMask = a.isMask;
            if (typeof a.visible === 'boolean') extra.visible = a.visible;
            if (typeof a.locked === 'boolean') extra.locked = a.locked;
            if (Array.isArray(a.fills)) extra.fills = normalizeFills(a.fills, type);
            if (Array.isArray(a.strokes)) extra.strokes = normalizeStrokes(a.strokes);
            if (Array.isArray(a.shadows)) extra.shadows = normalizeShadows(a.shadows);
            if (typeof a.text === 'string') extra.text = a.text;
            if (typeof a.fontSize === 'number') extra.fontSize = a.fontSize;
            if (typeof a.fontWeight === 'number') extra.fontWeight = a.fontWeight;
            if (typeof a.fontFamily === 'string') extra.fontFamily = a.fontFamily;
            if (typeof a.letterSpacing === 'number') extra.letterSpacing = a.letterSpacing;
            if (typeof a.lineHeight === 'number') extra.lineHeight = a.lineHeight;
            if (typeof a.textAlign === 'string') extra.textAlign = a.textAlign as SceneNode['textAlign'];
            if (typeof a.textVerticalAlign === 'string') extra.textVerticalAlign = a.textVerticalAlign as SceneNode['textVerticalAlign'];
            const dStr = typeof a.svgPath === 'string' ? a.svgPath : typeof a.pathData === 'string' ? a.pathData : undefined;
            if (type === 'path' && dStr) {
              const parsed = parseSvgPathToPoints(dStr, true);
              extra.points = parsed.points;
              extra.closed = typeof a.closed === 'boolean' ? a.closed : parsed.closed;
            }
            const rawParent = typeof a.parentId === 'string' ? idMap[a.parentId] || a.parentId : null;
            const createdId = store.createNode(
              type,
              typeof a.x === 'number' ? a.x : 0,
              typeof a.y === 'number' ? a.y : 0,
              typeof a.width === 'number' ? a.width : 100,
              typeof a.height === 'number' ? a.height : 100,
              extra,
              rawParent
            );
            if (typeof a.id === 'string' && a.id.trim()) {
              const desired = a.id.trim();
              const pg = store.getActivePage();
              if (!pg.nodes[desired]) {
                store.mutateDoc((_d, p) => {
                  const n = p.nodes[createdId];
                  if (!n) return;
                  delete p.nodes[createdId];
                  n.id = desired;
                  p.nodes[desired] = n;
                  if (n.parentId && p.nodes[n.parentId]) {
                    p.nodes[n.parentId].children = p.nodes[n.parentId].children.map((c) => (c === createdId ? desired : c));
                  } else {
                    p.rootIds = p.rootIds.map((r) => (r === createdId ? desired : r));
                  }
                });
                idMap[desired] = desired;
                results.push({ op: step.op, result: desired });
              } else {
                idMap[desired] = createdId;
                results.push({ op: step.op, result: createdId });
              }
            } else {
              results.push({ op: step.op, result: createdId });
            }
          } else if (step.op === 'update_nodes') {
            const ids = Array.isArray(a.nodeIds)
              ? a.nodeIds.map((id) => idMap[String(id)] || String(id))
              : [];
            const patchObj = (a.patch && typeof a.patch === 'object' ? a.patch : {}) as Record<string, unknown>;
            store.updateNodes(ids, (n) => {
              Object.assign(n, patchObj);
              if (Array.isArray(patchObj.fills)) n.fills = normalizeFills(patchObj.fills, n.type);
              if (Array.isArray(patchObj.strokes)) n.strokes = normalizeStrokes(patchObj.strokes);
              if (Array.isArray(patchObj.shadows)) n.shadows = normalizeShadows(patchObj.shadows);
            });
            results.push({ op: step.op, result: ids });
          } else if (step.op === 'delete_nodes') {
            const ids = Array.isArray(a.nodeIds)
              ? a.nodeIds.map((id) => idMap[String(id)] || String(id))
              : [];
            store.deleteNodes(ids);
            results.push({ op: step.op, result: ids });
          } else if (step.op === 'set_auto_layout') {
            const fid = idMap[String(a.frameId)] || String(a.frameId);
            store.updateNodes([fid], (n) => {
              if (a.config && typeof a.config === 'object') n.autoLayout = a.config as AutoLayoutConfig;
            });
            store.reflowAutoLayout(store.getActivePage(), fid);
            results.push({ op: step.op, result: fid });
          }
        }
        return { count: results.length, idMap, results };
      });
      return jsonResult({ syncMode: mode, rev, ...result });
    }
  );

  server.registerTool(
    'search_icons',
    {
      description: 'Search the built-in Lucide vector icon library (1,400+ crisp SVG icons) by keyword.',
      inputSchema: {
        query: z.string().optional().describe('Keyword to match icon name (e.g. "phone", "mail", "sun", "arrow")'),
        limit: z.number().int().min(1).max(100).default(30),
      },
    },
    async ({ query, limit }) => {
      const icons = listAvailableIcons(query, limit);
      return jsonResult({ count: icons.length, icons });
    }
  );

  server.registerTool(
    'insert_icon',
    {
      description: 'Insert a crisp vector icon from the built-in Lucide icon library as editable VectorFlow path/shape nodes.',
      inputSchema: {
        iconName: z.string().describe('Icon slug from search_icons (e.g. "phone", "mail", "cloud-sun", "settings")'),
        x: z.number().default(0),
        y: z.number().default(0),
        size: z.number().min(8).max(512).default(24),
        color: z.string().default('#FFFFFF'),
        strokeWidth: z.number().min(0.5).max(8).default(2),
        parentId: z.string().nullable().optional(),
      },
    },
    async ({ iconName, x, y, size, color, strokeWidth, parentId }) => {
      const svg = buildLucideIconSvg(iconName, { size: 24, color, strokeWidth });
      const parsed = parseSvgToNodes(svg, x, y, `Icon · ${iconName}`);
      const scale = size / 24;
      const { result, rev, mode } = await bridge.mutate((store) => {
        const frameId = store.createNode(
          'frame',
          x,
          y,
          size,
          size,
          { ...parsed.frame, width: size, height: size, clipContent: false },
          parentId ?? null
        );
        const childIds: string[] = [];
        for (const ch of parsed.children) {
          const scaledPts = ch.points?.map((p) => ({
            ...p,
            x: p.x * scale,
            y: p.y * scale,
            inX: p.inX !== undefined ? p.inX * scale : undefined,
            inY: p.inY !== undefined ? p.inY * scale : undefined,
            outX: p.outX !== undefined ? p.outX * scale : undefined,
            outY: p.outY !== undefined ? p.outY * scale : undefined,
          }));
          const scaledStrokes = ch.strokes?.map((st) => ({
            ...st,
            width: Math.max(0.5, st.width * scale),
          }));
          const cid = store.createNode(
            ch.type,
            ch.x * scale,
            ch.y * scale,
            Math.max(1, ch.width * scale),
            Math.max(1, ch.height * scale),
            { ...ch, points: scaledPts, strokes: scaledStrokes },
            frameId
          );
          childIds.push(cid);
        }
        return { frameId, childIds, iconName, size };
      });
      return jsonResult({ syncMode: mode, rev, ...result });
    }
  );

  server.registerResource(
    'active-page',
    'vectorflow://page/active',
    {
      description: 'Live JSON of the currently active page.',
      mimeType: 'application/json',
    },
    async () => {
      const { doc } = await bridge.readDoc();
      const page = getPageOrActive(doc);
      return {
        contents: [
          {
            uri: 'vectorflow://page/active',
            mimeType: 'application/json',
            text: JSON.stringify(page, null, 2),
          },
        ],
      };
    }
  );

  server.registerResource(
    'active-selection',
    'vectorflow://selection',
    {
      description: 'Currently selected node IDs and their summaries.',
      mimeType: 'application/json',
    },
    async () => {
      const { doc, selectedIds } = await bridge.readDoc();
      const page = getPageOrActive(doc);
      return {
        contents: [
          {
            uri: 'vectorflow://selection',
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                pageId: page.id,
                selectedIds,
                nodes: selectedIds.map((id) => page.nodes[id]).filter(Boolean),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerResource(
    'document-styles',
    'vectorflow://styles',
    {
      description: 'Color styles, text styles, and uploaded fonts in the active document.',
      mimeType: 'application/json',
    },
    async () => {
      const { doc } = await bridge.readDoc();
      return {
        contents: [
          {
            uri: 'vectorflow://styles',
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                colorStyles: doc.colorStyles ?? [],
                textStyles: doc.textStyles ?? [],
                fonts: (doc.fonts ?? []).map((f) => ({ family: f.family, format: f.format })),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerResource(
    'active-document',
    'vectorflow://document/active',
    {
      description: 'Live JSON snapshot of the active VectorFlow ProjectDocument.',
      mimeType: 'application/json',
    },
    async () => {
      const { doc } = await bridge.readDoc();
      return {
        contents: [
          {
            uri: 'vectorflow://document/active',
            mimeType: 'application/json',
            text: JSON.stringify(doc, null, 2),
          },
        ],
      };
    }
  );

  server.registerPrompt(
    'design-ui-screen',
    {
      description:
        'Guide an AI agent to design a clean UI screen in VectorFlow using frames, auto-layout, Material 3 kits, and visual render verification.',
      argsSchema: {
        goal: z.string().describe('What screen or component to design'),
      },
    },
    ({ goal }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Design a VectorFlow UI screen for: "${goal}".
1. Call get_document_overview and get_page_tree to inspect the canvas.
2. Build with create_node (using autoLayout + layoutSizingHorizontal/Vertical), insert_kit_item, or apply_layout_json.
3. Call render() to visually inspect your layout and zoom_to_fit() so the user sees it cleanly.`,
          },
        },
      ],
    })
  );

  return server;
}
