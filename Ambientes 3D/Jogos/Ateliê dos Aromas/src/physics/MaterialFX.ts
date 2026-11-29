// Station material behaviour on top of GranularSystem (GDD §5.3–5.8):
// dosed grains fall into the mortar, the pestle fragments them, the sieve
// separates by size, drops are absorbed by the dough, the cone burns down and
// sheds ash. Purely visual/physical — lot logic never depends on it.
import { G as GState, now } from '../core/state.js';
import { color } from '../data/catalog.js';
import { colliders, impulse, particles, removeWhere, spawn, type Collider, type Particle } from './GranularSystem';
import { sfx } from '../audio/Sound';
import { bus } from '../core/EventBus';
import { clock as gameClock } from '../core/GameClock';
import { burnProgress } from '../gameplay/StationQuality';

// Gold sparkle burst over the counter when a customer is happy with the delivery.
bus.on('batch:completed', ({ ok, final }) => {
  if (!ok || !final) return;
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, s = 0.3 + Math.random() * 0.6;
    spawn({ x: -1.3, y: 1.15, z: 2.62, vx: Math.cos(a) * s, vy: 2 + Math.random() * 1.2, vz: Math.sin(a) * s, r: 0.012, c: Math.random() < 0.5 ? '#f2d36b' : '#fff1b8', kind: 'drop', life: 1.4 });
  }
});

const G = GState as any;
type V3 = [number, number, number];

const MORTAR = { x: -0.7, y: 1.583, z: 0.42, R: 0.313, rim: 1.56 };
const SIEVE = { x: 0.48, y: 1.5, z: 0.22, R: 0.26, hole: 0.016 };
const BOWL = { x: 0.48, y: 1.576, z: 0.22, R: 0.316, rim: 1.45 };
const DOUGH = { x: -0.7, y: 1.36, z: 0.42, r: 0.17 };
/** Water jug resting on the bench, and the axis it tips around to pour on the dough. */
export const JUG: V3 = [-0.25, 1.18, 0.62];
const toDough = [DOUGH.x - JUG[0], DOUGH.z - JUG[2]], tl = Math.hypot(toDough[0], toDough[1]);
export const JUG_AXIS: V3 = [toDough[1] / tl, 0, -toDough[0] / tl];
const GRAINS_PER_UNIT = 4;
const MAX_GRAINS = 220;

export const fx = {
  pestleTip: [-0.7, 1.36, 0.42] as V3,
  pestleTop: [-0.6, 1.8, 0.42] as V3,
  angle: 0,
  squash: 0,
  burnP: 0,
  sieveShake: 0,
  /** Pointer-driven pestle position (see gameplay/Tools.ts). */
  manual: null as null | { x: number; z: number; until: number },
  pouring: false,
  pourTilt: 0,
  jugLevel: 1,
  /** Cone press progress 0..1 while held, -1 when idle. */
  press: -1,
};
let pourTimer = 0;

let lastBatch = -1;
let lastStep = -1;
let lastWater = 0;
let lastOil = false;
let ashTimer = 0;
const pendingDrops: Array<{ at: number; c: string }> = [];
let clock = 0;

// Hydration belongs to the game clock, independent of particle budget and FPS.
gameClock.every(1 / 30, (dt) => {
  const S = G.S;
  if (!S || !fx.pouring || G.tab !== 'Bancada' || S.step !== 3 || S.campaign?.result) return;
  S.water = Math.min(100, S.water + dt * 15);
});

const pestle: Collider = {
  type: 'sphere', x: 0, y: 0, z: 0, r: 0.05, enabled: false,
  onHit: (p) => grind(p),
};
const dough: Collider = {
  type: 'sphere', x: DOUGH.x, y: DOUGH.y, z: DOUGH.z, r: DOUGH.r, enabled: false,
  absorb: (p) => {
    if (p.kind !== 'drop') return false;
    fx.squash = Math.min(0.35, fx.squash + 0.05);
    return true;
  },
};
colliders.push(
  { type: 'plane', y: 0 },
  { type: 'bowl', ...MORTAR },
  { type: 'sieve', ...SIEVE },
  { type: 'bowl', ...BOWL },
  { type: 'top', y: 1.1, minx: -3.2, maxx: -2.55, minz: -0.05, maxz: 0.55 },
  { type: 'top', y: 0.215, minx: 1.28, maxx: 3.0, minz: 1.83, maxz: 2.77 },
  pestle,
  dough,
);

const isSolid = (p: Particle) => p.kind === 'grain' || p.kind === 'powder';

/** Smallest particle radius the grinding can reach for the current progress. */
const targetRadius = () => Math.max(0.006, 0.02 - 0.0014 * G.S.work);

function grind(p: Particle) {
  if (G.S.step !== 1 || !isSolid(p) || G.shake < 0.03) return;
  if (p.r <= targetRadius() || Math.random() > 0.25) return;
  const solid = particles.filter(isSolid).length;
  p.r *= 0.75;
  p.kind = 'powder';
  if (solid < MAX_GRAINS) spawn({ x: p.x + 0.01, y: p.y + 0.01, z: p.z, r: p.r, c: p.c, kind: 'powder', tag: p.tag });
}

function spawnGrain(tag: string, y: number) {
  const a = Math.random() * Math.PI * 2, r = Math.random() * 0.12;
  spawn({ x: MORTAR.x + Math.cos(a) * r, y, z: MORTAR.z + Math.sin(a) * r, r: 0.018 + Math.random() * 0.006, c: color(tag), kind: 'grain', tag });
}

/** Keep one particle group per dosed unit while dosing. */
function reconcileDose(instant: boolean) {
  const amount = G.S.amount as Record<string, number>;
  for (const [tag, q] of Object.entries(amount)) {
    const want = Math.min(q * GRAINS_PER_UNIT, 40);
    const have = particles.filter((p) => p.tag === tag && isSolid(p));
    for (let i = have.length; i < want; i++) spawnGrain(tag, instant ? 1.34 + Math.random() * 0.06 : 1.75 + Math.random() * 0.15);
    for (let i = want; i < have.length; i++) particles.splice(particles.indexOf(have[i]), 1);
  }
  removeWhere((p) => isSolid(p) && !amount[p.tag ?? '']);
}

function moveToSieve() {
  for (const p of particles) {
    if (!isSolid(p)) continue;
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.18;
    p.x = p.px = SIEVE.x + Math.cos(a) * r;
    p.z = p.pz = SIEVE.z + Math.sin(a) * r;
    p.y = p.py = SIEVE.y + 0.05 + Math.random() * 0.1;
  }
}

export function burnTip(): V3 {
  const h = 1 - fx.burnP;
  if (G.S.shape === 'Vareta') return [-2.88 + 0.28 * h, 1.16 + 0.6 * h, 0.25];
  return [-2.88, 1.17 + (G.S.shape === 'Cone' ? 0.28 : 0.19) * h, 0.25];
}

/** Advance station effects; call once per rendered frame. */
export function updateFX(dt: number) {
  const S = G.S;
  clock += dt;
  const energy = G.shake || 0;
  if (S.batchId !== lastBatch) {
    removeWhere((p) => p.kind !== 'ash');
    pendingDrops.length = 0;
    ashTimer = 0;
    lastBatch = S.batchId;
    lastStep = -1;
    fx.burnP = 0;
  }
  if (S.step !== lastStep) {
    if (S.step === 2 && lastStep === 1) moveToSieve();
    if (S.step >= 3) removeWhere(isSolid);
    if (S.step !== 6) fx.burnP = 0;
    if (S.step <= 1 && lastStep === -1) reconcileDose(true);
    if (S.step === 2 && lastStep === -1) {
      reconcileDose(true);
      for (const p of particles) if (isSolid(p)) p.r *= 0.6;
      moveToSieve();
    }
    lastWater = S.water;
    lastOil = S.oil;
    lastStep = S.step;
  }
  // Dosing: grains pour in as units are added or removed.
  if (S.step === 0) reconcileDose(false);

  // Grinding: the pestle orbits the mortar wall; faster while the player works.
  pestle.enabled = S.step === 1;
  fx.angle += dt * (1.2 + energy * 45);
  const reach = 0.06 + Math.min(0.1, energy * 0.6);
  let tip: V3 = [MORTAR.x + Math.cos(fx.angle) * reach, 1.35 + Math.sin(fx.angle * 2) * 0.01, MORTAR.z + Math.sin(fx.angle) * reach];
  if (fx.manual && performance.now() < fx.manual.until) {
    tip = [fx.manual.x, 1.35, fx.manual.z];
    fx.angle = Math.atan2(tip[2] - MORTAR.z, tip[0] - MORTAR.x);
  }
  fx.pestleTip = tip;
  fx.pestleTop = [tip[0] - Math.cos(fx.angle) * 0.12, 1.82, tip[2] - Math.sin(fx.angle) * 0.12];
  Object.assign(pestle, { x: tip[0], y: tip[1], z: tip[2] });

  // Sieving: agitation shakes particles on the mesh and wears them down.
  fx.sieveShake = S.step === 2 ? energy : 0;
  if (S.step === 2 && energy > 0.05) {
    for (const p of particles) {
      if (!isSolid(p) || Math.abs(p.y - p.r - SIEVE.y) > 0.015) continue;
      const ox = p.x - SIEVE.x, oz = p.z - SIEVE.z;
      impulse(p, (Math.random() - 0.5) * 0.5 - ox * 2, 0.35, (Math.random() - 0.5) * 0.5 - oz * 2);
      if (Math.random() < 0.05) p.r *= 0.9;
    }
  }

  // Mixing: oil and water fall as drops into the dough, which wobbles.
  dough.enabled = S.step === 3;
  if (S.step === 3) {
    if (S.oil && !lastOil) for (let i = 0; i < 8; i++) pendingDrops.push({ at: clock + i * 0.12, c: '#d9b04a' });
    const dw = fx.pouring ? 0 : Math.round((S.water - lastWater) / 4);
    for (let i = 0; i < Math.min(dw, 12); i++) pendingDrops.push({ at: clock + i * 0.06, c: '#9cc4d4' });
    lastOil = S.oil;
    lastWater = S.water;
    fx.squash = Math.max(fx.squash, energy * 1.2);
  }
  // Pouring: the jug tips toward the dough and a stream of drops falls from the spout.
  fx.pourTilt += ((fx.pouring && S.step === 3 ? 1.15 : 0) - fx.pourTilt) * Math.min(1, dt * 8);
  fx.jugLevel = S.step === 3 ? Math.max(0, 1 - S.water / 100) : 1;
  if (fx.pouring && S.step === 3 && fx.pourTilt > 0.8 && fx.jugLevel > 0) {
    pourTimer += dt;
    while (pourTimer > 0.04) {
      pourTimer -= 0.04;
      if (Math.random() < 0.15) sfx.drip();
      const dx = DOUGH.x - JUG[0], dz = DOUGH.z - JUG[2];
      spawn({ x: JUG[0] + dx * 0.32, y: JUG[1] + 0.2, z: JUG[2] + dz * 0.32, vx: dx * 1.3, vy: 0.2, vz: dz * 1.3, r: 0.011, c: '#9cc4d4', kind: 'drop', tag: 'water', life: 2 });
    }
  }
  while (pendingDrops.length && pendingDrops[0].at <= clock) {
    const d = pendingDrops.shift()!;
    spawn({ x: DOUGH.x + 0.12 + (Math.random() - 0.5) * 0.03, y: 1.95, z: DOUGH.z - 0.08, r: 0.012, c: d.c, kind: 'drop', life: 4 });
  }
  fx.squash *= Math.pow(0.04, dt);

  // Test burn: the incense shortens and sheds ash onto the holder.
  if (S.step === 6 && S.burn && !S.campaign?.result) {
    const progress = burnProgress(S.burnAt, now());
    const sampleConsumed = S.shape === 'Vareta' ? .56 : S.shape === 'Cone' ? .40 : .46;
    fx.burnP = progress * sampleConsumed;
    ashTimer += dt;
    while (ashTimer > 0.45) {
      ashTimer -= 0.45;
      const [x, y, z] = burnTip();
      spawn({ x, y, z, vx: (Math.random() - 0.5) * 0.15, vy: 0.05, vz: (Math.random() - 0.5) * 0.15, r: 0.007 + Math.random() * 0.004, c: Math.random() < 0.3 ? '#8d8a83' : '#c9c4b8', kind: 'ash', life: 30 });
    }
  } else if (S.step !== 6) removeWhere((p) => p.kind === 'ash');
}
