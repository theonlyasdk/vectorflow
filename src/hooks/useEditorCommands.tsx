import React, { useCallback, useEffect, useMemo } from 'react';
import { DesignStore } from '../engine/store';
import { importSvgMarkupString, placeImageDataUrl } from '../engine/exporter';
import { findShortcutAction, formatShortcutDisplay } from '../engine/shortcuts';
import { ShortcutBinding } from '../engine/types';
import { AppPreferences } from '../engine/preferences';
import type { ContextMenuItemDef } from '../components/LeftPanel';
import type { ActiveContextMenu, CommandAction } from '../components/Overlays';
import type { AiTargetMode } from '../components/ai/AiDesignerModal';
import type { SelectedCanvasImageSource } from '../components/ai/aiTypes';
import type { PreferencesCategory } from '../components/PreferencesModal';
import {
  IconArrow,
  IconAutoLayout,
  IconBoolExclude,
  IconBoolIntersect,
  IconBoolSubtract,
  IconBoolUnion,
  IconBringFront,
  IconBrush,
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
  IconMoon,
  IconPaste,
  IconPen,
  IconPencil,
  IconRect,
  IconRedo,
  IconRuler,
  IconSave,
  IconSendBack,
  IconSidebarLeft,
  IconSliders,
  IconSparkles,
  IconStar,
  IconSun,
  IconText,
  IconTrash,
  IconUndo,
  IconZoom,
  IconZoomIn,
  IconZoomOut,
} from '../components/Icons';

export function useEditorCommands(opts: {
  store: DesignStore;
  prefs: AppPreferences;
  setPrefs: React.Dispatch<React.SetStateAction<AppPreferences>>;
  isDark: boolean;
  shortcuts: ShortcutBinding[];
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  selectedImageSource: SelectedCanvasImageSource | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  imageInputRef: React.RefObject<HTMLInputElement | null>;
  kitImportInputRef: React.RefObject<HTMLInputElement | null>;
  fitAll: () => void;
  fitSelection: () => void;
  zoomToPercent: (targetZoom: number) => void;
  saveJson: () => void;
  shortcutsOpen: boolean;
  commandOpen: boolean;
  exportOpen: boolean;
  documentsOpen: boolean;
  prototypeOpen: boolean;
  prefsCategory: PreferencesCategory | null;
  schemaModalTab: 'prompt' | 'project' | 'kit' | 'import' | null;
  aiModalMode: AiTargetMode | null;
  aiImageModalMode: 'create' | 'edit' | null;
  aiSearchOpen: boolean;
  findReplaceOpen?: boolean;
  setPanelsHidden: React.Dispatch<React.SetStateAction<boolean>>;
  setCommandOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setExportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDocumentsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setFindReplaceOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  setPrefsCategory: React.Dispatch<React.SetStateAction<PreferencesCategory | null>>;
  setShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSchemaModalTab: React.Dispatch<React.SetStateAction<'prompt' | 'project' | 'kit' | 'import' | null>>;
  setAiDesignerInitialPrompt: React.Dispatch<React.SetStateAction<string>>;
  setAiModalMode: React.Dispatch<React.SetStateAction<AiTargetMode | null>>;
  setAiImageModalMode: React.Dispatch<React.SetStateAction<'create' | 'edit' | null>>;
  setAiSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setContextMenu: React.Dispatch<React.SetStateAction<ActiveContextMenu | null>>;
  setIconifyOpen?: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const {
    store,
    prefs,
    setPrefs,
    isDark,
    shortcuts,
    viewportRef,
    selectedImageSource,
    fileInputRef,
    imageInputRef,
    kitImportInputRef,
    fitAll,
    fitSelection,
    zoomToPercent,
    saveJson,
    shortcutsOpen,
    commandOpen,
    exportOpen,
    documentsOpen,
    prototypeOpen,
    prefsCategory,
    schemaModalTab,
    aiModalMode,
    aiImageModalMode,
    aiSearchOpen,
    findReplaceOpen,
    setPanelsHidden,
    setCommandOpen,
    setExportOpen,
    setDocumentsOpen,
    setFindReplaceOpen,
    setPrefsCategory,
    setShortcutsOpen,
    setSchemaModalTab,
    setAiDesignerInitialPrompt,
    setAiModalMode,
    setAiImageModalMode,
    setAiSearchOpen,
    setContextMenu,
    setIconifyOpen,
  } = opts;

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
        case 'tool.comment': store.setTool('comment'); break;
        case 'edit.undo': store.undo(); break;
        case 'edit.redo': store.redo(); break;
        case 'edit.duplicate': store.duplicateSelection(); break;
        case 'edit.selectAll': store.setSelection([...store.getActivePage().rootIds]); break;
        case 'edit.copy': store.copySelection(); break;
        case 'edit.paste': store.pasteClipboard(); break;
        case 'edit.copyStyle': store.copyStyle(); break;
        case 'edit.pasteStyle': store.pasteStyle(); break;
        case 'edit.findReplace': setFindReplaceOpen?.((v) => !v); break;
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
        case 'view.zoomIn': zoomToPercent(store.getTargetCamera().zoom * (1 + prefs.zoomStepPercent / 100)); break;
        case 'view.zoomOut': zoomToPercent(store.getTargetCamera().zoom / (1 + prefs.zoomStepPercent / 100)); break;
        case 'view.toggleRulers': setPrefs((p) => ({ ...p, showRulers: !p.showRulers })); break;
        case 'view.toggleMinimap': setPrefs((p) => ({ ...p, showMinimap: !p.showMinimap })); break;
        case 'view.toggleUI': setPanelsHidden((h) => !h); break;
        case 'view.commandPalette': setCommandOpen((o) => !o); break;
        case 'file.saveJson': saveJson(); break;
        case 'file.export': setExportOpen(true); break;
      }
    },
    [store, prefs.zoomStepPercent, setPrefs, fitAll, fitSelection, zoomToPercent, saveJson, setPanelsHidden, setCommandOpen, setExportOpen, setFindReplaceOpen]
  );

  const buildCanvasContextMenu = useCallback((): ContextMenuItemDef[] => {
    const hasSel = store.state.selectedIds.length > 0;
    const multiSel = store.state.selectedIds.length >= 2;
    return [
      { label: 'Copy', icon: <IconCopy />, shortcut: keyFor('edit.copy'), disabled: !hasSel, action: () => store.copySelection() },
      { label: 'Paste', icon: <IconPaste />, shortcut: keyFor('edit.paste'), disabled: store.state.clipboard.length === 0, action: () => store.pasteClipboard() },
      { label: 'Copy Style', icon: <IconEyedropper />, shortcut: keyFor('edit.copyStyle'), disabled: !hasSel, action: () => store.copyStyle() },
      { label: 'Paste Style', icon: <IconBrush />, shortcut: keyFor('edit.pasteStyle'), disabled: !hasSel || !store.state.styleClipboard, action: () => store.pasteStyle() },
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
  }, [store, keyFor, selectedImageSource, prefs.aiEnabled, setAiImageModalMode, setAiModalMode, setExportOpen]);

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
          { label: 'Preferences', icon: <IconSliders />, shortcut: 'Ctrl+,', action: () => setPrefsCategory('appearance') },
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
            label: 'Toggle Panels',
            icon: <IconSidebarLeft />,
            shortcut: keyFor('view.toggleUI'),
            action: () => setPanelsHidden((h) => !h),
          },
        ],
      });
    },
    [
      store, keyFor, saveJson, selectedImageSource, prefs.aiEnabled, fileInputRef,
      setContextMenu, setAiDesignerInitialPrompt, setAiModalMode, setAiImageModalMode,
      setAiSearchOpen, setSchemaModalTab, setPrefsCategory, setCommandOpen, setShortcutsOpen, setPanelsHidden,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key === ',' &&
        !shortcutsOpen &&
        !commandOpen &&
        !exportOpen &&
        !documentsOpen &&
        !prototypeOpen &&
        schemaModalTab === null &&
        aiModalMode === null &&
        aiImageModalMode === null &&
        !aiSearchOpen &&
        !findReplaceOpen
      ) {
        e.preventDefault();
        setPrefsCategory((cur) => (cur ? null : 'appearance'));
        return;
      }

      if (
        shortcutsOpen ||
        commandOpen ||
        exportOpen ||
        documentsOpen ||
        prototypeOpen ||
        prefsCategory !== null ||
        schemaModalTab !== null ||
        aiModalMode !== null ||
        aiImageModalMode !== null ||
        aiSearchOpen ||
        findReplaceOpen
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
    shortcuts, shortcutsOpen, commandOpen, exportOpen, documentsOpen, prototypeOpen, prefsCategory,
    schemaModalTab, aiModalMode, aiImageModalMode, aiSearchOpen, findReplaceOpen,
    prefs.nudgeSmall, prefs.nudgeLarge, store, runActionById, setPrefsCategory,
  ]);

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
  }, [store, viewportRef]);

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
        case 'tool.comment': return <IconSparkles />;
        case 'edit.undo': return <IconUndo />;
        case 'edit.redo': return <IconRedo />;
        case 'edit.duplicate': return <IconDuplicate />;
        case 'edit.selectAll': return <IconLayers />;
        case 'edit.copy': return <IconCopy />;
        case 'edit.paste': return <IconPaste />;
        case 'edit.copyStyle': return <IconEyedropper />;
        case 'edit.pasteStyle': return <IconBrush />;
        case 'edit.findReplace': return <IconGlobeSearch />;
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
        case 'view.toggleRulers': return <IconRuler />;
        case 'view.toggleMinimap': return <IconGrid />;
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
      {
        id: 'view.comments',
        label: prefs.showComments ? 'Hide Comments' : 'Show Comments',
        icon: <IconLayers />,
        run: () => setPrefs((p) => ({ ...p, showComments: !p.showComments })),
      },
      {
        id: 'view.clearGuides',
        label: 'Clear Ruler Guides',
        icon: <IconRuler />,
        run: () => store.clearPageGuides(),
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
      { id: 'file.documents', label: 'Documents & Templates', icon: <IconFolderOpen />, run: () => setDocumentsOpen(true) },
      {
        id: 'view.fullscreen',
        label: 'Toggle Fullscreen',
        icon: <IconFit />,
        run: () => {
          if (document.fullscreenElement) void document.exitFullscreen?.();
          else void document.documentElement.requestFullscreen?.();
        },
      },
      { id: 'file.open', label: 'Open Project JSON', icon: <IconFolderOpen />, run: () => fileInputRef.current?.click() },
      { id: 'file.importImg', label: 'Import Image or SVG', icon: <IconImage />, run: () => imageInputRef.current?.click() },
      ...(setIconifyOpen ? [{ id: 'insert.icon', label: 'Insert Icon (Iconify)...', icon: <IconStar />, run: () => setIconifyOpen(true) }] : []),
      { id: 'file.importKit', label: 'Import Kit JSON', icon: <IconImport />, run: () => kitImportInputRef.current?.click() },
      { id: 'file.new', label: 'New Document', icon: <IconFileNew />, run: () => store.resetDocument() }
    );
    return base;
  }, [
    shortcuts, runActionById, isDark, store, prefs.aiEnabled, fileInputRef, imageInputRef, kitImportInputRef,
    setPrefsCategory, setShortcutsOpen, setDocumentsOpen, setPrefs, setAiDesignerInitialPrompt, setAiModalMode,
    setAiImageModalMode, setAiSearchOpen, setSchemaModalTab, setIconifyOpen,
  ]);

  return { keyFor, runActionById, buildCanvasContextMenu, openGlobalChromeContextMenu, commandList };
}
