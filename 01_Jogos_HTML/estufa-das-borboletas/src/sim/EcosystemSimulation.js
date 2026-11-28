/**
 * Núcleo puro de simulação ecológica da Estufa das Borboletas 3.0.
 * Funciona 100% sem WebGL ou DOM para permitir testes automatizados e fallback acessível.
 * Preserva compatibilidade com schemaVersion 1 (migração automática para schemaVersion 2).
 */

import { PLANT_SPECIES, BUTTERFLY_SPECIES, HABITAT_TYPES, STAGE_NAMES } from '../data/species.js';
import { stepMicroclimate } from './WeatherSystem.js';

export const SCHEMA_VERSION = 2;

export function createRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createAgent(id, stage = 0, age = 0, home = 0, speciesId = 'monarch', dayBorn = 1) {
  const sp = BUTTERFLY_SPECIES[speciesId] || BUTTERFLY_SPECIES.monarch;
  return {
    id,
    species: sp.id,
    kind: sp.kindIndex,
    stage,
    age,
    home,
    phase: +(id * 2.399963).toFixed(4),
    energy: 0.82,
    health: 1.0,
    herbivoryDone: 0,
    molts: stage >= 1 ? Math.min(4, Math.floor((age / sp.durations[1]) * 5)) : 0,
    dayBorn: +dayBorn.toFixed(2),
    history: [`Dia ${dayBorn.toFixed(1)}: ${STAGE_NAMES[stage]} registrada (${sp.commonName}).`]
  };
}

function defaultSpeciesForSlot(type, index) {
  if (type === 'milk') return 'monarch';
  if (type === 'pass') return ['heliconius', 'dryas', 'agraulis'][index % 3];
  if (type === 'heliconia') return 'caligo';
  if (type === 'piper') return 'papilio';
  if (type === 'inga') return 'morpho';
  if (type === 'cestrum') return 'greta';
  return 'monarch';
}

export function makeGarden(preset = 'demo') {
  const patterns = {
    demo: ['milk', 'lant', 'pass', 'heliconia', 'verb', 'piper', 'lant', 'milk', 'pentas', 'inga', 'pass', 'cestrum'],
    monarch: ['milk', 'milk', 'lant', 'verb', 'pentas', null, 'milk', 'lant', 'milk', 'pentas', 'verb', null],
    tropical: ['pass', 'heliconia', 'inga', 'lant', 'piper', 'pentas', 'cestrum', 'pass', 'lant', 'verb', 'heliconia', 'pentas'],
    empty: Array(12).fill(null)
  };
  const pat = patterns[preset] || patterns.demo;
  const plants = pat.map((type, i) =>
    type
      ? {
          type,
          age: 9 + (i % 4) * 2,
          nectar: PLANT_SPECIES[type].nectarCapacity * 0.85,
          herbivory: 0,
          soilMoisture: 0.65,
          seed: 930 + i * 41
        }
      : null
  );

  const habitats = Array(12).fill('normal');
  if (preset === 'demo' || preset === 'tropical') {
    habitats[3] = 'water';
    habitats[5] = 'shade';
    habitats[9] = 'shade';
    habitats[1] = 'sun';
  }

  let agents = [];
  let nextId = 1;
  if (preset !== 'empty') {
    const initialList =
      preset === 'monarch'
        ? [
            [3, 3.0, 0, 'monarch'],
            [3, 6.0, 6, 'monarch'],
            [0, 1.0, 0, 'monarch'],
            [1, 3.5, 1, 'monarch'],
            [2, 4.0, 7, 'monarch']
          ]
        : [
            [3, 2.0, 0, 'monarch'],
            [3, 4.0, 2, 'heliconius'],
            [3, 1.5, 9, 'morpho'],
            [3, 3.0, 3, 'caligo'],
            [3, 2.5, 5, 'papilio'],
            [3, 1.0, 11, 'greta'],
            [0, 1.2, 0, 'monarch'],
            [1, 3.2, 2, 'dryas'],
            [2, 4.5, 10, 'agraulis']
          ];
    agents = initialList.map(([stage, age, home, sp]) => createAgent(nextId++, stage, age, home, sp, 1));
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    seed: 4381,
    day: 1,
    plants,
    habitats,
    agents,
    nextId,
    spawn: 0,
    light: 'morning',
    env: {
      hour: 9.2,
      weather: 'clear',
      autoWeather: true,
      weatherTimer: 0,
      temperature: 25.0,
      humidity: 0.68,
      luminosity: 0.82,
      wind: 0.22,
      ventilation: 0.35,
      condensation: 0.1,
      irrigationActive: false
    },
    stats: {
      totalHatched: 0,
      totalEclosed: 0,
      photosTaken: 0,
      speciesObserved: [],
      discoveries: []
    },
    config: {
      maxAgents: 28
    }
  };
}

/**
 * Migra um estado v1 (original) para v2 sem perder canteiros, habitats ou agentes.
 */
export function migrateState(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Estado inválido.');
  if (raw.schemaVersion === SCHEMA_VERSION) return raw;
  if (raw.schemaVersion !== 1) throw new Error('Versão de arquivo não suportada.');

  const base = makeGarden('empty');
  base.seed = Number.isInteger(raw.seed) ? raw.seed : 4381;
  base.day = Number.isFinite(raw.day) ? raw.day : 1;
  base.light = raw.light === 'evening' ? 'evening' : 'morning';
  base.env.hour = base.light === 'evening' ? 17.6 : 9.2;

  base.plants = raw.plants.map((p, i) => {
    if (!p) return null;
    const sp = PLANT_SPECIES[p.type] || PLANT_SPECIES.milk;
    return {
      type: sp.id,
      age: Math.max(0, Math.min(20, Number(p.age) || 0)),
      nectar: sp.nectarCapacity * 0.8,
      herbivory: 0,
      soilMoisture: 0.65,
      seed: 930 + i * 41
    };
  });
  base.habitats = Array.isArray(raw.habitats) && raw.habitats.length === 12 ? [...raw.habitats] : Array(12).fill('normal');

  const legacyKinds = ['monarch', 'morpho', 'heliconius'];
  base.agents = (raw.agents || []).map((a) => {
    const plant = base.plants[a.home];
    const sp = plant ? defaultSpeciesForSlot(plant.type, a.home) : legacyKinds[a.kind % 3] || 'monarch';
    return createAgent(a.id, a.stage, a.age, a.home, sp, base.day);
  });
  base.nextId = Math.max(raw.nextId || 1, ...base.agents.map((a) => a.id + 1), 1);
  base.spawn = Number.isFinite(raw.spawn) ? raw.spawn : 0;
  return base;
}

export function validateState(s) {
  if (!s || typeof s !== 'object') return false;
  if (s.schemaVersion === 1) {
    return (
      Number.isFinite(s.day) &&
      s.day >= 1 &&
      Number.isInteger(s.seed) &&
      Array.isArray(s.plants) &&
      s.plants.length === 12 &&
      Array.isArray(s.habitats) &&
      s.habitats.length === 12 &&
      Array.isArray(s.agents)
    );
  }
  if (s.schemaVersion !== SCHEMA_VERSION) return false;
  if (!Number.isFinite(s.day) || s.day < 1 || s.day >= 1e7) return false;
  if (!Number.isInteger(s.seed)) return false;
  if (!Array.isArray(s.plants) || s.plants.length !== 12) return false;
  if (!s.plants.every((p) => p === null || (p && Object.hasOwn(PLANT_SPECIES, p.type) && Number.isFinite(p.age) && p.age >= 0 && p.age <= 25))) return false;
  if (!Array.isArray(s.habitats) || s.habitats.length !== 12) return false;
  if (!s.habitats.every((h) => Object.hasOwn(HABITAT_TYPES, h))) return false;
  if (!Array.isArray(s.agents) || s.agents.length > 40) return false;
  const ids = new Set();
  for (const a of s.agents) {
    if (!a || !Number.isSafeInteger(a.id) || a.id <= 0) return false;
    if (!Object.hasOwn(BUTTERFLY_SPECIES, a.species)) return false;
    if (!Number.isInteger(a.stage) || a.stage < 0 || a.stage >= 4) return false;
    if (!Number.isFinite(a.age) || a.age < 0) return false;
    if (!Number.isInteger(a.home) || a.home < 0 || a.home >= 12) return false;
    ids.add(a.id);
  }
  if (ids.size !== s.agents.length) return false;
  if (!Number.isSafeInteger(s.nextId) || s.nextId <= Math.max(0, ...s.agents.map((a) => a.id))) return false;
  return true;
}

export function getHostSlots(s, speciesId = null) {
  return s.plants
    .map((p, i) => {
      if (!p) return -1;
      const pInfo = PLANT_SPECIES[p.type];
      if (!pInfo || !pInfo.roles.includes('Hospedeira')) return -1;
      if (speciesId) {
        const bInfo = BUTTERFLY_SPECIES[speciesId];
        if (bInfo && !bInfo.hosts.includes(p.type)) return -1;
      }
      return i;
    })
    .filter((i) => i >= 0);
}

export function computeCarryingCapacity(s) {
  let plantScore = 0;
  let nectarCapacity = 0;
  for (let i = 0; i < 12; i++) {
    const p = s.plants[i];
    if (!p) continue;
    const sp = PLANT_SPECIES[p.type];
    const maturity = Math.min(1, p.age / 8);
    plantScore += (0.5 + maturity * 1.2) * (1 - (p.herbivory || 0) * 0.4);
    nectarCapacity += sp.nectarCapacity * maturity;
  }
  return Math.min(s.config?.maxAgents || 28, Math.max(4, Math.round(plantScore * 2.1 + nectarCapacity / 140)));
}

export function advanceSimulation(s, days) {
  if (!Number.isFinite(days) || days <= 0) return;
  const rng = createRng((s.seed + Math.floor(s.day * 1000)) | 0);
  let left = Math.min(days, 365);

  while (left > 1e-8) {
    const d = Math.min(0.08, left);
    left -= d;
    s.day += d;

    // Avança hora do dia (1 dia simulado = 24h)
    s.env.hour = (s.env.hour + d * 24) % 24;
    s.light = s.env.hour >= 16.5 || s.env.hour < 5.5 ? 'evening' : 'morning';
    stepMicroclimate(s.env, d, rng);

    // Atualiza plantas, umidade do solo, néctar e recuperação de herbivoria
    for (let i = 0; i < 12; i++) {
      const p = s.plants[i];
      if (!p) continue;
      const sp = PLANT_SPECIES[p.type];
      const hab = HABITAT_TYPES[s.habitats[i]] || HABITAT_TYPES.normal;

      // Umidade do solo
      const waterGain =
        (s.habitats[i] === 'water' ? 0.35 : 0) +
        (s.env.irrigationActive ? 0.55 : 0) +
        (s.env.humidity - 0.5) * 0.25;
      const evap = 0.14 * hab.lightMul * (s.env.temperature / 25);
      p.soilMoisture = Math.max(0.08, Math.min(1.0, (p.soilMoisture ?? 0.65) + (waterGain - evap) * d));

      // Crescimento vegetal depende de umidade e luz
      const moistureFactor = p.soilMoisture < 0.22 ? 0.2 : p.soilMoisture > 0.4 ? 1.0 : 0.65;
      p.age = Math.min(20, p.age + d * moistureFactor * (0.75 + 0.25 * s.env.luminosity));

      // Regeneração de néctar e recuperação lenta das folhas
      const maturity = Math.min(1, p.age / 6);
      p.nectar = Math.min(sp.nectarCapacity * maturity, (p.nectar ?? 0) + sp.nectarRegenPerDay * d * moistureFactor);
      p.herbivory = Math.max(0, (p.herbivory ?? 0) - d * 0.045);
    }

    const allHosts = getHostSlots(s);
    const hasNectar = s.plants.some((p) => p && PLANT_SPECIES[p.type].roles.includes('Néctar') && p.age >= 2);
    const capacity = computeCarryingCapacity(s);

    // Atualiza ciclo de vida dos agentes
    const survivors = [];
    for (const a of s.agents) {
      const sp = BUTTERFLY_SPECIES[a.species] || BUTTERFLY_SPECIES.monarch;
      if (a.stage === 0 || a.stage === 1) {
        const validHosts = getHostSlots(s, a.species);
        if (!validHosts.includes(a.home)) {
          if (validHosts.length) a.home = validHosts[a.id % validHosts.length];
          else if (!allHosts.length) {
            survivors.push(a);
            continue;
          }
        }
      }

      const hab = HABITAT_TYPES[s.habitats[a.home]] || HABITAT_TYPES.normal;
      const tempFactor = 0.8 + Math.max(0, Math.min(0.45, (s.env.temperature - 18) * 0.032));
      const humOk = s.env.humidity >= sp.humidityPref[0] && s.env.humidity <= sp.humidityPref[1];
      const envFactor = humOk ? 1.0 : 0.86;
      const rate = hab.devRate * tempFactor * envFactor;

      // Lagarta consome folhas da hospedeira
      if (a.stage === 1) {
        const hostPlant = s.plants[a.home];
        if (hostPlant) {
          hostPlant.herbivory = Math.min(0.85, (hostPlant.herbivory ?? 0) + d * 0.035);
          a.herbivoryDone = (a.herbivoryDone ?? 0) + d * 0.035;
        }
        a.molts = Math.min(4, Math.floor((a.age / sp.durations[1]) * 5));
      }

      a.age += d * rate;
      while (a.stage < 4 && a.age >= sp.durations[a.stage]) {
        a.age -= sp.durations[a.stage];
        a.stage++;
        if (a.stage === 1) {
          s.stats.totalHatched = (s.stats.totalHatched || 0) + 1;
          a.history.push(`Dia ${s.day.toFixed(1)}: Eclosão da lagarta.`);
        } else if (a.stage === 2) {
          a.history.push(`Dia ${s.day.toFixed(1)}: Formação da crisálida.`);
        } else if (a.stage === 3) {
          s.stats.totalEclosed = (s.stats.totalEclosed || 0) + 1;
          a.energy = 0.9;
          a.history.push(`Dia ${s.day.toFixed(1)}: Emergência da borboleta adulta.`);
        }
      }
      if (a.stage < 4) survivors.push(a);
    }
    s.agents = survivors;

    // Reprodução natural respeitando capacidade do habitat e planta hospedeira compatível
    const adults = s.agents.filter((a) => a.stage === 3);
    if (allHosts.length && hasNectar && adults.length > 0 && s.agents.length < capacity) {
      s.spawn += d * (0.6 + Math.min(1.4, adults.length * 0.25));
      if (s.spawn >= 2.5) {
        s.spawn -= 2.5;
        // Escolhe um adulto cuja hospedeira exista no jardim
        const fertile = adults.filter((ad) => getHostSlots(s, ad.species).length > 0);
        const parent = fertile.length ? fertile[Math.floor(rng() * fertile.length)] : null;
        if (parent) {
          const hosts = getHostSlots(s, parent.species);
          const homeSlot = hosts[Math.floor(rng() * hosts.length)];
          const id = s.nextId++;
          s.agents.push(createAgent(id, 0, 0, homeSlot, parent.species, s.day));
        }
      }
    } else {
      s.spawn = Math.max(0, s.spawn - d * 0.5);
    }
  }
}

export function runSelfDiagnosis() {
  const s = makeGarden('empty');
  s.plants[0] = { type: 'milk', age: 8, nectar: 60, herbivory: 0, soilMoisture: 0.7, seed: 930 };
  s.agents = [createAgent(1, 0, 0, 0, 'monarch', 1)];
  s.nextId = 2;

  advanceSimulation(s, 4.2);
  if (s.agents[0]?.stage !== 1) return { ok: false, message: 'Falha: transição ovo → lagarta' };

  advanceSimulation(s, 10.5);
  if (s.agents[0]?.stage !== 2) return { ok: false, message: 'Falha: transição lagarta → crisálida' };

  advanceSimulation(s, 10.0);
  if (s.agents[0]?.stage !== 3) return { ok: false, message: 'Falha: transição crisálida → adulta' };

  const cloned = JSON.parse(JSON.stringify(s));
  if (!validateState(cloned)) return { ok: false, message: 'Falha: serialização v2' };
  if (validateState({ ...cloned, plants: [] })) return { ok: false, message: 'Falha: validação negativa' };

  const v1Sample = {
    schemaVersion: 1,
    seed: 4381,
    day: 4,
    plants: [{ type: 'milk', age: 5 }, ...Array(11).fill(null)],
    habitats: Array(12).fill('normal'),
    agents: [{ id: 1, stage: 3, age: 2, home: 0, phase: 1.2, kind: 0 }],
    nextId: 2,
    spawn: 0,
    light: 'morning'
  };
  const migrated = migrateState(v1Sample);
  if (!validateState(migrated) || migrated.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, message: 'Falha: migração JSON v1 → v2' };
  }

  return { ok: true, message: '6 verificações de lógica e migração aprovadas' };
}
