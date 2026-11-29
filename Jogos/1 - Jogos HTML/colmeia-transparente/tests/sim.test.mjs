import assert from 'node:assert/strict';
import { SIM_CONFIG } from '../src/core/Config.js';
import { EventBus } from '../src/core/EventBus.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { SimulationEngine, createInitialState } from '../src/sim/SimulationEngine.js';
import { MissionSystem } from '../src/sim/MissionSystem.js';

// Mock localStorage for Node
globalThis.localStorage = {
  _data: {},
  getItem(k) { return this._data[k] ?? null; },
  setItem(k, v) { this._data[k] = String(v); },
};

const bus = new EventBus();
const sim = new SimulationEngine(bus);
const save = new SaveManager();
const missions = new MissionSystem(bus);

// 1. Test presets & initial state integrity
for (const preset of ['demo', 'empty', 'meadow', 'scarce']) {
  const s = createInitialState(preset);
  assert.equal(s.schemaVersion, 2);
  assert.equal(s.frames.length, 3);
  assert.equal(s.frames[0].cells.length, 48);
  assert.ok(s.agents.length >= 12);
}
console.log('PASS: Presets & initial state integrity');

// 2. Test empty preset stays empty
{
  const e = createInitialState('empty');
  for (let i = 0; i < 600; i++) sim.step(e, SIM_CONFIG.dt);
  const m = sim.getMetrics(e);
  assert.equal(m.capacity, 0);
  assert.equal(m.totalHoney, 0);
  assert.equal(e.visits, 0);
}
console.log('PASS: Empty preset invariant');

// 3. Test deterministic soak (18,000 steps = 5 min simulated)
{
  const a = createInitialState('meadow');
  const b = createInitialState('meadow');
  for (let i = 0; i < 18000; i++) {
    sim.step(a, SIM_CONFIG.dt);
    sim.step(b, SIM_CONFIG.dt);
  }
  assert.equal(a.visits, b.visits);
  assert.equal(a.pollinations, b.pollinations);
  assert.ok(a.visits > 10, `Expected >10 visits, got ${a.visits}`);
  assert.ok(a.ledger.nectarCollected > 0);
  const m = sim.getMetrics(a);
  assert.ok(m.totalHoney <= m.capacity + 1e-6);
  assert.ok(Number.isFinite(a.hiveTemp) && a.hiveTemp > 20 && a.hiveTemp < 42);
}
console.log('PASS: Deterministic soak & mass-balance bounds');

// 4. Test schemaVersion 1 -> 2 migration
{
  const v1 = {
    schemaVersion: 1,
    preset: 'demo',
    frames: [
      { id: 0, active: true, reserve: 14.5 },
      { id: 1, active: true, reserve: 5.0 },
      { id: 2, active: false, reserve: 0 },
    ],
    flowers: [{ id: 0, type: 0, nectar: 4.5 }, { id: 1, type: 2, nectar: 3.0 }],
    visits: 22,
    jars: 1,
    time: 45,
    seed: 1937,
    agents: Array.from({ length: 12 }, (_, i) => ({ id: i, phase: 'idle', target: -1, t: 0, cargo: 0 })),
  };
  const v2 = save.validateAndMigrate(v1);
  assert.equal(v2.schemaVersion, 2);
  assert.equal(v2.migratedFrom, 1);
  assert.equal(v2.visits, 22);
  assert.equal(v2.jars, 1);
  assert.equal(v2.frames[0].cells.length, 48);
}
console.log('PASS: Schema v1 -> v2 migration');

// 5. Test Undo/Redo & CSV export
{
  const s = createInitialState('demo');
  save.pushUndo(s);
  s.visits = 99;
  const undone = save.undo(s);
  assert.equal(undone.visits, 0);
  const redone = save.redo(undone);
  assert.equal(redone.visits, 99);

  for (let i = 0; i < 600; i++) sim.step(s, SIM_CONFIG.dt);
  const csv = save.toCSV(s.telemetry);
  assert.ok(csv.includes('time,dayTime,population'));
}
console.log('PASS: Undo/Redo & CSV export');

// 6. Test MissionSystem & A/B Experiment runner
{
  const s = createInitialState('meadow');
  const mInfo = missions.evaluate(s);
  assert.equal(mInfo.progress.length, 8);
  const ab = sim.runExperiment(s, { weather: 'windy' }, 1200);
  assert.ok(ab.metrics.capacity > 0);
}
console.log('PASS: MissionSystem (8 chapters) & A/B Experiment runner');
