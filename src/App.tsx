import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createUid, DesignStore, loadProjectFromIDB } from './engine/store';
import {
  computePageContentBounds,
  exportProject,
  importFileToCanvas,
  importSvgMarkupString,
  placeImageDataUrl,
  renderNodesToPngDataUrl,
} from './engine/exporter';
import { serializeRasterCanvas } from './engine/renderer';
import { getSelectionBounds } from './engine/math';
import {
  findShortcutAction,
  formatShortcutDisplay,
  loadShortcuts,
  saveShortcuts,
} from './engine/shortcuts';
import {
  BUILTIN_KITS,
  buildKitColorRemap,
  KitColorToken,
  KitDefinition,
  KitItemDefinition,
  loadAllKits,
  saveCustomKit,
  saveKitTokens,
} from './engine/kits';
import { DEFAULT_AUTO_LAYOUT, ENGINE_CONSTANTS, SceneNode, ShortcutBinding } from './engine/types';
import {
  ACCENT_PRESETS,
  AppPreferences,
  applyAccentCssVariables,
  applyUiContrastCssVariables,
  loadPreferences,
  savePreferences,
} from './engine/preferences';
import {
  checkServerHealth,
  INITIAL_SERVER_HEALTH,
  ServerHealthStatus,
} from './engine/serverHealth';
import { AgentCursorOverlay, CanvasStage } from './components/CanvasStage';
import { McpModal, McpStartupPref } from './components/McpModal';
import { ContextMenuItemDef, LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { BottomToolbar } from './components/BottomToolbar';
import {
  ActiveContextMenu,
  CommandAction,
  CommandPalette,
  ContextMenu,
  ExportModal,
  ShortcutsModal,
} from './components/Overlays';
import {
  AiDesignerModal,
  type AiTargetMode,
  type ModifyElementsPayload,
} from './components/ai/AiDesignerModal';
import { SchemaGuideModal } from './components/ai/SchemaGuideModal';
import { AiImageModal } from './components/ai/AiImageModal';
import { AiSearchModal } from './components/ai/AiSearchModal';
import type {
  GroundingSource,
  SelectedCanvasImageSource,
} from './components/ai/aiTypes';
import { PreferencesCategory, PreferencesModal } from './components/PreferencesModal';
import { PrototypePlayer } from './components/PrototypePlayer';
import { SlidingSegmentedControl } from './components/Controls';
import {
  IconAlert,
  IconArrow,
  IconAutoLayout,
  IconBoolExclude,
  IconBoolIntersect,
  IconBoolSubtract,
  IconBoolUnion,
  IconBringFront,
  IconBrush,
  IconChevronDown,
  IconClose,
  IconCode,
  IconCommand,
  IconComponent,
  IconCopy,
  IconCursor,
  IconDuplicate,
  IconEllipse,
  IconEraser,
  IconExport,
  IconEyedropper,
  IconFileNew,
  IconFit,
  IconFlipH,
  IconFlipV,
  IconFolderOpen,
  IconFrame,
  IconGlobeSearch,
  IconGrid,
  IconGroup,
  IconHand,
  IconImage,
  IconImageSparkle,
  IconImport,
  IconKeyboard,
  IconLasso,
  IconLayers,
  IconLine,
  IconMenu,
  IconMoon,
  IconPage,
  IconPaste,
  IconPen,
  IconPencil,
  IconRect,
  IconRedo,
  IconRuler,
  IconSave,
  IconSendBack,
  IconSidebarLeft,
  IconSidebarRight,
  IconSliders,
  IconSparkles,
  IconSun,
  IconText,
  IconTrash,
  IconUndo,
  IconZoom,
  IconZoomIn,
  IconZoomOut,
} from './components/Icons';

export default function App() {
  const storeRef = useRef<DesignStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = new DesignStore();
  }
  const store = storeRef.current;

  const viewportRef = useRef<{ width: number; height: number }>({ width: 1000, height: 700 });
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const kitImportInputRef = useRef<HTMLInputElement>(null);

  const [version, setVersion] = useState(0);
  const [prefs, setPrefs] = useState<AppPreferences>(() => {
    const initial = loadPreferences();
    store.state.showGrid = initial.showGridDefault;
    store.defaultPageBackground = initial.defaultPageBg;
    return initial;
  });
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  const [panelsHidden, setPanelsHidden] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'left' | 'right'>('none');
  const [isNarrow, setIsNarrow] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 860 : false
  );

  const [kits, setKits] = useState<KitDefinition[]>(() => loadAllKits());
  const [activeKitId, setActiveKitId] = useState<string>(() => loadAllKits()[0]?.id || 'material-3');
  const [draggedKitItem, setDraggedKitItem] = useState<KitItemDefinition | null>(null);
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(() => loadShortcuts());

  const [fileMenuPhase, setFileMenuPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const [zoomMenuPhase, setZoomMenuPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const [isLayerUnderToolbar, setIsLayerUnderToolbar] = useState(false);
  const fileTimerRef = useRef<number | null>(null);
  const zoomTimerRef = useRef<number | null>(null);
  const toolbarElRef = useRef<HTMLDivElement | null>(null);

  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [prototypeOpen, setPrototypeOpen] = useState(false);
  const [prefsCategory, setPrefsCategory] = useState<PreferencesCategory | null>(null);
  const [schemaModalTab, setSchemaModalTab] = useState<'prompt' | 'project' | 'kit' | 'import' | null>(null);
  const [aiModalMode, setAiModalMode] = useState<AiTargetMode | null>(null);
  const [aiDesignerInitialPrompt, setAiDesignerInitialPrompt] = useState('');
  const [aiImageModalMode, setAiImageModalMode] = useState<'create' | 'edit' | null>(null);
  const [aiSearchOpen, setAiSearchOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [contextMenu, setContextMenu] = useState<ActiveContextMenu | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const activeKit = kits.find((k) => k.id === activeKitId) || kits[0];
  const activeColorMap = useMemo(() => {
    if (!activeKit) return undefined;
    const baseTokens = BUILTIN_KITS.find((b) => b.id === activeKit.id)?.tokens;
    return buildKitColorRemap(activeKit.tokens, baseTokens);
  }, [activeKit]);

  const isDark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark);
  const resolvedAccent = useMemo(() => {
    const preset = ACCENT_PRESETS.find((p) => p.light.toUpperCase() === prefs.accentColor.toUpperCase());
    return preset ? (isDark ? preset.dark : preset.light) : prefs.accentColor;
  }, [prefs.accentColor, isDark]);

  const showError = useCallback((msg: string) => {
    setErrorBanner(msg);
  }, []);

  const closeFileMenu = useCallback(() => {
    setFileMenuPhase((prev) => {
      if (prev !== 'open') return prev;
      if (fileTimerRef.current) window.clearTimeout(fileTimerRef.current);
      fileTimerRef.current = window.setTimeout(() => setFileMenuPhase('closed'), 130);
      return 'closing';
    });
  }, []);

  const closeZoomMenu = useCallback(() => {
    setZoomMenuPhase((prev) => {
      if (prev !== 'open') return prev;
      if (zoomTimerRef.current) window.clearTimeout(zoomTimerRef.current);
      zoomTimerRef.current = window.setTimeout(() => setZoomMenuPhase('closed'), 130);
      return 'closing';
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    applyAccentCssVariables(prefs.accentColor, isDark);
    applyUiContrastCssVariables(prefs.uiContrast, isDark);
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom =
      prefs.uiScale === 100 ? '' : `${prefs.uiScale}%`;
  }, [isDark, prefs.accentColor, prefs.uiContrast, prefs.uiScale]);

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

  useEffect(() => {
    const onGlobalClose = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== 'file-menu') {
        if (fileTimerRef.current) window.clearTimeout(fileTimerRef.current);
        setFileMenuPhase('closed');
      }
      if (detail !== 'zoom-menu') {
        if (zoomTimerRef.current) window.clearTimeout(zoomTimerRef.current);
        setZoomMenuPhase('closed');
      }
    };
    window.addEventListener('vectorflow:close-menus', onGlobalClose);
    return () => window.removeEventListener('vectorflow:close-menus', onGlobalClose);
  }, []);

  useEffect(() => {
    if (fileMenuPhase === 'closed' && zoomMenuPhase === 'closed' && !contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeFileMenu();
        closeZoomMenu();
        setContextMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fileMenuPhase, zoomMenuPhase, contextMenu, closeFileMenu, closeZoomMenu]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onMq);

    const onResize = () => setIsNarrow(window.innerWidth < 860);
    window.addEventListener('resize', onResize);

    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    savePreferences(prefs);
    store.defaultPageBackground = prefs.defaultPageBg;
  }, [prefs, store]);

  useEffect(() => {
    let mounted = true;
    loadProjectFromIDB().then((saved) => {
      if (mounted && saved) {
        store.loadProject(saved);
      }
    });
    return () => {
      mounted = false;
    };
  }, [store]);

  useEffect(() => {
    return store.subscribe(() => setVersion((v) => v + 1));
  }, [store]);

  const updateShortcuts = useCallback((next: ShortcutBinding[]) => {
    setShortcuts(next);
    saveShortcuts(next);
  }, []);

  const handleImportKitFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as KitDefinition;
      if (!parsed || !parsed.id || !parsed.name || !Array.isArray(parsed.items)) {
        showError('Invalid kit JSON format. Expected { id, name, items[] }.');
        return;
      }
      const next = saveCustomKit(parsed);
      setKits(next);
      setErrorBanner(null);
    } catch {
      showError(`Failed to parse kit file: ${file.name}`);
    }
  }, [showError]);

  const handleUpdateKitTokens = useCallback((kitId: string, tokens: KitColorToken[]) => {
    setKits(saveKitTokens(kitId, tokens));
  }, []);

  const handleApplyAiPage = useCallback(
    (newPage: import('./engine/types').Page) => {
      store.mutateDoc((doc) => {
        doc.pages.push(newPage);
        doc.activePageId = newPage.id;
      });
      store.setSelection([]);
      if (prefs.aiAutoFitCamera) {
        const bounds = computePageContentBounds(newPage);
        store.zoomToBounds(bounds, viewportRef.current.width, viewportRef.current.height);
      }
    },
    [store, prefs.aiAutoFitCamera]
  );

  const handleApplyAiProject = useCallback(
    (newDoc: import('./engine/types').ProjectDocument) => {
      store.loadProject(newDoc);
      if (prefs.aiAutoFitCamera) {
        const pg = store.getActivePage();
        const bounds = computePageContentBounds(pg);
        store.zoomToBounds(bounds, viewportRef.current.width, viewportRef.current.height);
      }
    },
    [store, prefs.aiAutoFitCamera]
  );

  const handleApplyAiKit = useCallback((newKit: KitDefinition) => {
    const next = saveCustomKit(newKit);
    setKits(next);
    setActiveKitId(newKit.id);
    setErrorBanner(null);
  }, []);

  const targetElements: ModifyElementsPayload | null = useMemo(() => {
    void version;
    const pg = store.getActivePage();
    const topIds = store.filterTopMostSelection(store.state.selectedIds).filter((id) => Boolean(pg.nodes[id]));
    if (topIds.length === 0) return null;

    const nodes: Record<string, SceneNode> = {};
    const collect = (id: string) => {
      const n = pg.nodes[id];
      if (!n || nodes[id]) return;
      nodes[id] = JSON.parse(JSON.stringify(n)) as SceneNode;
      for (const cid of n.children) {
        collect(cid);
      }
    };
    for (const tid of topIds) collect(tid);

    const firstNode = pg.nodes[topIds[0]];
    const sharedParentId =
      firstNode?.parentId &&
      topIds.every((id) => pg.nodes[id]?.parentId === firstNode.parentId)
        ? firstNode.parentId
        : null;
    const parentNode = sharedParentId ? pg.nodes[sharedParentId] : null;
    const totalCount = Object.keys(nodes).length;
    const summaryLabel =
      topIds.length === 1
        ? `"${firstNode.name}" (${totalCount} ${totalCount === 1 ? 'layer' : 'layers'})`
        : `${topIds.length} elements (${totalCount} layers total)`;

    return {
      rootIds: topIds,
      nodes,
      parentBounds: parentNode ? { width: parentNode.width, height: parentNode.height } : null,
      summaryLabel,
    };
  }, [store, version]);

  const handleApplyModifiedElements = useCallback(
    (modified: { rootIds: string[]; nodes: Record<string, SceneNode> }) => {
      const origTopIds = store.filterTopMostSelection(store.state.selectedIds);
      if (origTopIds.length === 0 || modified.rootIds.length === 0) return;

      store.mutateDoc((_doc, pg) => {
        const oldSubtreeIds = new Set<string>();
        const collectOld = (id: string) => {
          if (oldSubtreeIds.has(id)) return;
          const n = pg.nodes[id];
          if (!n) return;
          oldSubtreeIds.add(id);
          for (const cid of n.children) collectOld(cid);
        };
        for (const tid of origTopIds) collectOld(tid);

        const firstOrig = pg.nodes[origTopIds[0]];
        const targetParentId =
          firstOrig?.parentId && pg.nodes[firstOrig.parentId] && !oldSubtreeIds.has(firstOrig.parentId)
            ? firstOrig.parentId
            : null;
        const containerArr = targetParentId ? pg.nodes[targetParentId].children : pg.rootIds;
        const earliestIdx = origTopIds.reduce((best, id) => {
          const idx = containerArr.indexOf(id);
          return idx >= 0 && idx < best ? idx : best;
        }, containerArr.length);

        pg.rootIds = pg.rootIds.filter((id) => !oldSubtreeIds.has(id));
        for (const node of Object.values(pg.nodes)) {
          if (!oldSubtreeIds.has(node.id) && node.children.some((cid) => oldSubtreeIds.has(cid))) {
            node.children = node.children.filter((cid) => !oldSubtreeIds.has(cid));
          }
        }
        for (const oldId of oldSubtreeIds) {
          delete pg.nodes[oldId];
        }

        for (const incoming of Object.values(modified.nodes)) {
          pg.nodes[incoming.id] = JSON.parse(JSON.stringify(incoming)) as SceneNode;
        }

        for (const rid of modified.rootIds) {
          if (pg.nodes[rid]) {
            pg.nodes[rid].parentId = targetParentId;
          }
        }

        const insertArr = targetParentId ? pg.nodes[targetParentId].children : pg.rootIds;
        const clampedIdx = Math.max(0, Math.min(insertArr.length, earliestIdx));
        insertArr.splice(clampedIdx, 0, ...modified.rootIds.filter((id) => Boolean(pg.nodes[id])));

        if (targetParentId && pg.nodes[targetParentId]) {
          store.reflowAutoLayout(pg, targetParentId);
        }
      });

      store.setSelection(modified.rootIds);
      setErrorBanner(null);
    },
    [store]
  );

  const selectedImageSource: SelectedCanvasImageSource | null = useMemo(() => {
    void version;
    const pg = store.getActivePage();
    for (const id of store.state.selectedIds) {
      const n = pg.nodes[id];
      if (!n) continue;
      if (n.type === 'image' && n.imageSrc && n.imageSrc.startsWith('data:image/')) {
        return {
          nodeId: n.id,
          name: n.name,
          type: 'image',
          dataUrl: n.imageSrc,
          width: Math.round(n.naturalWidth || n.width),
          height: Math.round(n.naturalHeight || n.height),
        };
      }
      if (n.type === 'raster') {
        const dataUrl = serializeRasterCanvas(n.id) || n.imageSrc;
        if (dataUrl && dataUrl.startsWith('data:image/')) {
          return {
            nodeId: n.id,
            name: n.name,
            type: 'raster',
            dataUrl,
            width: Math.round(n.width),
            height: Math.round(n.height),
          };
        }
      }
    }
    return null;
  }, [store, version]);

  const handleCaptureCanvasSnapshot = useCallback(
    (scope: 'selection' | 'page') => {
      const pg = store.getActivePage();
      return renderNodesToPngDataUrl(pg, store.state.selectedIds, scope);
    },
    [store]
  );

  const handlePlaceAiImage = useCallback(
    (dataUrl: string, name: string) => {
      const cam = store.getActivePage().camera;
      const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
      const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;
      placeImageDataUrl(dataUrl, name, store, wx, wy);
      setErrorBanner(null);
    },
    [store]
  );

  const handleReplaceSelectedImage = useCallback(
    (nodeId: string, dataUrl: string, name: string) => {
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || 512;
        const nh = img.naturalHeight || 512;
        store.mutateDoc((_doc, pg) => {
          const target = pg.nodes[nodeId];
          if (!target || target.type !== 'image') return;
          target.imageSrc = dataUrl;
          target.naturalWidth = nw;
          target.naturalHeight = nh;
          if (name) target.name = name;
        });
        store.setSelection([nodeId]);
        setErrorBanner(null);
      };
      img.src = dataUrl;
    },
    [store]
  );

  const handleInsertResearchCard = useCallback(
    (title: string, summary: string, sources: GroundingSource[]) => {
      const cam = store.getActivePage().camera;
      const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
      const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;
      const cardW = 420;
      const trimmedSummary = summary.trim().slice(0, 1200);
      const approxLines = Math.max(4, Math.ceil(trimmedSummary.length / 54) + (trimmedSummary.match(/\n/g)?.length || 0));
      const bodyH = Math.min(340, Math.max(96, approxLines * 19));
      const sourcesLine =
        sources.length > 0
          ? `Sources: ${sources.slice(0, 3).map((s) => s.title).join(' · ')}`
          : 'Grounded with Google Search (gemini-4-hydrogen)';
      const cardH = 84 + bodyH + 42;
      const x = Math.round(wx - cardW / 2);
      const y = Math.round(wy - cardH / 2);

      const frameId = createUid('frame');
      const badgeId = createUid('text');
      const titleId = createUid('text');
      const bodyId = createUid('text');
      const srcId = createUid('text');

      const accentHex = activeKit?.tokens?.[0]?.hex || '#0B63F6';

      store.mutateDoc((_doc, pg) => {
        pg.nodes[frameId] = {
          id: frameId,
          type: 'frame',
          name: `Research: ${title.slice(0, 32)}`,
          parentId: null,
          children: [badgeId, titleId, bodyId, srcId],
          x,
          y,
          width: cardW,
          height: cardH,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
          strokes: [
            {
              color: '#D8DCE3',
              width: 1,
              opacity: 1,
              visible: true,
              align: 'inside',
              dash: [],
              cap: 'round',
              join: 'round',
            },
          ],
          shadows: [{ visible: true, x: 0, y: 6, blur: 18, spread: 0, color: '#000000', opacity: 0.1 }],
          cornerRadius: 14,
          clipContent: true,
          autoLayout: { ...DEFAULT_AUTO_LAYOUT },
        };

        pg.nodes[badgeId] = {
          id: badgeId,
          type: 'text',
          name: 'Search Grounding Label',
          parentId: frameId,
          children: [],
          x: 20,
          y: 18,
          width: cardW - 40,
          height: 18,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: accentHex, opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: 'GOOGLE SEARCH RESEARCH',
          fontFamily: 'JetBrains Mono',
          fontSize: 10,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.nodes[titleId] = {
          id: titleId,
          type: 'text',
          name: 'Research Title',
          parentId: frameId,
          children: [],
          x: 20,
          y: 38,
          width: cardW - 40,
          height: 36,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#141518', opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: title,
          fontFamily: 'IBM Plex Sans',
          fontSize: 16,
          fontWeight: 600,
          lineHeight: 1.25,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.nodes[bodyId] = {
          id: bodyId,
          type: 'text',
          name: 'Research Summary',
          parentId: frameId,
          children: [],
          x: 20,
          y: 80,
          width: cardW - 40,
          height: bodyH,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#374151', opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: trimmedSummary,
          fontFamily: 'IBM Plex Sans',
          fontSize: 12,
          fontWeight: 400,
          lineHeight: 1.45,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.nodes[srcId] = {
          id: srcId,
          type: 'text',
          name: 'Sources Attribution',
          parentId: frameId,
          children: [],
          x: 20,
          y: cardH - 30,
          width: cardW - 40,
          height: 20,
          rotation: 0,
          opacity: 0.8,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#6B7280', opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: sourcesLine.slice(0, 96),
          fontFamily: 'IBM Plex Sans',
          fontSize: 10,
          fontWeight: 500,
          lineHeight: 1.3,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.rootIds.push(frameId);
      });

      store.setSelection([frameId]);
      setErrorBanner(null);
    },
    [store, activeKit]
  );

  const handleDesignFromSearch = useCallback((designPrompt: string) => {
    setAiSearchOpen(false);
    setAiDesignerInitialPrompt(designPrompt);
    setAiModalMode('page');
  }, []);

  const fitAll = useCallback(() => {
    const bounds = computePageContentBounds(store.getActivePage());
    store.zoomToBounds(bounds, viewportRef.current.width, viewportRef.current.height);
  }, [store]);

  const fitSelection = useCallback(() => {
    const page = store.getActivePage();
    const bounds = getSelectionBounds(page, store.state.selectedIds);
    store.zoomToBounds(bounds, viewportRef.current.width, viewportRef.current.height);
  }, [store]);

  const zoomToPercent = useCallback(
    (targetZoom: number) => {
      const page = store.getActivePage();
      const cam = page.camera;
      const vw = viewportRef.current.width || 800;
      const vh = viewportRef.current.height || 600;
      const cx = vw / 2;
      const cy = vh / 2;
      const wx = (cx - cam.x) / cam.zoom;
      const wy = (cy - cam.y) / cam.zoom;
      const clamped = Math.max(ENGINE_CONSTANTS.MIN_ZOOM, Math.min(ENGINE_CONSTANTS.MAX_ZOOM, targetZoom));
      store.setCamera({ zoom: clamped, x: cx - wx * clamped, y: cy - wy * clamped }, true);
    },
    [store]
  );

  const saveJson = useCallback(() => {
    exportProject(store.state.doc, store.getActivePage(), store.state.selectedIds, {
      format: 'json',
      scale: 1,
      scope: 'page',
      transparentBg: true,
    });
  }, [store]);

  const keyFor = useCallback(
    (id: string) => {
      const b = shortcuts.find((s) => s.id === id);
      return b ? formatShortcutDisplay(b.keys) : '';
    },
    [shortcuts]
  );

  const runActionById = useCallback(
    (actionId: string) => {
      switch (actionId) {
        case 'tool.select': store.setTool('select'); break;
        case 'tool.lasso': store.setTool('lasso'); break;
        case 'tool.frame': store.setTool('frame'); break;
        case 'tool.rect': store.setTool('rect'); break;
        case 'tool.ellipse': store.setTool('ellipse'); break;
        case 'tool.line': store.setTool('line'); break;
        case 'tool.arrow': store.setTool('arrow'); break;
        case 'tool.pen': store.setTool('pen'); break;
        case 'tool.pencil': store.setTool('pencil'); break;
        case 'tool.text': store.setTool('text'); break;
        case 'tool.brush': store.setTool('brush'); break;
        case 'tool.eraser': store.setTool('eraser'); break;
        case 'tool.eyedropper': store.setTool('eyedropper'); break;
        case 'tool.measure': store.setTool('measure'); break;
        case 'tool.hand': store.setTool('hand'); break;
        case 'tool.zoom': store.setTool('zoom'); break;
        case 'edit.undo': store.undo(); break;
        case 'edit.redo': store.redo(); break;
        case 'edit.duplicate': store.duplicateSelection(); break;
        case 'edit.selectAll': store.setSelection([...store.getActivePage().rootIds]); break;
        case 'edit.copy': store.copySelection(); break;
        case 'edit.paste': store.pasteClipboard(); break;
        case 'edit.delete': store.deleteNodes(store.state.selectedIds); break;
        case 'arrange.group': store.groupSelection(); break;
        case 'arrange.ungroup': store.ungroupSelection(); break;
        case 'arrange.component': store.createComponentFromSelection(); break;
        case 'arrange.autoLayout': store.toggleAutoLayoutOnSelection(); break;
        case 'arrange.bringFront': store.reorderZ('front'); break;
        case 'arrange.sendBack': store.reorderZ('back'); break;
        case 'arrange.flipH': store.flipSelection('h'); break;
        case 'arrange.flipV': store.flipSelection('v'); break;
        case 'view.fitAll': fitAll(); break;
        case 'view.fitSelection': fitSelection(); break;
        case 'view.zoom100': zoomToPercent(1); break;
        case 'view.zoomIn': zoomToPercent(store.getActivePage().camera.zoom * 1.5); break;
        case 'view.zoomOut': zoomToPercent(store.getActivePage().camera.zoom / 1.5); break;
        case 'view.toggleUI': setPanelsHidden((h) => !h); break;
        case 'view.commandPalette': setCommandOpen((o) => !o); break;
        case 'file.saveJson': saveJson(); break;
        case 'file.export': setExportOpen(true); break;
      }
    },
    [store, fitAll, fitSelection, zoomToPercent, saveJson]
  );

  // Build canvas right-click context menu items (with icons on every row)
  const buildCanvasContextMenu = useCallback((): ContextMenuItemDef[] => {
    const hasSel = store.state.selectedIds.length > 0;
    const multiSel = store.state.selectedIds.length >= 2;
    return [
      { label: 'Copy', icon: <IconCopy />, shortcut: keyFor('edit.copy'), disabled: !hasSel, action: () => store.copySelection() },
      { label: 'Paste', icon: <IconPaste />, shortcut: keyFor('edit.paste'), disabled: store.state.clipboard.length === 0, action: () => store.pasteClipboard() },
      { label: 'Duplicate', icon: <IconDuplicate />, shortcut: keyFor('edit.duplicate'), disabled: !hasSel, action: () => store.duplicateSelection() },
      ...(prefs.aiEnabled
        ? [
            { label: 'Modify with AI...', icon: <IconSparkles />, disabled: !hasSel, action: () => setAiModalMode('modify') },
            {
              label: selectedImageSource ? 'Edit Image with AI...' : 'Create / Edit Image with AI...',
              icon: <IconImageSparkle />,
              action: () => setAiImageModalMode(selectedImageSource || hasSel ? 'edit' : 'create'),
            },
          ]
        : []),
      { divider: true },
      { label: 'Group', icon: <IconGroup />, shortcut: keyFor('arrange.group'), disabled: !hasSel, action: () => store.groupSelection() },
      { label: 'Ungroup', icon: <IconGroup />, shortcut: keyFor('arrange.ungroup'), disabled: !hasSel, action: () => store.ungroupSelection() },
      { label: 'Auto Layout', icon: <IconAutoLayout />, shortcut: keyFor('arrange.autoLayout'), disabled: !hasSel, action: () => store.toggleAutoLayoutOnSelection() },
      { label: 'Create Component', icon: <IconComponent />, shortcut: keyFor('arrange.component'), disabled: !hasSel, action: () => store.createComponentFromSelection() },
      ...(multiSel
        ? [
            { divider: true as const },
            { label: 'Union', icon: <IconBoolUnion />, action: () => store.applyBooleanOp('union') },
            { label: 'Subtract', icon: <IconBoolSubtract />, action: () => store.applyBooleanOp('subtract') },
            { label: 'Intersect', icon: <IconBoolIntersect />, action: () => store.applyBooleanOp('intersect') },
            { label: 'Exclude', icon: <IconBoolExclude />, action: () => store.applyBooleanOp('exclude') },
          ]
        : []),
      { divider: true },
      { label: 'Bring Front', icon: <IconBringFront />, shortcut: keyFor('arrange.bringFront'), disabled: !hasSel, action: () => store.reorderZ('front') },
      { label: 'Send Back', icon: <IconSendBack />, shortcut: keyFor('arrange.sendBack'), disabled: !hasSel, action: () => store.reorderZ('back') },
      { label: 'Flip Horizontal', icon: <IconFlipH />, shortcut: keyFor('arrange.flipH'), disabled: !hasSel, action: () => store.flipSelection('h') },
      { label: 'Flip Vertical', icon: <IconFlipV />, shortcut: keyFor('arrange.flipV'), disabled: !hasSel, action: () => store.flipSelection('v') },
      { divider: true },
      { label: 'Export...', icon: <IconExport />, shortcut: keyFor('file.export'), action: () => setExportOpen(true) },
      { label: 'Delete', icon: <IconTrash />, danger: true, shortcut: keyFor('edit.delete'), disabled: !hasSel, action: () => store.deleteNodes(store.state.selectedIds) },
    ];
  }, [store, keyFor, selectedImageSource, prefs.aiEnabled]);

  // Global fallback right-click menu on chrome / header / panels
  const openGlobalChromeContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
          { label: 'New Project', icon: <IconFileNew />, action: () => store.resetDocument() },
          { label: 'Open JSON...', icon: <IconFolderOpen />, action: () => fileInputRef.current?.click() },
          { label: 'Save JSON', icon: <IconSave />, shortcut: keyFor('file.saveJson'), action: saveJson },
          ...(prefs.aiEnabled
            ? [
                { divider: true as const },
                { label: 'AI Designer...', icon: <IconSparkles />, action: () => { setAiDesignerInitialPrompt(''); setAiModalMode('page'); } },
                { label: 'Create & Edit Images (AI)...', icon: <IconImageSparkle />, action: () => setAiImageModalMode(selectedImageSource ? 'edit' : 'create') },
                { label: 'Web Research (Google Search)...', icon: <IconGlobeSearch />, action: () => setAiSearchOpen(true) },
                { label: 'AI Schema & JSON Guide...', icon: <IconCode />, action: () => setSchemaModalTab('prompt') },
              ]
            : []),
          { divider: true },
          { label: 'Preferences...', icon: <IconSliders />, shortcut: 'Ctrl+,', action: () => setPrefsCategory('appearance') },
          { label: 'Command Palette', icon: <IconCommand />, shortcut: keyFor('view.commandPalette'), action: () => setCommandOpen(true) },
          { label: 'Keyboard Shortcuts', icon: <IconKeyboard />, action: () => setShortcutsOpen(true) },
          {
            label: store.state.showGrid ? 'Hide Grid' : 'Show Grid',
            icon: <IconGrid />,
            action: () => {
              store.state.showGrid = !store.state.showGrid;
              store.emit(true);
            },
          },
          {
            label: panelsHidden ? 'Show Panels' : 'Hide Panels',
            icon: <IconSidebarLeft />,
            shortcut: keyFor('view.toggleUI'),
            action: () => setPanelsHidden((h) => !h),
          },
        ],
      });
    },
    [store, keyFor, saveJson, panelsHidden, selectedImageSource]
  );

  // Global keyboard handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key === ',' &&
        !shortcutsOpen &&
        !commandOpen &&
        !exportOpen &&
        !prototypeOpen &&
        schemaModalTab === null &&
        aiModalMode === null &&
        aiImageModalMode === null &&
        !aiSearchOpen
      ) {
        e.preventDefault();
        setPrefsCategory((cur) => (cur ? null : 'appearance'));
        return;
      }

      if (
        shortcutsOpen ||
        commandOpen ||
        exportOpen ||
        prototypeOpen ||
        prefsCategory !== null ||
        schemaModalTab !== null ||
        aiModalMode !== null ||
        aiImageModalMode !== null ||
        aiSearchOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditingInput) return;

      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
        store.state.selectedIds.length > 0
      ) {
        e.preventDefault();
        const step = e.shiftKey ? prefs.nudgeLarge : prefs.nudgeSmall;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const topIds = store.filterTopMostSelection(store.state.selectedIds);
        store.updateNodes(topIds, (n) => {
          if (!n.locked) {
            n.x += dx;
            n.y += dy;
          }
        });
        return;
      }

      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        /^[0-9]$/.test(e.key) &&
        store.state.selectedIds.length > 0
      ) {
        const digit = Number(e.key);
        const opacity = digit === 0 ? 1 : digit / 10;
        store.updateNodes(store.state.selectedIds, (n) => {
          n.opacity = opacity;
        });
        return;
      }

      const actionId = findShortcutAction(e, shortcuts);
      if (actionId) {
        e.preventDefault();
        runActionById(actionId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shortcuts,
    shortcutsOpen,
    commandOpen,
    exportOpen,
    prefsCategory,
    schemaModalTab,
    aiModalMode,
    aiImageModalMode,
    aiSearchOpen,
    prefs.nudgeSmall,
    prefs.nudgeLarge,
    store,
    runActionById,
  ]);

  // Global clipboard paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const cam = store.getActivePage().camera;
      const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
      const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;

      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  placeImageDataUrl(reader.result, 'Pasted Image', store, wx, wy);
                }
              };
              reader.readAsDataURL(file);
              e.preventDefault();
              return;
            }
          }
        }
      }
      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim().startsWith('<svg')) {
        importSvgMarkupString(text, store, wx, wy);
        e.preventDefault();
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [store]);

  const commandList: CommandAction[] = useMemo(() => {
    const iconForAction = (id: string): React.ReactNode => {
      switch (id) {
        case 'tool.select': return <IconCursor />;
        case 'tool.lasso': return <IconLasso />;
        case 'tool.frame': return <IconFrame />;
        case 'tool.rect': return <IconRect />;
        case 'tool.ellipse': return <IconEllipse />;
        case 'tool.line': return <IconLine />;
        case 'tool.arrow': return <IconArrow />;
        case 'tool.pen': return <IconPen />;
        case 'tool.pencil': return <IconPencil />;
        case 'tool.text': return <IconText />;
        case 'tool.brush': return <IconBrush />;
        case 'tool.eraser': return <IconEraser />;
        case 'tool.eyedropper': return <IconEyedropper />;
        case 'tool.measure': return <IconRuler />;
        case 'tool.hand': return <IconHand />;
        case 'tool.zoom': return <IconZoom />;
        case 'edit.undo': return <IconUndo />;
        case 'edit.redo': return <IconRedo />;
        case 'edit.duplicate': return <IconDuplicate />;
        case 'edit.selectAll': return <IconLayers />;
        case 'edit.copy': return <IconCopy />;
        case 'edit.paste': return <IconPaste />;
        case 'edit.delete': return <IconTrash />;
        case 'arrange.group': return <IconGroup />;
        case 'arrange.ungroup': return <IconGroup />;
        case 'arrange.component': return <IconComponent />;
        case 'arrange.autoLayout': return <IconAutoLayout />;
        case 'arrange.bringFront': return <IconBringFront />;
        case 'arrange.sendBack': return <IconSendBack />;
        case 'arrange.flipH': return <IconFlipH />;
        case 'arrange.flipV': return <IconFlipV />;
        case 'view.fitAll': return <IconFit />;
        case 'view.fitSelection': return <IconFit />;
        case 'view.zoom100': return <IconZoom />;
        case 'view.zoomIn': return <IconZoomIn />;
        case 'view.zoomOut': return <IconZoomOut />;
        case 'view.toggleUI': return <IconSidebarLeft />;
        case 'view.commandPalette': return <IconCommand />;
        case 'file.saveJson': return <IconSave />;
        case 'file.export': return <IconExport />;
        default: return <IconCommand />;
      }
    };

    const base: CommandAction[] = shortcuts.map((s) => ({
      id: s.id,
      label: s.label,
      icon: iconForAction(s.id),
      shortcut: formatShortcutDisplay(s.keys),
      run: () => runActionById(s.id),
    }));
    base.push(
      { id: 'pref.open', label: 'Preferences', icon: <IconSliders />, shortcut: 'Ctrl+,', run: () => setPrefsCategory('appearance') },
      { id: 'pref.shortcuts', label: 'Edit Keyboard Shortcuts', icon: <IconKeyboard />, run: () => setShortcutsOpen(true) },
      {
        id: 'pref.theme',
        label: isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        icon: isDark ? <IconSun /> : <IconMoon />,
        run: () => setPrefs((p) => ({ ...p, theme: isDark ? 'light' : 'dark' })),
      },
      {
        id: 'view.grid',
        label: 'Toggle Pixel Grid',
        icon: <IconGrid />,
        run: () => {
          store.state.showGrid = !store.state.showGrid;
          store.emit(true);
        },
      },
      ...(prefs.aiEnabled
        ? [
            { id: 'ai.generate', label: 'AI Designer', icon: <IconSparkles />, run: () => { setAiDesignerInitialPrompt(''); setAiModalMode('page'); } },
            {
              id: 'ai.modify',
              label: 'Modify Selected Element(s) with AI',
              icon: <IconSparkles />,
              run: () => { setAiDesignerInitialPrompt(''); setAiModalMode(store.state.selectedIds.length > 0 ? 'modify' : 'page'); },
            },
            { id: 'ai.imageCreate', label: 'Create Image with AI (Nano Banana 2.1)', icon: <IconImageSparkle />, run: () => setAiImageModalMode('create') },
            { id: 'ai.imageEdit', label: 'Edit Image with AI (Nano Banana 2.1)', icon: <IconImageSparkle />, run: () => setAiImageModalMode('edit') },
            { id: 'ai.search', label: 'Web Research with Google Search', icon: <IconGlobeSearch />, run: () => setAiSearchOpen(true) },
            { id: 'ai.kit', label: 'Generate Component Kit with AI', icon: <IconSparkles />, run: () => { setAiDesignerInitialPrompt(''); setAiModalMode('kit'); } },
            { id: 'ai.schema', label: 'AI Schema & JSON Guide', icon: <IconCode />, run: () => setSchemaModalTab('prompt') },
            { id: 'ai.pasteJson', label: 'Paste & Import AI JSON', icon: <IconImport />, run: () => setSchemaModalTab('import') },
          ]
        : []),
      { id: 'file.open', label: 'Open Project JSON', icon: <IconFolderOpen />, run: () => fileInputRef.current?.click() },
      { id: 'file.importImg', label: 'Import Image or SVG', icon: <IconImage />, run: () => imageInputRef.current?.click() },
      { id: 'file.importKit', label: 'Import Kit JSON', icon: <IconImport />, run: () => kitImportInputRef.current?.click() },
      { id: 'file.new', label: 'New Document', icon: <IconFileNew />, run: () => store.resetDocument() }
    );
    return base;
  }, [shortcuts, runActionById, isDark, store]);

  const page = store.getActivePage();
  const zoomPercent = Math.round(page.camera.zoom * 100);

  return (
    <div
      onContextMenu={openGlobalChromeContextMenu}
      className="w-screen h-screen flex flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
    >
      {/* Hidden local file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            try {
              const txt = await file.text();
              const parsed = JSON.parse(txt);
              if (!parsed || !Array.isArray(parsed.pages)) {
                showError(`Not a valid VectorFlow project file: ${file.name}`);
              } else {
                store.loadProject(parsed);
                setErrorBanner(null);
              }
            } catch {
              showError(`Could not parse JSON file: ${file.name}`);
            }
          }
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,.svg"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            const cam = store.getActivePage().camera;
            const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
            const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;
            void importFileToCanvas(file, store, wx, wy);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={kitImportInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImportKitFile(file);
          e.target.value = '';
        }}
      />

      {/* Error Toast Banner with crisp IconAlert */}
      {errorBanner && (
        <div className="fixed top-11 inset-x-0 z-50 flex justify-center pointer-events-none px-2">
          <div className="pointer-events-auto flex items-center gap-2 h-9 px-3 rounded-[0.6667em] bg-[#DC2626] text-white shadow-[var(--shadow-float)] text-[1rem]">
            <IconAlert />
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center hover:bg-white/15 ml-1"
            >
              <IconClose />
            </button>
          </div>
        </div>
      )}

      {/* TOP BAR (44px) */}
      <header className="h-11 bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] flex items-center justify-between px-2.5 gap-3 shrink-0 z-30">
        {/* Left: Elaborate File Menu, Project Title, Undo/Redo */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="relative">
            <button
              type="button"
              title="File Menu"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                if (fileMenuPhase === 'open') closeFileMenu();
                else {
                  if (fileTimerRef.current) window.clearTimeout(fileTimerRef.current);
                  window.dispatchEvent(new CustomEvent('vectorflow:close-menus', { detail: 'file-menu' }));
                  setFileMenuPhase('open');
                }
              }}
              className={`h-8 pl-2 pr-1.5 rounded-[0.4167em] flex items-center gap-1.5 text-[1rem] font-medium ${
                fileMenuPhase === 'open'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
              }`}
            >
              <IconMenu />
              <span className="hidden sm:inline [text-box:trim-both_cap_alphabetic]">File</span>
              <IconChevronDown className="text-[var(--text-muted)]" />
            </button>

            {fileMenuPhase !== 'closed' && (
              <>
                <div className="fixed inset-0 z-40" onPointerDown={closeFileMenu} />
                <div
                  className={`absolute left-0 top-[calc(100%+6px)] w-[19rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1.5 z-50 overflow-hidden ${
                    fileMenuPhase === 'closing' ? 'menu-closing' : 'menu-open'
                  }`}
                >
                  <MenuRow icon={<IconFileNew />} label="New Document" onClick={() => { store.resetDocument(); closeFileMenu(); }} />
                  <MenuRow icon={<IconFolderOpen />} label="Open Project JSON..." onClick={() => { fileInputRef.current?.click(); closeFileMenu(); }} />
                  <MenuRow icon={<IconSave />} label="Save Project JSON" shortcut={keyFor('file.saveJson')} onClick={() => { saveJson(); closeFileMenu(); }} />
                  <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                  <MenuRow icon={<IconImage />} label="Import Image / SVG..." onClick={() => { imageInputRef.current?.click(); closeFileMenu(); }} />
                  <MenuRow icon={<IconImport />} label="Import Kit JSON..." onClick={() => { kitImportInputRef.current?.click(); closeFileMenu(); }} />
                  <MenuRow icon={<IconExport />} label="Export..." shortcut={keyFor('file.export')} onClick={() => { setExportOpen(true); closeFileMenu(); }} />
                  {prefs.aiEnabled && (
                    <>
                      <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                      <MenuRow icon={<IconSparkles />} label="AI Designer" onClick={() => { setAiDesignerInitialPrompt(''); setAiModalMode('page'); closeFileMenu(); }} />
                      <MenuRow
                        icon={<IconSparkles />}
                        label="Modify Selection"
                        disabled={store.state.selectedIds.length === 0}
                        onClick={() => { setAiDesignerInitialPrompt(''); setAiModalMode('modify'); closeFileMenu(); }}
                      />
                      <MenuRow
                        icon={<IconImageSparkle />}
                        label={selectedImageSource ? 'Edit Image' : 'Image Studio'}
                        onClick={() => { setAiImageModalMode(selectedImageSource ? 'edit' : 'create'); closeFileMenu(); }}
                      />
                      <MenuRow
                        icon={<IconGlobeSearch />}
                        label="Web Research"
                        onClick={() => { setAiSearchOpen(true); closeFileMenu(); }}
                      />
                      <MenuRow icon={<IconCode />} label="JSON Schema" onClick={() => { setSchemaModalTab('prompt'); closeFileMenu(); }} />
                    </>
                  )}
                  <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                  <MenuRow icon={<IconPage />} label="New Page" onClick={() => { store.addPage(prefs.defaultPageBg); closeFileMenu(); }} />
                  <MenuRow icon={<IconDuplicate />} label="Duplicate Page" onClick={() => { store.duplicatePage(page.id); closeFileMenu(); }} />
                  <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                  <MenuRow icon={<IconUndo />} label="Undo" shortcut={keyFor('edit.undo')} disabled={!store.state.canUndo} onClick={() => { store.undo(); closeFileMenu(); }} />
                  <MenuRow icon={<IconRedo />} label="Redo" shortcut={keyFor('edit.redo')} disabled={!store.state.canRedo} onClick={() => { store.redo(); closeFileMenu(); }} />
                  <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                  <MenuRow icon={<IconCommand />} label="Command Palette" shortcut={keyFor('view.commandPalette')} onClick={() => { setCommandOpen(true); closeFileMenu(); }} />
                  <MenuRow icon={<IconSliders />} label="Preferences..." shortcut="Ctrl+," onClick={() => { setPrefsCategory('appearance'); closeFileMenu(); }} />
                  <MenuRow icon={<IconKeyboard />} label="Keyboard Shortcuts" onClick={() => { setShortcutsOpen(true); closeFileMenu(); }} />
                  <MenuRow
                    icon={<IconGrid />}
                    label={store.state.showGrid ? 'Hide Pixel Grid' : 'Show Pixel Grid'}
                    onClick={() => {
                      store.state.showGrid = !store.state.showGrid;
                      store.emit(true);
                      closeFileMenu();
                    }}
                  />
                  <MenuRow
                    icon={<IconSidebarLeft />}
                    label={panelsHidden ? 'Show Panels' : 'Hide Panels'}
                    shortcut={keyFor('view.toggleUI')}
                    onClick={() => { setPanelsHidden((h) => !h); closeFileMenu(); }}
                  />
                  <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                  <MenuRow
                    icon={isDark ? <IconSun /> : <IconMoon />}
                    label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                    onClick={() => {
                      setPrefs((p) => ({ ...p, theme: isDark ? 'light' : 'dark' }));
                      closeFileMenu();
                    }}
                  />
                </div>
              </>
            )}
          </div>

          {isNarrow && (
            <button
              type="button"
              title="Toggle Layers"
              onClick={() => setMobilePanel((p) => (p === 'left' ? 'none' : 'left'))}
              className={`w-8 h-8 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] ${
                mobilePanel === 'left' ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : ''
              }`}
            >
              <IconSidebarLeft />
            </button>
          )}

          <input
            type="text"
            aria-label="Project Name"
            value={store.state.doc.name}
            onChange={(e) => {
              store.state.doc.name = e.target.value;
              setVersion((v) => v + 1);
            }}
            className="w-36 sm:w-48 h-7 px-2 rounded-[0.3333em] bg-transparent hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-input)] border border-transparent focus:border-[var(--accent)] text-[1.0667rem] font-medium outline-none truncate"
          />

          <div className="hidden sm:flex items-center gap-0.5 ml-1">
            <button
              type="button"
              title={`Undo (${keyFor('edit.undo')})`}
              disabled={!store.state.canUndo}
              onClick={() => store.undo()}
              className="w-8 h-8 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] disabled:opacity-30"
            >
              <IconUndo />
            </button>
            <button
              type="button"
              title={`Redo (${keyFor('edit.redo')})`}
              disabled={!store.state.canRedo}
              onClick={() => store.redo()}
              className="w-8 h-8 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] disabled:opacity-30"
            >
              <IconRedo />
            </button>
          </div>
        </div>

        {/* Center: Active Page / Selection */}
        <div className="hidden md:flex items-center gap-1.5 text-[1rem] text-[var(--text-secondary)] truncate max-w-xs">
          <span className="truncate">{page.name}</span>
          {store.state.selectedIds.length === 1 && page.nodes[store.state.selectedIds[0]] && (
            <>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="text-[var(--text-primary)] truncate">
                {page.nodes[store.state.selectedIds[0]].name}
              </span>
            </>
          )}
          {store.state.selectedIds.length > 1 && (
            <>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="text-[var(--text-primary)]">{store.state.selectedIds.length} layers</span>
            </>
          )}
        </div>

        {/* Right: AI Designer, Schema, Shortcuts, Theme, Redesigned Zoom Dropdown, Export */}
        <div className="flex items-center gap-1 shrink-0">
          {prefs.aiEnabled && (
            <>
              <button
                type="button"
                title="AI Designer"
                onClick={() => {
                  setAiDesignerInitialPrompt('');
                  setAiModalMode('page');
                }}
                className={`h-8 pl-[7px] pr-2.5 rounded-[0.4167em] flex items-center gap-1.5 text-[1rem] font-medium transition-colors ${
                  aiGenerating
                    ? 'ai-shimmer-btn bg-[var(--accent)] text-white'
                    : 'bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white'
                }`}
              >
                <IconSparkles />
                <span className="hidden sm:inline [text-box:trim-both_cap_alphabetic]">{aiGenerating ? 'Generating...' : 'AI'}</span>
              </button>

              <button
                type="button"
                title="Create & Edit Images (gemini-nano-banana-2.1)"
                onClick={() => setAiImageModalMode(selectedImageSource ? 'edit' : 'create')}
                className={`h-8 pl-2 pr-2.5 rounded-[0.4167em] flex items-center gap-1.5 text-[1rem] font-medium transition-colors ${
                  aiImageModalMode !== null
                    ? 'bg-[var(--accent)] text-white'
                    : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconImageSparkle />
                <span className="hidden lg:inline [text-box:trim-both_cap_alphabetic]">Image</span>
              </button>

              <button
                type="button"
                title="Web Research & Live Data (Google Search)"
                onClick={() => setAiSearchOpen(true)}
                className={`h-8 pl-2 pr-2.5 rounded-[0.4167em] flex items-center gap-1.5 text-[1rem] font-medium transition-colors ${
                  aiSearchOpen
                    ? 'bg-[var(--accent)] text-white'
                    : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconGlobeSearch />
                <span className="hidden lg:inline [text-box:trim-both_cap_alphabetic]">Search</span>
              </button>

              <button
                type="button"
                title="AI Schema & JSON Guide"
                onClick={() => setSchemaModalTab('prompt')}
                className="hidden sm:flex w-8 h-8 rounded-[0.4167em] items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <IconCode />
              </button>
            </>
          )}

          <button
            type="button"
            title="Preferences (Ctrl+,)"
            onClick={() => setPrefsCategory('appearance')}
            className={`hidden sm:flex w-8 h-8 rounded-[0.4167em] items-center justify-center hover:bg-[var(--bg-hover)] ${
              prefsCategory !== null
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <IconSliders />
          </button>

          <button
            type="button"
            title="Keyboard Shortcuts"
            onClick={() => setShortcutsOpen(true)}
            className="hidden sm:flex w-8 h-8 rounded-[0.4167em] items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconKeyboard />
          </button>

          <button
            type="button"
            title={isDark ? 'Light Theme' : 'Dark Theme'}
            onClick={() => setPrefs((p) => ({ ...p, theme: isDark ? 'light' : 'dark' }))}
            className="hidden sm:flex w-8 h-8 rounded-[0.4167em] items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {isDark ? <IconSun /> : <IconMoon />}
          </button>

          {/* Clean Custom Zoom Dropdown (opens on mousedown, no button transition) */}
          <div className="relative">
            <button
              type="button"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                if (zoomMenuPhase === 'open') closeZoomMenu();
                else {
                  if (zoomTimerRef.current) window.clearTimeout(zoomTimerRef.current);
                  window.dispatchEvent(new CustomEvent('vectorflow:close-menus', { detail: 'zoom-menu' }));
                  setZoomMenuPhase('open');
                }
              }}
              className={`h-8 pl-2.5 pr-1.5 rounded-[0.4167em] flex items-center gap-1 font-mono-num text-[1rem] ${
                zoomMenuPhase === 'open'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span className="[text-box:trim-both_cap_alphabetic]">{zoomPercent}%</span>
              <IconChevronDown className="text-[var(--text-muted)]" />
            </button>

            {zoomMenuPhase !== 'closed' && (
              <>
                <div className="fixed inset-0 z-40" onPointerDown={closeZoomMenu} />
                <div
                  className={`absolute right-0 top-[calc(100%+6px)] w-64 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] overflow-hidden z-50 ${
                    zoomMenuPhase === 'closing' ? 'menu-closing' : 'menu-open'
                  }`}
                >
                  {/* Preset quick zoom strip with sliding pill */}
                  <div className="p-1.5">
                    <SlidingSegmentedControl
                      size="sm"
                      variant="accent"
                      value={
                        Math.abs(page.camera.zoom - 0.5) < 0.05
                          ? 0.5
                          : Math.abs(page.camera.zoom - 1) < 0.05
                            ? 1
                            : Math.abs(page.camera.zoom - 2) < 0.05
                              ? 2
                              : null
                      }
                      options={[
                        { value: 0.5, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">50%</span> },
                        { value: 1, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">100%</span> },
                        { value: 2, label: <span className="font-mono-num [text-box:trim-both_cap_alphabetic]">200%</span> },
                      ]}
                      onChange={(z) => {
                        zoomToPercent(z);
                        closeZoomMenu();
                      }}
                    />
                  </div>
                  <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
                  <div className="py-1">
                    <MenuRow
                      icon={<IconZoomIn />}
                      label="Zoom In"
                      shortcut={keyFor('view.zoomIn')}
                      onClick={() => { zoomToPercent(page.camera.zoom * 1.5); closeZoomMenu(); }}
                    />
                    <MenuRow
                      icon={<IconZoomOut />}
                      label="Zoom Out"
                      shortcut={keyFor('view.zoomOut')}
                      onClick={() => { zoomToPercent(page.camera.zoom / 1.5); closeZoomMenu(); }}
                    />
                  </div>
                  <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
                  <div className="py-1">
                    <MenuRow
                      icon={<IconFit />}
                      label="Zoom to Fit"
                      shortcut={keyFor('view.fitAll')}
                      onClick={() => { fitAll(); closeZoomMenu(); }}
                    />
                    <MenuRow
                      icon={<IconFit />}
                      label="Zoom to Selection"
                      shortcut={keyFor('view.fitSelection')}
                      disabled={store.state.selectedIds.length === 0}
                      onClick={() => { fitSelection(); closeZoomMenu(); }}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setMcpStartupPrompt(false);
              setMcpModalOpen(true);
            }}
            title="VectorFlow MCP Connection"
            className={`h-8 px-2.5 rounded-[0.4167em] flex items-center gap-1.5 text-[1rem] font-medium whitespace-nowrap shrink-0 transition-colors duration-100 ${
              mcpEnabled
                ? 'text-emerald-500 hover:bg-emerald-500/10'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${mcpEnabled ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />
            <span className="[text-box:trim-both_cap_alphabetic]">MCP</span>
          </button>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="h-8 pl-2.5 pr-3 rounded-[0.4167em] flex items-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[1rem] font-medium whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            <IconExport />
            <span className="[text-box:trim-both_cap_alphabetic]">Export</span>
          </button>

          {isNarrow && (
            <button
              type="button"
              title="Toggle Inspector"
              onClick={() => setMobilePanel((p) => (p === 'right' ? 'none' : 'right'))}
              className={`w-8 h-8 rounded-[0.4167em] flex items-center justify-center hover:bg-[var(--bg-hover)] ${
                mobilePanel === 'right' ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : ''
              }`}
            >
              <IconSidebarRight />
            </button>
          )}
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {!isNarrow && !panelsHidden && (
          <LeftPanel
            store={store}
            version={version}
            width={prefs.leftWidth}
            onResizeWidth={(w) => setPrefs((p) => ({ ...p, leftWidth: w }))}
            viewportRef={viewportRef}
            kits={kits}
            activeKitId={activeKitId}
            onSelectKitId={setActiveKitId}
            onImportKitJson={handleImportKitFile}
            onUpdateKitTokens={handleUpdateKitTokens}
            onDragKitItemStart={setDraggedKitItem}
            onOpenAiKitGenerator={prefs.aiEnabled ? () => setAiModalMode('kit') : undefined}
            onModifySelectionWithAi={prefs.aiEnabled ? () => setAiModalMode('modify') : undefined}
            isAiGenerating={aiGenerating}
            onOpenContextMenu={(x, y, items) => setContextMenu({ x, y, items })}
          />
        )}

        <CanvasStage
          store={store}
          version={version}
          isDark={isDark}
          accentColor={resolvedAccent}
          snapToGuides={prefs.snapToGuides}
          agentCursor={agentCursor}
          snapThresholdPx={prefs.snapThresholdPx}
          smoothScroll={prefs.smoothScroll}
          smoothZoom={prefs.smoothZoom}
          draggedKitItem={draggedKitItem}
          activeColorMap={activeColorMap}
          onDragKitItemEnd={() => setDraggedKitItem(null)}
          onImportError={showError}
          onModifySelectionWithAi={prefs.aiEnabled ? () => setAiModalMode('modify') : undefined}
          viewportRef={viewportRef}
          canvasElRef={canvasElRef}
          toolbarRef={toolbarElRef}
          onToolbarOverlapChange={setIsLayerUnderToolbar}
          onContextMenu={(e) => {
            e.stopPropagation();
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              items: buildCanvasContextMenu(),
            });
          }}
        />

        {!isNarrow && !panelsHidden && (
          <RightPanel
            store={store}
            version={version}
            width={prefs.rightWidth}
            onResizeWidth={(w) => setPrefs((p) => ({ ...p, rightWidth: w }))}
            onOpenExport={() => setExportOpen(true)}
            onPlayPrototype={() => setPrototypeOpen(true)}
            onModifyWithAi={prefs.aiEnabled ? () => setAiModalMode('modify') : undefined}
            onEditImageWithAi={prefs.aiEnabled ? () => setAiImageModalMode('edit') : undefined}
            kitTokens={activeKit?.tokens}
          />
        )}

        {isNarrow && mobilePanel !== 'none' && (
          <div
            className="absolute inset-0 z-30 bg-black/30 flex"
            onPointerDown={() => setMobilePanel('none')}
          >
            {mobilePanel === 'left' && (
              <div onPointerDown={(e) => e.stopPropagation()} className="h-full">
                <LeftPanel
                  store={store}
                  version={version}
                  width={276}
                  onResizeWidth={() => {}}
                  viewportRef={viewportRef}
                  kits={kits}
                  activeKitId={activeKitId}
                  onSelectKitId={setActiveKitId}
                  onImportKitJson={handleImportKitFile}
                  onUpdateKitTokens={handleUpdateKitTokens}
                  onDragKitItemStart={setDraggedKitItem}
                  onOpenAiKitGenerator={
                    prefs.aiEnabled
                      ? () => {
                          setMobilePanel('none');
                          setAiModalMode('kit');
                        }
                      : undefined
                  }
                  onModifySelectionWithAi={
                    prefs.aiEnabled
                      ? () => {
                          setMobilePanel('none');
                          setAiModalMode('modify');
                        }
                      : undefined
                  }
                  isAiGenerating={aiGenerating}
                  onOpenContextMenu={(x, y, items) => setContextMenu({ x, y, items })}
                  isOverlay
                  onCloseOverlay={() => setMobilePanel('none')}
                />
              </div>
            )}
            {mobilePanel === 'right' && (
              <div onPointerDown={(e) => e.stopPropagation()} className="h-full ml-auto">
                <RightPanel
                  store={store}
                  version={version}
                  width={276}
                  onResizeWidth={() => {}}
                  onOpenExport={() => {
                    setMobilePanel('none');
                    setExportOpen(true);
                  }}
                  onPlayPrototype={() => {
                    setMobilePanel('none');
                    setPrototypeOpen(true);
                  }}
                  onModifyWithAi={
                    prefs.aiEnabled
                      ? () => {
                          setMobilePanel('none');
                          setAiModalMode('modify');
                        }
                      : undefined
                  }
                  onEditImageWithAi={
                    prefs.aiEnabled
                      ? () => {
                          setMobilePanel('none');
                          setAiImageModalMode('edit');
                        }
                      : undefined
                  }
                  kitTokens={activeKit?.tokens}
                  isOverlay
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* CONCENTRIC ROUND FLOATING BOTTOM-CENTER TOOLBAR */}
      <BottomToolbar
        store={store}
        version={version}
        shortcuts={shortcuts}
        viewportRef={viewportRef}
        isLayerUnderToolbar={isLayerUnderToolbar}
        toolbarBoxRef={toolbarElRef}
      />

      {/* OVERLAYS */}
      <ContextMenu
        menu={contextMenu}
        onRequestClose={() => setContextMenu(null)}
      />

      {commandOpen && (
        <CommandPalette
          commands={commandList}
          kits={kits}
          activeKitId={activeKitId}
          activeColorMap={activeColorMap}
          store={store}
          viewportRef={viewportRef}
          onClose={() => setCommandOpen(false)}
        />
      )}

      {prefsCategory !== null && (
        <PreferencesModal
          prefs={prefs}
          serverHealth={serverHealth}
          showGrid={store.state.showGrid}
          activeKitName={activeKit?.name}
          shortcutCount={shortcuts.length}
          initialCategory={prefsCategory}
          onChangePrefs={(updater) => setPrefs((prev) => updater(prev))}
          onToggleGrid={(visible) => {
            store.state.showGrid = visible;
            store.emit(true);
          }}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenSchemaGuide={() => setSchemaModalTab('prompt')}
          onOpenAiDesigner={() => setAiModalMode('page')}
          onResetWorkspace={() => store.resetDocument()}
          onClose={() => setPrefsCategory(null)}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal
          shortcuts={shortcuts}
          onChangeShortcuts={updateShortcuts}
          onClose={() => setShortcutsOpen(false)}
        />
      )}

      {exportOpen && (
        <ExportModal
          store={store}
          onClose={() => setExportOpen(false)}
        />
      )}

      {prototypeOpen && (
        <PrototypePlayer
          store={store}
          onClose={() => setPrototypeOpen(false)}
        />
      )}

      {schemaModalTab && (
        <SchemaGuideModal
          initialTab={schemaModalTab}
          onImportProject={handleApplyAiProject}
          onImportPage={handleApplyAiPage}
          onImportKit={handleApplyAiKit}
          onClose={() => setSchemaModalTab(null)}
        />
      )}

      {aiModalMode && (
        <AiDesignerModal
          initialMode={aiModalMode}
          initialPrompt={aiDesignerInitialPrompt}
          serverHealth={serverHealth}
          activeKitTokens={activeKit?.tokens}
          defaultMatchPalette={prefs.aiMatchPalette}
          targetElements={targetElements}
          aiConfig={{
            provider: prefs.aiProvider,
            model: prefs.aiModel,
            baseUrl: prefs.aiBaseUrl,
            apiKey: prefs.aiApiKey,
          }}
          onChangeAiConfig={(next) =>
            setPrefs((prev) => ({
              ...prev,
              aiProvider: next.provider,
              aiModel: next.model,
              aiBaseUrl: next.baseUrl,
              aiApiKey: next.apiKey,
            }))
          }
          onLoadingChange={setAiGenerating}
          onApplyPage={handleApplyAiPage}
          onApplyProject={handleApplyAiProject}
          onApplyKit={handleApplyAiKit}
          onApplyModify={handleApplyModifiedElements}
          onClose={() => {
            setAiModalMode(null);
            setAiDesignerInitialPrompt('');
          }}
        />
      )}

      {aiImageModalMode && (
        <AiImageModal
          initialMode={aiImageModalMode}
          serverHealth={serverHealth}
          selectedImageSource={selectedImageSource}
          hasAnySelection={store.state.selectedIds.length > 0}
          onCaptureCanvasSnapshot={handleCaptureCanvasSnapshot}
          activeKitTokens={activeKit?.tokens}
          defaultMatchPalette={prefs.aiMatchPalette}
          aiConfig={{
            provider: prefs.aiProvider,
            model: prefs.aiModel,
            baseUrl: prefs.aiBaseUrl,
            apiKey: prefs.aiApiKey,
          }}
          onLoadingChange={setAiGenerating}
          onPlaceImage={handlePlaceAiImage}
          onReplaceImage={handleReplaceSelectedImage}
          onClose={() => setAiImageModalMode(null)}
        />
      )}

      {aiSearchOpen && (
        <AiSearchModal
          serverHealth={serverHealth}
          aiConfig={{
            provider: prefs.aiProvider,
            model: prefs.aiModel,
            baseUrl: prefs.aiBaseUrl,
            apiKey: prefs.aiApiKey,
          }}
          onInsertResearchCard={handleInsertResearchCard}
          onDesignFromSearch={handleDesignFromSearch}
          onClose={() => setAiSearchOpen(false)}
        />
      )}

      {mcpModalOpen && (
        <McpModal
          isStartupPrompt={mcpStartupPrompt}
          mcpEnabled={mcpEnabled}
          serverAvailable={mcpServerAvailable}
          opencodeInstalled={opencodeInstalled}
          httpUrl={mcpHttpUrl}
          cliPath={mcpCliPath}
          startupPref={mcpStartupPref}
          onStartMcp={(remember) => setMcpServerState(true, remember)}
          onStopMcp={(remember) => setMcpServerState(false, remember)}
          onInstallOpencode={handleInstallOpencode}
          onResetPref={handleResetMcpPref}
          onClose={() => setMcpModalOpen(false)}
        />
      )}
    </div>
  );
}

const MenuRow: React.FC<{
  icon?: React.ReactNode;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}> = ({ icon, label, shortcut, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full h-9 ${icon ? 'pl-2.5 pr-3' : 'px-3'} flex items-center justify-between gap-3 text-[1.0667rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white disabled:opacity-35 disabled:pointer-events-none`}
  >
    <span className="flex items-center gap-2.5 min-w-0">
      {icon && <span className="text-[var(--text-secondary)] shrink-0">{icon}</span>}
      <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">
        {label}
      </span>
    </span>
    {shortcut && (
      <span className="font-mono-num text-[0.9167rem] text-[var(--text-muted)] shrink-0 [text-box:trim-both_cap_alphabetic]">{shortcut}</span>
    )}
  </button>
);
