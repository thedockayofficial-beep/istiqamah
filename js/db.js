// Tiny IndexedDB layer. Everything is loaded into memory at start (the data is small),
// and every change is written straight through to IndexedDB on the phone.

const DB_NAME = 'istiqamah';
const DB_VERSION = 2;
export const STORES = ['settings', 'quran', 'tahajjud', 'books', 'reading', 'workouts', 'meds', 'doses', 'bp', 'excused', 'steps'];

let idb = null;
export const mem = {};
export let ver = 0; // bumps on every change, so derived values can be cached safely

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(store, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = idb.transaction(store, mode);
    const os = t.objectStore(store);
    const r = fn(os);
    t.oncomplete = () => resolve(r && r.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function init() {
  idb = await open();
  for (const s of STORES) {
    const rows = await tx(s, 'readonly', os => os.getAll());
    mem[s] = new Map((rows || []).map(r => [r.id, r]));
  }
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* optional */ }
}

export function all(store) { return [...mem[store].values()]; }
export function get(store, id) { return mem[store].get(id); }

export async function put(store, obj) {
  mem[store].set(obj.id, obj);
  ver++;
  await tx(store, 'readwrite', os => os.put(obj));
  return obj;
}

export async function del(store, id) {
  mem[store].delete(id);
  ver++;
  await tx(store, 'readwrite', os => os.delete(id));
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function exportAll() {
  const out = { app: 'istiqamah', exportedAt: new Date().toISOString(), version: DB_VERSION, data: {} };
  for (const s of STORES) out.data[s] = all(s);
  return out;
}

export async function importAll(json) {
  if (!json || json.app !== 'istiqamah' || !json.data) throw new Error('This is not an Istiqāmah backup file.');
  for (const s of STORES) {
    const rows = Array.isArray(json.data[s]) ? json.data[s] : [];
    await tx(s, 'readwrite', os => { os.clear(); rows.forEach(r => r && r.id != null && os.put(r)); });
    mem[s] = new Map(rows.filter(r => r && r.id != null).map(r => [r.id, r]));
  }
  ver++;
}

export async function wipe() {
  for (const s of STORES) {
    await tx(s, 'readwrite', os => os.clear());
    mem[s] = new Map();
  }
  ver++;
}
