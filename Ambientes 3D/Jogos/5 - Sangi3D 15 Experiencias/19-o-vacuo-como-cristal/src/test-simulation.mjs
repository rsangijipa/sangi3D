// Teste numérico do modelo (Node puro, sem THREE).
// Uso: node src/test-simulation.mjs
import assert from 'node:assert/strict';
import {
  createSimulation, integratePath, KAPPA, STAR_RADIUS,
} from './simulation.js';

const TOL = 1e-6;

// 1. Curva do analisador obedece Malus: I(θ) = ½(1 + D·cos(2(θ − θmax))).
const sim = createSimulation();
sim.setPreset('inicial');
sim.set({ analyzer: 20 });
const m = sim.measure();
{
  const D = m.polarization, thMax = m.dominant;
  for (const p of sim.curve(65)) {
    const expected = 0.5 * (1 + D * Math.cos(2 * (p.deg - thMax) * Math.PI / 180));
    assert.ok(Math.abs(p.value - expected) < 1e-4,
      `Malus falhou em ${p.deg}°: ${p.value} vs ${expected}`);
  }
  assert.ok(D > 0.2 && D <= 1, `contraste do preset inicial deve ser visível (D=${D.toFixed(3)})`);
}

// 2. Campo zero ⇒ curva plana em 0,5 e Q=U=δ=0.
sim.set({ fieldOn: false, fieldMagnitude: 0 });
for (const p of sim.curve(33)) assert.ok(Math.abs(p.value - 0.5) < TOL, 'campo zero deve dar curva plana');
const mOff = sim.measure();
assert.ok(mOff.polarization < TOL && Math.abs(mOff.delta) < TOL, 'campo zero: Q=U=δ=0');

// 3. Referência analítica: dipolo ⊥ ao raio tem fator de dipolo = 1 em todo o caminho.
{
  const state = { fieldOn: true, fieldMagnitude: 0.5, dipoleAz: 0, dipoleElev: 90, obsAz: 0, obsElev: 0, obsDist: 40, analyzer: 0 };
  const obs = { x: 40, y: 0, z: 0 };
  const u = { x: 1, y: 0, z: 0 };
  const L0 = 40 - STAR_RADIUS;
  let ref = 0; const N = 4000;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const r = 40 - t * L0;
    ref += KAPPA * 0.5 * Math.pow(STAR_RADIUS / r, 3) * (L0 / N);
  }
  const got = integratePath(state, u, obs, 96, {});
  assert.ok(Math.abs(got.delta - ref) < Math.max(1e-3, ref * 0.05),
    `δ numérico ${got.delta.toFixed(4)} vs referência ${ref.toFixed(4)}`);
}

// 4. Presets e 1000 alterações aleatórias sem NaN.
const rnd = (() => { let s = 42; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; })();
sim.setPreset('extremo');
for (let i = 0; i < 1000; i++) {
  sim.set({
    fieldMagnitude: rnd(), dipoleAz: rnd() * 360, dipoleElev: rnd() * 176 - 88,
    obsAz: rnd() * 360, obsElev: rnd() * 75 - 30, obsDist: 26 + rnd() * 60, analyzer: rnd() * 180,
  });
  if (i % 3 === 0) sim.setPreset(['inicial', 'contraste', 'extremo'][(rnd() * 3) | 0]);
  const mm = sim.measure();
  for (const key of Object.keys(mm)) {
    assert.ok(Number.isFinite(mm[key]), `leitura ${key} virou NaN em i=${i}`);
  }
  for (const p of sim.curve(9)) assert.ok(Number.isFinite(p.value), 'curva NaN');
}

// 5. Reset restaura o estado do preset inicial.
const fresh = createSimulation();
sim.reset(false);
assert.deepEqual({ ...sim.state }, { ...fresh.state });

console.log('OK simulação: Malus, campo zero, δ analítico, 1000 alterações sem NaN, reset.');
