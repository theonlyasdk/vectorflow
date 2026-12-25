import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesignStore, loadProjectFromIDB } from './engine/store';
import {
  computePageContentBounds,
  exportProject,
  importFileToCanvas,
  placeImageDataUrl,
} from './engine/exporter';
import { getSelectionBounds } from './engine/math';
import { loadShortcuts, saveShortcuts } from './engine/shortcuts';
import {
  ALL_KITS_ID,
  BUILTIN_KITS,
  buildKitColorRemap,
  KitColorToken,
  KitDefinition,
  KitItemDefinition,
  loadAllKits,
  saveCustomKit,
  saveKitTokens,
} from './engine/kits';
import { ENGINE_CONSTANTS, ShortcutBinding } from './engine/types';
import {
  ACCENT_PRESETS,
  AppPreferences,
  applyAccentCssVariables,
  applyUiContrastCssVariables,
  loadPreferences,
  savePreferences,
} from './engine/preferences';
import { CanvasStage } from './components/CanvasStage';
import { McpModal } from './components/McpModal';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { BottomToolbar } from './components/BottomToolbar';
import {
  ActiveContextMenu,
  CommandPalette,
  ContextMenu,
  ExportModal,
  ShortcutsModal,
} from './components/Overlays';
import { AiDesignerModal, type AiTargetMode } from './components/ai/AiDesignerModal';
import { SchemaGuideModal } from './components/ai/SchemaGuideModal';
import { AiImageModal } from './components/ai/AiImageModal';
import { AiSearchModal } from './components/ai/AiSearchModal';
import { PreferencesCategory, PreferencesModal } from './components/PreferencesModal';
import { DocumentsModal } from './components/DocumentsModal';
import { FindReplaceModal } from './components/FindReplaceModal';
import { createDocumentSnapshot } from './engine/documentLibrary';
import { PrototypePlayer } from './components/PrototypePlayer';
import { IconifyModal, fetchIconifySvg } from './components/IconifyModal';
import { TopBar } from './components/TopBar';
import { useLiveAndMcpSync } from './hooks/useLiveAndMcpSync';
import { useAiWorkspaceActions } from './hooks/useAiWorkspaceActions';
import { useEditorCommands } from './hooks/useEditorCommands';
import { IconAlert, IconClose } from './components/Icons';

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
  const [draggedKitColorMap, setDraggedKitColorMap] = useState<Record<string, string> | undefined>(undefined);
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
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [iconifyOpen, setIconifyOpen] = useState(false);
  const [activeLibraryDocId, setActiveLibraryDocId] = useState<string | null>(null);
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

  const activeKit = activeKitId === ALL_KITS_ID ? kits[0] : (kits.find((k) => k.id === activeKitId) || kits[0]);
  const activeColorMap = useMemo(() => {
    if (activeKitId === ALL_KITS_ID) return draggedKitColorMap;
    if (!activeKit) return undefined;
    const baseTokens = BUILTIN_KITS.find((b) => b.id === activeKit.id)?.tokens;
    return buildKitColorRemap(activeKit.tokens, baseTokens);
  }, [activeKitId, activeKit, draggedKitColorMap]);

  const handleDragKitItemStart = useCallback((item: KitItemDefinition | null, colorMap?: Record<string, string>) => {
    setDraggedKitItem(item);
    setDraggedKitColorMap(item ? colorMap : undefined);
  }, []);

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

  const {
    serverHealth, mcpModalOpen, setMcpModalOpen, mcpStartupPrompt, setMcpStartupPrompt, mcpEnabled, mcpServerAvailable,
    opencodeInstalled, mcpHttpUrl, mcpCliPath, mcpStartupPref, agentCursor,
    setMcpServerState, handleInstallOpencode, handleResetMcpPref,
  } = useLiveAndMcpSync(store, version, setKits);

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

  const documentName = store.state.doc.name.trim();
  useEffect(() => {
    document.title = `${documentName || 'Untitled'} - VectorFlow`;
  }, [documentName]);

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

  const {
    handleApplyAiPage, handleApplyAiProject, handleApplyAiKit, targetElements,
    handleApplyModifiedElements, selectedImageSource, handleCaptureCanvasSnapshot,
    handlePlaceAiImage, handleReplaceSelectedImage, handleInsertResearchCard, handleDesignFromSearch,
  } = useAiWorkspaceActions({
    store, version, prefs, activeKit, viewportRef, setKits, setActiveKitId,
    setAiSearchOpen, setAiDesignerInitialPrompt, setAiModalMode, setErrorBanner,
  });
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
      const cam = store.getTargetCamera();
      const vw = viewportRef.current.width || 800;
      const vh = viewportRef.current.height || 600;
      const cx = vw / 2;
      const cy = vh / 2;
      const wx = (cx - cam.x) / cam.zoom;
      const wy = (cy - cam.y) / cam.zoom;
      const clamped = Math.max(ENGINE_CONSTANTS.MIN_ZOOM, Math.min(ENGINE_CONSTANTS.MAX_ZOOM, targetZoom));
      store.animateCamera({ zoom: clamped, x: cx - wx * clamped, y: cy - wy * clamped });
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

  const { keyFor, runActionById, buildCanvasContextMenu, openGlobalChromeContextMenu, commandList } =
    useEditorCommands({
      store, prefs, setPrefs, isDark, shortcuts, viewportRef, selectedImageSource,
      fileInputRef, imageInputRef, kitImportInputRef, fitAll, fitSelection, zoomToPercent, saveJson,
      shortcutsOpen, commandOpen, exportOpen, documentsOpen, prototypeOpen, prefsCategory, schemaModalTab,
      aiModalMode, aiImageModalMode, aiSearchOpen, findReplaceOpen, setPanelsHidden, setCommandOpen, setExportOpen,
      setDocumentsOpen, setFindReplaceOpen, setPrefsCategory, setShortcutsOpen, setSchemaModalTab, setAiDesignerInitialPrompt,
      setAiModalMode, setAiImageModalMode, setAiSearchOpen, setContextMenu, setIconifyOpen,
    });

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
                setActiveLibraryDocId(null);
                setDocumentsOpen(false);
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

      <TopBar
        store={store}
        page={page}
        prefs={prefs}
        setPrefs={setPrefs}
        isDark={isDark}
        isNarrow={isNarrow}
        panelsHidden={panelsHidden}
        setPanelsHidden={setPanelsHidden}
        mobilePanel={mobilePanel}
        setMobilePanel={setMobilePanel}
        fileMenuPhase={fileMenuPhase}
        setFileMenuPhase={setFileMenuPhase}
        closeFileMenu={closeFileMenu}
        fileTimerRef={fileTimerRef}
        zoomMenuPhase={zoomMenuPhase}
        setZoomMenuPhase={setZoomMenuPhase}
        closeZoomMenu={closeZoomMenu}
        zoomTimerRef={zoomTimerRef}
        zoomPercent={zoomPercent}
        zoomToPercent={zoomToPercent}
        fitAll={fitAll}
        fitSelection={fitSelection}
        saveJson={saveJson}
        keyFor={keyFor}
        imageInputRef={imageInputRef}
        kitImportInputRef={kitImportInputRef}
        aiGenerating={aiGenerating}
        aiImageModalMode={aiImageModalMode}
        aiSearchOpen={aiSearchOpen}
        selectedImageSource={selectedImageSource}
        setAiDesignerInitialPrompt={setAiDesignerInitialPrompt}
        setAiModalMode={setAiModalMode}
        setAiImageModalMode={setAiImageModalMode}
        setAiSearchOpen={setAiSearchOpen}
        setSchemaModalTab={setSchemaModalTab}
        setCommandOpen={setCommandOpen}
        prefsCategory={prefsCategory}
        setPrefsCategory={setPrefsCategory}
        setShortcutsOpen={setShortcutsOpen}
        setExportOpen={setExportOpen}
        setDocumentsOpen={setDocumentsOpen}
        setFindReplaceOpen={setFindReplaceOpen}
        onSaveCheckpoint={() => {
          createDocumentSnapshot(
            store.state.doc,
            `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            activeLibraryDocId
          );
          setDocumentsOpen(true);
        }}
        setVersion={setVersion}
        mcpEnabled={mcpEnabled}
        setMcpStartupPrompt={setMcpStartupPrompt}
        setMcpModalOpen={setMcpModalOpen}
      />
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
            onDragKitItemStart={handleDragKitItemStart}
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
          zoomStepPercent={prefs.zoomStepPercent}
          showRulers={prefs.showRulers}
          showMinimap={prefs.showMinimap}
          showComments={prefs.showComments}
          draggedKitItem={draggedKitItem}
          activeColorMap={activeColorMap}
          onDragKitItemEnd={() => handleDragKitItemStart(null)}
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
                  onDragKitItemStart={handleDragKitItemStart}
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
        iconifyOpen={iconifyOpen}
        onToggleIconify={() => setIconifyOpen((v) => !v)}
      />

      {iconifyOpen && (
        <IconifyModal
          onInsertIcon={(icon, size, color) => {
            const cam = store.getActivePage().camera;
            const vw = viewportRef.current.width || 800;
            const vh = viewportRef.current.height || 600;
            const wx = (vw / 2 - cam.x) / cam.zoom;
            const wy = (vh / 2 - cam.y) / cam.zoom;
            void fetchIconifySvg(icon, size, color)
              .then((svg) => {
                const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
                placeImageDataUrl(dataUrl, icon, store, wx, wy, { lockAspectRatio: true });
              })
              .catch((err) => {
                showError(err instanceof Error ? err.message : 'Failed to load Iconify icon.');
              });
          }}
          onClose={() => setIconifyOpen(false)}
        />
      )}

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

      {documentsOpen && (
        <DocumentsModal
          store={store}
          activeLibraryDocId={activeLibraryDocId}
          defaultPageBg={prefs.defaultPageBg}
          onSelectLibraryDocId={setActiveLibraryDocId}
          onOpenProjectJson={() => fileInputRef.current?.click()}
          onAfterLoadDocument={(fitViewport) => {
            if (fitViewport) fitAll();
          }}
          onClose={() => setDocumentsOpen(false)}
        />
      )}

      {prototypeOpen && (
        <PrototypePlayer
          store={store}
          onClose={() => setPrototypeOpen(false)}
        />
      )}

      {findReplaceOpen && (
        <FindReplaceModal
          store={store}
          version={version}
          onClose={() => setFindReplaceOpen(false)}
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

