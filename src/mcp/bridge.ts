import fs from 'node:fs';
import path from 'node:path';
import type { KitDefinition } from '../engine/kits/types.ts';
import { cloneDoc, createStarterDocument, DesignStore } from '../engine/store.ts';
import type { ProjectDocument } from '../engine/types.ts';
import {
  type AgentCursorState,
  type ChangeRecord,
  getDefaultDocPath,
  LiveDocHub,
  loadDocFromDisk,
  saveDocToDisk,
} from './liveDocHub.ts';

export interface BridgeResult<T> {
  result: T;
  doc: ProjectDocument;
  rev: number;
  selectedIds: string[];
  mode: 'live-hub' | 'http-live' | 'file';
}

export interface BridgeSnapshot {
  doc: ProjectDocument;
  rev: number;
  selectedIds: string[];
  mode: 'live-hub' | 'http-live' | 'file';
}

export interface VectorFlowBridge {
  readDoc(): Promise<BridgeSnapshot>;
  mutate<T>(fn: (store: DesignStore) => T): Promise<BridgeResult<T>>;
  replaceDoc(doc: ProjectDocument, selectedIds?: string[]): Promise<BridgeSnapshot>;
  undo(): Promise<BridgeSnapshot>;
  redo(): Promise<BridgeSnapshot>;
  getChanges(sinceRev?: number): Promise<{ currentRev: number; changes: ChangeRecord[] }>;
  setCursor(cursor: Partial<AgentCursorState>): Promise<AgentCursorState>;
  listCustomKits(): Promise<KitDefinition[]>;
  saveCustomKit(kit: KitDefinition): Promise<KitDefinition[]>;
  deleteCustomKit(kitId: string): Promise<KitDefinition[]>;
}

/**
 * In-process bridge used by the Express /mcp Streamable HTTP endpoint.
 */
export class HubBridge implements VectorFlowBridge {
  constructor(private readonly hub: LiveDocHub) {}

  async readDoc(): Promise<BridgeSnapshot> {
    const snap = this.hub.getSnapshot();
    return { ...snap, mode: 'live-hub' };
  }

  async mutate<T>(fn: (store: DesignStore) => T): Promise<BridgeResult<T>> {
    const { result, snapshot } = this.hub.mutateFromMcp(fn);
    return {
      result,
      doc: snapshot.doc,
      rev: snapshot.rev,
      selectedIds: snapshot.selectedIds,
      mode: 'live-hub',
    };
  }

  async replaceDoc(doc: ProjectDocument, selectedIds?: string[]): Promise<BridgeSnapshot> {
    const snap = this.hub.replaceFromMcp(doc, selectedIds);
    return { ...snap, mode: 'live-hub' };
  }

  async undo(): Promise<BridgeSnapshot> {
    const snap = this.hub.undoFromMcp();
    return { ...snap, mode: 'live-hub' };
  }

  async redo(): Promise<BridgeSnapshot> {
    const snap = this.hub.redoFromMcp();
    return { ...snap, mode: 'live-hub' };
  }

  async getChanges(sinceRev = 0) {
    return this.hub.getChanges(sinceRev);
  }

  async setCursor(cursor: Partial<AgentCursorState>) {
    return this.hub.setCursor(cursor);
  }

  async listCustomKits() {
    return this.hub.getCustomKits();
  }

  async saveCustomKit(kit: KitDefinition) {
    return this.hub.saveCustomKit(kit);
  }

  async deleteCustomKit(kitId: string) {
    return this.hub.deleteCustomKit(kitId);
  }
}

/**
 * Auto-detecting bridge for the stdio CLI (`vectorflow-mcp`):
 * - If VectorFlow's server is running with MCP enabled, syncs live via /api/live/*.
 * - If VectorFlow's server is running with MCP disabled, throws an actionable error.
 * - If offline, falls back to reading/writing `filePath` directly on disk.
 */
export class AutoBridge implements VectorFlowBridge {
  private readonly serverUrl: string;
  private readonly filePath: string;
  private offlineStore: DesignStore | null = null;
  private offlineRev = 1;

  constructor(options?: { serverUrl?: string; filePath?: string }) {
    this.serverUrl = (options?.serverUrl || process.env.VECTORFLOW_URL || 'http://localhost:3000').replace(/\/+$/, '');
    this.filePath = options?.filePath || getDefaultDocPath();
  }

  private getOfflineStore(): DesignStore {
    if (!this.offlineStore) {
      const saved = loadDocFromDisk(this.filePath);
      this.offlineStore = new DesignStore(saved ?? createStarterDocument());
    }
    return this.offlineStore;
  }

  private async tryFetchJson<T>(endpoint: string, init?: RequestInit): Promise<T | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetch(`${this.serverUrl}${endpoint}`, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers || {}),
        },
      });
      if (!res.ok) {
        let errMsg = `HTTP ${res.status} on ${endpoint}`;
        try {
          const errBody = (await res.json()) as { error?: string; currentRev?: number };
          if (errBody?.error) errMsg = errBody.error;
        } catch {
          // ignore JSON parse failure
        }
        if (res.status === 409 || (endpoint.startsWith('/api/live/') && res.status >= 400 && res.status !== 404)) {
          throw new Error(errMsg);
        }
        return null;
      }
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof Error && !err.name.includes('Abort') && !err.message.includes('fetch failed') && !err.message.includes('ECONNREFUSED')) {
        throw err;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async checkServerMcpState(): Promise<'enabled' | 'disabled' | 'offline'> {
    const status = await this.tryFetchJson<{ enabled?: boolean }>('/api/mcp/status');
    if (!status) return 'offline';
    return status.enabled ? 'enabled' : 'disabled';
  }

  async readDoc(): Promise<BridgeSnapshot> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const live = await this.tryFetchJson<{ doc: ProjectDocument; rev: number; selectedIds?: string[] }>('/api/live/doc');
      if (live?.doc) {
        return {
          doc: live.doc,
          rev: live.rev,
          selectedIds: live.selectedIds || [],
          mode: 'http-live',
        };
      }
    }
    const store = this.getOfflineStore();
    return {
      doc: cloneDoc(store.state.doc),
      rev: this.offlineRev,
      selectedIds: [...store.state.selectedIds],
      mode: 'file',
    };
  }

  async mutate<T>(fn: (store: DesignStore) => T): Promise<BridgeResult<T>> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const live = await this.tryFetchJson<{ doc: ProjectDocument; rev: number; selectedIds?: string[] }>('/api/live/doc');
      if (live?.doc) {
        const tempStore = new DesignStore(live.doc);
        if (Array.isArray(live.selectedIds)) {
          tempStore.setSelection(live.selectedIds);
        }
        const result = fn(tempStore);
        const pushed = await this.tryFetchJson<{ doc: ProjectDocument; rev: number; selectedIds?: string[] }>('/api/live/mcp-doc', {
          method: 'POST',
          body: JSON.stringify({
            doc: tempStore.state.doc,
            selectedIds: tempStore.state.selectedIds,
            baseRev: live.rev,
          }),
        });
        if (pushed?.doc) {
          return {
            result,
            doc: pushed.doc,
            rev: pushed.rev,
            selectedIds: pushed.selectedIds ?? tempStore.state.selectedIds,
            mode: 'http-live',
          };
        }
      }
    }

    const store = this.getOfflineStore();
    const result = fn(store);
    this.offlineRev += 1;
    saveDocToDisk(this.filePath, store.state.doc);
    return {
      result,
      doc: cloneDoc(store.state.doc),
      rev: this.offlineRev,
      selectedIds: [...store.state.selectedIds],
      mode: 'file',
    };
  }

  async replaceDoc(doc: ProjectDocument, selectedIds?: string[]): Promise<BridgeSnapshot> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const pushed = await this.tryFetchJson<{ doc: ProjectDocument; rev: number; selectedIds?: string[] }>('/api/live/mcp-doc', {
        method: 'POST',
        body: JSON.stringify({ doc, selectedIds }),
      });
      if (pushed?.doc) {
        return {
          doc: pushed.doc,
          rev: pushed.rev,
          selectedIds: pushed.selectedIds || [],
          mode: 'http-live',
        };
      }
    }
    const store = this.getOfflineStore();
    store.loadProject(doc);
    if (Array.isArray(selectedIds)) store.setSelection(selectedIds);
    this.offlineRev += 1;
    saveDocToDisk(this.filePath, store.state.doc);
    return {
      doc: cloneDoc(store.state.doc),
      rev: this.offlineRev,
      selectedIds: [...store.state.selectedIds],
      mode: 'file',
    };
  }

  async undo(): Promise<BridgeSnapshot> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const live = await this.tryFetchJson<{ doc: ProjectDocument; rev: number; selectedIds?: string[] }>('/api/live/undo', {
        method: 'POST',
      });
      if (live?.doc) {
        return {
          doc: live.doc,
          rev: live.rev,
          selectedIds: live.selectedIds || [],
          mode: 'http-live',
        };
      }
    }
    const store = this.getOfflineStore();
    store.undo();
    this.offlineRev += 1;
    saveDocToDisk(this.filePath, store.state.doc);
    return {
      doc: cloneDoc(store.state.doc),
      rev: this.offlineRev,
      selectedIds: [...store.state.selectedIds],
      mode: 'file',
    };
  }

  async redo(): Promise<BridgeSnapshot> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const live = await this.tryFetchJson<{ doc: ProjectDocument; rev: number; selectedIds?: string[] }>('/api/live/redo', {
        method: 'POST',
      });
      if (live?.doc) {
        return {
          doc: live.doc,
          rev: live.rev,
          selectedIds: live.selectedIds || [],
          mode: 'http-live',
        };
      }
    }
    const store = this.getOfflineStore();
    store.redo();
    this.offlineRev += 1;
    saveDocToDisk(this.filePath, store.state.doc);
    return {
      doc: cloneDoc(store.state.doc),
      rev: this.offlineRev,
      selectedIds: [...store.state.selectedIds],
      mode: 'file',
    };
  }

  async getChanges(sinceRev = 0) {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const res = await this.tryFetchJson<{ currentRev: number; changes: ChangeRecord[] }>(
        `/api/live/changes?sinceRev=${encodeURIComponent(String(sinceRev))}`
      );
      if (!res) {
        throw new Error('VectorFlow server did not respond on /api/live/changes. Restart `npm run dev` to load the latest server routes.');
      }
      return res;
    }
    return { currentRev: this.offlineRev, changes: [] };
  }

  async setCursor(cursor: Partial<AgentCursorState>): Promise<AgentCursorState> {
    const state = await this.checkServerMcpState();
    if (state === 'enabled') {
      const res = await this.tryFetchJson<{ cursor: AgentCursorState }>('/api/live/cursor', {
        method: 'POST',
        body: JSON.stringify(cursor),
      });
      if (res?.cursor) return res.cursor;
    }
    return {
      visible: cursor.visible ?? true,
      x: cursor.x ?? 0,
      y: cursor.y ?? 0,
      label: cursor.label,
      action: cursor.action ?? 'move',
      timestamp: Date.now(),
    };
  }

  private getOfflineKitsPath(): string {
    return path.join(path.dirname(this.filePath), 'kits.json');
  }

  private readOfflineKits(): KitDefinition[] {
    try {
      const p = this.getOfflineKitsPath();
      if (!fs.existsSync(p)) return [];
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      return Array.isArray(parsed) ? (parsed as KitDefinition[]) : [];
    } catch {
      return [];
    }
  }

  private writeOfflineKits(kits: KitDefinition[]): void {
    const p = this.getOfflineKitsPath();
    const dir = path.dirname(p);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(p, JSON.stringify(kits, null, 2), 'utf8');
  }

  async listCustomKits(): Promise<KitDefinition[]> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const res = await this.tryFetchJson<{ kits: KitDefinition[] }>('/api/live/kits');
      if (res?.kits) return res.kits;
    }
    return this.readOfflineKits();
  }

  async saveCustomKit(kit: KitDefinition): Promise<KitDefinition[]> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const res = await this.tryFetchJson<{ kits: KitDefinition[] }>('/api/live/kits', {
        method: 'POST',
        body: JSON.stringify({ kit }),
      });
      if (res?.kits) return res.kits;
    }
    const kits = this.readOfflineKits().filter((k) => k.id !== kit.id);
    kits.push(kit);
    this.writeOfflineKits(kits);
    return kits;
  }

  async deleteCustomKit(kitId: string): Promise<KitDefinition[]> {
    const state = await this.checkServerMcpState();
    if (state === 'disabled') {
      throw new Error('VectorFlow MCP is disabled in the VectorFlow app. Click the MCP button in VectorFlow to start it.');
    }
    if (state === 'enabled') {
      const res = await this.tryFetchJson<{ kits: KitDefinition[] }>(`/api/live/kits/${encodeURIComponent(kitId)}`, {
        method: 'DELETE',
      });
      if (res?.kits) return res.kits;
    }
    const kits = this.readOfflineKits().filter((k) => k.id !== kitId);
    this.writeOfflineKits(kits);
    return kits;
  }
}
