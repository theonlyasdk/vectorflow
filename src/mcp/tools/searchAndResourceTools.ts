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
export function registerSearchAndResourceTools(server: McpServer, bridge: VectorFlowBridge): void {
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
          { ...parsed.frame, width: size, height: size, clipContent: false, lockAspectRatio: true },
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

}
