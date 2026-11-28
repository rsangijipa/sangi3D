/**
 * BehaviorSystem.js — Hierarchical FSM + Utility AI + Waggle Dance communication.
 * Supports 9 castes/roles and 19 behavioral states.
 */
import { SIM_CONFIG, PLANT_SPECIES, WEATHER_TYPES } from '../core/Config.js';
import { GARDEN_PLOTS } from './Plots.js';

export function getCellWorldPos(frameId, cellIndex) {
  const fx = -1.8 + (frameId - 1) * 0.78;
  const row = Math.floor(cellIndex / 6);
  const col = cellIndex % 6;
  const cx = fx + (col - 2.5) * 0.102 + (row % 2 ? 0.025 : -0.025);
  const cy = 1.38 + (row - 3.5) * 0.146;
  const cz = 0.14 + 0.065;
  return [cx, cy, cz];
}

export class BehaviorSystem {
  constructor(flight, bus) {
    this.flight = flight;
    this.bus = bus;
  }

  stepAll(state, spatialHash, dt, rng, helpers) {
    const weather = WEATHER_TYPES[state.weather] || WEATHER_TYPES.clear;
    const isDay = state.dayTime >= 5.8 && state.dayTime <= 19.2;
    const canForage = isDay && weather.forageMult > 0.12 && state.ambientTemp >= 11;

    // Collect active dances for communication
    const dances = state.agents.filter((a) => a.phase === 'waggle_dance' && a.targetPlot >= 0);

    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      a.t += dt;
      a.energy = Math.max(0.1, a.energy - dt * (a.phase === 'idle' ? 0.001 : 0.0035));

      // Dynamic worker polyethism (flexible task switching based on colony needs)
      if (a.role !== 'queen' && a.role !== 'drone' && a.phase === 'idle' && a.t > 2.5) {
        this._evaluateUtilityRole(a, state, canForage, rng);
      }

      this._stepAgentFSM(a, state, spatialHash, dt, rng, canForage, dances, helpers);
    }
  }

  _evaluateUtilityRole(a, state, canForage, rng) {
    const hiveOverheat = state.hiveTemp > 35.6 || state.hiveHumidity > 68;
    const larvaeCount = helpersCount(state, 'larva');
    const nectarCells = helpersCount(state, 'nectar') + helpersCount(state, 'ripening_honey');
    const emptyCells = helpersCount(state, 'empty') + helpersCount(state, 'building');

    const scores = {
      fanner: hiveOverheat ? 4.5 : 0.4,
      nurse: larvaeCount > 0 ? 1.5 + larvaeCount * 0.25 : 0.3,
      receiver: nectarCells > 2 ? 1.2 + nectarCells * 0.1 : 0.5,
      builder: emptyCells < 12 ? 2.2 : 0.5,
      guard: 0.6,
      scout: canForage ? 0.9 : 0.05,
      forager: canForage ? 2.8 : 0.05,
    };

    // Age bias (younger = nurse/builder, older = guard/forager/scout)
    if (a.age < 10) { scores.nurse *= 1.8; scores.builder *= 1.5; scores.forager *= 0.4; }
    else if (a.age > 20) { scores.forager *= 1.7; scores.scout *= 1.4; scores.guard *= 1.3; }

    let totalW = 0;
    for (const k in scores) totalW += scores[k];
    let r = rng() * totalW;
    for (const k in scores) {
      r -= scores[k];
      if (r <= 0) { a.role = k; break; }
    }
  }

  _stepAgentFSM(a, state, spatialHash, dt, rng, canForage, dances, helpers) {
    const entry = SIM_CONFIG.hiveEntry;

    // 1. QUEEN BEHAVIOR
    if (a.role === 'queen') {
      if (a.phase === 'idle') {
        const cell = helpers.findCellByStates(state, ['empty', 'cleaning']);
        if (cell && state.time > 4 && helpers.totalHoney(state) > 3) {
          a.targetCell = { frameId: cell.frameId, index: cell.index };
          a.phase = 'walk_comb';
          a.t = 0;
        } else {
          const p = getCellWorldPos(1, 20 + (Math.floor(state.time) % 10));
          this.flight.stepAgent(a, p, 'comb', state, spatialHash, dt, rng);
        }
      } else if (a.phase === 'walk_comb') {
        const tc = a.targetCell;
        const p = tc ? getCellWorldPos(tc.frameId, tc.index) : getCellWorldPos(1, 24);
        const dist = this.flight.stepAgent(a, p, 'comb', state, spatialHash, dt, rng);
        if (dist < 0.03 || a.t > 5) {
          if (tc) {
            const c = state.frames[tc.frameId]?.cells[tc.index];
            if (c && (c.state === 'empty' || c.state === 'cleaning')) {
              c.state = 'egg';
              c.progress = 0;
              c.fill = 0.25;
              c.history.push(`Ovo depositado pela Rainha (${Math.floor(state.time)}s)`);
              a.tasksDone++;
            }
          }
          a.phase = 'idle';
          a.t = 0;
        }
      } else {
        a.phase = 'idle';
      }
      return;
    }

    // 2. DRONE BEHAVIOR
    if (a.role === 'drone') {
      if (a.phase === 'idle') {
        if (canForage && rng() < 0.015 && a.t > 6) {
          a.phase = 'explore';
          a.targetPos = [0.5 + (rng() - 0.5) * 4, 1.5 + rng() * 1.2, (rng() - 0.5) * 3];
          a.t = 0;
        } else {
          const p = getCellWorldPos(0, 10 + (a.id % 20));
          this.flight.stepAgent(a, p, 'comb', state, spatialHash, dt, rng);
        }
      } else if (a.phase === 'explore') {
        const dist = this.flight.stepAgent(a, a.targetPos || entry, 'cruise', state, spatialHash, dt, rng);
        if (dist < 0.3 || a.t > 8 || !canForage) { a.phase = 'return_hive'; a.t = 0; }
      } else {
        const dist = this.flight.stepAgent(a, entry, 'cruise', state, spatialHash, dt, rng);
        if (dist < 0.25 || a.t > 10) { a.phase = 'idle'; a.t = 0; }
      }
      return;
    }

    // 3. INTERNAL & ENTRANCE WORKER STATES
    if (a.phase === 'fan_hive') {
      const fanPos = [entry[0] + ((a.id % 3) - 1) * 0.2, entry[1] + 0.03, entry[2] + 0.08];
      this.flight.stepAgent(a, fanPos, 'comb', state, spatialHash, dt, rng);
      if (a.t > 5) { a.phase = 'idle'; a.t = 0; a.tasksDone++; }
      return;
    }

    if (a.phase === 'guard_entry') {
      const guardPos = [entry[0] + (a.id % 2 ? 0.28 : -0.28), entry[1] + 0.02, entry[2] + 0.14];
      this.flight.stepAgent(a, guardPos, 'comb', state, spatialHash, dt, rng);
      if (a.t > 6) { a.phase = 'idle'; a.t = 0; a.tasksDone++; }
      return;
    }

    if (a.phase === 'feed_brood' || a.phase === 'build_wax' || a.phase === 'clean_cell') {
      const tc = a.targetCell;
      const p = tc ? getCellWorldPos(tc.frameId, tc.index) : getCellWorldPos(0, 12);
      const dist = this.flight.stepAgent(a, p, 'comb', state, spatialHash, dt, rng);
      if (dist < 0.04 && a.t > 2.2) {
        if (tc) {
          const c = state.frames[tc.frameId]?.cells[tc.index];
          if (c) {
            if (a.phase === 'feed_brood' && c.state === 'larva') {
              c.progress = Math.min(1, c.progress + 0.18);
              helpers.consumeHoney(state, 0.04);
            } else if (a.phase === 'build_wax' && (c.state === 'building' || c.state === 'empty')) {
              c.state = 'empty';
              c.fill = 0;
              c.history.push('Alvéolo reparado/construído');
            } else if (a.phase === 'clean_cell' && c.state === 'cleaning') {
              c.state = 'empty';
              c.fill = 0;
            }
          }
        }
        a.phase = 'idle';
        a.t = 0;
        a.tasksDone++;
      }
      return;
    }

    if (a.phase === 'waggle_dance') {
      const p = getCellWorldPos(1, 18 + (a.id % 8));
      this.flight.stepAgent(a, p, 'comb', state, spatialHash, dt, rng);
      if (a.t > 4.2) {
        a.phase = 'idle';
        a.t = 0;
      }
      return;
    }

    // 4. IDLE -> PICK NEXT TASK
    if (a.phase === 'idle') {
      // Rest & recharge energy inside hive
      a.energy = Math.min(1, a.energy + dt * 0.08);
      const restPos = getCellWorldPos(a.id % Math.max(1, state.frames.filter(f => f.active).length), (a.id * 7) % 48);
      this.flight.stepAgent(a, restPos, 'comb', state, spatialHash, dt, rng);

      if (a.t < 1.1) return;

      if (a.role === 'fanner') { a.phase = 'fan_hive'; a.t = 0; return; }
      if (a.role === 'guard')  { a.phase = 'guard_entry'; a.t = 0; return; }
      if (a.role === 'nurse') {
        const c = helpers.findCellByStates(state, ['larva']);
        if (c) { a.targetCell = { frameId: c.frameId, index: c.index }; a.phase = 'feed_brood'; a.t = 0; return; }
      }
      if (a.role === 'builder') {
        const c = helpers.findCellByStates(state, ['building', 'cleaning']);
        if (c) {
          a.targetCell = { frameId: c.frameId, index: c.index };
          a.phase = c.state === 'cleaning' ? 'clean_cell' : 'build_wax';
          a.t = 0;
          return;
        }
      }

      // Foragers & Scouts
      if (canForage && (a.role === 'forager' || a.role === 'scout')) {
        // Check if there is storage capacity
        const freeCell = helpers.findCellForNectar(state);
        if (!freeCell && helpers.totalPollen(state) > 30) return;

        // Listen to waggle dance if no personal memory
        let chosenPlot = -1;
        if (dances.length && rng() < 0.55) {
          const d = dances[Math.floor(rng() * dances.length)];
          chosenPlot = d.targetPlot;
          a.phase = 'follow_route';
        } else {
          const candidates = state.flowers.filter((f) => f.stage === 'bloom' && (f.nectar >= 0.35 || f.pollen >= 0.35));
          if (candidates.length) {
            const weights = candidates.map((f) => {
              const sp = PLANT_SPECIES[f.type];
              const plot = GARDEN_PLOTS[f.id];
              const dist = Math.hypot(plot.pos[0] - entry[0], plot.pos[2] - entry[2]);
              return ((f.nectar * sp.nectarYield + f.pollen * sp.pollenYield) / (1 + dist * 0.25));
            });
            let sum = weights.reduce((x, y) => x + y, 0);
            let r = rng() * sum;
            const pick = candidates.find((_, idx) => (r -= weights[idx]) <= 0) || candidates[candidates.length - 1];
            chosenPlot = pick.id;
            a.phase = a.role === 'scout' ? 'explore' : 'seek_resource';
          }
        }

        if (chosenPlot >= 0) {
          a.targetPlot = chosenPlot;
          a.phase = 'takeoff';
          a.t = 0;
        }
      }
      return;
    }

    // 5. FORAGING FLIGHT PHASES
    const plot = GARDEN_PLOTS[a.targetPlot] || GARDEN_PLOTS[0];
    const flower = state.flowers.find((f) => f.id === a.targetPlot);
    const sp = flower ? PLANT_SPECIES[flower.type] : PLANT_SPECIES[0];
    const flowerTop = [plot.pos[0], 0.15 + sp.height * (flower?.growth || 1), plot.pos[2]];

    if (a.phase === 'takeoff') {
      const outEntry = [entry[0] + 0.15, entry[1] + 0.18, entry[2] + 0.45];
      const dist = this.flight.stepAgent(a, outEntry, 'cruise', state, spatialHash, dt, rng);
      if (dist < 0.25 || a.t > 1.5) {
        a.phase = a.role === 'scout' ? 'explore' : 'approach_flower';
        a.t = 0;
      }
    } else if (a.phase === 'explore' || a.phase === 'seek_resource' || a.phase === 'follow_route' || a.phase === 'approach_flower') {
      if (!flower || !canForage) {
        a.phase = 'return_hive';
        a.t = 0;
        return;
      }
      const dist = this.flight.stepAgent(a, flowerTop, 'cruise', state, spatialHash, dt, rng);
      if (dist < 0.28) {
        a.phase = 'land';
        a.t = 0;
      }
    } else if (a.phase === 'land') {
      const dist = this.flight.stepAgent(a, flowerTop, 'hover', state, spatialHash, dt, rng);
      if (dist < 0.12 || a.t > 1.1) {
        a.phase = (flower && flower.pollen > flower.nectar * 0.8 && rng() < 0.4) ? 'collect_pollen' : 'collect_nectar';
        a.t = 0;
      }
    } else if (a.phase === 'collect_nectar' || a.phase === 'collect_pollen') {
      this.flight.stepAgent(a, flowerTop, 'hover', state, spatialHash, dt, rng);
      if (a.t >= 0.85) {
        if (flower) {
          const nTake = Math.min(flower.nectar, 0.75 * sp.nectarYield);
          const pTake = Math.min(flower.pollen, 0.45 * sp.pollenYield);
          flower.nectar = Math.max(0, flower.nectar - nTake);
          flower.pollen = Math.max(0, flower.pollen - pTake);
          a.nectarCargo = nTake;
          a.pollenCargo = pTake;
          state.ledger.nectarCollected += nTake;
          state.ledger.pollenCollected += pTake;
          state.visits++;

          // Cross-pollination if carrying pollen from compatible or prior flower
          if (a.lastFlowerType !== undefined && a.lastFlowerType === flower.type && a.lastPlot !== flower.id) {
            flower.pollinatedCount++;
            state.pollinations++;
          }
          a.lastFlowerType = flower.type;
          a.lastPlot = flower.id;

          // Remember high-quality source for waggle dance
          a.lastQuality = (nTake + pTake) / 2.0;
        }
        a.phase = 'return_hive';
        a.t = 0;
      }
    } else if (a.phase === 'return_hive') {
      const approach = [entry[0], entry[1] + 0.08, entry[2] + 0.35];
      const dist = this.flight.stepAgent(a, approach, 'cruise', state, spatialHash, dt, rng);
      if (dist < 0.25) {
        a.phase = 'queue_entry';
        a.t = 0;
      }
    } else if (a.phase === 'queue_entry') {
      const dist = this.flight.stepAgent(a, entry, 'hover', state, spatialHash, dt, rng);
      if (dist < 0.16 || a.t > 1.2) {
        a.phase = 'transfer_nectar';
        a.t = 0;
      }
    } else if (a.phase === 'transfer_nectar') {
      const cell = helpers.findCellForNectar(state);
      const targetPos = cell ? getCellWorldPos(cell.frameId, cell.index) : getCellWorldPos(0, 20);
      const dist = this.flight.stepAgent(a, targetPos, 'comb', state, spatialHash, dt, rng);
      if (dist < 0.05 || a.t > 2.0) {
        // Deposit nectar into cell
        if (a.nectarCargo > 0) {
          const leftover = helpers.depositNectar(state, a.nectarCargo);
          if (leftover > 0) state.ledger.discarded += leftover;
          a.nectarCargo = 0;
        }
        // Deposit pollen into pollen cell
        if (a.pollenCargo > 0) {
          helpers.depositPollen(state, a.pollenCargo);
          a.pollenCargo = 0;
        }
        a.tasksDone++;

        // Perform waggle dance if source was rich
        if ((a.lastQuality || 0) > 0.65 && rng() < 0.65) {
          const p = GARDEN_PLOTS[a.targetPlot]?.pos || [2, 0, 0];
          a.danceAngle = Math.atan2(p[0] - entry[0], p[2] - entry[2]);
          a.phase = 'waggle_dance';
          a.t = 0;
          state.stats.dancesObserved = (state.stats.dancesObserved || 0) + 1;
          this.bus?.emit('bee:waggle', { beeId: a.id, plotId: a.targetPlot, angle: a.danceAngle });
        } else {
          a.phase = 'idle';
          a.t = 0;
        }
      }
    }
  }
}

function helpersCount(state, cellState) {
  let n = 0;
  for (const f of state.frames) {
    if (!f.active) continue;
    for (const c of f.cells) if (c.state === cellState) n++;
  }
  return n;
}
