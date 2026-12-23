// The six showpieces. Each is modelled around its own origin, front to +z, exactly like the GLB that may replace it
// (rendering/heroModels.ts); the parts carry the piece name in `h` so they can be hidden once the GLB is in place.
import { G } from '../../core/state.js';
import { roomParts } from '../../rendering/geometry.js';
import { BRASS, cloth, clay, COPPER, CREAM, glass, glow, IRON, KRAFT, LAMP, metal, paper, SAGE, sheet, STEEL, stone, wood } from './shell.js';

/** Rows of drying cones on a board. */
export function cones(x, y, z, w, d, cols, rows, tone = '#8c5538') {
  for (let i = 0; i < cols * rows; i++) {
    clay.lathe(x - w / 2 + (i % cols + 0.5) * w / cols, y, z - d / 2 + (Math.floor(i / cols) + 0.5) * d / rows, [[0.032, 0], [0.02, 0.05], [0, 0.095]], tone, false, 7);
  }
}

function stall() {
  wood.box(0, 0.08, 0.05, 1.7, 0.7, 0.62, '#9c7048');
  for (let i = 0; i < 7; i++) wood.box(-0.72 + i * 0.24, 0.1, 0.375, 0.22, 0.66, 0.03, i % 2 ? '#a77a50' : '#b08a5c');
  wood.box(0, 0.78, 0.08, 1.8, 0.06, 0.74, '#b48756');
  for (const x of [-0.82, 0.82]) {
    wood.box(x, 0, -0.36, 0.08, 2.0, 0.08, '#7a5536');
    wood.box(x, 0, 0.36, 0.07, 1.68, 0.07, '#7a5536');
  }
  wood.box(0, 1.2, -0.34, 1.6, 0.04, 0.2, '#b48756');
  for (let i = 0; i < 9; i++) {
    const x = -0.8 + i * 0.2, tone = i % 2 ? CREAM : SAGE;
    cloth.stick([x, 1.98, -0.4], [x, 1.7, 0.42], 0.1, tone, false, 4);
    cloth.box(x, 1.5, 0.45, 0.2, 0.19, 0.02, tone);
  }
  for (const [x, z] of [[-0.62, 0.1], [0.62, 0.1]]) {
    wood.box(x, 0.84, z, 0.4, 0.13, 0.34, '#8a5f3c');
    wood.box(x, 0.95, z, 0.34, 0.03, 0.28, '#3b2a1d');
  }
}

function still() {
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
    clay.box(-0.54 + i * 0.2 + (j % 2) * 0.05, j * 0.14, 0, 0.185, 0.128, 0.66, ['#a8603e', '#b5654a', '#9c5840'][(i + j) % 3]);
  }
  metal.box(-0.24, 0.05, 0.335, 0.26, 0.24, 0.02, IRON);
  glow.box(-0.24, 0.07, 0.348, 0.18, 0.12, 0.01, '#ff9a4d');
  metal.lathe(-0.24, 0.42, 0, [[0, 0], [0.24, 0], [0.31, 0.12], [0.31, 0.3], [0.22, 0.44], [0.1, 0.5], [0.09, 0.6]], COPPER, false, 26);
  metal.lathe(-0.24, 0.72, 0, [[0.312, 0], [0.325, 0.02], [0.312, 0.04]], BRASS, false, 26);
  metal.lathe(-0.24, 1.0, 0, [[0.09, 0], [0.17, 0.09], [0.19, 0.2], [0.13, 0.33], [0.05, 0.41], [0, 0.42]], COPPER, false, 22);
  const neck = [[-0.24, 1.4, 0], [-0.05, 1.47, 0], [0.18, 1.36, 0], [0.4, 1.12, 0]];
  for (let i = 1; i < neck.length; i++) metal.stick(neck[i - 1], neck[i], 0.035 - i * 0.004, COPPER, false, 10);
  wood.lathe(0.42, 0, 0, [[0, 0], [0.2, 0], [0.22, 0.5], [0.23, 1.0], [0.19, 1.0], [0, 0.94]], '#8a5f3c', false, 20);
  for (const y of [0.14, 0.78]) metal.lathe(0.42, y, 0, [[0.224, 0], [0.238, 0.02], [0.226, 0.05]], BRASS, false, 20);
  for (let i = 0; i < 26; i++) {
    const a = i * 0.72, b = a + 0.72, y = 1.08 - i * 0.006;
    if (i < 10) metal.stick([0.42 + Math.cos(a) * 0.13, y, Math.sin(a) * 0.13], [0.42 + Math.cos(b) * 0.13, y - 0.006, Math.sin(b) * 0.13], 0.016, COPPER, false, 5);
  }
  metal.stick([0.42, 0.34, 0.2], [0.42, 0.28, 0.33], 0.018, COPPER, false, 7);
  glass.lathe(0.42, 0, 0.33, [[0, 0], [0.065, 0], [0.07, 0.12], [0.025, 0.18], [0.025, 0.25]], '#cfe3d6', false, 14);
  clay.lathe(0.42, 0.01, 0.33, [[0, 0], [0.056, 0], [0.058, 0.08], [0, 0.085]], '#d8b46a', false, 12);
}

function showcase() {
  wood.box(0, 0, 0, 1.56, 0.42, 0.56, '#5a4030');
  for (let i = 0; i < 3; i++) wood.box(-0.5 + i * 0.5, 0.06, 0.285, 0.44, 0.3, 0.02, '#6b4a33');
  metal.box(0, 0.42, 0, 1.6, 0.03, 0.6, BRASS);
  for (const x of [-0.78, 0.78]) for (const z of [-0.28, 0.28]) metal.box(x, 0.45, z, 0.03, 0.98, 0.03, BRASS);
  wood.box(0, 1.43, 0, 1.6, 0.07, 0.6, '#5a4030');
  glow.box(0, 1.415, 0.02, 1.4, 0.014, 0.1, LAMP);
  for (const y of [0.45, 0.78, 1.1]) wood.box(0, y, -0.02, 1.5, 0.025, 0.5, '#8a5f3c');
  wood.box(0, 0.45, -0.28, 1.54, 0.98, 0.02, '#6b4a33');
  sheet(0, 0.45, 0.285, 1.53, 0.98);
}

function curingCabinet() {
  wood.box(0, 0, 0, 1.2, 0.1, 0.66, '#3b2a1d');
  for (const x of [-0.57, 0.57]) wood.box(x, 0.1, 0, 0.06, 1.42, 0.66, '#8a5f3c');
  wood.box(0, 0.1, -0.31, 1.1, 1.42, 0.04, '#6b4a33');
  wood.box(0, 1.5, 0, 1.2, 0.1, 0.7, '#8a5f3c');
  for (let i = 0; i < 5; i++) {
    const y = 0.18 + i * 0.26;
    wood.box(0, y, 0, 1.08, 0.025, 0.56, '#c1a17c');
  }
  for (let i = 0; i < 4; i++) metal.box(-0.36 + i * 0.24, 1.53, 0.355, 0.17, 0.04, 0.01, IRON);
  for (const x of [-0.545, -0.015, 0.015, 0.545]) wood.box(x, 0.12, 0.335, 0.035, 1.36, 0.03, '#a77a50');
  for (const y of [0.12, 1.44]) wood.box(0, y, 0.335, 1.12, 0.045, 0.03, '#a77a50');
  for (const s of [-1, 1]) metal.box(s * 0.06, 0.72, 0.36, 0.022, 0.16, 0.025, BRASS);
  sheet(0, 0.15, 0.335, 1.08, 1.3);
}

function extruder() {
  for (const x of [-0.95, -0.3, 0.3, 0.95]) for (const z of [-0.26, 0.26]) metal.box(x, 0, z, 0.06, 0.58, 0.06, IRON);
  metal.box(-0.62, 0.16, 0, 0.9, 0.5, 0.7, SAGE);
  metal.box(0, 0.56, 0, 2.16, 0.08, 0.66, STEEL);
  metal.box(-0.72, 0.64, 0, 0.66, 0.34, 0.5, SAGE);
  metal.lathe(-0.74, 0.96, 0, [[0.07, 0], [0.1, 0.05], [0.29, 0.28], [0.3, 0.33], [0.27, 0.33], [0, 0.18]], STEEL, false, 22);
  metal.stick([-0.4, 0.8, 0], [-0.02, 0.8, 0], 0.11, STEEL, false, 18);
  metal.stick([-0.04, 0.8, 0], [0.04, 0.8, 0], 0.15, BRASS, false, 18);
  for (const z of [-0.06, 0, 0.06]) clay.stick([0.04, 0.72, z], [0.98, 0.7, z], 0.018, '#78503b', false, 6);
  cloth.box(0.54, 0.64, 0, 1.02, 0.045, 0.42, '#4d5a50');
  for (const s of [-1, 1]) metal.box(0.54, 0.62, s * 0.24, 1.06, 0.1, 0.03, STEEL);
  metal.box(-0.62, 0.3, 0.36, 0.42, 0.24, 0.02, IRON);
  for (let i = 0; i < 3; i++) glow.box(-0.74 + i * 0.12, 0.4, 0.372, 0.06, 0.06, 0.01, ['#a8d69a', LAMP, '#f0b27a'][i]);
}

function fairStand() {
  wood.box(0, 0, 0, 2.0, 0.1, 1.2, '#4a3426');
  metal.box(0, 0.1, 0, 1.94, 0.02, 1.14, BRASS);
  for (const x of [-0.92, 0.92]) {
    wood.box(x, 0.12, -0.5, 0.12, 1.86, 0.12, '#5a4030');
    metal.box(x, 1.98, -0.5, 0.16, 0.04, 0.16, BRASS);
  }
  wood.box(0, 0.12, -0.52, 1.74, 1.84, 0.06, SAGE);
  wood.box(0, 1.92, -0.44, 2.0, 0.2, 0.3, '#5a4030');
  metal.box(0, 1.98, -0.28, 1.5, 0.06, 0.02, BRASS);
  metal.lathe(0, 2.1, -0.44, [[0, 0], [0.1, 0], [0.04, 0.04], [0.04, 0.06], [0.08, 0.1], [0, 0.1]], BRASS, false, 14);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) wood.box(s * 0.62, 0.62 + i * 0.4, -0.38, 0.5, 0.03, 0.24, '#6b4a33');
    glow.box(s * 0.62, 1.88, -0.4, 0.4, 0.015, 0.06, LAMP);
  }
  stone.lathe(0, 0.12, 0.12, [[0, 0], [0.3, 0], [0.3, 0.05], [0.22, 0.08], [0.2, 0.62], [0.27, 0.66], [0.27, 0.72], [0, 0.72]], '#e4ddcd', false, 24);
  metal.lathe(0, 0.84, 0.12, [[0, 0], [0.24, 0], [0.24, 0.015], [0, 0.015]], BRASS, false, 24);
}

/** `size` is width, depth and height, as asked of the GLB author (spec, section 10). */
export const HEROES = {
  'banca-feira': { room: 'market', position: [-0.55, 0, 0.05], rotation: 0, size: [1.8, 0.9, 2.0], make: stall },
  'destilador-cobre': { room: 'workshop', position: [3.28, 0, 2.2], rotation: -Math.PI / 2, size: [1.3, 0.8, 1.5], make: still },
  'vitrine-loja': { room: 'market', position: [2.2, 0, 0.62], rotation: 0, size: [1.6, 0.6, 1.5], make: showcase },
  'armario-cura': { room: 'workshop', position: [-2.6, 0, -2.4], rotation: 0, size: [1.2, 0.7, 1.6], make: curingCabinet },
  'extrusora-linha': { room: 'workshop', position: [0.15, 0, 0.5], rotation: 0, size: [2.2, 0.8, 1.3], make: extruder },
  'expositor-feira': { room: 'market', position: [-0.6, 0, -0.1], rotation: 0, size: [2.0, 1.2, 2.2], make: fairStand },
};

/** Runs `make` around the origin, then moves what it built to the piece's place in the room. */
function placed({ position: [px, py, pz], rotation }, make) {
  const parts = roomParts(), start = parts.length, c = Math.cos(rotation), s = Math.sin(rotation);
  make();
  for (let i = start; i < parts.length; i++) parts[i].v = parts[i].v.map(([x, y, z]) => [px + x * c + z * s, py + y, pz - x * s + z * c]);
}

/** Places a showpiece. `goods` fills it and stays on screen when the GLB takes over. */
export function hero(id, goods) {
  const spot = HEROES[id];
  G.HERO = id;
  try { placed(spot, spot.make); } finally { G.HERO = ''; }
  if (goods) placed(spot, goods);
}

/** Row of small boxes and bottles for shelves, along x. */
export function goodsRow(x, y, z, w, n, seed = 0) {
  for (let i = 0; i < n; i++) {
    const gx = x - w / 2 + (i + 0.5) * w / n, k = (i + seed) % 4;
    if (k === 3) wood.lathe(gx, y, z, [[0, 0], [0.045, 0], [0.05, 0.11], [0.02, 0.15], [0.02, 0.19], [0, 0.19]], '#c98f62', false, 9);
    else {
      paper.box(gx, y, z, 0.1, 0.13 + k * 0.03, 0.09, [KRAFT, CREAM, SAGE][k]);
      metal.box(gx, y + 0.07, z, 0.104, 0.018, 0.094, BRASS);
    }
  }
}
