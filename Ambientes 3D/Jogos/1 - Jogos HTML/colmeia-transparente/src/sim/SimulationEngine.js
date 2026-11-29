/**
 * SimulationEngine.js — Fixed-timestep deterministic biological simulation.
 * Integrates TimeSystem (24h), WeatherSystem, BotanicalSystem (12 species),
 * CellManager & HoneyProductionSystem (12-step mass balance), LifecycleSystem,
 * Secondary Ecosystem, Telemetry & A/B Experiment runner.
 */
import { SIM_CONFIG, PLANT_SPECIES, WEATHER_TYPES, ROLES } from '../core/Config.js';
import { SpatialHash } from '../core/SpatialHash.js';
import { GARDEN_PLOTS } from './Plots.js';
import { FlightController } from './FlightController.js';
import { BehaviorSystem } from './BehaviorSystem.js';

export function createInitialState(preset = 'demo', beeCount = SIM_CONFIG.defaultBeeCount) {
  const flowerCount = preset === 'empty' ? 0 : preset === 'meadow' ? 12 : preset === 'scarce' ? 2 : 6;
  const activeFrames = preset === 'empty' ? 0 : preset === 'meadow' ? 3 : preset === 'scarce' ? 1 : 2;

  const frames = Array.from({ length: SIM_CONFIG.maxFrames }, (_, fi) => {
    const active = fi < activeFrames;
    const cells = Array.from({ length: SIM_CONFIG.cellsPerFrame }, (_, ci) => {
      let state = 'empty';
      let fill = 0;
      let moisture = 0.18;
      let progress = 0;
      if (active && preset !== 'empty') {
        if (fi === 0) {
          if (ci < 10) { state = 'capped_honey'; fill = 0.95; moisture = 0.18; }
          else if (ci < 16) { state = 'ripening_honey'; fill = 0.72; moisture = 0.42; }
          else if (ci < 22) { state = 'pollen'; fill = 0.8; }
          else if (ci < 26) { state = 'capped_brood'; fill = 0.9; progress = 0.5; }
          else if (ci < 30) { state = 'larva'; fill = 0.6; progress = 0.45; }
          else if (ci < 33) { state = 'egg'; fill = 0.25; progress = 0.3; }
        } else if (fi === 1 && preset !== 'scarce') {
          if (ci < 6) { state = 'ripening_honey'; fill = 0.55; moisture = 0.50; }
          else if (ci < 10) { state = 'pollen'; fill = 0.65; }
          else if (ci < 13) { state = 'larva'; fill = 0.5; progress = 0.2; }
        }
      }
      return {
        id: `${fi}-${ci}`,
        frameId: fi,
        index: ci,
        row: Math.floor(ci / 6),
        col: ci % 6,
        state,
        fill,
        moisture,
        progress,
        temp: 34.5,
        history: ['Estado inicial'],
      };
    });
    return { id: fi, active, cells };
  });

  const flowers = GARDEN_PLOTS.slice(0, flowerCount).map((_, i) => ({
    id: i,
    type: preset === 'scarce' ? 0 : (i * 2) % PLANT_SPECIES.length,
    nectar: 4.2,
    pollen: 3.5,
    hydration: preset === 'scarce' ? 0.35 : 0.8,
    stage: 'bloom',
    growth: 1.0,
    pollinatedCount: 0,
  }));

  const rolePool = ['forager', 'forager', 'forager', 'nurse', 'builder', 'receiver', 'fanner', 'guard', 'scout'];
  const agents = Array.from({ length: beeCount }, (_, i) => {
    const role = i === 0 ? 'queen' : (i === beeCount - 1 ? 'drone' : rolePool[i % rolePool.length]);
    return {
      id: i,
      name: role === 'queen' ? 'Rainha Aurea' : role === 'drone' ? `Zangão-${i}` : `Apis-${String(i).padStart(2, '0')}`,
      role,
      age: role === 'queen' ? 180 : 5 + ((i * 3) % 25),
      phase: 'idle',
      targetPlot: -1,
      targetCell: null,
      t: (i * 0.17) % 1.0,
      energy: 0.92,
      nectarCargo: 0,
      pollenCargo: 0,
      pos: [SIM_CONFIG.hiveEntry[0] + ((i % 5) - 2) * 0.12, 1.35 + ((i % 3) - 1) * 0.15, 0.2],
      vel: [0, 0, 0],
      yaw: 0,
      roll: 0,
      pitch: 0,
      tasksDone: 0,
    };
  });

  const secondary = [
    { id: 'bf1', kind: 'butterfly', pos: [2.2, 0.9, -0.5], vel: [0.3, 0, 0.2], phase: 0 },
    { id: 'bf2', kind: 'butterfly', pos: [3.1, 1.1, 0.6], vel: [-0.2, 0, 0.3], phase: 1.5 },
    { id: 'df1', kind: 'dragonfly', pos: [0.8, 0.85, 1.8], vel: [0.5, 0, -0.2], phase: 0.7 },
    { id: 'lb1', kind: 'ladybug', pos: [1.9, 0.25, -0.2], vel: [0.05, 0, 0.03], phase: 0 },
    { id: 'ant1', kind: 'ant', pos: [1.4, 0.02, 0.4], vel: [0.08, 0, 0.04], phase: 0 },
    { id: 'ant2', kind: 'ant', pos: [2.5, 0.02, -0.8], vel: [-0.07, 0, 0.05], phase: 1 },
    { id: 'bt1', kind: 'beetle', pos: [3.5, 0.03, 1.1], vel: [0.04, 0, -0.04], phase: 0 },
    { id: 'sp1', kind: 'spider', pos: [-3.1, 0.6, -1.2], vel: [0, 0, 0], phase: 0 },
    { id: 'bd1', kind: 'bird', pos: [6, 5.5, -8], vel: [-1.2, 0, 0.4], phase: 0 },
  ];

  return {
    schemaVersion: 2,
    preset,
    mode: 'sandbox',
    seed: 1937,
    time: 0,
    dayTime: 9.2, // 09:12 AM
    dayCount: 1,
    weather: preset === 'scarce' ? 'drought' : 'clear',
    ambientTemp: 23.5,
    ambientHumidity: 54,
    windSpeed: 0.8,
    windAngle: 0.35,
    hiveTemp: 34.5,
    hiveHumidity: 55,
    waterSupply: 0.85,
    visits: 0,
    jars: 0,
    pollinations: 0,
    frames,
    flowers,
    agents,
    secondary,
    ledger: {
      nectarCollected: 0,
      pollenCollected: 0,
      moistureEvaporated: 0,
      honeyProduced: 0,
      honeyConsumed: 0,
      honeyHarvested: 0,
      discarded: 0,
    },
    stats: { dancesObserved: 0, beesEmerged: 0 },
    discoveries: ['apis_mellifera'],
    journal: [{ time: 0, text: 'Observatório inicializado com colônia de Apis mellifera.' }],
    telemetry: [],
    nextAgentId: beeCount,
  };
}

export class SimulationEngine {
  constructor(bus) {
    this.bus = bus;
    this.spatialHash = new SpatialHash(0.55);
    this.flight = new FlightController();
    this.behavior = new BehaviorSystem(this.flight, bus);
    this._telemetryTimer = 0;
    this._lifecycleTimer = 0;
  }

  _rng(state) {
    return () => {
      state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
      return state.seed / 4294967296;
    };
  }

  step(state, dt) {
    const rng = this._rng(state);
    state.time += dt;

    // 1. TimeSystem (24h diurnal cycle)
    const hoursPerSec = 24 / SIM_CONFIG.dayDurationSeconds;
    const prevDayTime = state.dayTime;
    state.dayTime = (state.dayTime + dt * hoursPerSec) % 24;
    if (state.dayTime < prevDayTime) state.dayCount++;

    // 2. Weather & Microclimate
    const w = WEATHER_TYPES[state.weather] || WEATHER_TYPES.clear;
    const diurnalTemp = 20 + Math.sin(((state.dayTime - 6) / 24) * Math.PI * 2) * 6.5;
    const targetAmbTemp = diurnalTemp + w.tempDelta;
    const targetAmbHum = Math.max(15, Math.min(98, 55 - (diurnalTemp - 20) * 1.4 + w.humDelta));
    state.ambientTemp += (targetAmbTemp - state.ambientTemp) * dt * 0.2;
    state.ambientHumidity += (targetAmbHum - state.ambientHumidity) * dt * 0.2;
    state.windSpeed += (w.windBase - state.windSpeed) * dt * 0.5;
    state.windAngle += Math.sin(state.time * 0.07) * dt * 0.05;

    // Hive internal thermoregulation (fanners cool, bees cluster to warm)
    const fanners = state.agents.filter((a) => a.phase === 'fan_hive').length;
    const beeHeat = state.agents.length * 0.14;
    const cooling = fanners * 0.45;
    const targetHiveTemp = Math.max(
      state.ambientTemp + 2,
      Math.min(37.5, SIM_CONFIG.targetHiveTemp + (state.ambientTemp - 24) * 0.15 + (beeHeat - 3.0) * 0.25 - cooling)
    );
    state.hiveTemp += (targetHiveTemp - state.hiveTemp) * dt * 0.15;
    state.hiveHumidity += ((state.ambientHumidity * 0.45 + 30 - fanners * 1.8) - state.hiveHumidity) * dt * 0.15;

    // 3. BotanicalSystem
    const daylight = Math.max(0, Math.sin(((state.dayTime - 5.5) / 14) * Math.PI));
    for (const fl of state.flowers) {
      const sp = PLANT_SPECIES[fl.type] || PLANT_SPECIES[0];
      if (w.rain > 0) fl.hydration = Math.min(1, fl.hydration + w.rain * dt * 0.06);
      else fl.hydration = Math.max(0.05, fl.hydration - dt * 0.0022 * (1 + Math.max(0, state.ambientTemp - 22) * 0.04));

      if (fl.stage === 'germination') {
        fl.growth += dt * 0.08 * (0.4 + fl.hydration);
        if (fl.growth >= 0.45) fl.stage = 'growth';
      } else if (fl.stage === 'growth') {
        fl.growth += dt * 0.06 * (0.4 + fl.hydration);
        if (fl.growth >= 1.0) { fl.growth = 1.0; fl.stage = 'bloom'; }
      } else if (fl.stage === 'bloom') {
        const tempFactor = (state.ambientTemp >= sp.tempOpt[0] && state.ambientTemp <= sp.tempOpt[1]) ? 1.0 : 0.45;
        const regen = dt * 0.18 * sp.nectarYield * (0.3 + daylight * 0.7) * Math.min(1, fl.hydration * 1.3) * tempFactor;
        fl.nectar = Math.min(sp.maxNectar, fl.nectar + regen);
        fl.pollen = Math.min(sp.maxPollen, fl.pollen + regen * 0.7);
      }
    }

    // 4. SpatialHash rebuild & Bee Behavior + Flight
    this.spatialHash.clear();
    for (let i = 0; i < state.agents.length; i++) {
      const p = state.agents[i].pos;
      this.spatialHash.insert(state.agents[i], p[0], p[1], p[2]);
    }
    this.behavior.stepAll(state, this.spatialHash, dt, rng, this.cellHelpers);

    // 5. Honey Ripening & Lifecycle (batched at ~2 Hz for performance)
    state._lifecycleTimer = (state._lifecycleTimer || 0) + dt;
    if (state._lifecycleTimer >= 0.5) {
      const stepDt = state._lifecycleTimer;
      state._lifecycleTimer = 0;
      this._stepCombAndLifecycle(state, stepDt, fanners, rng);
    }

    // 6. Secondary Ecosystem
    this._stepSecondary(state, dt, daylight, w);

    // 7. Telemetry sampling every 5 simulated seconds
    state._telemetryTimer = (state._telemetryTimer || 0) + dt;
    if (state._telemetryTimer >= 5.0) {
      state._telemetryTimer = 0;
      this._recordTelemetry(state);
    }
  }

  _stepCombAndLifecycle(state, dt, fanners, rng) {
    const evapRate = dt * 0.014 * (1 + fanners * 0.35) * (state.hiveTemp / 34.5) * (1 - state.hiveHumidity / 140);
    const bioRate = dt * 0.012; // Egg->Larva->Pupa->Adult progression

    for (const f of state.frames) {
      if (!f.active) continue;
      for (const c of f.cells) {
        c.temp += (state.hiveTemp - c.temp) * 0.1;

        if (c.state === 'nectar' || c.state === 'ripening_honey') {
          const prevM = c.moisture;
          c.moisture = Math.max(0.17, c.moisture - evapRate);
          state.ledger.moistureEvaporated += Math.max(0, prevM - c.moisture) * c.fill;
          if (c.moisture < 0.65 && c.state === 'nectar') c.state = 'ripening_honey';
          if (c.moisture <= 0.20 && c.fill >= 0.85) {
            c.state = 'capped_honey';
            state.ledger.honeyProduced += c.fill;
            c.history.push(`Mel operculado (${Math.floor(state.time)}s)`);
          }
        } else if (c.state === 'egg') {
          c.progress += bioRate * 1.4;
          if (c.progress >= 1) { c.state = 'larva'; c.progress = 0; c.fill = 0.5; c.history.push('Eclosão para larva'); }
        } else if (c.state === 'larva') {
          c.progress += bioRate * 0.9;
          if (c.progress >= 1) { c.state = 'pupa'; c.progress = 0; c.fill = 0.75; c.history.push('Transição para pupa'); }
        } else if (c.state === 'pupa') {
          c.progress += bioRate * 1.1;
          if (c.progress >= 1) { c.state = 'capped_brood'; c.progress = 0; c.fill = 0.92; c.history.push('Cria operculada'); }
        } else if (c.state === 'capped_brood') {
          c.progress += bioRate * 0.75;
          if (c.progress >= 1) {
            c.state = 'cleaning';
            c.progress = 0;
            c.fill = 0;
            c.history.push('Abelha adulta emergiu');
            this._spawnBeeFromCell(state, f.id, c.index, rng);
          }
        }
      }
    }

    // Colony metabolism & natural aging
    const metab = state.agents.length * dt * 0.0022;
    this.cellHelpers.consumeHoney(state, metab);

    for (let i = state.agents.length - 1; i >= 0; i--) {
      const a = state.agents[i];
      a.age += dt * 0.03;
      if (a.role !== 'queen' && a.age > 45 && state.agents.length > 14 && rng() < 0.02) {
        state.agents.splice(i, 1);
      }
    }
  }

  _spawnBeeFromCell(state, frameId, cellIndex, rng) {
    if (state.agents.length >= SIM_CONFIG.maxBees) return;
    const id = state.nextAgentId++;
    const role = rng() < 0.08 ? 'drone' : 'nurse';
    state.agents.push({
      id,
      name: role === 'drone' ? `Zangão-${id}` : `Apis-${String(id).padStart(2, '0')}`,
      role,
      age: 0,
      phase: 'idle',
      targetPlot: -1,
      targetCell: null,
      t: 0,
      energy: 1.0,
      nectarCargo: 0,
      pollenCargo: 0,
      pos: [-1.8 + (frameId - 1) * 0.78, 1.38, 0.2],
      vel: [0, 0, 0],
      yaw: 0,
      roll: 0,
      pitch: 0,
      tasksDone: 0,
    });
    state.stats.beesEmerged = (state.stats.beesEmerged || 0) + 1;
    this.bus?.emit('bee:emerged', { id, role });
  }

  _stepSecondary(state, dt, daylight, w) {
    for (const s of state.secondary) {
      s.phase += dt * 2.5;
      if (s.kind === 'butterfly' || s.kind === 'dragonfly') {
        const active = daylight > 0.15 && w.rain < 0.3;
        const speed = active ? (s.kind === 'dragonfly' ? 1.3 : 0.65) : 0.05;
        s.pos[0] += Math.cos(s.phase * 0.4) * speed * dt;
        s.pos[2] += Math.sin(s.phase * 0.33) * speed * dt;
        s.pos[1] = (active ? 0.65 : 0.25) + Math.sin(s.phase * 1.8) * 0.18;
      } else if (s.kind === 'bird') {
        s.pos[0] += s.vel[0] * dt;
        s.pos[2] += s.vel[2] * dt;
        if (s.pos[0] < -14) s.pos[0] = 14;
      } else if (s.kind === 'ant' || s.kind === 'beetle') {
        s.pos[0] += Math.cos(s.phase * 0.25) * 0.12 * dt;
        s.pos[2] += Math.sin(s.phase * 0.22) * 0.12 * dt;
      }
    }
  }

  _recordTelemetry(state) {
    const m = this.getMetrics(state);
    state.telemetry.push({
      time: state.time,
      dayTime: state.dayTime,
      population: state.agents.length,
      honeyReserve: m.cappedHoney + m.ripeningHoney,
      ripeningNectar: m.ripeningHoney,
      pollenReserve: m.pollen,
      broodCount: m.broodCount,
      visits: state.visits,
      pollinations: state.pollinations,
      hiveTemp: state.hiveTemp,
      ambientTemp: state.ambientTemp,
      flowerDiversity: m.flowerDiversity,
    });
    if (state.telemetry.length > 240) state.telemetry.shift();
  }

  getMetrics(state) {
    let cappedHoney = 0, ripeningHoney = 0, pollen = 0, broodCount = 0, capacity = 0;
    for (const f of state.frames) {
      if (!f.active) continue;
      capacity += SIM_CONFIG.cellsPerFrame;
      for (const c of f.cells) {
        if (c.state === 'capped_honey') cappedHoney += c.fill;
        else if (c.state === 'nectar' || c.state === 'ripening_honey') ripeningHoney += c.fill;
        else if (c.state === 'pollen') pollen += c.fill;
        else if (c.state === 'egg' || c.state === 'larva' || c.state === 'pupa' || c.state === 'capped_brood') broodCount++;
      }
    }
    return {
      activeFrames: state.frames.filter((f) => f.active).length,
      capacity,
      cappedHoney,
      ripeningHoney,
      totalHoney: cappedHoney + ripeningHoney,
      pollen,
      broodCount,
      flowerDiversity: new Set(state.flowers.map((f) => f.type)).size,
      flyingBees: state.agents.filter((a) => !['idle', 'walk_comb', 'feed_brood', 'build_wax', 'clean_cell', 'fan_hive', 'guard_entry', 'waggle_dance'].includes(a.phase)).length,
    };
  }

  cellHelpers = {
    totalHoney(state) {
      let s = 0;
      for (const f of state.frames) if (f.active) for (const c of f.cells) if (c.state === 'capped_honey' || c.state === 'ripening_honey' || c.state === 'nectar') s += c.fill;
      return s;
    },
    totalPollen(state) {
      let s = 0;
      for (const f of state.frames) if (f.active) for (const c of f.cells) if (c.state === 'pollen') s += c.fill;
      return s;
    },
    findCellByStates(state, states) {
      for (const f of state.frames) {
        if (!f.active) continue;
        for (const c of f.cells) if (states.includes(c.state)) return c;
      }
      return null;
    },
    findCellForNectar(state) {
      for (const f of state.frames) {
        if (!f.active) continue;
        for (const c of f.cells) {
          if ((c.state === 'nectar' || c.state === 'ripening_honey') && c.fill < 0.95) return c;
        }
      }
      return this.findCellByStates(state, ['empty']);
    },
    depositNectar(state, amount) {
      let rem = amount;
      for (const f of state.frames) {
        if (!f.active) continue;
        for (const c of f.cells) {
          if (rem <= 1e-5) return 0;
          if (c.state === 'nectar' || c.state === 'ripening_honey' || c.state === 'empty') {
            if (c.state === 'empty') { c.state = 'nectar'; c.moisture = 0.78; c.fill = 0; }
            const add = Math.min(rem, 1.0 - c.fill);
            if (add > 0) {
              c.moisture = (c.moisture * c.fill + 0.78 * add) / (c.fill + add);
              c.fill += add;
              rem -= add;
            }
          }
        }
      }
      return rem;
    },
    depositPollen(state, amount) {
      let rem = amount;
      for (const f of state.frames) {
        if (!f.active) continue;
        for (const c of f.cells) {
          if (rem <= 1e-5) return 0;
          if (c.state === 'pollen' || c.state === 'empty') {
            if (c.state === 'empty') { c.state = 'pollen'; c.fill = 0; }
            const add = Math.min(rem, 1.0 - c.fill);
            c.fill += add;
            rem -= add;
          }
        }
      }
      return rem;
    },
    consumeHoney(state, amount) {
      let rem = amount;
      for (const f of state.frames) {
        if (!f.active) continue;
        for (let i = f.cells.length - 1; i >= 0; i--) {
          const c = f.cells[i];
          if (rem <= 1e-5) return;
          if (c.state === 'ripening_honey' || c.state === 'nectar' || c.state === 'capped_honey') {
            const take = Math.min(rem, c.fill);
            c.fill -= take;
            rem -= take;
            state.ledger.honeyConsumed += take;
            if (c.fill <= 0.02) { c.fill = 0; c.state = 'empty'; }
          }
        }
      }
    },
  };

  /**
   * Headless deterministic A/B comparison runner for the Scientific Lab.
   */
  runExperiment(baseState, overrides = {}, steps = 3600) {
    const simState = JSON.parse(JSON.stringify(baseState));
    Object.assign(simState, overrides);
    const localEngine = new SimulationEngine(null);
    for (let i = 0; i < steps; i++) {
      localEngine.step(simState, SIM_CONFIG.dt);
    }
    return {
      metrics: localEngine.getMetrics(simState),
      visits: simState.visits,
      pollinations: simState.pollinations,
      population: simState.agents.length,
      ledger: simState.ledger,
      telemetry: simState.telemetry,
    };
  }
}
