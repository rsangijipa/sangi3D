/**
 * SaveManager.js — Handles schemaVersion 1 -> 2 migration, validation,
 * localStorage multi-project slots, undo/redo stacks, JSON & CSV exports.
 */
import { SIM_CONFIG, PLANT_SPECIES, WEATHER_TYPES } from './Config.js';

const STORAGE_KEY = 'colmeia.v2.projects';
const LEGACY_KEY = 'colmeia.v1';

export class SaveManager {
  constructor() {
    this.history = [];
    this.future = [];
    this.maxHistory = 24;
  }

  pushUndo(state) {
    this.history.push(JSON.stringify(state));
    if (this.history.length > this.maxHistory) this.history.shift();
    this.future = [];
  }

  canUndo() { return this.history.length > 0; }
  canRedo() { return this.future.length > 0; }

  undo(currentState) {
    if (!this.history.length) return null;
    this.future.push(JSON.stringify(currentState));
    return this.validateAndMigrate(JSON.parse(this.history.pop()));
  }

  redo(currentState) {
    if (!this.future.length) return null;
    this.history.push(JSON.stringify(currentState));
    return this.validateAndMigrate(JSON.parse(this.future.pop()));
  }

  validateAndMigrate(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Arquivo JSON inválido.');
    if (raw.schemaVersion === 1) {
      return this._migrateV1toV2(raw);
    }
    if (raw.schemaVersion !== 2) {
      throw new Error(`Versão de esquema não suportada: ${raw.schemaVersion}`);
    }
    if (!Array.isArray(raw.frames) || raw.frames.length !== SIM_CONFIG.maxFrames) {
      throw new Error('Estrutura de quadros inválida.');
    }
    if (!Array.isArray(raw.flowers) || raw.flowers.length > SIM_CONFIG.maxPlots) {
      throw new Error('Estrutura de flores inválida.');
    }
    if (!Array.isArray(raw.agents) || raw.agents.length < 1 || raw.agents.length > SIM_CONFIG.maxBees) {
      throw new Error('Estrutura de abelhas inválida.');
    }
    for (const f of raw.frames) {
      if (!Array.isArray(f.cells) || f.cells.length !== SIM_CONFIG.cellsPerFrame) {
        throw new Error('Células do quadro inválidas.');
      }
    }
    if (!WEATHER_TYPES[raw.weather]) raw.weather = 'clear';
    return raw;
  }

  _migrateV1toV2(v1) {
    if (!Array.isArray(v1.frames) || v1.frames.length !== 3 || !Array.isArray(v1.flowers) || !Array.isArray(v1.agents)) {
      throw new Error('JSON v1 incompatível.');
    }
    const frames = v1.frames.map((f, idx) => {
      const cells = Array.from({ length: SIM_CONFIG.cellsPerFrame }, (_, ci) => {
        const fill = Math.max(0, Math.min(1, (f.reserve || 0) - ci));
        let state = 'empty';
        let moisture = 0.18;
        if (fill >= 0.85) state = 'capped_honey';
        else if (fill > 0.05) { state = 'ripening_honey'; moisture = 0.35; }
        else if (ci < 8 && f.active) state = ci % 3 === 0 ? 'egg' : ci % 3 === 1 ? 'larva' : 'capped_brood';
        return {
          id: `${idx}-${ci}`,
          frameId: idx,
          index: ci,
          row: Math.floor(ci / 6),
          col: ci % 6,
          state,
          fill: state === 'capped_honey' || state === 'ripening_honey' ? fill : (state === 'empty' ? 0 : 0.6),
          moisture,
          progress: state === 'egg' || state === 'larva' || state === 'capped_brood' ? 0.4 : 0,
          temp: 34.5,
          history: ['Migrado do schemaVersion 1'],
        };
      });
      return { id: idx, active: !!f.active, cells };
    });

    const flowers = v1.flowers.map((fl) => ({
      id: fl.id,
      type: Math.max(0, Math.min(PLANT_SPECIES.length - 1, fl.type | 0)),
      nectar: Math.max(0, Math.min(6, Number(fl.nectar) || 3)),
      pollen: 3.5,
      hydration: 0.75,
      stage: 'bloom',
      growth: 1.0,
      pollinatedCount: 0,
    }));

    const roleCycle = ['forager', 'forager', 'nurse', 'builder', 'receiver', 'fanner', 'guard', 'scout'];
    const agents = v1.agents.map((a, i) => ({
      id: i,
      name: i === 0 ? 'Rainha Aurea' : `Apis-${String(i).padStart(2, '0')}`,
      role: i === 0 ? 'queen' : roleCycle[i % roleCycle.length],
      age: i === 0 ? 120 : 12 + (i * 3) % 28,
      phase: a.phase === 'out' ? 'approach_flower' : a.phase === 'collect' ? 'collect_nectar' : a.phase === 'back' ? 'return_hive' : 'idle',
      targetPlot: a.target ?? -1,
      targetCell: null,
      t: Number(a.t) || 0,
      energy: 0.9,
      nectarCargo: Number(a.cargo) || 0,
      pollenCargo: 0,
      pos: [...SIM_CONFIG.hiveEntry],
      vel: [0, 0, 0],
      yaw: 0,
      roll: 0,
      pitch: 0,
      memory: [],
      tasksDone: 0,
    }));

    return {
      schemaVersion: 2,
      migratedFrom: 1,
      preset: v1.preset || 'demo',
      mode: 'sandbox',
      seed: (v1.seed >>> 0) || 1937,
      time: Number(v1.time) || 0,
      dayTime: 9.5 + ((Number(v1.time) || 0) / 7.5) % 24,
      dayCount: 1 + Math.floor((Number(v1.time) || 0) / 180),
      weather: 'clear',
      ambientTemp: 24,
      ambientHumidity: 52,
      windSpeed: 0.8,
      windAngle: 0.4,
      hiveTemp: 34.5,
      hiveHumidity: 54,
      waterSupply: 0.85,
      visits: v1.visits | 0,
      jars: v1.jars | 0,
      pollinations: 0,
      frames,
      flowers,
      agents,
      ledger: {
        nectarCollected: 0,
        pollenCollected: 0,
        moistureEvaporated: 0,
        honeyProduced: 0,
        honeyConsumed: 0,
        honeyHarvested: (v1.jars || 0) * SIM_CONFIG.jarSize,
        discarded: 0,
      },
      discoveries: ['apis_mellifera'],
      journal: [{ time: 0, text: 'Colônia migrada do formato clássico (schemaVersion 1) para Ecossistema Vivo.' }],
      telemetry: [],
    };
  }

  saveLocal(name, state) {
    const all = this.listProjects();
    all[name] = { savedAt: new Date().toISOString(), state };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }

  loadLocal(name) {
    const all = this.listProjects();
    if (all[name]?.state) return this.validateAndMigrate(all[name].state);
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) return this.validateAndMigrate(JSON.parse(legacy));
    throw new Error('Nenhum projeto salvo encontrado.');
  }

  listProjects() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  toCSV(telemetry) {
    const headers = ['time', 'dayTime', 'population', 'honeyReserve', 'ripeningNectar', 'pollenReserve', 'broodCount', 'visits', 'pollinations', 'hiveTemp', 'ambientTemp', 'flowerDiversity'];
    const rows = [headers.join(',')];
    for (const row of telemetry) {
      rows.push(headers.map((h) => Number(row[h] ?? 0).toFixed(3)).join(','));
    }
    return rows.join('\n');
  }
}
