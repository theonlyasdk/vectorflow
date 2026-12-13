import { useCallback, useEffect, useRef, useState } from 'react';
import { DesignStore } from '../engine/store';
import { BUILTIN_KITS, KitDefinition, loadAllKits, saveCustomKit } from '../engine/kits';
import { checkServerHealth, INITIAL_SERVER_HEALTH, ServerHealthStatus } from '../engine/serverHealth';
import type { AgentCursorOverlay } from '../components/CanvasStage';
import type { McpStartupPref } from '../components/McpModal';

export function useLiveAndMcpSync(
  store: DesignStore,
  version: number,
  setKits: React.Dispatch<React.SetStateAction<KitDefinition[]>>
) {
  const [serverHealth, setServerHealth] = useState<ServerHealthStatus>(INITIAL_SERVER_HEALTH);

  const MCP_PREF_KEY = 'vectorflow_mcp_startup_pref';
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [mcpStartupPrompt, setMcpStartupPrompt] = useState(false);
  const [mcpEnabled, setMcpEnabled] = useState(false);
  const [mcpServerAvailable, setMcpServerAvailable] = useState(false);
  const [opencodeInstalled, setOpencodeInstalled] = useState(false);
  const [mcpHttpUrl, setMcpHttpUrl] = useState('');
  const [mcpCliPath, setMcpCliPath] = useState('');
  const [mcpStartupPref, setMcpStartupPref] = useState<McpStartupPref>(() => {
    try {
      const v = localStorage.getItem(MCP_PREF_KEY);
      return v === 'always' || v === 'never' ? v : null;
    } catch {
      return null;
    }
  });
  const [agentCursor, setAgentCursor] = useState<AgentCursorOverlay | null>(null);
  const isApplyingRemoteRef = useRef(false);
  const lastSyncedRevRef = useRef(0);

  const setMcpServerState = useCallback(async (enabled: boolean, remember: boolean) => {
    if (remember) {
      const nextPref: McpStartupPref = enabled ? 'always' : 'never';
      setMcpStartupPref(nextPref);
      try {
        localStorage.setItem(MCP_PREF_KEY, nextPref);
      } catch {
        // ignore
      }
    }
    try {
      const res = await fetch('/api/mcp/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        const data = (await res.json()) as { enabled?: boolean; httpUrl?: string; cliPath?: string };
        setMcpEnabled(Boolean(data.enabled));
        if (data.httpUrl) setMcpHttpUrl(data.httpUrl);
        if (data.cliPath) setMcpCliPath(data.cliPath);
      } else {
        setMcpEnabled(enabled);
      }
    } catch {
      setMcpEnabled(enabled);
    }
  }, []);

  const handleInstallOpencode = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/mcp/install-opencode', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; error?: string; opencodeInstalled?: boolean };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Failed to update opencode.json' };
      }
      setOpencodeInstalled(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }, []);

  const handleResetMcpPref = useCallback(() => {
    setMcpStartupPref(null);
    try {
      localStorage.removeItem(MCP_PREF_KEY);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    const isGithubPages = typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
    if (isGithubPages) return;
    fetch('/api/mcp/status')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            enabled?: boolean;
            httpUrl?: string;
            cliPath?: string;
            opencodeInstalled?: boolean;
          } | null
        ) => {
          if (!active || !data) return;
          setMcpServerAvailable(true);
          setMcpEnabled(Boolean(data.enabled));
          if (data.httpUrl) setMcpHttpUrl(data.httpUrl);
          if (data.cliPath) setMcpCliPath(data.cliPath);
          setOpencodeInstalled(Boolean(data.opencodeInstalled));
          const saved = localStorage.getItem(MCP_PREF_KEY);
          if (saved === 'always') {
            void setMcpServerState(true, false);
          } else if (saved === 'never') {
            void setMcpServerState(false, false);
          } else if (!data.enabled) {
            setMcpStartupPrompt(true);
            setMcpModalOpen(true);
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [setMcpServerState]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let mounted = true;
    const es = new EventSource('/api/live/events');

    const applyRemote = (payload: {
      doc?: typeof store.state.doc;
      rev?: number;
      selectedIds?: string[];
      source?: string;
    }) => {
      if (!mounted || !payload?.doc || !Array.isArray(payload.doc.pages) || payload.doc.pages.length === 0) {
        return;
      }
      if (typeof payload.rev === 'number' && payload.rev <= lastSyncedRevRef.current) return;
      if (typeof payload.rev === 'number') lastSyncedRevRef.current = payload.rev;
      isApplyingRemoteRef.current = true;
      try {
        store.loadProject(payload.doc);
        if (Array.isArray(payload.selectedIds)) {
          store.setSelection(payload.selectedIds);
        }
      } finally {
        isApplyingRemoteRef.current = false;
      }
    };

    es.addEventListener('init', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          doc?: typeof store.state.doc;
          rev?: number;
          selectedIds?: string[];
        };
        if (payload?.doc && payload.rev && payload.rev > 1) {
          applyRemote(payload);
        } else {
          fetch('/api/live/doc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ doc: store.state.doc, selectedIds: store.state.selectedIds }),
          }).catch(() => {});
        }
      } catch {
        // Ignore malformed init payload
      }
    });

    es.addEventListener('doc-updated', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          doc?: typeof store.state.doc;
          rev?: number;
          selectedIds?: string[];
          source?: string;
        };
        if (payload?.source === 'mcp') {
          applyRemote(payload);
        }
      } catch {
        // Ignore malformed doc-updated payload
      }
    });

    let cursorHideTimer: number | null = null;
    es.addEventListener('agent-cursor', (ev) => {
      if (!mounted) return;
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as { cursor?: AgentCursorOverlay };
        if (payload?.cursor) {
          setAgentCursor(payload.cursor);
          if (cursorHideTimer) window.clearTimeout(cursorHideTimer);
          if (payload.cursor.visible) {
            cursorHideTimer = window.setTimeout(() => {
              if (mounted) setAgentCursor((prev) => (prev ? { ...prev, visible: false } : null));
            }, 6000);
          }
        }
      } catch {
        // Ignore malformed cursor event
      }
    });

    es.addEventListener('kits-updated', (ev) => {
      if (!mounted) return;
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as { kits?: KitDefinition[] };
        if (Array.isArray(payload?.kits)) {
          const byId = new Map<string, KitDefinition>();
          for (const b of loadAllKits().filter((k) => BUILTIN_KITS.some((bi) => bi.id === k.id))) {
            byId.set(b.id, b);
          }
          for (const ck of payload.kits) {
            saveCustomKit(ck);
            byId.set(ck.id, ck);
          }
          setKits(Array.from(byId.values()));
        }
      } catch {
        // Ignore malformed kits-updated payload
      }
    });

    fetch('/api/live/kits')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { kits?: KitDefinition[] } | null) => {
        if (!mounted || !Array.isArray(data?.kits) || data.kits.length === 0) return;
        const byId = new Map<string, KitDefinition>();
        for (const k of loadAllKits()) byId.set(k.id, k);
        for (const ck of data.kits) {
          saveCustomKit(ck);
          byId.set(ck.id, ck);
        }
        setKits(Array.from(byId.values()));
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (cursorHideTimer) window.clearTimeout(cursorHideTimer);
      es.close();
    };
  }, [store]);

  useEffect(() => {
    if (isApplyingRemoteRef.current) return;
    const t = window.setTimeout(() => {
      fetch('/api/live/doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc: store.state.doc, selectedIds: store.state.selectedIds }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { rev?: number } | null) => {
          if (typeof d?.rev === 'number') lastSyncedRevRef.current = d.rev;
        })
        .catch(() => {});
    }, 150);
    return () => window.clearTimeout(t);
  }, [store, version]);

  useEffect(() => {
    let active = true;
    void checkServerHealth().then((status) => {
      if (active) setServerHealth(status);
    });
    return () => {
      active = false;
    };
  }, []);

  return {
    serverHealth,
    mcpModalOpen,
    setMcpModalOpen,
    mcpStartupPrompt,
    setMcpStartupPrompt,
    mcpEnabled,
    mcpServerAvailable,
    opencodeInstalled,
    mcpHttpUrl,
    mcpCliPath,
    mcpStartupPref,
    agentCursor,
    setMcpServerState,
    handleInstallOpencode,
    handleResetMcpPref,
  };
}
