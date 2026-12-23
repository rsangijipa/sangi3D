// Dynamic workshop objects use the same room coordinates as interaction and physics.
import { updateCustomers, drawCustomers } from '../animations/Customers';
import { drawAssistant } from '../gameplay/Assistant';
import { jarSlots, box, cyl, dynamic, lathe, leaf, olathe, stick } from './geometry.js';
import { G, R } from '../core/state.js';
import { names, color } from '../data/catalog.js';
import { JUG, JUG_AXIS, fx, updateFX, burnTip } from '../physics/MaterialFX';
import { PRESS_WINDOW } from '../gameplay/Tools';
import { plotPos, trayPos, stageOf } from '../gameplay/Greenhouse';
import { curingPieces } from '../physics/CuringPhysics';
import { particles } from '../physics/GranularSystem';
import { drawAvatar } from '../animations/avatar.js';
import { visibleJobs } from '../gameplay/garden.js';

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
export const prefersReducedMotion = () => motionPreference.matches;

const bedWood = '#7a5536';

function drawGarden() {
  G.S.plots.forEach((plot, i) => {
    const [x, z] = plotPos(i);
    box(x, 0, z, 0.44, 0.2, 0.44, bedWood, true);
    const dampness = Math.min(1, plot?.m ?? 0.45);
    box(x, 0.2, z, 0.402, 0.012, 0.387, dampness > 0.5 ? '#2f241b' : dampness > 0.2 ? '#4a3626' : '#7d6a50', true);
    if (!plot || plot.busy === 'sowing') return;
    const stage = stageOf(plot);
    const growth = plot.p;
    const dry = plot.m < 0.15;
    if (stage === 0) {
      lathe(x, 0.212, z, [[0, 0], [0.05, 0], [0, 0.025]], '#5a4330', true, 8);
      return;
    }
    const stems = stage < 2 ? 2 : stage < 3 ? 4 : stage < 4 ? 6 : 8;
    const foliage = dry ? '#9a9a5a' : growth < 1 ? '#7fa060' : '#5f8a4a';
    for (let k = 0; k < stems; k++) {
      const angle = k * 2.4;
      const height = 0.04 + growth * 0.3;
      stick([x, 0.21, z], [x + Math.cos(angle) * 0.04 * growth, 0.21 + height * (0.6 + 0.4 * ((k * 7) % 3) / 2), z + Math.sin(angle) * 0.04 * growth], 0.008 + growth * 0.006, '#4a6a3c', true, 4);
      leaf([x + Math.cos(angle) * 0.03 * growth, 0.21 + height * 0.7, z + Math.sin(angle) * 0.03 * growth], angle, dry ? -0.2 : 0.5, 0.04 + growth * 0.13, 0.02 + growth * 0.03, foliage, true);
    }
    if (stage < 5) return;
    const flower = ['Camomila', 'Calêndula'].includes(plot.h) ? '#f2d36b' : ['Rosa', 'Hibisco'].includes(plot.h) ? '#c4566a' : '#a689c9';
    for (let k = 0; k < 4; k++) {
      const angle = k * 1.57 + 0.4;
      lathe(x + Math.cos(angle) * 0.06, 0.25 + growth * 0.3, z + Math.sin(angle) * 0.06, [[0, 0], [0.025, 0.012], [0, 0.03]], flower, true, 6);
    }
  });
}

function drawDrying() {
  // The rack shows twelve trays; bigger chambers keep the rest out of sight.
  G.S.rack.slice(0, 12).forEach((tray, i) => {
    if (!tray) return;
    const [x, y, z] = trayPos(i);
    const shrink = 1 - tray.p * 0.35;
    const leafColor = tray.p < 0.5 ? '#6f9a52' : tray.p < 1 ? '#8c9a5a' : '#a0905a';
    for (let j = 0; j < Math.min(4, tray.q); j++) {
      stick([x, y, z + j * 0.28], [x + 0.05 * shrink, y + 0.02, z + j * 0.28 + 0.22 * shrink], 0.035 * shrink, leafColor, true, 5);
    }
  });
  for (const piece of curingPieces()) {
    const halfHeight = piece.shape === 'Vareta' ? 0.15 : 0.08;
    const { x, y, z, w } = piece.rot;
    const axis = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    const base = piece.pos.map((coord, i) => coord - axis[i] * halfHeight);
    if (piece.shape === 'Vareta') {
      olathe(base, piece.rot, [[0, 0], [0.02, 0], [0.02, 0.3], [0, 0.3]], '#86614a', true, 6);
    } else {
      const shape = piece.shape === 'Cone'
        ? [[0, 0], [0.06, 0], [0.045, 0.06], [0.02, 0.13], [0, 0.16]]
        : [[0, 0], [0.05, 0], [0.06, 0.05], [0.05, 0.12], [0, 0.16]];
      olathe(base, piece.rot, shape, '#9b6b48', true, 12);
    }
  }
}

function drawJarContents(room) {
  const required = Object.keys(R().items);
  const byQuantity = names.filter((name) => !required.includes(name))
    .sort((a, b) => (G.S.stock[b] || 0) - (G.S.stock[a] || 0));
  const ingredients = room === 'workshop' ? byQuantity.concat(required) : required.concat(byQuantity);
  jarSlots.filter((slot) => slot.room === room).forEach((jar, i) => {
    const ingredient = ingredients[i];
    const fill = room === 'market' ? jar.fill : Math.min(1, (G.S.stock[ingredient] || 0) / 20);
    if (fill <= 0) return;
    const height = jar.h * 0.62 * fill + 0.01;
    lathe(jar.x, jar.y + 0.01, jar.z, [[0, 0], [jar.r * 0.8, 0], [jar.r * 0.8, height], [jar.r * 0.5, height + 0.008], [0, height + 0.01]], room === 'market' ? jar.c : color(ingredient), true, 16);
  });
}

function drawPestle(active) {
  const tip = active ? fx.pestleTip : [-1.03, 1.22, -0.06];
  const top = active ? fx.pestleTop : [-0.54, 1.26, -0.11];
  stick(tip, top, 0.045, '#c6b89d', true, 12);
  if (!active) return;
  lathe(tip[0], tip[1] - 0.05, tip[2], [[0, 0], [0.045, 0.01], [0.055, 0.05], [0.04, 0.09], [0, 0.1]], '#bcb19a', true, 14);
}

function drawSieve(t, active) {
  const x = 0.48 + (active ? Math.sin(t * 0.06) * fx.sieveShake * 0.25 : 0);
  lathe(x, 1.47, 0.22, [[0.27, 0], [0.31, 0], [0.31, 0.06], [0.27, 0.06]], '#c0a26a', true, 24);
  for (let i = -5; i <= 5; i++) {
    const reach = Math.sqrt(0.0729 - (i * 0.044) ** 2);
    stick([x + i * 0.044, 1.495, 0.22 - reach], [x + i * 0.044, 1.495, 0.22 + reach], 0.004, '#6b6f63', true, 4);
    stick([x - reach, 1.494, 0.22 + i * 0.044], [x + reach, 1.494, 0.22 + i * 0.044], 0.003, '#7b7c6d', true, 4);
  }
}

function drawJug() {
  const tilt = fx.pourTilt;
  const axis = Math.sin(tilt / 2);
  const q = { x: JUG_AXIS[0] * axis, y: 0, z: JUG_AXIS[2] * axis, w: Math.cos(tilt / 2) };
  G.MAT = 'glass';
  olathe(JUG, q, [[0, 0], [0.092, 0], [0.113, 0.06], [0.113, 0.16], [0.076, 0.21], [0.079, 0.24], [0, 0.24]], '#d7e6ea', true, 18);
  G.MAT = '';
  const waterY = 0.035 + 0.11 * fx.jugLevel;
  if (fx.jugLevel > 0) olathe([JUG[0], JUG[1] + 0.005, JUG[2]], q, [[0, 0], [0.076, 0], [0.092, waterY], [0, waterY]], '#8fb9cc', true, 14);
  const width = 1 + fx.squash * 0.6;
  const height = 1 - fx.squash * 0.7;
  const dough = G.S.water > 70 ? '#5f5144' : G.S.water < 35 ? '#a88a62' : '#927453';
  lathe(-0.7, 1.29, 0.42, [[0, 0], [0.22 * width, 0], [0.25 * width, 0.08 * height], [0.15 * width, 0.15 * height], [0, 0.18 * height]], dough, true, 20);
}

function drawMolding() {
  if (G.S.shape === 'Cone') {
    const [min, max] = PRESS_WINDOW();
    const progress = Math.max(0, fx.press);
    const ready = progress >= min && progress <= max;
    lathe(-1.25, 1.18, 0.8, [[0, 0], [0.19, 0], [0.19, 0.065], [0.16, 0.075], [0.11, 0.035]], '#805a49', true, 18);
    lathe(-1.25, 1.26, 0.8, [[0.13, 0], [0.157, 0], [0.157, 0.008], [0.13, 0.008]], ready ? '#e3c36e' : '#a88f64', true, 24);
    if (fx.press >= 0) {
      lathe(-1.25, 1.215, 0.8, [[0, 0], [0.09, 0], [0.07, 0.08 * progress + 0.02], [0.03, 0.2 * progress + 0.03], [0, 0.26 * progress + 0.03]], ready ? '#c99c49' : '#9b6b48', true, 18);
    }
  }
  for (let i = 0; i < Math.ceil(G.S.work / 2); i++) {
    const x = -0.77 + i * 0.215;
    if (G.S.shape === 'Vareta') stick([x, 1.21, 0.28], [x, 1.21, 0.74], 0.03, '#78503b', true);
    else {
      const shape = G.S.shape === 'Cone'
        ? [[0, 0], [0.079, 0], [0.063, 0.08], [0.031, 0.16], [0, 0.217]]
        : [[0, 0], [0.06, 0], [0.085, 0.04], [0.09, 0.08], [0.07, 0.13], [0, 0.16]];
      lathe(x, 1.18, 0.54, shape, '#9b6b48', true);
    }
  }
}

function drawIncense() {
  const holder = G.S.holder;
  const holderColor = ['#98693e', '#b47750', '#9d9f99', '#568b83', '#c6c0a7', '#bca46b', '#47685c', '#a98257', '#6f766d', '#9c9d80'][holder];
  const x = -2.88, y = 1.045, z = 0.25;
  G.MAT = holder === 3 ? 'glass' : holder === 9 ? 'metal' : '';
  if (holder === 0 || holder === 5) box(x + 0.08, y, z, 0.62, 0.06, 0.16, holderColor, true);
  else if (holder === 2) box(x, y, z, 0.36, 0.12, 0.36, holderColor, true);
  else if (holder === 8) lathe(x, y, z, [[0, 0], [0.2, 0], [0.24, 0.06], [0.2, 0.1], [0, 0.08]], holderColor, true, 8);
  else if (holder === 9) lathe(x, y, z, [[0, 0], [0.18, 0], [0.18, 0.14], [0.17, 0.15], [0, 0.13]], holderColor, true, 24);
  else if (holder === 7) for (let i = 0; i < 4; i++) cyl(x + Math.cos(i * 1.57) * 0.1, y, z + Math.sin(i * 1.57) * 0.1, 0.05, 0.09, '#b8946a', true, 10);
  else lathe(x, y, z, [[0, 0], [0.16, 0], [0.24, 0.06], [0.27, 0.12], [0.25, 0.14], [0.2, 0.08], [0, 0.07]], holderColor, true, 28);
  G.MAT = '';

  const tip = burnTip();
  if (G.S.shape === 'Vareta') {
    stick([x, 1.16, z], [-2.6, 1.76, z], 0.008, '#c9b38a', true, 5);
    stick([x, 1.16, z], tip, 0.023, '#86614a', true);
  } else {
    const shape = G.S.shape === 'Cone'
      ? [[0, 0], [0.1, 0], [0.075, 0.1], [0.035, 0.21], [0, 0.28]]
      : [[0, 0], [0.07, 0], [0.1, 0.05], [0.1, 0.1], [0.075, 0.16], [0, 0.19]];
    lathe(x, 1.17, z, shape.map(([radius, h]) => [radius, h * (1 - fx.burnP)]), '#83593c', true, 20);
  }
  if (G.S.burn) lathe(tip[0], tip[1] - 0.03, tip[2], [[0, 0], [0.03, 0.01], [0.025, 0.035], [0, 0.045]], '#ff9851', true, 10);
}

export function particleInRoom(particle, room) {
  if (room === 'garden') return particle.kind === 'drop' && particle.x > 1.2 && particle.z > 1.6;
  if (room === 'market') return particle.kind === 'drop' && particle.x < -0.6 && particle.z > 1.8;
  if (room === 'workshop') return false;
  if (particle.kind === 'drop') return particle.z < 1.8;
  return true;
}

export function moving(t) {
  const dt = Math.min(0.1, (t - G.lastT) / 1000 || 0);
  G.lastT = t;
  dynamic.length = 0;
  updateCustomers(dt);
  updateFX(dt);

  const { room = 'bench', station = null } = G.location ?? {};
  const job = visibleJobs()[0];
  const jobRoom = job?.station === 'garden' ? 'garden'
    : job?.station === 'rack' || job?.kind === 'macerate' ? 'workshop'
      : job?.station === 'counter' ? 'market' : 'bench';
  if (job ? room === jobRoom : room === 'bench' && station == null) drawAvatar();

  if (room === 'garden') {
    drawGarden();
    drawAssistant();
  } else if (room === 'workshop') {
    drawDrying();
    drawJarContents(room);
  } else if (room === 'market') {
    drawCustomers();
    drawJarContents(room);
  } else {
    drawJarContents(room);
    if (station == null || station === 0 || station === 1) drawPestle(station === 1);
    if (station == null || station === 2) drawSieve(t, station === 2);
    if (station === 3) drawJug();
    if (station === 4) drawMolding();
    if (station === 6 || (station == null && G.S.step === 6)) drawIncense();
  }
  if (!G.three) {
    for (const particle of particles.filter((item) => particleInRoom(item, room)).slice(-160)) {
      box(particle.x, particle.y - particle.r, particle.z, particle.r * 2, particle.r * 2, particle.r * 2, particle.c, true);
    }
  }
}
