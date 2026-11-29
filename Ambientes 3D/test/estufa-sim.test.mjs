import assert from 'node:assert/strict';
import {
  makeGarden,
  createAgent,
  advanceSimulation,
  validateState,
  migrateState,
  runSelfDiagnosis,
  computeCarryingCapacity
} from '../Jogos/1 - Jogos HTML/estufa-das-borboletas/src/sim/EcosystemSimulation.js';
import { interpolateTimeAtmosphere, stepMicroclimate } from '../Jogos/1 - Jogos HTML/estufa-das-borboletas/src/sim/WeatherSystem.js';
import { createFlightBody, stepFlightPhysics, CONSERVATORY_BOUNDS } from '../Jogos/1 - Jogos HTML/estufa-das-borboletas/src/sim/FlightPhysics.js';
import { ButterflyBehaviorSystem } from '../Jogos/1 - Jogos HTML/estufa-das-borboletas/src/sim/ButterflyBehaviorSystem.js';

// 1. Autodiagnóstico e migração v1 -> v2
const diag = runSelfDiagnosis();
assert.equal(diag.ok, true, diag.message);

// 2. Presets e capacidade de suporte
const demo = makeGarden('demo');
assert.equal(validateState(demo), true);
assert.equal(demo.plants.length, 12);
assert.ok(computeCarryingCapacity(demo) >= 6);

const empty = makeGarden('empty');
assert.equal(empty.agents.length, 0);
assert.equal(empty.plants.filter(Boolean).length, 0);

// 3. Metamorfose completa em 4 estágios (Danaus plexippus)
const sim = makeGarden('empty');
sim.plants[0] = { type: 'milk', age: 8, nectar: 60, herbivory: 0, soilMoisture: 0.7, seed: 930 };
sim.agents = [createAgent(1, 0, 0, 0, 'monarch', 1)];
sim.nextId = 2;

advanceSimulation(sim, 4.2);
assert.equal(sim.agents[0].stage, 1, 'Deve eclodir para lagarta');
assert.ok(sim.plants[0].herbivory > 0, 'Lagarta deve deixar marcas de herbivoria');

advanceSimulation(sim, 10.5);
assert.equal(sim.agents[0].stage, 2, 'Deve empupar para crisálida');

advanceSimulation(sim, 10.0);
assert.equal(sim.agents[0].stage, 3, 'Deve emergir como borboleta adulta');

// 4. Clima e atmosfera solar
const dawn = interpolateTimeAtmosphere(6.0);
const noon = interpolateTimeAtmosphere(12.5);
assert.ok(noon.lightLevel > dawn.lightLevel);

const env = { ...demo.env, weather: 'tropical_rain', autoWeather: false };
stepMicroclimate(env, 0.2, () => 0.5);
assert.ok(env.humidity > 0.75, 'Chuva tropical deve elevar a umidade interna');

// 5. Física de voo e contenção dentro da estufa
const body = createFlightBody(10, 10, 10, 0);
for (let i = 0; i < 60; i++) {
  stepFlightPhysics(body, { x: 0, y: 2, z: 0 }, { maxSpeed: 1.4, flapHz: 10, glideRatio: 0.2, windStrength: 0.3, time: i * 0.016 }, 0.016);
}
assert.ok(body.pos.x <= CONSERVATORY_BOUNDS.maxX && body.pos.x >= CONSERVATORY_BOUNDS.minX);
assert.ok(body.pos.y <= CONSERVATORY_BOUNDS.maxY && body.pos.y >= CONSERVATORY_BOUNDS.minY);
assert.ok(body.pos.z <= CONSERVATORY_BOUNDS.maxZ && body.pos.z >= CONSERVATORY_BOUNDS.minZ);

// 6. Sistema comportamental autônomo
const behav = new ButterflyBehaviorSystem();
const anchors = [{ key: 'fl_0', kind: 'flower', bedIndex: 0, x: -2.15, y: 1.3, z: -2.65, bendImpulse: 0 }];
behav.update(demo, anchors, 0.05, 1.0);
assert.ok(behav.agents.size > 0);

console.log('✅ Todas as verificações automatizadas de simulação, clima, voo e comportamento passaram!');
