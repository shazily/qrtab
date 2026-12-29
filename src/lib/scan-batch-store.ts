// Browser-only: keeps failed scan parts (with their page data) across a reload.
// IndexedDB, because page data is far larger than localStorage allows.
const DB = "tableqr-scan", STORE = "kv", KEY = "failed-parts";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => bad(req.error);
  });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    try {
      return await new Promise<T>((ok, bad) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => ok(req.result);
        tx.onerror = () => bad(tx.error); tx.onabort = () => bad(tx.error);
      });
    } finally { db.close(); }
  } catch { return null; } // private browsing or full storage: retry simply isn't kept
}

export const saveScanParts = (value: unknown) => run("readwrite", (s) => s.put(value, KEY));
export const loadScanParts = <T>() => run<T>("readonly", (s) => s.get(KEY) as IDBRequest<T>);
export const clearScanParts = () => run("readwrite", (s) => s.delete(KEY));
