// A tiny key-value wrapper over IndexedDB.
const DB = "salondesk";
const STORE = "kv";

// One connection for the life of the page: writes then finish in the order they were made.
let connection: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => {
      // The browser may close it (storage cleared, app suspended); open a new one next time.
      r.result.onclose = () => (connection = undefined);
      resolve(r.result);
    };
    r.onerror = () => {
      connection = undefined;
      reject(r.error);
    };
  }));
}

async function tx<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    // "strict": complete means on disk, so a power cut cannot take back a saved bill.
    const t = db.transaction(STORE, mode, { durability: "strict" });
    const req = work(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

export const idbGet = <T>(key: string) => tx<T | undefined>("readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
export const idbSet = (key: string, value: unknown) => tx("readwrite", (s) => s.put(value, key));
export const idbClear = () => tx("readwrite", (s) => s.clear());
