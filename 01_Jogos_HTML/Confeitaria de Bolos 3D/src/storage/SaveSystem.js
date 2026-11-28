import { CONFIG, MASSES, FILLINGS, FROSTINGS, FINISHES, CAKE_SHAPES } from '../core/Config.js';
import { emptyCake } from '../game/RecipeSystem.js';

export function validateCake(raw) {
  if (
    !raw ||
    (raw.schemaVersion !== 1 && raw.schemaVersion !== 2) ||
    !Array.isArray(raw.layers) ||
    raw.layers.length > CONFIG.maxLayers ||
    !Array.isArray(raw.decor) ||
    raw.decor.length > CONFIG.maxDecor
  ) {
    throw new Error('Arquivo de composição inválido.');
  }

  if (raw.coat !== null && !Object.hasOwn(FROSTINGS, raw.coat)) {
    throw new Error('Cobertura inválida.');
  }
  if (!FINISHES.includes(raw.finish) || (!raw.layers.length && (raw.decor.length || raw.coat))) {
    throw new Error('Acabamento ou composição inválidos.');
  }

  const result = emptyCake();
  result.name = (typeof raw.name === 'string' ? raw.name.trim().slice(0, 70) : '') || 'Meu bolo';
  result.shape = CAKE_SHAPES.includes(raw.shape) ? raw.shape : 'Redondo';
  result.coat = raw.coat;
  result.finish = raw.finish;
  result.cutAngle = Number.isFinite(raw.cutAngle) ? raw.cutAngle : 0;
  result.seed = Number.isSafeInteger(raw.seed) ? raw.seed >>> 0 : 5621;

  const ids = new Set();
  const reserveID = (id) => {
    if (!Number.isSafeInteger(id) || id < 1 || id > 1000000 || ids.has(id)) {
      while (ids.has(result.nextID)) result.nextID++;
      id = result.nextID;
    }
    ids.add(id);
    result.nextID = Math.max(result.nextID, id + 1);
    return id;
  };

  result.layers = raw.layers.map((layer) => {
    const mass = layer?.m === 'Redvelvet' ? 'Red velvet' : layer?.m;
    if (
      !layer ||
      !Object.hasOwn(MASSES, mass) ||
      !Number.isFinite(layer.h) ||
      layer.h < 0.15 ||
      layer.h > 0.55 ||
      (layer.f !== null && !Object.hasOwn(FILLINGS, layer.f))
    ) {
      throw new Error('Camada inválida.');
    }
    return {
      id: reserveID(layer.id),
      m: mass,
      h: layer.h,
      f: layer.f,
      scale: Number.isFinite(layer.scale) ? layer.scale : 1,
      dome: Number.isFinite(layer.dome) ? layer.dome : 0,
      offsetX: Number.isFinite(layer.offsetX) ? layer.offsetX : 0,
      offsetZ: Number.isFinite(layer.offsetZ) ? layer.offsetZ : 0,
      browning: Number.isFinite(layer.browning) ? layer.browning : 0.45,
    };
  });

  result.decor = raw.decor.map((d) => {
    if (
      !d ||
      ![d.x, d.z, d.u, d.size].every(Number.isFinite) ||
      Math.hypot(d.x, d.z) > 1.3 ||
      d.u < 0 ||
      d.u > 1 ||
      d.size < 0.02 ||
      d.size > 0.28 ||
      typeof d.side !== 'boolean' ||
      typeof d.color !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(d.color)
    ) {
      throw new Error('Decoração inválida.');
    }
    return {
      id: reserveID(d.id),
      x: d.x,
      z: d.z,
      u: d.u,
      side: d.side,
      rotY: Number.isFinite(d.rotY) ? d.rotY : 0,
      kind: d.kind,
      color: d.color,
      size: d.size,
    };
  });

  if (Array.isArray(raw.strokes)) {
    result.strokes = raw.strokes.slice(0, 60);
  }

  if (Number.isSafeInteger(raw.nextID) && raw.nextID <= 1000000) {
    result.nextID = Math.max(result.nextID, raw.nextID);
  }
  return result;
}

export function createSaveSystem() {
  const DB_NAME = 'MaisonAmelieDB';
  const STORE = 'projects';

  function openDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponível'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveProject(cake, thumbnail = null) {
    const entry = {
      id: cake.projectId || `proj-${Date.now()}`,
      name: cake.name || 'Meu bolo',
      updatedAt: new Date().toISOString(),
      thumbnail,
      data: cake,
    };
    cake.projectId = entry.id;
    try {
      const db = await openDB();
      await new Promise((res, rej) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(entry);
        tx.oncomplete = res;
        tx.onerror = rej;
      });
      db.close();
      return entry;
    } catch {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(cake));
      return entry;
    }
  }

  async function listProjects() {
    try {
      const db = await openDB();
      const items = await new Promise((res, rej) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = rej;
      });
      db.close();
      return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
    }
  }

  async function deleteProject(id) {
    try {
      const db = await openDB();
      await new Promise((res, rej) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = res;
        tx.onerror = rej;
      });
      db.close();
    } catch {
      /* Ignore */
    }
  }

  function autoSaveSession(cake) {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(cake));
    } catch {
      /* Ignore quota errors */
    }
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey) || localStorage.getItem(CONFIG.legacyStorageKey);
      if (!raw) return null;
      return validateCake(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  return {
    saveProject,
    listProjects,
    deleteProject,
    autoSaveSession,
    loadSession,
  };
}
