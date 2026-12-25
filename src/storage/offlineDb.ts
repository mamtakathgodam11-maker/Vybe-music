import type { OfflineRecordMeta, Track } from '../types/music';

const DB_NAME = 'vybe_music_offline_v1';
const STORE_NAME = 'audio_blobs';
const DB_VERSION = 1;

interface StoredOfflineRecord extends OfflineRecordMeta {
  blob: Blob;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'trackId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open offline database.'));
  });
}

export async function saveOfflineTrack(track: Track, blob: Blob): Promise<OfflineRecordMeta> {
  const db = await openOfflineDb();
  const record: StoredOfflineRecord = {
    trackId: track.id,
    blob,
    sizeBytes: blob.size,
    downloadedAt: Date.now(),
    trackSnapshot: track,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store offline track.'));
  });

  db.close();
  return {
    trackId: record.trackId,
    sizeBytes: record.sizeBytes,
    downloadedAt: record.downloadedAt,
    trackSnapshot: record.trackSnapshot,
  };
}

export async function getOfflineTrackBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    const record = await new Promise<StoredOfflineRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(trackId);
      req.onsuccess = () => resolve(req.result as StoredOfflineRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteOfflineTrack(trackId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op when storage unavailable
  }
}

export async function clearAllOfflineTracks(): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op
  }
}

const OFFLINE_META_CACHE_KEY = 'vybe_music_offline_meta_v1';

export function loadCachedOfflineMeta(): Record<string, OfflineRecordMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(OFFLINE_META_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfflineRecordMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCachedOfflineMeta(records: Record<string, OfflineRecordMeta>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_META_CACHE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota issues
  }
}

export async function listOfflineTracks(): Promise<Record<string, OfflineRecordMeta>> {
  try {
    const db = await openOfflineDb();
    const items = await new Promise<StoredOfflineRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredOfflineRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    const map: Record<string, OfflineRecordMeta> = {};
    for (const item of items) {
      map[item.trackId] = {
        trackId: item.trackId,
        sizeBytes: item.sizeBytes,
        downloadedAt: item.downloadedAt,
        trackSnapshot: item.trackSnapshot,
      };
    }
    saveCachedOfflineMeta(map);
    return map;
  } catch {
    return {};
  }
}
