import { ProjectDocument } from '../types';

const IDB_NAME = 'vecta_studio_db';
const IDB_STORE = 'projects';
const IDB_KEY = 'autosave_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToIDB(doc: ProjectDocument): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(doc, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful silent fallback if IDB blocked in restricted context
  }
}

export async function loadProjectFromIDB(): Promise<ProjectDocument | null> {
  try {
    const db = await openDB();
    const res = await new Promise<ProjectDocument | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as ProjectDocument) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res && Array.isArray(res.pages) && res.pages.length > 0) {
      return res;
    }
    return null;
  } catch {
    return null;
  }
}

