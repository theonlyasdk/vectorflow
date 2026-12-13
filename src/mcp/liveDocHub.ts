import fs from 'node:fs';
import path from 'node:path';
import type { Response } from 'express';
import type { KitDefinition } from '../engine/kits/types.ts';
import { getWorldBounds } from '../engine/math.ts';
import { cloneDoc, createStarterDocument, DesignStore } from '../engine/store.ts';
import type { ProjectDocument } from '../engine/types.ts';

export type SyncSource = 'mcp' | 'browser';

export interface AgentCursorState {
  visible: boolean;
  x: number;
  y: number;
  label?: string;
  action?: 'move' | 'click' | 'create' | 'edit' | 'delete' | 'select';
  timestamp: number;
}

export interface LiveDocSnapshot {
  doc: ProjectDocument;
  rev: number;
  selectedIds: string[];
}

export interface ChangeRecord {
  rev: number;
  timestamp: number;
  source: SyncSource;
  pageId: string;
  addedIds: string[];
  updatedIds: string[];
  deletedIds: string[];
  summary: string;
}

export class RevConflictError extends Error {
  constructor(
    public readonly currentRev: number,
    public readonly recentChanges: ChangeRecord[]
  ) {
    super(
      `Revision conflict: expected rev ${currentRev}. Call get_changes or re-read the document before retrying.`
    );
    this.name = 'RevConflictError';
  }
}

export function getMcpStatePath(): string {
  return path.join(process.cwd(), '.vectorflow', 'mcp-state.json');
}

export function loadMcpEnabledState(): boolean {
  try {
    const p = getMcpStatePath();
    if (!fs.existsSync(p)) return true;
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as { enabled?: unknown };
    return typeof parsed?.enabled === 'boolean' ? parsed.enabled : true;
  } catch {
    return true;
  }
}

export function saveMcpEnabledState(enabled: boolean): void {
  try {
    const p = getMcpStatePath();
    const dir = path.dirname(p);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ enabled, updatedAt: Date.now() }, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

export function getDefaultDocPath(): string {
  const envPath = process.env.VECTORFLOW_DOC_PATH?.trim();
  if (envPath) return path.resolve(envPath);
  return path.join(process.cwd(), '.vectorflow', 'active.vectorflow.json');
}

export function loadDocFromDisk(filePath: string): ProjectDocument | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as ProjectDocument;
    if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
      return parsed;
    }
  } catch {
    // Ignore corrupt/unreadable disk file and fall back to starter doc
  }
  return null;
}

export function saveDocToDisk(filePath: string, doc: ProjectDocument): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(doc, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function diffDocs(
  prevDoc: ProjectDocument,
  nextDoc: ProjectDocument,
  rev: number,
  source: SyncSource
): ChangeRecord {
  const pageId = nextDoc.activePageId;
  const prevPage = prevDoc.pages.find((p) => p.id === pageId);
  const nextPage = nextDoc.pages.find((p) => p.id === pageId);

  const addedIds: string[] = [];
  const updatedIds: string[] = [];
  const deletedIds: string[] = [];

  if (prevPage && nextPage) {
    const prevNodes = prevPage.nodes;
    const nextNodes = nextPage.nodes;
    for (const id of Object.keys(nextNodes)) {
      if (!prevNodes[id]) {
        addedIds.push(id);
      } else if (JSON.stringify(prevNodes[id]) !== JSON.stringify(nextNodes[id])) {
        updatedIds.push(id);
      }
    }
    for (const id of Object.keys(prevNodes)) {
      if (!nextNodes[id]) {
        deletedIds.push(id);
      }
    }
  }

  const parts: string[] = [];
  if (addedIds.length) parts.push(`+${addedIds.length} added`);
  if (updatedIds.length) parts.push(`~${updatedIds.length} updated`);
  if (deletedIds.length) parts.push(`-${deletedIds.length} deleted`);
  if (parts.length === 0) {
    if (prevDoc.activePageId !== nextDoc.activePageId) parts.push('switched page');
    else parts.push('document/camera updated');
  }

  return {
    rev,
    timestamp: Date.now(),
    source,
    pageId,
    addedIds,
    updatedIds,
    deletedIds,
    summary: parts.join(', '),
  };
}

/**
 * Canonical server-side document hub that keeps OpenCode/MCP clients
 * and open VectorFlow browser tabs synchronized in real time via SSE.
 */
export class LiveDocHub {
  private readonly store: DesignStore;
  private readonly filePath: string;
  private readonly kitsPath: string;
  private customKits: KitDefinition[] = [];
  private readonly clients = new Set<Response>();
  private readonly changes: ChangeRecord[] = [];
  private rev = 1;
  private saveTimer: NodeJS.Timeout | null = null;
  private cursor: AgentCursorState = {
    visible: false,
    x: 0,
    y: 0,
    label: 'OpenCode',
    action: 'move',
    timestamp: 0,
  };

  constructor(filePath = getDefaultDocPath()) {
    this.filePath = filePath;
    this.kitsPath = path.join(path.dirname(filePath), 'kits.json');
    const saved = loadDocFromDisk(filePath);
    this.store = new DesignStore(saved ?? createStarterDocument());
    this.customKits = this.loadKitsFromDisk();
  }

  private loadKitsFromDisk(): KitDefinition[] {
    try {
      if (!fs.existsSync(this.kitsPath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.kitsPath, 'utf8'));
      return Array.isArray(parsed) ? (parsed as KitDefinition[]) : [];
    } catch {
      return [];
    }
  }

  private saveKitsToDisk(): void {
    try {
      const dir = path.dirname(this.kitsPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.kitsPath, JSON.stringify(this.customKits, null, 2), 'utf8');
    } catch (err) {
      console.error('[VectorFlow LiveDocHub] Failed to persist kits:', err);
    }
  }

  public getCustomKits(): KitDefinition[] {
    return this.customKits.map((k) => JSON.parse(JSON.stringify(k)) as KitDefinition);
  }

  public saveCustomKit(kit: KitDefinition): KitDefinition[] {
    const idx = this.customKits.findIndex((k) => k.id === kit.id);
    if (idx >= 0) this.customKits[idx] = kit;
    else this.customKits.push(kit);
    this.saveKitsToDisk();
    const list = this.getCustomKits();
    for (const client of this.clients) {
      this.sendSseEvent(client, 'kits-updated', { kits: list });
    }
    return list;
  }

  public deleteCustomKit(kitId: string): KitDefinition[] {
    this.customKits = this.customKits.filter((k) => k.id !== kitId);
    this.saveKitsToDisk();
    const list = this.getCustomKits();
    for (const client of this.clients) {
      this.sendSseEvent(client, 'kits-updated', { kits: list });
    }
    return list;
  }

  public getFilePath(): string {
    return this.filePath;
  }

  public getSnapshot(): LiveDocSnapshot {
    return {
      doc: cloneDoc(this.store.state.doc),
      rev: this.rev,
      selectedIds: [...this.store.state.selectedIds],
    };
  }

  public getChanges(sinceRev = 0): { currentRev: number; changes: ChangeRecord[] } {
    return {
      currentRev: this.rev,
      changes: this.changes.filter((c) => c.rev > sinceRev),
    };
  }

  public getStore(): DesignStore {
    return this.store;
  }

  private recordChange(prevDoc: ProjectDocument, nextDoc: ProjectDocument, source: SyncSource): ChangeRecord {
    const record = diffDocs(prevDoc, nextDoc, this.rev, source);
    this.changes.push(record);
    if (this.changes.length > 100) {
      this.changes.shift();
    }
    return record;
  }

  public getCursor(): AgentCursorState {
    return { ...this.cursor };
  }

  public setCursor(partial: Partial<AgentCursorState>): AgentCursorState {
    this.cursor = {
      ...this.cursor,
      ...partial,
      timestamp: Date.now(),
    };
    for (const client of this.clients) {
      this.sendSseEvent(client, 'agent-cursor', { cursor: this.cursor });
    }
    return this.getCursor();
  }

  private autoUpdateCursorFromChange(record: ChangeRecord): void {
    if (record.source !== 'mcp') return;
    const page = this.store.state.doc.pages.find((p) => p.id === record.pageId);
    if (!page) return;
    const targetId = record.addedIds[0] || record.updatedIds[0] || this.store.state.selectedIds[0];
    if (!targetId) return;
    const node = page.nodes[targetId];
    if (!node) return;
    const bounds = getWorldBounds(page, targetId);
    const action: AgentCursorState['action'] = record.addedIds.length
      ? 'create'
      : record.updatedIds.length
        ? 'edit'
        : 'select';
    const verb = action === 'create' ? 'Created' : action === 'edit' ? 'Edited' : 'Selected';
    this.setCursor({
      visible: true,
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
      action,
      label: `OpenCode · ${verb} ${node.name || node.type}`,
    });
  }

  public applyFromBrowser(doc: ProjectDocument, selectedIds?: string[]): LiveDocSnapshot {
    if (!doc || !Array.isArray(doc.pages) || doc.pages.length === 0) {
      return this.getSnapshot();
    }
    const prevDoc = cloneDoc(this.store.state.doc);
    this.store.loadProject(doc);
    if (Array.isArray(selectedIds)) {
      this.store.setSelection(selectedIds);
    }
    this.rev += 1;
    this.recordChange(prevDoc, this.store.state.doc, 'browser');
    this.scheduleSave();
    const snap = this.getSnapshot();
    this.broadcast({ type: 'doc-updated', ...snap, source: 'browser' });
    return snap;
  }

  public mutateFromMcp<T>(fn: (store: DesignStore) => T): { result: T; snapshot: LiveDocSnapshot } {
    const prevDoc = cloneDoc(this.store.state.doc);
    const result = fn(this.store);
    this.rev += 1;
    const record = this.recordChange(prevDoc, this.store.state.doc, 'mcp');
    this.saveImmediate();
    const snapshot = this.getSnapshot();
    this.broadcast({ type: 'doc-updated', ...snapshot, source: 'mcp' });
    this.autoUpdateCursorFromChange(record);
    return { result, snapshot };
  }

  public replaceFromMcp(
    doc: ProjectDocument,
    selectedIds?: string[],
    baseRev?: number
  ): LiveDocSnapshot {
    if (baseRev !== undefined && baseRev !== this.rev) {
      throw new RevConflictError(this.rev, this.getChanges(baseRev).changes);
    }
    const prevDoc = cloneDoc(this.store.state.doc);
    const nextDoc = cloneDoc(doc);
    this.store.mutateDoc((currentDoc) => {
      for (const key of Object.keys(currentDoc) as Array<keyof ProjectDocument>) {
        if (!(key in nextDoc)) {
          delete (currentDoc as unknown as Record<string, unknown>)[key];
        }
      }
      Object.assign(currentDoc, nextDoc);
      if (!currentDoc.colorStyles) currentDoc.colorStyles = prevDoc.colorStyles ?? [];
      if (!currentDoc.textStyles) currentDoc.textStyles = prevDoc.textStyles ?? [];
    });
    if (Array.isArray(selectedIds)) {
      this.store.setSelection(selectedIds);
    }
    this.rev += 1;
    const record = this.recordChange(prevDoc, this.store.state.doc, 'mcp');
    this.saveImmediate();
    const snapshot = this.getSnapshot();
    this.broadcast({ type: 'doc-updated', ...snapshot, source: 'mcp' });
    this.autoUpdateCursorFromChange(record);
    return snapshot;
  }

  public undoFromMcp(): LiveDocSnapshot {
    return this.mutateFromMcp((store) => {
      store.undo();
    }).snapshot;
  }

  public redoFromMcp(): LiveDocSnapshot {
    return this.mutateFromMcp((store) => {
      store.redo();
    }).snapshot;
  }

  public subscribeSse(res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    this.clients.add(res);
    const snapshot = this.getSnapshot();
    this.sendSseEvent(res, 'init', snapshot);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        this.clients.delete(res);
      }
    }, 25_000);

    res.on('close', () => {
      clearInterval(keepAlive);
      this.clients.delete(res);
    });
  }

  private broadcast(payload: {
    type: string;
    doc: ProjectDocument;
    rev: number;
    selectedIds: string[];
    source: SyncSource;
  }): void {
    for (const client of this.clients) {
      this.sendSseEvent(client, 'doc-updated', payload);
    }
  }

  private sendSseEvent(res: Response, event: string, data: unknown): void {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveImmediate();
    }, 300);
  }

  private saveImmediate(): void {
    try {
      saveDocToDisk(this.filePath, this.store.state.doc);
    } catch (err) {
      console.error('[VectorFlow LiveDocHub] Failed to persist document:', err);
    }
  }
}
