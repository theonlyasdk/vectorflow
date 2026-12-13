import fs from 'node:fs';
import path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Resvg } from '@resvg/resvg-js';
import { z } from 'zod';
import { generateCodeForSelection } from '../../engine/codeGen.ts';
import {
  buildKitColorRemap,
  BUILTIN_KITS,
  COLOR_PALETTE_PRESETS,
  type KitColorToken,
  type KitDefinition,
  type KitItemDefinition,
  type KitNodeBlueprint,
} from '../../engine/kits/index.ts';
import { getPolygonVertices, getSelectionBounds, getStarVertices } from '../../engine/math.ts';
import { buildLucideIconSvg, listAvailableIcons } from '../iconCatalog.ts';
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
} from '../../engine/schemaDoc.ts';
import { createUid } from '../../engine/store.ts';
import { buildSvgDocument, getExportBoundsPure } from '../../engine/svgExporter.ts';
import { parseSvgPathToPoints, parseSvgToNodes } from '../../engine/svgPathParser.ts';
import type {
  AutoLayoutConfig,
  LayoutConstraints,
  NodeEffect,
  Page,
  PathPoint,
  ProjectDocument,
  SceneNode,
} from '../../engine/types.ts';
import type { VectorFlowBridge } from '../bridge.ts';
import { generateComposeCode, generateSwiftUiCode } from '../mobileCodeGen.ts';
import {
  autoLayoutSchema,
  blendModeSchema,
  constraintsSchema,
  effectSchema,
  errorResult,
  fillSchema,
  flattenLayoutNodes,
  getPageOrActive,
  jsonResult,
  layoutSizingSchema,
  pathPointSchema,
  shadowSchema,
  strokeSchema,
  summarizeNodeTree,
  textResult,
} from '../mcpHelpers.ts';
export function registerInspectAndPageTools(server: McpServer, bridge: VectorFlowBridge): void {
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
}
