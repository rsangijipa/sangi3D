// Campaign persistence in IndexedDB, with a localStorage mirror as fallback
// (private windows, blocked storage) and one-time migration of old saves.
import { validateSave } from './SaveSchema';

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
  private db: Promise<IDBDatabase | null> = openDb().catch(() => null);
  private pending: Snapshot | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastWrite = 0;
  recovery: { source: string; raw: unknown; issues: string[] }[] = [];
  recoveryArchived = false;
  private recoveryAccepted = false;
  private mirrorSaved = false;
  storageWarning = '';

  /** Latest save: IndexedDB first, then the localStorage mirror / legacy save. */
  async read<T>(): Promise<T | null> {
    this.recovery = [];
    let mirror: unknown = null;
    try {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (raw) {
        try { mirror = JSON.parse(raw); }
        catch { this.recovery.push({ source: 'localStorage', raw, issues: ['JSON inválido.'] }); }
      }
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
    const candidates = [fromDb, mirror].map((raw, index) => {
      if (raw == null) return null;
      const result = validateSave(raw);
      if (!result.state) this.recovery.push({ source: index === 0 ? 'IndexedDB' : 'localStorage', raw, issues: result.issues });
      return result.state as Snapshot | null;
    });
    if (this.recovery.length) {
      const backup = { at: Date.now(), candidates: this.recovery };
      try { localStorage.setItem('atelie-aromas-recovery-v1', JSON.stringify(backup)); this.recoveryArchived = true; }
      catch {
        try { if (db) { await tx(db, 'readwrite', s => s.put(backup, 'recovery-v1')); this.recoveryArchived = true; } }
        catch { /* Keep originals untouched until export or durable quarantine. */ }
      }
    }
    const latest = latestSave(candidates[0], candidates[1]);
    this.lastWrite = Number(latest?.[SAVE_TIME]) || 0;
    this.recoveryAccepted = Boolean(latest) || this.recovery.length === 0;
    return latest as T | null;
  }

  recoveryJson(): string { return JSON.stringify({ format: 'atelie-recovery-1', candidates: this.recovery }, null, 2); }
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
      localStorage.setItem(LEGACY_KEY, serialized);
      this.mirrorSaved = true;
    } catch {
      this.mirrorSaved = false;
      this.storageWarning = 'O espelho local está indisponível. Mantenha esta aba aberta até confirmar a gravação.';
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
    if (!db) { this.storageWarning = this.storageWarning ? 'Não foi possível gravar neste navegador. Seu progresso está apenas nesta aba.' : ''; return; }
    const value = this.pending;
    this.pending = null;
    try {
      await tx(db, 'readwrite', (s) => s.put(value, SLOT));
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
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* ignore */
    }
    const db = await this.db;
    if (db) await tx(db, 'readwrite', (s) => s.delete(SLOT));
  }
}

export const saveStore = new SaveStore();
