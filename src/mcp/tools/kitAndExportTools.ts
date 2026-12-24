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
export function registerKitAndExportTools(server: McpServer, bridge: VectorFlowBridge): void {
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
          .enum(['instant', 'dissolve', 'slide-left', 'slide-right', 'slide-up', 'smart-animate'])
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
}
