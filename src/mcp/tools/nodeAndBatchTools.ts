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
export function registerNodeAndBatchTools(server: McpServer, bridge: VectorFlowBridge): void {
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
}
