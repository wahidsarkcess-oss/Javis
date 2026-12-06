// Tiny IndexedDB wrapper. Everything stays on this phone.
const DB_NAME = "jarvis";
const DB_VER = 2;
const STORES = ["chats", "docs", "memories", "notes", "kv", "cards"];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((r) => (out = r));
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export const db = {
  all: (store) => tx(store, "readonly", (s) => wrap(s.getAll())),
  get: (store, id) => tx(store, "readonly", (s) => wrap(s.get(id))),
  put: (store, val) => tx(store, "readwrite", (s) => wrap(s.put(val))),
  del: (store, id) => tx(store, "readwrite", (s) => wrap(s.delete(id))),
  clear: (store) => tx(store, "readwrite", (s) => wrap(s.clear())),
  async getKV(key, fallback) { try { const r = await this.get("kv", key); return r ? r.value : fallback; } catch { return fallback; } },
  setKV(key, value) { return this.put("kv", { id: key, value }).catch(() => {}); },
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
