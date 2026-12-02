/**
 * Lokaler Speicher im Browser (IndexedDB). Kein Server, kein Login.
 * Export/Import als JSON-Datei sichert den Fortschritt.
 */
import { openDB, type IDBPDatabase } from 'idb';

// Eigener Name: Die Spanisch-App läuft auf derselben Domain und darf nicht dieselbe Datenbank öffnen.
const DB_NAME = 'sprachpfad-englisch';
const DB_VERSION = 1;
export const STORES = ['kv', 'cards', 'errors', 'custom', 'reports'] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        for (const s of ['cards', 'errors', 'custom', 'reports']) {
          if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* nicht unterstützt */ }
  return false;
}

export async function getKV<T>(key: string): Promise<T | undefined> {
  return (await db()).get('kv', key) as Promise<T | undefined>;
}
export async function setKV(key: string, value: unknown): Promise<void> {
  await (await db()).put('kv', value, key);
}
export async function getAll<T>(store: Exclude<StoreName, 'kv'>): Promise<T[]> {
  return (await db()).getAll(store) as Promise<T[]>;
}
export async function put(store: Exclude<StoreName, 'kv'>, value: { id: string }): Promise<void> {
  await (await db()).put(store, value);
}
export async function putMany(store: Exclude<StoreName, 'kv'>, values: { id: string }[]): Promise<void> {
  const tx = (await db()).transaction(store, 'readwrite');
  await Promise.all([...values.map((v) => tx.store.put(v)), tx.done]);
}
export async function remove(store: Exclude<StoreName, 'kv'>, id: string): Promise<void> {
  await (await db()).delete(store, id);
}

export interface BackupFile {
  app: 'sprachpfad';
  version: 1;
  exportedAt: string;
  kv: Record<string, unknown>;
  cards: unknown[];
  errors: unknown[];
  custom: unknown[];
  reports: unknown[];
}

export async function exportAll(): Promise<BackupFile> {
  const d = await db();
  const keys = (await d.getAllKeys('kv')) as string[];
  const kv: Record<string, unknown> = {};
  for (const k of keys) kv[k] = await d.get('kv', k);
  return {
    app: 'sprachpfad', version: 1, exportedAt: new Date().toISOString(), kv,
    cards: await d.getAll('cards'), errors: await d.getAll('errors'),
    custom: await d.getAll('custom'), reports: await d.getAll('reports'),
  };
}

export function validateBackup(data: unknown): data is BackupFile {
  const b = data as BackupFile;
  return !!b && b.app === 'sprachpfad' && b.version === 1 && Array.isArray(b.cards) && typeof b.kv === 'object';
}

/** Ersetzt alle Daten durch die Sicherung. */
export async function importAll(b: BackupFile): Promise<void> {
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) await tx.objectStore(s).clear();
  for (const [k, v] of Object.entries(b.kv)) await tx.objectStore('kv').put(v, k);
  for (const s of ['cards', 'errors', 'custom', 'reports'] as const) {
    for (const item of (b[s] as { id: string }[]) ?? []) await tx.objectStore(s).put(item);
  }
  await tx.done;
}

export async function resetAll(): Promise<void> {
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) await tx.objectStore(s).clear();
  await tx.done;
}
