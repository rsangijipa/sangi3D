// Campaign persistence in IndexedDB, with a localStorage mirror as fallback
// (private windows, blocked storage) and one-time migration of old saves.

const DB_NAME = 'atelie-dos-aromas';
const STORE = 'saves';
const SLOT = 'slot-1';
const LEGACY_KEY = 'atelie-aromas-v1';
const SAVE_TIME = '_savedAt';

type Snapshot = Record<string, unknown> & { _savedAt?: number };

export function latestSave(fromDb: Snapshot | null, mirror: Snapshot | null): Snapshot | null {
  if (!fromDb || (Number(mirror?.[SAVE_TIME]) || 0) > (Number(fromDb[SAVE_TIME]) || 0)) return mirror;
  return fromDb;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('O banco de dados está bloqueado por outra janela.'));
  });
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const req = fn(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(req.result);
    transaction.onabort = () => reject(transaction.error ?? req.error);
  });
}

class SaveStore {
  private db: Promise<IDBDatabase | null> = openDb().catch(() => null);
  private pending: Snapshot | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastWrite = 0;

  /** Latest save: IndexedDB first, then the localStorage mirror / legacy save. */
  async read<T>(): Promise<T | null> {
    let mirror: Snapshot | null = null;
    try {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (raw) mirror = JSON.parse(raw) as Snapshot;
    } catch {
      /* storage blocked or invalid */
    }
    const db = await this.db;
    let fromDb: Snapshot | null = null;
    if (db) {
      try {
        fromDb = await tx<Snapshot | undefined>(db, 'readonly', (s) => s.get(SLOT)) ?? null;
      } catch {
        /* fall through to localStorage */
      }
    }
    const latest = latestSave(fromDb, mirror);
    this.lastWrite = Number(latest?.[SAVE_TIME]) || 0;
    return latest as T | null;
  }

  /** Debounced write; the localStorage mirror is written immediately so a crash loses nothing. */
  write(state: unknown): void {
    this.lastWrite = Math.max(this.lastWrite + 1, Date.now());
    const serialized = JSON.stringify({ ...(state as Snapshot), [SAVE_TIME]: this.lastWrite });
    try {
      localStorage.setItem(LEGACY_KEY, serialized);
    } catch {
      /* storage blocked */
    }
    this.pending = JSON.parse(serialized) as Snapshot;
    if (this.timer) return;
    this.timer = setTimeout(() => void this.flush(), 400);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const db = await this.db;
    if (!db || this.pending == null) return;
    const value = this.pending;
    this.pending = null;
    try {
      await tx(db, 'readwrite', (s) => s.put(value, SLOT));
    } catch (e) {
      console.warn('Falha ao salvar no IndexedDB', e);
    }
  }

  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending = null;
    try {
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* ignore */
    }
    const db = await this.db;
    if (db) await tx(db, 'readwrite', (s) => s.delete(SLOT));
  }
}

export const saveStore = new SaveStore();
