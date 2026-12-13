import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildGeminiModifyInstruction,
  buildGeminiSystemInstruction,
  normalizeGeneratedKit,
  normalizeGeneratedPage,
  normalizeGeneratedProject,
  normalizeModifiedNodes,
} from './src/engine/schemaDoc.ts';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { KitColorToken } from './src/engine/kits/index.ts';
import type { ProjectDocument, SceneNode } from './src/engine/types.ts';
import {
  LiveDocHub,
  loadMcpEnabledState,
  RevConflictError,
  saveMcpEnabledState,
} from './src/mcp/liveDocHub.ts';
import { HubBridge } from './src/mcp/bridge.ts';
import { createVectorFlowMcpServer } from './src/mcp/server.ts';
import { registerAiRoutes } from './server/aiRoutes.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  const liveHub = new LiveDocHub();
  const hubBridge = new HubBridge(liveHub);
  let mcpEnabled = process.env.VECTORFLOW_MCP === '1' || loadMcpEnabledState();
  const mcpCliPath = path.resolve(process.cwd(), 'dist-mcp', 'cli.js').replace(/\\/g, '/');
  const opencodeConfigPath = path.join(os.homedir(), '.config', 'opencode', 'opencode.json');

  const isOpencodeInstalled = (): boolean => {
    try {
      if (!fs.existsSync(opencodeConfigPath)) return false;
      const cfg = JSON.parse(fs.readFileSync(opencodeConfigPath, 'utf8')) as {
        mcp?: { vectorflow?: unknown; servers?: { vectorflow?: unknown } };
      };
      return Boolean(cfg?.mcp?.servers?.vectorflow || cfg?.mcp?.vectorflow);
    } catch {
      return false;
    }
  };

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      mcp: mcpEnabled,
    });
  });

  app.get('/api/mcp/status', (_req, res) => {
    res.json({
      enabled: mcpEnabled,
      httpUrl: `http://localhost:${port}/mcp`,
      cliPath: mcpCliPath,
      opencodeInstalled: isOpencodeInstalled(),
    });
  });

  app.post('/api/mcp/install-opencode', (_req, res) => {
    try {
      const dir = path.dirname(opencodeConfigPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let cfg: Record<string, unknown> = { $schema: 'https://opencode.ai/config.json' };
      if (fs.existsSync(opencodeConfigPath)) {
        cfg = JSON.parse(fs.readFileSync(opencodeConfigPath, 'utf8')) as Record<string, unknown>;
      }
      if (!cfg.mcp || typeof cfg.mcp !== 'object') {
        cfg.mcp = {};
      }
      const mcpObj = cfg.mcp as Record<string, unknown>;
      const targetContainer =
        mcpObj.servers && typeof mcpObj.servers === 'object'
          ? (mcpObj.servers as Record<string, unknown>)
          : mcpObj;

      targetContainer.vectorflow = {
        type: 'local',
        command: ['node', path.resolve(process.cwd(), 'dist-mcp', 'cli.js')],
        environment: {
          VECTORFLOW_URL: `http://localhost:${port}`,
        },
      };

      fs.writeFileSync(opencodeConfigPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
      return res.json({ ok: true, configPath: opencodeConfigPath, opencodeInstalled: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update opencode.json';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/mcp/toggle', (req, res) => {
    const body = req.body as { enabled?: unknown };
    mcpEnabled = Boolean(body?.enabled);
    saveMcpEnabledState(mcpEnabled);
    res.json({
      enabled: mcpEnabled,
      httpUrl: `http://localhost:${port}/mcp`,
      cliPath: mcpCliPath,
    });
  });

  // Live Document Sync Hub (for OpenCode / MCP <-> Browser sync)
  app.get('/api/live/doc', (_req, res) => {
    res.json(liveHub.getSnapshot());
  });

  app.post('/api/live/doc', (req, res) => {
    const body = req.body as { doc?: ProjectDocument; selectedIds?: string[] };
    if (!body?.doc || !Array.isArray(body.doc.pages) || body.doc.pages.length === 0) {
      return res.status(400).json({ error: 'Invalid ProjectDocument payload' });
    }
    return res.json(liveHub.applyFromBrowser(body.doc, body.selectedIds));
  });

  app.post('/api/live/mcp-doc', (req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    const body = req.body as { doc?: ProjectDocument; selectedIds?: string[]; baseRev?: number };
    if (!body?.doc || !Array.isArray(body.doc.pages) || body.doc.pages.length === 0) {
      return res.status(400).json({ error: 'Invalid ProjectDocument payload' });
    }
    try {
      return res.json(liveHub.replaceFromMcp(body.doc, body.selectedIds, body.baseRev));
    } catch (err) {
      if (err instanceof RevConflictError) {
        return res.status(409).json({
          error: err.message,
          code: 'REV_CONFLICT',
          currentRev: err.currentRev,
          recentChanges: err.recentChanges,
        });
      }
      throw err;
    }
  });

  app.get('/api/live/changes', (req, res) => {
    const sinceRev = Number(req.query.sinceRev) || 0;
    return res.json(liveHub.getChanges(sinceRev));
  });

  app.post('/api/live/cursor', (req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    const body = req.body as Record<string, unknown>;
    return res.json({ cursor: liveHub.setCursor(body) });
  });

  app.post('/api/live/undo', (_req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    return res.json(liveHub.undoFromMcp());
  });

  app.post('/api/live/redo', (_req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is disabled in the VectorFlow app.' });
    }
    return res.json(liveHub.redoFromMcp());
  });

  app.get('/api/live/events', (_req, res) => {
    liveHub.subscribeSse(res);
  });

  // Live Custom Kits Sync
  app.get('/api/live/kits', (_req, res) => {
    res.json({ kits: liveHub.getCustomKits() });
  });

  app.post('/api/live/kits', (req, res) => {
    const body = req.body as { kit?: import('./src/engine/kits/types.ts').KitDefinition };
    if (!body?.kit || !body.kit.id || !body.kit.name) {
      return res.status(400).json({ error: 'Invalid KitDefinition payload' });
    }
    return res.json({ kits: liveHub.saveCustomKit(body.kit) });
  });

  app.delete('/api/live/kits/:kitId', (req, res) => {
    return res.json({ kits: liveHub.deleteCustomKit(req.params.kitId) });
  });

  // Streamable HTTP MCP Endpoint (installable on remote/HTTP MCP clients)
  app.all('/mcp', async (req, res) => {
    if (!mcpEnabled) {
      return res.status(503).json({ error: 'VectorFlow MCP is not started. Enable MCP in VectorFlow first.' });
    }
    try {
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      const mcpServer = createVectorFlowMcpServer(hubBridge);
      res.on('close', () => {
        transport.close().catch(() => {});
        mcpServer.close().catch(() => {});
      });
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[VectorFlow MCP] HTTP transport error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'MCP transport error' });
      }
    }
  });

  registerAiRoutes(app);

  // Ensure /api/* errors (e.g., malformed JSON body or 413 payload too large) always return JSON
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const anyErr = err as { status?: number; type?: string; message?: string };
    const status = typeof anyErr?.status === 'number' ? anyErr.status : 400;
    const message =
      anyErr?.type === 'entity.too.large'
        ? 'Request payload exceeds the 25 MB limit.'
        : anyErr?.message || 'Invalid API request.';
    console.error('[AI API] Middleware error:', { status, message, err });
    res.status(status).json({ error: message, code: 'BAD_REQUEST', retryable: false });
  });

  // Ensure unmatched /api/* routes return JSON 404 instead of falling through to SPA HTML
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'ROUTE_NOT_FOUND',
      retryable: false,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    const nets = os.networkInterfaces();
    const networkUrls: string[] = [];
    for (const ifaces of Object.values(nets)) {
      for (const iface of ifaces || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          networkUrls.push(`http://${iface.address}:${port}/`);
        }
      }
    }
    console.log('');
    console.log(`  VECTORFLOW  ready`);
    console.log('');
    console.log(`  ➜  Local:   http://localhost:${port}/`);
    for (const netUrl of networkUrls) {
      console.log(`  ➜  Network: ${netUrl}`);
    }
    console.log(`  ➜  MCP:     http://localhost:${port}/mcp`);
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

