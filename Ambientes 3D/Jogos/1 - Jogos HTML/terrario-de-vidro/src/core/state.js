import { LAYER_MATERIALS, SPECIES_CATALOG } from './presets.js';

export const STORAGE_KEY = 'amb3d_terrario_vidro_v2';
export const LEGACY_KEY = 'amb3d_terrario-de-vidro_v1';
export const SLOTS_KEY = 'amb3d_terrario_vidro_slots_v2';
export const SCHEMA_VERSION = 2;

export function detectDefaultQuality() {
  if (typeof window === 'undefined') return 'alta';
  const mobile = window.innerWidth < 820 || /Mobi|Android/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if (mobile && cores <= 4) return 'leve';
  if (mobile) return 'equilibrada';
  return 'alta';
}

export function createInitialState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    marcaId: 'verdeMiudo',
    quality: 'auto',
    effectiveQuality: detectDefaultQuality(),
    experienceMode: 'criativo',
    activeTool: 'orbita',
    activeDock: null,
    cameraPreset: 'orbital', // 'orbital' | 'macro' | 'superior' | 'lateral' | 'corte' | 'foco'
    cutawayEnabled: false,
    dofEnabled: true,
    reducedMotion: typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    soundEnabled: false,
    audioCategories: {
      grains: true,
      water: true,
      glass: true,
      tools: true,
      ambience: true
    },
    rainEnabled: false,
    currentStep: 0,
    jarShape: 'gota',
    biomeId: 'tropical',
    selectedLayer: 'substrato',
    selectedPlant: 'echeveria',
    selectedDecor: 'cogumelo',
    selectedEntityId: null,
    lidClosed: false,
    timePlaying: false,
    timeSpeed: 6, // virtual hours per real second when playing
    hourOfDay: 10.2,
    dayCount: 1,
    totalVirtualHours: 10.2,
    layers: {
      pedriscos: 0.85,
      areia: 0.0,
      carvao: 0.82,
      substrato: 0.88,
      materia_organica: 0.45,
      musgo: 0.82
    },
    // Simplified water balance pools (mL equivalents)
    water: {
      substrateMl: 115,
      drainageMl: 28,
      vaporMl: 18,
      condensationMl: 8,
      leafMl: 6,
      tempC: 22.5,
      humidityPct: 62,
      condensationLevel: 0.22
    },
    moistureGrid: Array(36).fill(0.52),
    isolatedEntityId: null,
    plants: [],
    decors: [],
    history: [], // { hour, day, humidityPct, tempC, substrateMl, avgHealth }
    journal: [], // { id, day, hour, text }
    alerts: [],
    hasInteracted: false
  };
}

export function createPlantEntity(type, x, z, seed = Math.floor(Math.random() * 1e6), baseScale = 1.0) {
  const spec = SPECIES_CATALOG.find((s) => s.id === type) || SPECIES_CATALOG[0];
  return {
    id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: spec.id,
    seed,
    x,
    z,
    rotationY: (seed % 360) * (Math.PI / 180),
    baseScale,
    ageHours: 24,
    size: 0.85,
    health: 0.92,
    waterReserve: 0.75,
    rootSpace: 0.85,
    prunedCount: 0,
    phase: (seed % 100) * 0.0628,
    supportId: null,
    relX: 0,
    relY: 0,
    relZ: 0,
    relRotY: 0
  };
}

export function createDecorEntity(type, x, z, rotationY = 0, scale = 1.0) {
  return {
    id: `dc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    x,
    z,
    rotationY,
    scale,
    supportId: null,
    relX: 0,
    relY: 0,
    relZ: 0,
    relRotY: 0
  };
}

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function savePrefs(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      quality: state.quality,
      soundEnabled: state.soundEnabled,
      audioCategories: state.audioCategories,
      marcaId: state.marcaId
    }));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTerrariumSlots() {
  try {
    const raw = localStorage.getItem(SLOTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveTerrariumSlot(name, state, layerGrids) {
  const slots = loadTerrariumSlots();
  const snapshot = serializeTerrarium(state, layerGrids);
  const entry = {
    id: `slot-${Date.now()}`,
    name: String(name || `Terrário ${slots.length + 1}`).slice(0, 48),
    savedAt: new Date().toISOString(),
    data: snapshot
  };
  slots.unshift(entry);
  if (slots.length > 8) slots.length = 8;
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
    return entry;
  } catch {
    return null;
  }
}

export function deleteTerrariumSlot(slotId) {
  const slots = loadTerrariumSlots().filter((s) => s.id !== slotId);
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
  } catch {}
  return slots;
}

export function serializeTerrarium(state, layerGrids) {
  const serializedGrids = {};
  LAYER_MATERIALS.forEach((m) => {
    if (layerGrids && layerGrids[m.id]) {
      serializedGrids[m.id] = Array.from(layerGrids[m.id], (v) => Number(v.toFixed(3)));
    }
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    marcaId: state.marcaId,
    jarShape: state.jarShape,
    biomeId: state.biomeId,
    lidClosed: state.lidClosed,
    hourOfDay: state.hourOfDay,
    dayCount: state.dayCount,
    totalVirtualHours: state.totalVirtualHours,
    layers: { ...state.layers },
    layerGrids: serializedGrids,
    water: { ...state.water },
    moistureGrid: Array.isArray(state.moistureGrid) ? state.moistureGrid.map((v) => Number(v.toFixed(3))) : Array(36).fill(0.52),
    plants: state.plants.map(({ mesh, ...rest }) => rest),
    decors: state.decors.map(({ mesh, ...rest }) => rest),
    history: state.history.slice(-60),
    journal: state.journal.slice(0, 40)
  };
}

export function validateImportedTerrarium(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return { ok: false, error: 'JSON inválido.' };
  if (rawObj.schemaVersion !== SCHEMA_VERSION) return { ok: false, error: 'Versão de esquema incompatível.' };
  if (!rawObj.layers || typeof rawObj.layers !== 'object') return { ok: false, error: 'Camadas ausentes.' };
  if (!Array.isArray(rawObj.plants) || !Array.isArray(rawObj.decors)) return { ok: false, error: 'Listas de plantas/decorações inválidas.' };
  if (rawObj.plants.length > 40 || rawObj.decors.length > 40) return { ok: false, error: 'Limite de itens excedido.' };
  return { ok: true, data: rawObj };
}
