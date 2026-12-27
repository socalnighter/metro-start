'use strict';
/* The music library, kept in this browser (IndexedDB): the folder you chose, every song's details, and small cover pictures.
   Shared by the Start page and the player that keeps the music going (offscreen.html). */
const MusicDB = (() => {
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open('metro-music', 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('tracks')) d.createObjectStore('tracks', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('art')) d.createObjectStore('art');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function run(store, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(store, mode);
      fn(tx.objectStore(store));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  const req = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  return {
    get: async (store, key) => { const d = await db(); return req(d.transaction(store).objectStore(store).get(key)); },
    all: async store => { const d = await db(); return req(d.transaction(store).objectStore(store).getAll()); },
    keys: async store => { const d = await db(); return req(d.transaction(store).objectStore(store).getAllKeys()); },
    put: (store, value, key) => run(store, 'readwrite', s => (key === undefined ? s.put(value) : s.put(value, key))),
    putMany: (store, values) => run(store, 'readwrite', s => { for (const v of values) s.put(v); }),
    del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
    delMany: (store, keys) => run(store, 'readwrite', s => { for (const k of keys) s.delete(k); }),
    clear: store => run(store, 'readwrite', s => s.clear()),
    // the song's file, by its path inside the chosen folder; null when Chrome needs the person's OK again
    async file(path) {
      const root = await this.get('kv', 'root');
      if (!root) throw new Error('no-folder');
      if (root.queryPermission && (await root.queryPermission({ mode: 'read' })) !== 'granted') return null;
      let dir = root;
      const parts = String(path).split('/');
      for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
      return (await dir.getFileHandle(parts[parts.length - 1])).getFile();
    },
  };
})();
