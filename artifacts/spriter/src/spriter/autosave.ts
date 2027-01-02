import { ProjectState } from "./types";
import { normalizeProject } from "./normalize";

const DB_NAME = "spriter-pro";
const STORE = "autosave";
const KEY = "latest";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

export async function saveAutosave(state: ProjectState): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({
      savedAt: Date.now(),
      project: { ...state, isPlaying: false, showExportModal: false },
    }, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Autosave failed"));
  });
  db.close();
}

export async function loadAutosave(): Promise<ProjectState | null> {
  const db = await openDb();
  const record = await new Promise<{ project?: ProjectState } | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(KEY);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Autosave read failed"));
  });
  db.close();
  if (!record?.project) return null;
  return normalizeProject(record.project);
}

export async function clearAutosave(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Autosave clear failed"));
  });
  db.close();
}
