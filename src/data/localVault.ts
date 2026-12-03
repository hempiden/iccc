/**
 * Local-only storage for uploaded survey data.
 *
 * Everything here lives in this browser's IndexedDB on this computer.
 * Nothing in this file talks to the network: no Firebase, no webhooks,
 * no analytics. IndexedDB is used instead of localStorage because it
 * holds far more than localStorage's ~5 MB, so large uploads are never
 * silently dropped by a "quota exceeded" error.
 *
 * Each write is a single IndexedDB transaction, so a "replace" either
 * fully succeeds or leaves the previous data untouched.
 */

const DB_NAME = 'iccc_local_vault';
const DB_VERSION = 1;
const STORE = 'buckets';

let dbPromise: Promise<IDBDatabase> | null = null;

function openVault(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser does not support local storage (IndexedDB).'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => {
      void requestPersistentStorage();
      resolve(req.result);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Could not open local storage.'));
    };
  });
  return dbPromise;
}

export async function vaultGet<T>(key: string): Promise<T | undefined> {
  const db = await openVault();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

/** Writes one value in one transaction; resolves only once it is committed to disk. */
export async function vaultSet<T>(key: string, value: T): Promise<void> {
  const db = await openVault();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Local save was cancelled (storage may be full).'));
  });
}

export async function vaultDelete(key: string): Promise<void> {
  const db = await openVault();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Asks the browser not to evict this site's data when the disk runs low (best effort). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}
