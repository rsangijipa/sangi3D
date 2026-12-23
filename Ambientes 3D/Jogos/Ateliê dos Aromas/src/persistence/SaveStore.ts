// Campaign persistence in IndexedDB, with a localStorage mirror as fallback
// (private windows, blocked storage) and one-time migration of old saves.
import { validateSave } from './SaveSchema';
import { activeProfile, storageKeys, type StorageKeys } from '../core/profile';

const DB_NAME = 'atelie-dos-aromas';
const STORE = 'saves';
const SAVE_TIME = '_savedAt';

type Snapshot = Record<string, unknown> & { _savedAt?: number };

export function latestSave(fromDb: Snapshot | null, mirror: Snapshot | null): Snapshot | null {
  if (!fromDb || (Number(mirror?.[SAVE_TIME]) || 0) > (Number(fromDb[SAVE_TIME]) || 0)) return mirror;
  return fromDb;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    const timeout = setTimeout(() => reject(new Error('Tempo esgotado ao abrir o armazenamento.')), 3000);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { clearTimeout(timeout); resolve(req.result); };
    req.onerror = () => { clearTimeout(timeout); reject(req.error); };
    req.onblocked = () => { clearTimeout(timeout); reject(new Error('O banco de dados está bloqueado por outra janela.')); };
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

export class SaveStore {
  private databaseAvailable: boolean | null = null;
  private db: Promise<IDBDatabase | null> = openDb().then(db => { this.databaseAvailable = true; return db; }).catch(() => { this.databaseAvailable = false; return null; });
  private pending: Snapshot | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastWrite = 0;
  recovery: { source: string; raw: unknown; issues: string[] }[] = [];
  recoveryArchived = false;
  private recoveryAccepted = false;
  private mirrorSaved = false;
  storageWarning = '';

  constructor(private readonly keys: StorageKeys = storageKeys('classico')) {}

  /** Latest save: IndexedDB first, then the localStorage mirror / legacy save. */
  async read<T>(): Promise<T | null> {
    this.recovery = [];
    let mirror: unknown = null;
    let mirrorRaw: string | null = null;
    let mirrorPresent = false;
    let mirrorReadable = true;
    try {
      const raw = localStorage.getItem(this.keys.mirror);
      if (raw !== null) {
        mirrorRaw = raw;
        try { mirror = JSON.parse(raw); mirrorPresent = true; }
        catch { this.recovery.push({ source: 'localStorage', raw, issues: ['JSON inválido.'] }); }
      }
    } catch {
      mirrorReadable = false;
    }
    const db = await this.db;
    let fromDb: Snapshot | null = null;
    let dbPresent = false;
    let databaseReadable = false;
    if (db) {
      try {
        const stored = await tx<Snapshot | undefined>(db, 'readonly', (s) => s.get(this.keys.slot));
        dbPresent = stored !== undefined;
        databaseReadable = true;
        fromDb = stored ?? null;
      } catch {
        /* fall through to localStorage */
      }
    }
    const candidates = [fromDb, mirror].map((raw, index) => {
      if (!(index === 0 ? dbPresent : mirrorPresent)) return null;
      const result = validateSave(raw);
      if (!result.state) this.recovery.push({ source: index === 0 ? 'IndexedDB' : 'localStorage', raw: index === 0 ? raw : mirrorRaw, issues: result.issues });
      return result.state as Snapshot | null;
    });
    if (this.recovery.length) {
      const backup = { at: Date.now(), candidates: this.recovery };
      try {
        const previous = JSON.parse(localStorage.getItem(this.keys.recovery) || 'null');
        const history = Array.isArray(previous?.entries) ? previous.entries : previous ? [previous] : [];
        localStorage.setItem(this.keys.recovery, JSON.stringify({ entries: [...history, backup] })); this.recoveryArchived = true;
      }
      catch {
        try { if (db) { await tx(db, 'readwrite', s => s.put(backup, this.keys.dbRecovery)); this.recoveryArchived = true; } }
        catch { /* Keep originals untouched until export or durable quarantine. */ }
      }
    }
    const latest = latestSave(candidates[0], candidates[1]);
    this.lastWrite = Number(latest?.[SAVE_TIME]) || 0;
    const sourceUnavailable = !mirrorReadable || !databaseReadable;
    this.recoveryAccepted = Boolean(latest) || this.recovery.length === 0 && !sourceUnavailable;
    if (!latest && sourceUnavailable && this.recovery.length === 0) {
      this.storageWarning = 'Não foi possível consultar o progresso guardado. Esta sessão fica apenas nesta aba, sem substituir registros existentes.';
    }
    return latest as T | null;
  }

  recoveryJson(): string {
    let archive = null;
    try { archive = JSON.parse(localStorage.getItem(this.keys.recovery) || 'null'); } catch { /* current candidates remain exportable */ }
    return JSON.stringify({ format: 'atelie-recovery-1', candidates: this.recovery, archive }, null, 2);
  }
  acceptRecovery(exported = false): boolean {
    if (this.recovery.length && !this.recoveryArchived && !exported) return false;
    this.recoveryAccepted = true;
    return true;
  }

  /** Debounced write; the localStorage mirror is written immediately so a crash loses nothing. */
  write(state: unknown): void {
    if (!this.recoveryAccepted) return;
    this.lastWrite = Math.max(this.lastWrite + 1, Date.now());
    const serialized = JSON.stringify({ ...(state as Snapshot), [SAVE_TIME]: this.lastWrite });
    try {
      localStorage.setItem(this.keys.mirror, serialized);
      this.mirrorSaved = true;
      this.storageWarning = '';
    } catch {
      this.mirrorSaved = false;
      if (this.databaseAvailable === false) this.storageWarning = 'Não foi possível gravar neste navegador. Seu progresso está apenas nesta aba.';
    }
    this.pending = JSON.parse(serialized) as Snapshot;
    if (this.timer) return;
    this.timer = setTimeout(() => void this.flush(), 400);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const db = await this.db;
    if (this.pending == null) return;
    if (!db) { this.storageWarning = this.mirrorSaved ? '' : 'Não foi possível gravar neste navegador. Seu progresso está apenas nesta aba.'; return; }
    const value = this.pending;
    this.pending = null;
    try {
      await tx(db, 'readwrite', (s) => s.put(value, this.keys.slot));
      this.storageWarning = '';
    } catch (e) {
      this.storageWarning = this.mirrorSaved ? 'O banco local está indisponível; progresso guardado no espelho deste navegador.' : 'Não foi possível gravar. Seu progresso está apenas nesta aba.';
      if (!this.mirrorSaved && this.pending === null) this.pending = value;
      console.warn('Falha ao salvar no IndexedDB', e);
    }
  }

  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending = null;
    try {
      localStorage.removeItem(this.keys.mirror);
    } catch {
      /* ignore */
    }
    const db = await this.db;
    if (db) await tx(db, 'readwrite', (s) => s.delete(this.keys.slot));
  }
}

export const saveStore = new SaveStore(storageKeys(activeProfile()));
