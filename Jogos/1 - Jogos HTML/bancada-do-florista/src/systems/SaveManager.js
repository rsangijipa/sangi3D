// Sistema de persistência com IndexedDB para múltiplos projetos, versões,
// miniaturas e migração automática da chave legada `amb3d_bancada-do-florista_v1`.

export const LEGACY_KEY = 'amb3d_bancada-do-florista_v1';

export function validateProjectData(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const stems = Array.isArray(raw.stems) ? raw.stems.slice(0, 64).filter((s) => s && typeof s.id === 'string') : [];
  return {
    version: 3,
    id: typeof raw.id === 'string' ? raw.id : 'proj_principal',
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : 'Arranjo Principal',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    stems,
    paper: typeof raw.paper === 'string' ? raw.paper : null,
    ribbon: typeof raw.ribbon === 'string' ? raw.ribbon : null,
    container: typeof raw.container === 'string' ? raw.container : 'suporte_bancada',
    containerColor: typeof raw.containerColor === 'string' ? raw.containerColor : null,
    containerScale: Number.isFinite(raw.containerScale) ? Math.max(0.7, Math.min(1.4, raw.containerScale)) : 1.0,
    compositionMode: typeof raw.compositionMode === 'string' ? raw.compositionMode : 'espiral',
    card: typeof raw.card === 'string' ? raw.card.slice(0, 220) : '',
    trim: Boolean(raw.trim),
    turn: Number.isFinite(raw.turn) ? raw.turn : 0,
    thumbnail: typeof raw.thumbnail === 'string' ? raw.thumbnail : '',
  };
}

export class SaveManager {
  constructor() {
    this.dbName = 'florista_projects_v3';
    this.storeName = 'projects';
    this._dbPromise = this._openDB();
  }

  _openDB() {
    if (!window.indexedDB) return Promise.resolve(null);
    return new Promise((resolve) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }

  loadLegacySettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  saveLegacySnapshot(state, meta = {}) {
    try {
      const payload = {
        state: {
          stems: (state.stems || []).map((s) => ({ id: s.id, seed: s.seed, color: s.color, stage: s.stage, stemLength: s.stemLength, position: s.position, rotation: s.rotation, cut: s.cut })),
          paper: state.paper,
          ribbon: state.ribbon,
          container: state.container,
          compositionMode: state.compositionMode,
          card: state.card,
          trim: state.trim,
          turn: state.turn,
        },
        preset: meta.preset || 'ipe',
        quality: meta.quality || 'auto',
        light: meta.light || 'morning',
        commerce: meta.commerce || null,
      };
      localStorage.setItem(LEGACY_KEY, JSON.stringify(payload));
    } catch {}
  }

  async saveProject(projectData) {
    const clean = validateProjectData(projectData);
    if (!clean) return null;
    clean.updatedAt = new Date().toISOString();

    const db = await this._dbPromise;
    if (db) {
      await new Promise((resolve) => {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).put(clean);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    }
    return clean;
  }

  async listProjects() {
    const db = await this._dbPromise;
    if (!db) return [];
    return new Promise((resolve) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const req = tx.objectStore(this.storeName).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      req.onerror = () => resolve([]);
    });
  }

  async getProject(id) {
    const db = await this._dbPromise;
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const req = tx.objectStore(this.storeName).get(id);
      req.onsuccess = () => resolve(validateProjectData(req.result));
      req.onerror = () => resolve(null);
    });
  }

  async deleteProject(id) {
    const db = await this._dbPromise;
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  }
}
