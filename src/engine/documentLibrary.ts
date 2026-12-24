import { Page, ProjectDocument, SceneNode } from './types';
import { getExportBounds } from './exporter';
import { renderNodeTree, serializeRasterCanvas } from './renderer';
import {
  createDefaultColorStyles,
  createDefaultTextStyles,
  createUid,
} from './store/uidsAndStarter';
import { DEFAULT_AUTO_LAYOUT } from './types';

const DOCUMENTS_STORAGE_KEY = 'vectorflow_saved_documents_v1';
const DOCUMENTS_VIEW_KEY = 'vectorflow_documents_view_v1';
const SNAPSHOTS_STORAGE_KEY = 'vectorflow_doc_snapshots_v1';

export interface DocumentSnapshot {
  id: string;
  docKey: string;
  name: string;
  createdAt: number;
  pageCount: number;
  nodeCount: number;
  width: number;
  height: number;
  thumbnail: string | null;
  doc: ProjectDocument;
}

export type DocumentGalleryView = 'large' | 'list' | 'details';

export interface SavedDocumentEntry {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  pageCount: number;
  nodeCount: number;
  width: number;
  height: number;
  thumbnail: string | null;
  doc: ProjectDocument;
}

export function loadDocumentGalleryView(): DocumentGalleryView {
  try {
    const raw = localStorage.getItem(DOCUMENTS_VIEW_KEY);
    if (raw === 'large' || raw === 'list' || raw === 'details') return raw;
  } catch {
    // Ignore storage access failures
  }
  return 'large';
}

export function saveDocumentGalleryView(view: DocumentGalleryView): void {
  try {
    localStorage.setItem(DOCUMENTS_VIEW_KEY, view);
  } catch {
    // Ignore storage quota / access failures
  }
}

export function serializeDocForStorage(doc: ProjectDocument): ProjectDocument {
  const clone = JSON.parse(JSON.stringify(doc)) as ProjectDocument;
  for (const pg of clone.pages) {
    for (const node of Object.values(pg.nodes)) {
      if (node.type === 'raster') {
        const dataUrl = serializeRasterCanvas(node.id);
        if (dataUrl) node.imageSrc = dataUrl;
      }
    }
  }
  return clone;
}

export function getDocumentMetrics(doc: ProjectDocument): {
  pageCount: number;
  nodeCount: number;
  width: number;
  height: number;
} {
  const activePage =
    doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0];
  const nodeCount = doc.pages.reduce(
    (sum, pg) => sum + Object.keys(pg.nodes).length,
    0
  );

  let width = 0;
  let height = 0;
  if (activePage) {
    const primaryFrameId = activePage.rootIds.find((id) => {
      const n = activePage.nodes[id];
      return n && (n.type === 'frame' || n.type === 'component' || n.type === 'instance');
    });
    const primaryFrame = primaryFrameId ? activePage.nodes[primaryFrameId] : null;
    if (primaryFrame) {
      width = Math.round(primaryFrame.width);
      height = Math.round(primaryFrame.height);
    } else {
      const bounds = getExportBounds(activePage, [], 'page');
      if (bounds) {
        width = Math.round(bounds.bounds.width);
        height = Math.round(bounds.bounds.height);
      }
    }
  }

  return {
    pageCount: doc.pages.length,
    nodeCount,
    width,
    height,
  };
}

export function renderDocumentThumbnail(doc: ProjectDocument): string | null {
  if (typeof document === 'undefined') return null;
  const page = doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0];
  if (!page) return null;

  const target = getExportBounds(page, [], 'page');
  const cssW = 320;
  const cssH = 220;

  const off = document.createElement('canvas');
  off.width = cssW;
  off.height = cssH;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = page.background || '#E8E9EC';
  ctx.fillRect(0, 0, cssW, cssH);

  if (target) {
    const pad = 16;
    const availW = cssW - pad * 2;
    const availH = cssH - pad * 2;
    const fitScale = Math.min(
      availW / Math.max(1, target.bounds.width),
      availH / Math.max(1, target.bounds.height)
    );
    const ox = (cssW - target.bounds.width * fitScale) / 2;
    const oy = (cssH - target.bounds.height * fitScale) / 2;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(fitScale, fitScale);
    ctx.translate(-target.bounds.x, -target.bounds.y);
    for (const id of target.ids) {
      renderNodeTree(ctx, page, id, null, { forExport: true });
    }
    ctx.restore();
  }

  try {
    const webp = off.toDataURL('image/webp', 0.8);
    if (webp.startsWith('data:image/webp')) return webp;
    return off.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function loadSavedDocuments(): SavedDocumentEntry[] {
  try {
    const raw = localStorage.getItem(DOCUMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedDocumentEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          item.doc &&
          Array.isArray(item.doc.pages) &&
          item.doc.pages.length > 0
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

function writeSavedDocuments(entries: SavedDocumentEntry[]): string | null {
  try {
    localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(entries));
    return null;
  } catch {
    return 'Browser local storage is full. Delete older documents or export as JSON.';
  }
}

export function saveDocumentToLibrary(
  doc: ProjectDocument,
  existingId?: string | null
): { entries: SavedDocumentEntry[]; savedId: string; error: string | null } {
  const existing = loadSavedDocuments();
  const now = Date.now();
  const serialized = serializeDocForStorage(doc);
  serialized.updatedAt = now;
  const metrics = getDocumentMetrics(serialized);
  const thumbnail = renderDocumentThumbnail(serialized);
  const docName = serialized.name?.trim() || 'Untitled Design';
  serialized.name = docName;

  const matchIdx = existingId ? existing.findIndex((e) => e.id === existingId) : -1;
  const savedId = matchIdx >= 0 ? existing[matchIdx].id : createUid('doc');
  const nextEntry: SavedDocumentEntry = {
    id: savedId,
    name: docName,
    createdAt: matchIdx >= 0 ? existing[matchIdx].createdAt : now,
    updatedAt: now,
    pageCount: metrics.pageCount,
    nodeCount: metrics.nodeCount,
    width: metrics.width,
    height: metrics.height,
    thumbnail,
    doc: serialized,
  };

  const nextList =
    matchIdx >= 0
      ? [nextEntry, ...existing.filter((e) => e.id !== savedId)]
      : [nextEntry, ...existing];

  const error = writeSavedDocuments(nextList);
  return {
    entries: error ? existing : nextList,
    savedId: error ? existingId || savedId : savedId,
    error,
  };
}

export function deleteSavedDocument(id: string): SavedDocumentEntry[] {
  const next = loadSavedDocuments().filter((e) => e.id !== id);
  writeSavedDocuments(next);
  return next;
}

export function getDocumentSnapshotKey(
  doc: ProjectDocument,
  libraryDocId?: string | null
): string {
  if (libraryDocId) return libraryDocId;
  return `doc:${(doc.name || 'untitled').trim().toLowerCase()}`;
}

function loadAllSnapshotsRaw(): DocumentSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is DocumentSnapshot =>
        Boolean(s) && typeof s.id === 'string' && typeof s.docKey === 'string' && Boolean(s.doc)
    );
  } catch {
    return [];
  }
}

export function loadSnapshotsForDoc(docKey: string): DocumentSnapshot[] {
  return loadAllSnapshotsRaw()
    .filter((s) => s.docKey === docKey)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function createDocumentSnapshot(
  doc: ProjectDocument,
  name: string,
  libraryDocId?: string | null
): { snapshots: DocumentSnapshot[]; created: DocumentSnapshot; error: string | null } {
  const docKey = getDocumentSnapshotKey(doc, libraryDocId);
  const serialized = serializeDocForStorage(doc);
  const metrics = getDocumentMetrics(serialized);
  const thumbnail = renderDocumentThumbnail(serialized);
  const now = Date.now();
  const existingAll = loadAllSnapshotsRaw();
  const docSnaps = existingAll.filter((s) => s.docKey === docKey);

  const created: DocumentSnapshot = {
    id: createUid('snap'),
    docKey,
    name: name.trim() || `Snapshot ${docSnaps.length + 1}`,
    createdAt: now,
    pageCount: metrics.pageCount,
    nodeCount: metrics.nodeCount,
    width: metrics.width,
    height: metrics.height,
    thumbnail,
    doc: serialized,
  };

  const trimmedForDoc = [created, ...docSnaps].slice(0, 25);
  const nextAll = [...trimmedForDoc, ...existingAll.filter((s) => s.docKey !== docKey)];

  try {
    localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(nextAll));
    return { snapshots: trimmedForDoc, created, error: null };
  } catch {
    return {
      snapshots: docSnaps,
      created,
      error: 'Local storage is full. Delete older snapshots before creating more.',
    };
  }
}

export function deleteDocumentSnapshot(docKey: string, snapshotId: string): DocumentSnapshot[] {
  const nextAll = loadAllSnapshotsRaw().filter(
    (s) => !(s.docKey === docKey && s.id === snapshotId)
  );
  try {
    localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(nextAll));
  } catch {
    // ignore storage failures
  }
  return nextAll
    .filter((s) => s.docKey === docKey)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function downloadDocumentAsJson(doc: ProjectDocument): void {
  const safeName = (doc.name || 'vectorflow-design')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .toLowerCase();
  const blob = new Blob([JSON.stringify(doc, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.vectorflow.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createBlankProjectDocument(opts: {
  name: string;
  width: number;
  height: number;
  frameFill: string | null;
  pageBackground: string;
}): ProjectDocument {
  const pageId = createUid('page');
  const frameId = createUid('frame');
  const width = Math.max(16, Math.min(16384, Math.round(opts.width) || 1440));
  const height = Math.max(16, Math.min(16384, Math.round(opts.height) || 900));

  const nodes: Record<string, SceneNode> = {
    [frameId]: {
      id: frameId,
      type: 'frame',
      name: 'Artboard 1',
      parentId: null,
      children: [],
      x: 120,
      y: 80,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills: opts.frameFill
        ? [{ type: 'solid', color: opts.frameFill, opacity: 1, visible: true }]
        : [],
      strokes: opts.frameFill
        ? []
        : [
            {
              color: '#9CA3AF',
              width: 1,
              opacity: 0.45,
              visible: true,
              align: 'inside',
              dash: [4, 4],
              cap: 'round',
              join: 'round',
            },
          ],
      cornerRadius: 0,
      clipContent: true,
      themeMode: 'auto',
      autoLayout: { ...DEFAULT_AUTO_LAYOUT },
    },
  };

  const page: Page = {
    id: pageId,
    name: 'Page 1',
    background: opts.pageBackground,
    rootIds: [frameId],
    nodes,
    camera: { x: 80, y: 60, zoom: 1 },
    prototypeStartFrameId: frameId,
  };

  return {
    version: 1,
    name: opts.name.trim() || 'Untitled Design',
    activePageId: pageId,
    pages: [page],
    colorStyles: createDefaultColorStyles(),
    textStyles: createDefaultTextStyles(),
    updatedAt: Date.now(),
  };
}
