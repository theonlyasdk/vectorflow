import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderOpen,
  History,
  LayoutGrid,
  LayoutTemplate,
  List,
  RotateCcw,
  Search,
  Table2,
} from 'lucide-react';
import { DesignStore } from '../engine/store';
import { FRAME_PRESETS, FramePreset, ProjectDocument } from '../engine/types';
import {
  createBlankProjectDocument,
  createDocumentSnapshot,
  deleteDocumentSnapshot,
  deleteSavedDocument,
  DocumentGalleryView,
  DocumentSnapshot,
  downloadDocumentAsJson,
  getDocumentMetrics,
  getDocumentSnapshotKey,
  loadDocumentGalleryView,
  loadSavedDocuments,
  loadSnapshotsForDoc,
  renderDocumentThumbnail,
  saveDocumentGalleryView,
  saveDocumentToLibrary,
  SavedDocumentEntry,
} from '../engine/documentLibrary';
import {
  deleteSavedTemplate,
  instantiateTemplateDocument,
  loadAllTemplates,
  saveTemplateToLibrary,
  TemplateEntry,
} from '../engine/templates';
import { DraggableTabs, SlidingSegmentedControl } from './Controls';
import { Button, EmptyState, IconButton, PanelDivider, SearchInput } from './ui';
import {
  IconClose,
  IconFileNew,
  IconFolderOpen,
  IconLandscape,
  IconMoreVertical,
  IconPortrait,
  IconSave,
  IconTrash,
} from './Icons';

interface DocumentsModalProps {
  store: DesignStore;
  activeLibraryDocId: string | null;
  defaultPageBg: string;
  onSelectLibraryDocId: (id: string | null) => void;
  onOpenProjectJson: () => void;
  onAfterLoadDocument: (fitViewport?: boolean) => void;
  onClose: () => void;
}

type ModalTab = 'gallery' | 'templates' | 'history' | 'new';
type PresetCategory = 'All' | 'Mobile' | 'Desktop' | 'Tablet' | 'Social' | 'Other';
type SortKey = 'name' | 'layers' | 'size' | 'modified';
type SortDir = 'asc' | 'desc';

const PRESET_CATEGORIES: PresetCategory[] = [
  'All',
  'Mobile',
  'Desktop',
  'Tablet',
  'Social',
  'Other',
];

const BG_SWATCHES: Array<{ id: string; label: string; value: string | null }> = [
  { id: 'white', label: 'White', value: '#FFFFFF' },
  { id: 'light', label: 'Light Gray', value: '#F4F5F7' },
  { id: 'dark', label: 'Dark', value: '#18191D' },
  { id: 'transparent', label: 'Transparent', value: null },
];

function formatRelativeDate(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function getPresetGroup(preset: FramePreset): PresetCategory {
  if (
    preset.category === 'Mobile' ||
    preset.category === 'Desktop' ||
    preset.category === 'Tablet' ||
    preset.category === 'Social'
  ) {
    return preset.category;
  }
  return 'Other';
}

function sortItems<T extends { name: string; nodeCount: number; width: number; height: number; updatedAt: number }>(
  items: T[],
  key: SortKey,
  dir: SortDir
): T[] {
  const mult = dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    if (key === 'name') {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) * mult;
    }
    if (key === 'layers') {
      return (a.nodeCount - b.nodeCount) * mult;
    }
    if (key === 'size') {
      return (a.width * a.height - b.width * b.height) * mult;
    }
    return ((a.updatedAt || 0) - (b.updatedAt || 0)) * mult;
  });
}

type CardMenuTarget =
  | { kind: 'document'; entry: SavedDocumentEntry; x: number; y: number }
  | { kind: 'template'; entry: TemplateEntry; x: number; y: number };

export const DocumentsModal: React.FC<DocumentsModalProps> = ({
  store,
  activeLibraryDocId,
  defaultPageBg,
  onSelectLibraryDocId,
  onOpenProjectJson,
  onAfterLoadDocument,
  onClose,
}) => {
  const [mode, setMode] = useState<ModalTab>('gallery');
  const [entries, setEntries] = useState<SavedDocumentEntry[]>(() => loadSavedDocuments());
  const [templates, setTemplates] = useState<TemplateEntry[]>(() => loadAllTemplates());
  const [view, setView] = useState<DocumentGalleryView>(() => loadDocumentGalleryView());
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('modified');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [storageError, setStorageError] = useState<string | null>(null);
  const [cardMenu, setCardMenu] = useState<CardMenuTarget | null>(null);
  const [cardMenuPos, setCardMenuPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const cardMenuRef = useRef<HTMLDivElement>(null);

  // New Document state
  const [presetCategory, setPresetCategory] = useState<PresetCategory>('All');
  const [selectedPresetName, setSelectedPresetName] = useState<string>('Desktop 1440');
  const [newName, setNewName] = useState('Untitled Design');
  const [newWidth, setNewWidth] = useState(1440);
  const [newHeight, setNewHeight] = useState(900);
  const [newBg, setNewBg] = useState<string | null>('#FFFFFF');

  const snapshotDocKey = useMemo(
    () => getDocumentSnapshotKey(store.state.doc, activeLibraryDocId),
    [store.state.doc, activeLibraryDocId]
  );
  const [snapshots, setSnapshots] = useState<DocumentSnapshot[]>(() =>
    loadSnapshotsForDoc(getDocumentSnapshotKey(store.state.doc, activeLibraryDocId))
  );
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(
    () => loadSnapshotsForDoc(getDocumentSnapshotKey(store.state.doc, activeLibraryDocId))[0]?.id ?? null
  );
  const [snapshotNameDraft, setSnapshotNameDraft] = useState('');
  const currentLiveSummary = useMemo(() => {
    const metrics = getDocumentMetrics(store.state.doc);
    const thumbnail = mode === 'history' ? renderDocumentThumbnail(store.state.doc) : null;
    return { metrics, thumbnail };
  }, [store.state.doc, mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (cardMenu) {
          setCardMenu(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cardMenu, onClose]);

  useLayoutEffect(() => {
    if (!cardMenu || !cardMenuRef.current) return;
    const rect = cardMenuRef.current.getBoundingClientRect();
    setCardMenuPos({
      left: Math.max(8, Math.min(cardMenu.x, window.innerWidth - rect.width - 8)),
      top: Math.max(8, Math.min(cardMenu.y, window.innerHeight - rect.height - 8)),
    });
  }, [cardMenu]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries;
    return sortItems(list, sortKey, sortDir);
  }, [entries, query, sortKey, sortDir]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? templates.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q)
        )
      : templates;
    return sortItems(list, sortKey, sortDir);
  }, [templates, query, sortKey, sortDir]);

  const filteredPresets = useMemo(() => {
    if (presetCategory === 'All') return FRAME_PRESETS;
    return FRAME_PRESETS.filter((p) => getPresetGroup(p) === presetCategory);
  }, [presetCategory]);

  const handleToggleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === 'name' ? 'asc' : 'desc');
    }
  };

  const handleChangeView = (next: DocumentGalleryView) => {
    setView(next);
    saveDocumentGalleryView(next);
  };

  const handleSaveCurrent = () => {
    const res = saveDocumentToLibrary(store.state.doc, activeLibraryDocId);
    setEntries(res.entries);
    if (res.error) {
      setStorageError(res.error);
    } else {
      setStorageError(null);
      onSelectLibraryDocId(res.savedId);
    }
  };

  const handleSaveCurrentAsTemplate = () => {
    const res = saveTemplateToLibrary(store.state.doc);
    setTemplates(res.entries);
    if (res.error) {
      setStorageError(res.error);
    } else {
      setStorageError(null);
    }
  };

  const handleOpenEntry = (entry: SavedDocumentEntry) => {
    const clone = JSON.parse(JSON.stringify(entry.doc)) as ProjectDocument;
    store.loadProject(clone);
    onSelectLibraryDocId(entry.id);
    onAfterLoadDocument(false);
    onClose();
  };

  const handleUseTemplate = (tpl: TemplateEntry) => {
    const doc = instantiateTemplateDocument(tpl);
    store.loadProject(doc);
    onSelectLibraryDocId(null);
    onAfterLoadDocument(true);
    onClose();
  };

  const handleDeleteEntry = (entry: SavedDocumentEntry) => {
    const next = deleteSavedDocument(entry.id);
    setEntries(next);
    if (activeLibraryDocId === entry.id) {
      onSelectLibraryDocId(null);
    }
    setCardMenu(null);
  };

  const handleDeleteTemplate = (tpl: TemplateEntry) => {
    setTemplates(deleteSavedTemplate(tpl.id));
    setCardMenu(null);
  };

  const openDocumentMenu = (e: React.MouseEvent, entry: SavedDocumentEntry) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const isButton = e.type === 'click' || e.type === 'pointerdown';
    setCardMenu({
      kind: 'document',
      entry,
      x: isButton ? rect.right - 168 : e.clientX,
      y: isButton ? rect.bottom + 4 : e.clientY,
    });
  };

  const openTemplateMenu = (e: React.MouseEvent, entry: TemplateEntry) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const isButton = e.type === 'click' || e.type === 'pointerdown';
    setCardMenu({
      kind: 'template',
      entry,
      x: isButton ? rect.right - 168 : e.clientX,
      y: isButton ? rect.bottom + 4 : e.clientY,
    });
  };

  const handleCreateDocument = (overrideW?: number, overrideH?: number) => {
    const w = Math.max(16, Math.round(overrideW ?? newWidth) || 1440);
    const h = Math.max(16, Math.round(overrideH ?? newHeight) || 900);
    const doc = createBlankProjectDocument({
      name: newName,
      width: w,
      height: h,
      frameFill: newBg,
      pageBackground: defaultPageBg,
    });
    store.loadProject(doc);
    onSelectLibraryDocId(null);
    onAfterLoadDocument(true);
    onClose();
  };

  const orientation: 'portrait' | 'landscape' =
    newHeight > newWidth ? 'portrait' : 'landscape';

  const setOrientation = (dir: 'portrait' | 'landscape') => {
    if (dir === 'portrait' && newWidth > newHeight) {
      setNewWidth(newHeight);
      setNewHeight(newWidth);
    } else if (dir === 'landscape' && newHeight > newWidth) {
      setNewWidth(newHeight);
      setNewHeight(newWidth);
    }
  };

  const renderSortHeader = (label: string, key: SortKey, alignRight = false) => {
    const active = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => handleToggleSort(key)}
        className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors ${
          alignRight ? 'justify-end ml-auto' : 'justify-start'
        } ${active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
      >
        <span className="[text-box:trim-both_cap_alphabetic]">{label}</span>
        {active &&
          (sortDir === 'asc' ? (
            <ArrowUp size={12} strokeWidth={2} className="shrink-0" />
          ) : (
            <ArrowDown size={12} strokeWidth={2} className="shrink-0" />
          ))}
      </button>
    );
  };

  const titleText =
    mode === 'gallery'
      ? 'Documents'
      : mode === 'templates'
        ? 'Templates'
        : 'New Document';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        role="dialog"
        data-testid="documents-dialog"
        aria-modal="true"
        aria-labelledby="documents-modal-title"
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[62rem] max-w-[95vw] h-[44rem] max-h-[88vh] rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden flex flex-col"
      >
        {/* Titlebar — text only on left, Close button on right */}
        <div className="flex items-center justify-between h-12 px-5 shrink-0">
          <h2
            id="documents-modal-title"
            className="text-[1.1667rem] leading-none font-semibold text-[var(--text-primary)] m-0 [text-box:trim-both_cap_alphabetic]"
          >
            {titleText}
          </h2>
          <IconButton
            size="sm"
            onClick={onClose}
            aria-label="Close"
            title="Close"
          >
            <IconClose />
          </IconButton>
        </div>

        <PanelDivider />

        {/* Draggable Top Mode Tabs */}
        <DraggableTabs<ModalTab>
          value={mode}
          onChange={(next) => {
            setMode(next);
            setStorageError(null);
          }}
          options={[
            { value: 'gallery', label: 'Documents', icon: <IconFolderOpen /> },
            { value: 'templates', label: 'Templates', icon: <LayoutTemplate size={15} strokeWidth={1.6} />, testId: 'documents-tab-templates' },
            { value: 'history', label: 'Snapshots', icon: <History size={15} strokeWidth={1.6} /> },
            { value: 'new', label: 'New Document', icon: <IconFileNew /> },
          ]}
        />

        {mode === 'gallery' || mode === 'templates' ? (
          <>
            {/* Gallery / Templates Toolbar */}
            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 bg-[var(--bg-panel)] shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder={
                    mode === 'templates'
                      ? 'Search templates...'
                      : 'Search saved documents...'
                  }
                  className="w-64 max-w-full"
                />
                <SlidingSegmentedControl<DocumentGalleryView>
                  size="sm"
                  value={view}
                  onChange={handleChangeView}
                  className="w-[6.75rem] shrink-0"
                  options={[
                    {
                      value: 'large',
                      title: 'Large Icon View',
                      label: <LayoutGrid size={14} strokeWidth={1.8} />,
                    },
                    {
                      value: 'list',
                      title: 'List View',
                      label: <List size={14} strokeWidth={1.8} />,
                    },
                    {
                      value: 'details',
                      title: 'Detail View',
                      label: <Table2 size={14} strokeWidth={1.8} />,
                    },
                  ]}
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {mode === 'gallery' ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<IconSave />}
                      onClick={handleSaveCurrent}
                    >
                      Save Current
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<IconFolderOpen />}
                      onClick={onOpenProjectJson}
                    >
                      Open Project JSON
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<IconFileNew />}
                      onClick={() => setMode('new')}
                    >
                      New Document
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<IconSave />}
                    onClick={handleSaveCurrentAsTemplate}
                  >
                    Save Current as Template
                  </Button>
                )}
              </div>
            </div>

            <PanelDivider />

            {storageError && (
              <div className="px-4 py-2 text-[0.9167rem] bg-red-500/10 text-red-500 border-b border-[var(--border-hairline)] shrink-0">
                {storageError}
              </div>
            )}

            {/* Shared Gallery Body for Documents & Templates */}
            <div className="flex-1 min-h-0 overflow-y-auto panel-scroll">
              {mode === 'gallery' ? (
                filteredEntries.length === 0 ? (
                  query.trim() ? (
                    <EmptyState
                      icon={<Search size={34} strokeWidth={1.6} />}
                      title="No matching documents"
                      description="Try another document name or clear your search filter"
                      action={
                        <Button size="sm" variant="secondary" onClick={() => setQuery('')}>
                          Clear search
                        </Button>
                      }
                      className="min-h-[18rem] px-6 py-10"
                    />
                  ) : (
                    <EmptyState
                      icon={<FolderOpen size={36} strokeWidth={1.5} />}
                      title="No saved documents yet"
                      description="Save your active workspace to local storage, pick a template, or create a blank document"
                      action={
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="secondary" icon={<IconSave />} onClick={handleSaveCurrent}>
                            Save Current
                          </Button>
                          <Button size="sm" variant="primary" icon={<IconFileNew />} onClick={() => setMode('new')}>
                            New Document
                          </Button>
                        </div>
                      }
                      className="min-h-[18rem] px-6 py-10"
                    />
                  )
                ) : view === 'large' ? (
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                    {filteredEntries.map((entry) => {
                      const isActive = entry.id === activeLibraryDocId;
                      return (
                        <div
                          key={entry.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpenEntry(entry)}
                          onContextMenu={(e) => openDocumentMenu(e, entry)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenEntry(entry);
                            }
                          }}
                          className={`group rounded-[0.75rem] border overflow-hidden bg-[var(--bg-surface)] flex flex-col cursor-pointer text-left transition-colors ${
                            isActive
                              ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                              : 'border-[var(--border-hairline)] hover:border-[var(--accent)]/65'
                          }`}
                        >
                          <div className="aspect-[16/11] w-full bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] overflow-hidden flex items-center justify-center">
                            {entry.thumbnail ? (
                              <img src={entry.thumbnail} alt={entry.name} className="w-full h-full object-cover" />
                            ) : (
                              <FolderOpen size={24} className="text-[var(--text-muted)]" />
                            )}
                          </div>
                          <div className="px-3 py-2 flex items-center justify-between gap-2 bg-[var(--bg-panel)]">
                            <div className="min-w-0">
                              <div className="text-[0.9583rem] font-medium text-[var(--text-primary)] truncate">
                                {entry.name}
                              </div>
                              <div className="text-[0.8333rem] text-[var(--text-muted)] truncate">
                                {entry.width > 0 ? (
                                  <span className="font-mono-num">
                                    {entry.width}×{entry.height} ·{' '}
                                  </span>
                                ) : null}
                                {formatRelativeDate(entry.updatedAt)}
                              </div>
                            </div>
                            <IconButton
                              size="sm"
                              aria-label={`Actions for ${entry.name}`}
                              title="Document actions"
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => openDocumentMenu(e, entry)}
                              className="shrink-0"
                            >
                              <IconMoreVertical />
                            </IconButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : view === 'list' ? (
                  <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {filteredEntries.map((entry) => {
                      const isActive = entry.id === activeLibraryDocId;
                      return (
                        <div
                          key={entry.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpenEntry(entry)}
                          onContextMenu={(e) => openDocumentMenu(e, entry)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenEntry(entry);
                            }
                          }}
                          className={`h-12 px-2.5 rounded-[0.55em] border flex items-center justify-between gap-2.5 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)]/60'
                              : 'bg-[var(--bg-surface)]/45 border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-7 rounded-[0.3333em] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden shrink-0 flex items-center justify-center">
                              {entry.thumbnail ? (
                                <img src={entry.thumbnail} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <FolderOpen size={14} className="text-[var(--text-muted)]" />
                              )}
                            </div>
                            <span className="text-[0.9583rem] font-medium text-[var(--text-primary)] truncate">
                              {entry.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[0.8333rem] text-[var(--text-muted)]">
                              {formatRelativeDate(entry.updatedAt)}
                            </span>
                            <IconButton
                              size="sm"
                              aria-label={`Actions for ${entry.name}`}
                              title="Document actions"
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => openDocumentMenu(e, entry)}
                            >
                              <IconMoreVertical />
                            </IconButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="min-w-full">
                    <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_8rem_7rem_2.25rem] gap-3 px-4 py-2 text-[0.8333rem] font-medium border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] sticky top-0 z-10">
                      {renderSortHeader('Name', 'name')}
                      {renderSortHeader('Layers', 'layers', true)}
                      {renderSortHeader('Size', 'size', true)}
                      {renderSortHeader('Modified', 'modified', true)}
                      <span />
                    </div>
                    <div className="divide-y divide-[var(--border-hairline)]">
                      {filteredEntries.map((entry) => {
                        const isActive = entry.id === activeLibraryDocId;
                        return (
                          <div
                            key={entry.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleOpenEntry(entry)}
                            onContextMenu={(e) => openDocumentMenu(e, entry)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenEntry(entry);
                              }
                            }}
                            className={`grid grid-cols-[minmax(0,1fr)_5.5rem_8rem_7rem_2.25rem] gap-3 px-4 h-12 items-center cursor-pointer transition-colors ${
                              isActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]/70'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-6 rounded-[0.25em] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden shrink-0 flex items-center justify-center">
                                {entry.thumbnail ? (
                                  <img src={entry.thumbnail} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <FolderOpen size={13} className="text-[var(--text-muted)]" />
                                )}
                              </div>
                              <span className="text-[0.9583rem] font-medium text-[var(--text-primary)] truncate">
                                {entry.name}
                              </span>
                            </div>
                            <span className="text-right font-mono-num text-[0.9167rem] text-[var(--text-secondary)]">
                              {entry.nodeCount}
                            </span>
                            <span className="text-right font-mono-num text-[0.9167rem] text-[var(--text-secondary)]">
                              {entry.width > 0 ? `${entry.width} × ${entry.height}` : '—'}
                            </span>
                            <span className="text-right text-[0.875rem] text-[var(--text-muted)] truncate">
                              {formatRelativeDate(entry.updatedAt)}
                            </span>
                            <IconButton
                              size="sm"
                              aria-label={`Actions for ${entry.name}`}
                              title="Document actions"
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => openDocumentMenu(e, entry)}
                            >
                              <IconMoreVertical />
                            </IconButton>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : filteredTemplates.length === 0 ? (
                <EmptyState
                  icon={<Search size={34} strokeWidth={1.6} />}
                  title="No matching templates"
                  description="Try another search query to find a starter template"
                  action={
                    <Button size="sm" variant="secondary" onClick={() => setQuery('')}>
                      Clear search
                    </Button>
                  }
                  className="min-h-[18rem] px-6 py-10"
                />
              ) : view === 'large' ? (
                <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      role="button"
                      data-testid={`template-card-${tpl.id}`}
                      tabIndex={0}
                      onClick={() => handleUseTemplate(tpl)}
                      onContextMenu={(e) => openTemplateMenu(e, tpl)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleUseTemplate(tpl);
                        }
                      }}
                      className="group rounded-[0.75rem] border border-[var(--border-hairline)] hover:border-[var(--accent)]/65 overflow-hidden bg-[var(--bg-surface)] flex flex-col cursor-pointer text-left transition-colors"
                    >
                      <div className="aspect-[16/11] w-full bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] overflow-hidden flex items-center justify-center">
                        {tpl.thumbnail ? (
                          <img src={tpl.thumbnail} alt={tpl.name} className="w-full h-full object-cover" />
                        ) : (
                          <LayoutTemplate size={24} className="text-[var(--text-muted)]" />
                        )}
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-[var(--bg-panel)]">
                        <div className="min-w-0">
                          <div className="text-[0.9583rem] font-medium text-[var(--text-primary)] truncate">
                            {tpl.name}
                          </div>
                          <div className="text-[0.8333rem] text-[var(--text-muted)] truncate">
                            {tpl.category} ·{' '}
                            <span className="font-mono-num">
                              {tpl.width}×{tpl.height}
                            </span>
                          </div>
                        </div>
                        <IconButton
                          size="sm"
                          aria-label={`Actions for ${tpl.name}`}
                          title="Template actions"
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => openTemplateMenu(e, tpl)}
                          className="shrink-0"
                        >
                          <IconMoreVertical />
                        </IconButton>
                      </div>
                    </div>
                  ))}
                </div>
              ) : view === 'list' ? (
                <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      role="button"
                      data-testid={`template-card-${tpl.id}`}
                      tabIndex={0}
                      onClick={() => handleUseTemplate(tpl)}
                      onContextMenu={(e) => openTemplateMenu(e, tpl)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleUseTemplate(tpl);
                        }
                      }}
                      className="h-12 px-2.5 rounded-[0.55em] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/45 hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-7 rounded-[0.3333em] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden shrink-0 flex items-center justify-center">
                          {tpl.thumbnail ? (
                            <img src={tpl.thumbnail} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <LayoutTemplate size={14} className="text-[var(--text-muted)]" />
                          )}
                        </div>
                        <span className="text-[0.9583rem] font-medium text-[var(--text-primary)] truncate">
                          {tpl.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[0.8333rem] text-[var(--text-muted)]">
                          {tpl.category}
                        </span>
                        <IconButton
                          size="sm"
                          aria-label={`Actions for ${tpl.name}`}
                          title="Template actions"
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => openTemplateMenu(e, tpl)}
                        >
                          <IconMoreVertical />
                        </IconButton>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="min-w-full">
                  <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_8rem_7rem_2.25rem] gap-3 px-4 py-2 text-[0.8333rem] font-medium border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] sticky top-0 z-10">
                    {renderSortHeader('Name', 'name')}
                    {renderSortHeader('Layers', 'layers', true)}
                    {renderSortHeader('Size', 'size', true)}
                    {renderSortHeader('Modified', 'modified', true)}
                    <span />
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {filteredTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        role="button"
                        data-testid={`template-card-${tpl.id}`}
                        tabIndex={0}
                        onClick={() => handleUseTemplate(tpl)}
                        onContextMenu={(e) => openTemplateMenu(e, tpl)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleUseTemplate(tpl);
                          }
                        }}
                        className="grid grid-cols-[minmax(0,1fr)_5.5rem_8rem_7rem_2.25rem] gap-3 px-4 h-12 items-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]/70"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-6 rounded-[0.25em] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden shrink-0 flex items-center justify-center">
                            {tpl.thumbnail ? (
                              <img src={tpl.thumbnail} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <LayoutTemplate size={13} className="text-[var(--text-muted)]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[0.9583rem] font-medium text-[var(--text-primary)] truncate">
                              {tpl.name}
                            </div>
                          </div>
                        </div>
                        <span className="text-right font-mono-num text-[0.9167rem] text-[var(--text-secondary)]">
                          {tpl.nodeCount}
                        </span>
                        <span className="text-right font-mono-num text-[0.9167rem] text-[var(--text-secondary)]">
                          {tpl.width > 0 ? `${tpl.width} × ${tpl.height}` : '—'}
                        </span>
                        <span className="text-right text-[0.875rem] text-[var(--text-muted)] truncate">
                          {tpl.builtin ? tpl.category : formatRelativeDate(tpl.updatedAt)}
                        </span>
                        <IconButton
                          size="sm"
                          aria-label={`Actions for ${tpl.name}`}
                          title="Template actions"
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => openTemplateMenu(e, tpl)}
                        >
                          <IconMoreVertical />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : mode === 'history' ? (
          <>
            {/* Snapshot Creation Toolbar */}
            <div className="px-4 py-2.5 flex items-center justify-between gap-2.5 bg-[var(--bg-panel)] shrink-0">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <input
                  type="text"
                  value={snapshotNameDraft}
                  onChange={(e) => setSnapshotNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const res = createDocumentSnapshot(store.state.doc, snapshotNameDraft, activeLibraryDocId);
                      setSnapshots(res.snapshots);
                      setSelectedSnapshotId(res.created.id);
                      setSnapshotNameDraft('');
                      if (res.error) setStorageError(res.error);
                    }
                  }}
                  placeholder={`Checkpoint ${snapshots.length + 1} (e.g. Before layout edit)`}
                  className="flex-1 max-w-sm h-8 px-2.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem]"
                />
                <Button
                  size="sm"
                  variant="primary"
                  icon={<IconSave />}
                  onClick={() => {
                    const res = createDocumentSnapshot(store.state.doc, snapshotNameDraft, activeLibraryDocId);
                    setSnapshots(res.snapshots);
                    setSelectedSnapshotId(res.created.id);
                    setSnapshotNameDraft('');
                    if (res.error) setStorageError(res.error);
                  }}
                >
                  Save Snapshot
                </Button>
              </div>
              <span className="text-[0.8333rem] text-[var(--text-muted)] shrink-0">
                {snapshots.length} saved {snapshots.length === 1 ? 'version' : 'versions'}
              </span>
            </div>

            <PanelDivider />

            {snapshots.length === 0 ? (
              <div className="flex-1 min-h-0 flex items-center justify-center">
                <EmptyState
                  icon={<History size={34} strokeWidth={1.5} />}
                  title="No version snapshots yet"
                  description="Save named checkpoints of your design and compare or restore them anytime."
                  action={
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<IconSave />}
                      onClick={() => {
                        const res = createDocumentSnapshot(store.state.doc, 'Checkpoint 1', activeLibraryDocId);
                        setSnapshots(res.snapshots);
                        setSelectedSnapshotId(res.created.id);
                      }}
                    >
                      Save First Snapshot
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Snapshot Timeline List */}
                <div className="w-64 border-r border-[var(--border-hairline)] overflow-y-auto panel-scroll divide-y divide-[var(--border-hairline)] shrink-0">
                  {snapshots.map((snap) => {
                    const active = snap.id === (selectedSnapshotId || snapshots[0]?.id);
                    return (
                      <div
                        key={snap.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedSnapshotId(snap.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedSnapshotId(snap.id);
                          }
                        }}
                        className={`p-3 cursor-pointer flex items-start justify-between gap-2 transition-colors ${
                          active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className={`text-[0.9583rem] font-medium truncate ${active ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                            {snap.name}
                          </div>
                          <div className="text-[0.7917rem] text-[var(--text-muted)] mt-0.5">
                            {formatRelativeDate(snap.createdAt)} · {snap.nodeCount} layers
                          </div>
                        </div>
                        <IconButton
                          size="sm"
                          title="Delete Snapshot"
                          aria-label={`Delete ${snap.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = deleteDocumentSnapshot(snapshotDocKey, snap.id);
                            setSnapshots(next);
                            if (selectedSnapshotId === snap.id) {
                              setSelectedSnapshotId(next[0]?.id ?? null);
                            }
                          }}
                        >
                          <IconTrash />
                        </IconButton>
                      </div>
                    );
                  })}
                </div>

                {/* Side-by-Side Comparison & Restore */}
                {(() => {
                  const activeSnap =
                    snapshots.find((s) => s.id === selectedSnapshotId) || snapshots[0];
                  if (!activeSnap) return null;
                  const nodeDelta = activeSnap.nodeCount - currentLiveSummary.metrics.nodeCount;
                  return (
                    <div className="flex-1 min-w-0 overflow-y-auto panel-scroll p-4 flex flex-col justify-between gap-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {/* Live Workspace */}
                        <div className="rounded-[0.75em] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/55 overflow-hidden">
                          <div className="px-3 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between">
                            <span className="text-[0.875rem] font-semibold text-[var(--text-primary)]">
                              Current Workspace
                            </span>
                            <span className="text-[0.7917rem] font-mono-num text-[var(--text-muted)]">
                              {currentLiveSummary.metrics.nodeCount} layers
                            </span>
                          </div>
                          <div className="aspect-[16/10] bg-[var(--bg-canvas)] flex items-center justify-center p-2">
                            {currentLiveSummary.thumbnail ? (
                              <img src={currentLiveSummary.thumbnail} alt="" className="max-w-full max-h-full object-contain rounded" />
                            ) : (
                              <FolderOpen size={24} className="text-[var(--text-muted)]" />
                            )}
                          </div>
                          <div className="px-3 py-2 text-[0.8333rem] text-[var(--text-secondary)] border-t border-[var(--border-hairline)] flex items-center justify-between">
                            <span>{currentLiveSummary.metrics.pageCount} pages</span>
                            <span className="font-mono-num">
                              {currentLiveSummary.metrics.width > 0
                                ? `${currentLiveSummary.metrics.width}×${currentLiveSummary.metrics.height}`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        {/* Selected Snapshot */}
                        <div className="rounded-[0.75em] border border-[var(--accent)]/60 bg-[var(--accent-soft)]/25 overflow-hidden">
                          <div className="px-3 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between">
                            <span className="text-[0.875rem] font-semibold text-[var(--accent)] truncate">
                              {activeSnap.name}
                            </span>
                            <span className="text-[0.7917rem] font-mono-num text-[var(--text-secondary)] shrink-0">
                              {activeSnap.nodeCount} layers
                              {nodeDelta !== 0 ? ` (${nodeDelta > 0 ? '+' : ''}${nodeDelta})` : ''}
                            </span>
                          </div>
                          <div className="aspect-[16/10] bg-[var(--bg-canvas)] flex items-center justify-center p-2">
                            {activeSnap.thumbnail ? (
                              <img src={activeSnap.thumbnail} alt="" className="max-w-full max-h-full object-contain rounded" />
                            ) : (
                              <History size={24} className="text-[var(--text-muted)]" />
                            )}
                          </div>
                          <div className="px-3 py-2 text-[0.8333rem] text-[var(--text-secondary)] border-t border-[var(--border-hairline)] flex items-center justify-between">
                            <span>{activeSnap.pageCount} pages · {formatRelativeDate(activeSnap.createdAt)}</span>
                            <span className="font-mono-num">
                              {activeSnap.width > 0
                                ? `${activeSnap.width}×${activeSnap.height}`
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
                        <span className="text-[0.8333rem] text-[var(--text-muted)]">
                          Restoring replaces the active canvas with this snapshot (auto-saves a backup first).
                        </span>
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<RotateCcw size={13} />}
                          onClick={() => {
                            createDocumentSnapshot(
                              store.state.doc,
                              `Before restoring "${activeSnap.name}"`,
                              activeLibraryDocId
                            );
                            store.loadProject(JSON.parse(JSON.stringify(activeSnap.doc)));
                            onAfterLoadDocument(true);
                            onClose();
                          }}
                        >
                          Restore Snapshot
                        </Button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        ) : (
          /* New Document View — Adobe-inspired, minimal & direct */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="px-4 py-2 border-b border-[var(--border-hairline)] shrink-0 overflow-x-auto">
              <DraggableTabs<PresetCategory>
                variant="chips"
                value={presetCategory}
                onChange={setPresetCategory}
                options={PRESET_CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
              />
            </div>

            <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
              {/* Presets Grid */}
              <div className="flex-1 min-h-0 overflow-y-auto panel-scroll p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 content-start">
                {filteredPresets.map((preset) => {
                  const isSelected =
                    selectedPresetName === preset.name &&
                    newWidth === preset.width &&
                    newHeight === preset.height;
                  const ratio = preset.width / Math.max(1, preset.height);
                  const boxW = ratio >= 1 ? 52 : Math.max(16, Math.round(52 * ratio));
                  const boxH = ratio >= 1 ? Math.max(16, Math.round(52 / ratio)) : 52;

                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setSelectedPresetName(preset.name);
                        setNewWidth(preset.width);
                        setNewHeight(preset.height);
                      }}
                      onDoubleClick={() => handleCreateDocument(preset.width, preset.height)}
                      className={`rounded-[0.75rem] border p-3 flex flex-col items-center text-center transition-colors ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)]/55 border-[var(--border-hairline)] hover:border-[var(--accent)]/60'
                      }`}
                    >
                      <div className="h-16 w-full flex items-center justify-center mb-2">
                        <div
                          style={{ width: boxW, height: boxH }}
                          className={`rounded-[0.2em] border ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                              : 'border-[var(--border-strong)] bg-[var(--bg-panel)]'
                          }`}
                        />
                      </div>
                      <span className="text-[0.9167rem] font-medium text-[var(--text-primary)] truncate w-full">
                        {preset.name}
                      </span>
                      <span className="text-[0.8333rem] font-mono-num text-[var(--text-muted)] mt-0.5">
                        {preset.width} × {preset.height}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Minimal Document Properties Column */}
              <div className="sm:w-64 shrink-0 border-t sm:border-t-0 sm:border-l border-[var(--border-hairline)] p-4 flex flex-col justify-between bg-[var(--bg-surface)]/35">
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="new-doc-name"
                      className="block text-[0.875rem] text-[var(--text-secondary)] mb-1.5"
                    >
                      Name
                    </label>
                    <input
                      id="new-doc-name"
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreateDocument();
                      }}
                      placeholder="Untitled Design"
                      className="w-full h-8 px-2.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9583rem]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[0.875rem] text-[var(--text-secondary)]">Size</span>
                      <SlidingSegmentedControl<'portrait' | 'landscape'>
                        size="sm"
                        variant="accent"
                        value={orientation}
                        onChange={setOrientation}
                        className="w-16"
                        options={[
                          {
                            value: 'portrait',
                            title: 'Portrait',
                            label: <IconPortrait />,
                          },
                          {
                            value: 'landscape',
                            title: 'Landscape',
                            label: <IconLandscape />,
                          },
                        ]}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center h-8 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
                        <span className="text-[0.8333rem] text-[var(--text-muted)] mr-1.5 select-none">W</span>
                        <input
                          type="number"
                          min={16}
                          max={16384}
                          aria-label="Width"
                          value={newWidth}
                          onChange={(e) => {
                            setSelectedPresetName('');
                            setNewWidth(Math.max(1, Number(e.target.value) || 0));
                          }}
                          className="w-full bg-transparent outline-none font-mono-num text-[0.9583rem]"
                        />
                      </div>
                      <div className="flex items-center h-8 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
                        <span className="text-[0.8333rem] text-[var(--text-muted)] mr-1.5 select-none">H</span>
                        <input
                          type="number"
                          min={16}
                          max={16384}
                          aria-label="Height"
                          value={newHeight}
                          onChange={(e) => {
                            setSelectedPresetName('');
                            setNewHeight(Math.max(1, Number(e.target.value) || 0));
                          }}
                          className="w-full bg-transparent outline-none font-mono-num text-[0.9583rem]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className="block text-[0.875rem] text-[var(--text-secondary)] mb-2">
                      Background
                    </span>
                    <div className="flex items-center gap-2">
                      {BG_SWATCHES.map((swatch) => {
                        const selected = newBg === swatch.value;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            title={swatch.label}
                            aria-label={swatch.label}
                            onClick={() => setNewBg(swatch.value)}
                            style={
                              swatch.value
                                ? { backgroundColor: swatch.value }
                                : {
                                    backgroundImage:
                                      'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                                    backgroundSize: '8px 8px',
                                    backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                                    backgroundColor: '#ffffff',
                                  }
                            }
                            className={`w-7 h-7 rounded-full border transition-all ${
                              selected
                                ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40'
                                : 'border-[var(--border-strong)] hover:scale-105'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-4">
                  <Button
                    size="md"
                    variant="secondary"
                    onClick={() => setMode('gallery')}
                  >
                    Back
                  </Button>
                  <Button
                    size="md"
                    variant="primary"
                    onClick={() => handleCreateDocument()}
                    className="flex-1"
                  >
                    Create
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Card Three-Dot Context Menu */}
      {cardMenu && (
        <div
          className="fixed inset-0 z-[60]"
          onPointerDown={(e) => {
            e.stopPropagation();
            setCardMenu(null);
          }}
        >
          <div
            ref={cardMenuRef}
            onPointerDown={(e) => e.stopPropagation()}
            style={{ left: cardMenuPos.left, top: cardMenuPos.top }}
            className="fixed w-48 bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-float)] rounded-[0.6667em] py-1 overflow-hidden menu-open"
          >
            {cardMenu.kind === 'document' ? (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenEntry(cardMenu.entry)}
                  className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <IconFolderOpen className="text-[var(--text-secondary)]" />
                  <span className="[text-box:trim-both_cap_alphabetic]">Open</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadDocumentAsJson(cardMenu.entry.doc);
                    setCardMenu(null);
                  }}
                  className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <IconSave className="text-[var(--text-secondary)]" />
                  <span className="[text-box:trim-both_cap_alphabetic]">Save as JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = saveTemplateToLibrary(cardMenu.entry.doc);
                    setTemplates(res.entries);
                    setStorageError(res.error);
                    setCardMenu(null);
                  }}
                  className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <LayoutTemplate size={15} className="text-[var(--text-secondary)] shrink-0" />
                  <span className="[text-box:trim-both_cap_alphabetic]">Save as Template</span>
                </button>
                <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => handleDeleteEntry(cardMenu.entry)}
                  className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-red-500 hover:bg-red-500/12"
                >
                  <IconTrash />
                  <span className="[text-box:trim-both_cap_alphabetic]">Delete</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleUseTemplate(cardMenu.entry)}
                  className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <IconFileNew className="text-[var(--text-secondary)]" />
                  <span className="[text-box:trim-both_cap_alphabetic]">Use Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadDocumentAsJson(cardMenu.entry.doc);
                    setCardMenu(null);
                  }}
                  className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <IconSave className="text-[var(--text-secondary)]" />
                  <span className="[text-box:trim-both_cap_alphabetic]">Save as JSON</span>
                </button>
                {!cardMenu.entry.builtin && (
                  <>
                    <hr className="my-1 border-0 border-t border-[var(--border-hairline)]" />
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(cardMenu.entry)}
                      className="w-full h-8 px-3 flex items-center gap-2 text-[0.9583rem] text-red-500 hover:bg-red-500/12"
                    >
                      <IconTrash />
                      <span className="[text-box:trim-both_cap_alphabetic]">Delete</span>
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
