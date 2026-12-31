/** Keeps the last scanned picture as a file in IndexedDB. Local storage is small, and it is where the games live. */
const DB = 'checkmate', STORE = 'pictures', KEY = 'last';

function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE); };
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const db = open.result, t = db.transaction(STORE, mode), r = work(t.objectStore(STORE));
      t.oncomplete = () => { db.close(); ok(r.result); };
      t.onerror = t.onabort = () => { db.close(); no(t.error); };
    };
  });
}
export interface Stored { blob: Blob; w: number; h: number }
/** A browser without this storage still shows the picture until the page closes. */
export const keepPicture = (p: Stored) => run('readwrite', (s) => s.put(p, KEY)).then(() => true, () => false);
export const lastPicture = () => run<Stored | undefined>('readonly', (s) => s.get(KEY)).catch(() => undefined);
export const dropPicture = () => run('readwrite', (s) => s.delete(KEY)).then(() => true, () => false);
