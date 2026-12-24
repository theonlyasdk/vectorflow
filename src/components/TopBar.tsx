import React, { useEffect, useState } from 'react';
import { DesignStore } from '../engine/store';
import { Page } from '../engine/types';
import { AppPreferences } from '../engine/preferences';
import { PreferencesCategory } from './PreferencesModal';
import { SlidingSegmentedControl } from './Controls';
import { AiTargetMode } from './ai/AiDesignerModal';
import { SelectedCanvasImageSource } from './ai/aiTypes';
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
  IconChevronRight,
  IconClose,
  IconCode,
  IconCommand,
  IconComponent,
  IconCopy,
  IconCursor,
  IconDuplicate,
  IconEllipse,
  IconEraser,
  IconExitFullscreen,
  IconExport,
  IconEyedropper,
  IconFit,
  IconFlipH,
  IconFlipV,
  IconFolderOpen,
  IconFrame,
  IconFullscreen,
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
} from './Icons';

export interface TopBarProps {
  store: DesignStore;
  page: Page;
  prefs: AppPreferences;
  setPrefs: React.Dispatch<React.SetStateAction<AppPreferences>>;
  isDark: boolean;
  isNarrow: boolean;
  panelsHidden: boolean;
  setPanelsHidden: React.Dispatch<React.SetStateAction<boolean>>;
  mobilePanel: 'none' | 'left' | 'right';
  setMobilePanel: React.Dispatch<React.SetStateAction<'none' | 'left' | 'right'>>;
  fileMenuPhase: 'closed' | 'open' | 'closing';
  setFileMenuPhase: React.Dispatch<React.SetStateAction<'closed' | 'open' | 'closing'>>;
  closeFileMenu: () => void;
  fileTimerRef: React.MutableRefObject<number | null>;
  zoomMenuPhase: 'closed' | 'open' | 'closing';
  setZoomMenuPhase: React.Dispatch<React.SetStateAction<'closed' | 'open' | 'closing'>>;
  closeZoomMenu: () => void;
  zoomTimerRef: React.MutableRefObject<number | null>;
  zoomPercent: number;
  zoomToPercent: (targetZoom: number) => void;
  fitAll: () => void;
  fitSelection: () => void;
  saveJson: () => void;
  keyFor: (id: string) => string;
  imageInputRef: React.RefObject<HTMLInputElement | null>;
  kitImportInputRef: React.RefObject<HTMLInputElement | null>;
  aiGenerating: boolean;
  aiImageModalMode: 'create' | 'edit' | null;
  aiSearchOpen: boolean;
  selectedImageSource: SelectedCanvasImageSource | null;
  setAiDesignerInitialPrompt: React.Dispatch<React.SetStateAction<string>>;
  setAiModalMode: React.Dispatch<React.SetStateAction<AiTargetMode | null>>;
  setAiImageModalMode: React.Dispatch<React.SetStateAction<'create' | 'edit' | null>>;
  setAiSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSchemaModalTab: React.Dispatch<React.SetStateAction<'prompt' | 'project' | 'kit' | 'import' | null>>;
  setCommandOpen: React.Dispatch<React.SetStateAction<boolean>>;
  prefsCategory: PreferencesCategory | null;
  setPrefsCategory: React.Dispatch<React.SetStateAction<PreferencesCategory | null>>;
  setShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setExportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDocumentsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setFindReplaceOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  onSaveCheckpoint?: () => void;
  setVersion: React.Dispatch<React.SetStateAction<number>>;
  mcpEnabled: boolean;
  setMcpStartupPrompt: React.Dispatch<React.SetStateAction<boolean>>;
  setMcpModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const TopBar: React.FC<TopBarProps> = ({
  store, page, prefs, setPrefs, isDark, isNarrow, panelsHidden, setPanelsHidden, mobilePanel, setMobilePanel,
  fileMenuPhase, setFileMenuPhase, closeFileMenu, fileTimerRef, zoomMenuPhase, setZoomMenuPhase, closeZoomMenu,
  zoomTimerRef, zoomPercent, zoomToPercent, fitAll, fitSelection, saveJson, keyFor, imageInputRef,
  kitImportInputRef, aiGenerating, aiImageModalMode, aiSearchOpen, selectedImageSource,
  setAiDesignerInitialPrompt, setAiModalMode, setAiImageModalMode, setAiSearchOpen, setSchemaModalTab,
  setCommandOpen, prefsCategory, setPrefsCategory, setShortcutsOpen, setExportOpen, setDocumentsOpen, setFindReplaceOpen, onSaveCheckpoint, setVersion, mcpEnabled, setMcpStartupPrompt, setMcpModalOpen,
}) => {
  const [activeSubmenu, setActiveSubmenu] = useState<'file' | 'edit' | 'view' | 'ai' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.fullscreenElement !== null : false
  );

  useEffect(() => {
    const onFs = () => setIsFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  };

  return (
      <header className="h-11 bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] flex items-center justify-between px-2.5 gap-3 shrink-0 z-30">
        {/* Left: Elaborate File Menu, Project Title, Undo/Redo */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="relative">
            <button
              type="button"
              data-testid="main-menu"
              title="Main Menu"
              aria-label="Main Menu"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                if (fileMenuPhase === 'open') closeFileMenu();
                else {
                  if (fileTimerRef.current) window.clearTimeout(fileTimerRef.current);
                  window.dispatchEvent(new CustomEvent('vectorflow:close-menus', { detail: 'file-menu' }));
                  setActiveSubmenu(null);
                  setFileMenuPhase('open');
                }
              }}
              className={`w-8 h-8 rounded-[0.4167em] flex items-center justify-center ${
                fileMenuPhase === 'open'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
              }`}
            >
              <IconMenu />
            </button>

            {fileMenuPhase !== 'closed' && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onPointerDown={() => {
                    setActiveSubmenu(null);
                    closeFileMenu();
                  }}
                />
                <div
                  className={`absolute left-0 top-[calc(100%+6px)] w-[15rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1.5 z-50 overflow-visible ${
                    fileMenuPhase === 'closing' ? 'menu-closing' : 'menu-open'
                  }`}
                >
                  {/* File Submenu */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveSubmenu('file')}
                  >
                    <MenuSubRow
                      icon={<IconFolderOpen />}
                      label="File"
                      testId="main-menu-file"
                      active={activeSubmenu === 'file'}
                      onClick={() => setActiveSubmenu((s) => (s === 'file' ? null : 'file'))}
                    />
                    {activeSubmenu === 'file' && (
                      <div className="absolute left-[calc(100%+4px)] -top-1.5 w-[17.5rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1.5 z-50">
                        <MenuRow icon={<IconFolderOpen />} label="Documents..." testId="main-menu-documents" onClick={() => { setDocumentsOpen(true); closeFileMenu(); }} />
                        {onSaveCheckpoint && (
                          <MenuRow icon={<IconSave />} label="Save Snapshot..." onClick={() => { onSaveCheckpoint(); closeFileMenu(); }} />
                        )}
                        <MenuRow icon={<IconSave />} label="Save Project JSON" shortcut={keyFor('file.saveJson')} onClick={() => { saveJson(); closeFileMenu(); }} />
                        <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                        <MenuRow icon={<IconImage />} label="Import Image / SVG..." onClick={() => { imageInputRef.current?.click(); closeFileMenu(); }} />
                        <MenuRow icon={<IconImport />} label="Import Kit JSON..." onClick={() => { kitImportInputRef.current?.click(); closeFileMenu(); }} />
                        <MenuRow icon={<IconExport />} label="Export..." shortcut={keyFor('file.export')} onClick={() => { setExportOpen(true); closeFileMenu(); }} />
                      </div>
                    )}
                  </div>

                  {/* Edit Submenu */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveSubmenu('edit')}
                  >
                    <MenuSubRow
                      icon={<IconUndo />}
                      label="Edit"
                      active={activeSubmenu === 'edit'}
                      onClick={() => setActiveSubmenu((s) => (s === 'edit' ? null : 'edit'))}
                    />
                    {activeSubmenu === 'edit' && (
                      <div className="absolute left-[calc(100%+4px)] -top-1.5 w-[16.5rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1.5 z-50">
                        <MenuRow icon={<IconUndo />} label="Undo" shortcut={keyFor('edit.undo')} disabled={!store.state.canUndo} onClick={() => { store.undo(); closeFileMenu(); }} />
                        <MenuRow icon={<IconRedo />} label="Redo" shortcut={keyFor('edit.redo')} disabled={!store.state.canRedo} onClick={() => { store.redo(); closeFileMenu(); }} />
                        <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                        <MenuRow
                          icon={<IconEyedropper />}
                          label="Copy Style"
                          shortcut={keyFor('edit.copyStyle')}
                          disabled={store.state.selectedIds.length === 0}
                          onClick={() => { store.copyStyle(); closeFileMenu(); }}
                        />
                        <MenuRow
                          icon={<IconBrush />}
                          label="Paste Style"
                          shortcut={keyFor('edit.pasteStyle')}
                          disabled={store.state.selectedIds.length === 0 || !store.state.styleClipboard}
                          onClick={() => { store.pasteStyle(); closeFileMenu(); }}
                        />
                        {setFindReplaceOpen && (
                          <MenuRow
                            icon={<IconGlobeSearch />}
                            label="Find & Replace..."
                            shortcut={keyFor('edit.findReplace')}
                            onClick={() => { setFindReplaceOpen(true); closeFileMenu(); }}
                          />
                        )}
                        <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                        <MenuRow icon={<IconPage />} label="New Page" onClick={() => { store.addPage(prefs.defaultPageBg); closeFileMenu(); }} />
                        <MenuRow icon={<IconDuplicate />} label="Duplicate Page" onClick={() => { store.duplicatePage(page.id); closeFileMenu(); }} />
                      </div>
                    )}
                  </div>

                  {/* View Submenu */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveSubmenu('view')}
                  >
                    <MenuSubRow
                      icon={<IconGrid />}
                      label="View"
                      active={activeSubmenu === 'view'}
                      onClick={() => setActiveSubmenu((s) => (s === 'view' ? null : 'view'))}
                    />
                    {activeSubmenu === 'view' && (
                      <div className="absolute left-[calc(100%+4px)] -top-1.5 w-[17.5rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1.5 z-50">
                        <MenuRow icon={<IconCommand />} label="Command Palette" shortcut={keyFor('view.commandPalette')} onClick={() => { setCommandOpen(true); closeFileMenu(); }} />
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
                          icon={<IconRuler />}
                          label={prefs.showRulers ? 'Hide Rulers' : 'Show Rulers'}
                          shortcut={keyFor('view.toggleRulers')}
                          onClick={() => {
                            setPrefs((p) => ({ ...p, showRulers: !p.showRulers }));
                            closeFileMenu();
                          }}
                        />
                        <MenuRow
                          icon={<IconGrid />}
                          label={prefs.showMinimap ? 'Hide Minimap' : 'Show Minimap'}
                          shortcut={keyFor('view.toggleMinimap')}
                          onClick={() => {
                            setPrefs((p) => ({ ...p, showMinimap: !p.showMinimap }));
                            closeFileMenu();
                          }}
                        />
                        <MenuRow
                          icon={<IconLayers />}
                          label={prefs.showComments ? 'Hide Comments' : 'Show Comments'}
                          onClick={() => {
                            setPrefs((p) => ({ ...p, showComments: !p.showComments }));
                            closeFileMenu();
                          }}
                        />
                        <MenuRow
                          icon={<IconSidebarLeft />}
                          label={panelsHidden ? 'Show Panels' : 'Hide Panels'}
                          shortcut={keyFor('view.toggleUI')}
                          onClick={() => { setPanelsHidden((h) => !h); closeFileMenu(); }}
                        />
                        <MenuRow
                          icon={isFullscreen ? <IconExitFullscreen /> : <IconFullscreen />}
                          label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                          onClick={() => { toggleFullscreen(); closeFileMenu(); }}
                        />
                        <MenuRow
                          icon={isDark ? <IconSun /> : <IconMoon />}
                          label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                          onClick={() => {
                            setPrefs((p) => ({ ...p, theme: isDark ? 'light' : 'dark' }));
                            closeFileMenu();
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* AI & Schema Submenu */}
                  {prefs.aiEnabled && (
                    <div
                      className="relative"
                      onMouseEnter={() => setActiveSubmenu('ai')}
                    >
                      <MenuSubRow
                        icon={<IconSparkles />}
                        label="AI & Schema"
                        active={activeSubmenu === 'ai'}
                        onClick={() => setActiveSubmenu((s) => (s === 'ai' ? null : 'ai'))}
                      />
                      {activeSubmenu === 'ai' && (
                        <div className="absolute left-[calc(100%+4px)] -top-1.5 w-[16.5rem] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1.5 z-50">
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
                        </div>
                      )}
                    </div>
                  )}

                  <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                  <MenuRow
                    icon={<IconSliders />}
                    label="Preferences"
                    shortcut="Ctrl+,"
                    onMouseEnter={() => setActiveSubmenu(null)}
                    onClick={() => { setPrefsCategory('appearance'); closeFileMenu(); }}
                  />
                  <MenuRow
                    icon={<IconKeyboard />}
                    label="Keyboard Shortcuts"
                    onMouseEnter={() => setActiveSubmenu(null)}
                    onClick={() => { setShortcutsOpen(true); closeFileMenu(); }}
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
            data-testid="project-name-input"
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
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  setSchemaModalTab('prompt');
                }}
                className="hidden sm:flex w-8 h-8 rounded-[0.4167em] items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <IconCode />
              </button>
            </>
          )}

          <button
            type="button"
            title="Preferences (Ctrl+,)"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              setPrefsCategory('appearance');
            }}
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
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              setShortcutsOpen(true);
            }}
            className="hidden sm:flex w-8 h-8 rounded-[0.4167em] items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconKeyboard />
          </button>

          <button
            type="button"
            title={isDark ? 'Light Theme' : 'Dark Theme'}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              setPrefs((p) => ({ ...p, theme: isDark ? 'light' : 'dark' }));
            }}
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
                      }}
                    />
                  </div>
                  <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
                  <div className="py-1">
                    <MenuRow
                      icon={<IconZoomIn />}
                      label="Zoom In"
                      shortcut={keyFor('view.zoomIn')}
                      onClick={() => zoomToPercent(store.getTargetCamera().zoom * (1 + prefs.zoomStepPercent / 100))}
                    />
                    <MenuRow
                      icon={<IconZoomOut />}
                      label="Zoom Out"
                      shortcut={keyFor('view.zoomOut')}
                      onClick={() => zoomToPercent(store.getTargetCamera().zoom / (1 + prefs.zoomStepPercent / 100))}
                    />
                  </div>
                  <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />
                  <div className="py-1">
                    <MenuRow
                      icon={<IconFit />}
                      label="Zoom to Fit"
                      shortcut={keyFor('view.fitAll')}
                      onClick={() => fitAll()}
                    />
                    <MenuRow
                      icon={<IconFit />}
                      label="Zoom to Selection"
                      shortcut={keyFor('view.fitSelection')}
                      disabled={store.state.selectedIds.length === 0}
                      onClick={() => fitSelection()}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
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
            data-testid="topbar-export"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              setExportOpen(true);
            }}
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
  );
};

const MenuRow: React.FC<{
  icon?: React.ReactNode;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  testId?: string;
  onMouseEnter?: () => void;
  onClick: () => void;
}> = ({ icon, label, shortcut, disabled, testId, onMouseEnter, onClick }) => (
  <button
    type="button"
    data-testid={testId}
    disabled={disabled}
    onMouseEnter={onMouseEnter}
    onClick={onClick}
    className={`w-full h-8 ${icon ? 'pl-2.5 pr-3' : 'px-3'} flex items-center justify-between gap-3 text-[1rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--accent)] active:text-white active:[&_*]:!text-white disabled:opacity-35 disabled:pointer-events-none`}
  >
    <span className="flex items-center gap-2 min-w-0">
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

const MenuSubRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  active: boolean;
  testId?: string;
  onClick: () => void;
}> = ({ icon, label, active, testId, onClick }) => (
  <button
    type="button"
    data-testid={testId}
    onClick={onClick}
    className={`w-full h-8 pl-2.5 pr-2.5 flex items-center justify-between gap-3 text-[1rem] ${
      active
        ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    }`}
  >
    <span className="flex items-center gap-2 min-w-0">
      <span className="text-[var(--text-secondary)] shrink-0">{icon}</span>
      <span className="min-w-0 truncate py-1 [text-box:trim-both_cap_alphabetic]">{label}</span>
    </span>
    <IconChevronRight className="text-[var(--text-muted)] shrink-0" />
  </button>
);

