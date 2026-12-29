import { findLab } from './registry';
import { validate } from './state';
import type { Item } from './types';
export interface Saved extends Item {
  group: string;
  uid: string;
}
const limit = 8 * 1024 * 1024;
export function encode(items: Saved[]) {
  return JSON.stringify({ format: 'atlas-experiments', version: 1, items });
}
export function decode(raw: string): Saved[] {
  if (new Blob([raw]).size > limit) throw Error('Maximum file size is 8 MB.');
  const file = JSON.parse(raw);
  if (
    file?.format !== 'atlas-experiments' ||
    file.version !== 1 ||
    !Array.isArray(file.items) ||
    !file.items.length ||
    file.items.length > 200
  )
    throw Error('Expected a version 1 Atlas collection with 1–200 experiments.');
  function label(str: string) {
    if (typeof str !== 'string' || !str.trim() || str.length > 80) throw Error('Invalid name.');
    return str.trim();
  }
  return file.items.map((item: Saved) => {
    const l = findLab(item.lab);
    if (!l) throw Error('Unknown experiment.');
    return {
      name: label(item.name),
      group: label(item.group),
      lab: item.lab,
      state: validate(l, item.state),
      uid: crypto.randomUUID(),
    };
  });
}
let db: IDBDatabase | undefined;
let items: Saved[] = [];
export function list() {
  return items.slice();
}
async function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('atlas-experiments', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('copies', { keyPath: 'uid' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject();
  });
}
async function init() {
  try {
    db = await open();
    const old = await new Promise<Saved[]>((resolve, reject) => {
      const req = db!.transaction('copies').objectStore('copies').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    for (const x of old) {
      try {
        const l = findLab(x.lab);
        if (l) items.push({ ...x, state: validate(l, x.state) });
      } catch {
        /* Ignore this record only. */
      }
    }
  } catch {
    db = undefined;
  }
}
let ready: Promise<void> | undefined;
export async function start() {
  await (ready ??= init());
  return !!db;
}
export async function store(itemsToAdd: Saved[], remove?: string) {
  await start();
  items = items.filter((x) => x.uid !== remove).concat(itemsToAdd);
  if (!db) return false;
  try {
    const tx = db.transaction('copies', 'readwrite'),
      table = tx.objectStore('copies');
    if (remove) table.delete(remove);
    itemsToAdd.forEach((item) => table.put(item));
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    db = undefined;
    return false;
  }
}
export function readFile(f: File) {
  if (f.size > limit) throw Error('Maximum file size is 8 MB.');
  return f.text().then(decode);
}
