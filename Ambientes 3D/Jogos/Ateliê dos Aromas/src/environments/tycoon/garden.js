// Growing room for each greenhouse level. Beds are drawn by rendering/animated.js at plotPos() (front right and centre).
import { lathe, plant, rnd, table } from '../../rendering/geometry.js';
import { crate, sack, tuft } from '../props.js';
import { BRASS, cabinet, clay, curtains, foliage, furniture, glow, ground, HALF_X, IRON, metal, on, pane, repaint, SAGE, sheet, shelf, shell, STEEL, stone, STYLES, wood } from './shell.js';

const LEAVES = ['#5f8a4a', '#7d9b55', '#4c7a45', '#859b5b'], BLOOMS = ['#a689c9', '#e0b84a', '#c4566a', '#e9dcc0'];

/** Cheap potted herb: pot, a cushion of leaves and a few flowers. */
function herb(x, y, z, k, i, pot = '#a8603e') {
  clay.lathe(x, y, z, [[0, 0], [0.09 * k, 0], [0.125 * k, 0.17 * k], [0.13 * k, 0.19 * k], [0, 0.17 * k]], pot, false, 11);
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4 + i, h = (0.2 + rnd() * 0.16) * k, r = (0.05 + rnd() * 0.1) * k;
    foliage.lathe(x + Math.cos(a) * r, y + 0.15 * k, z + Math.sin(a) * r, [[0.012 * k, 0], [0.05 * k, h * 0.55], [0, h]], LEAVES[(i + j) % 4], false, 5);
    if (i % 3 === 0 && j % 3 === 0) foliage.lathe(x + Math.cos(a) * r, y + 0.13 * k + h, z + Math.sin(a) * r, [[0, 0], [0.03 * k, 0.02], [0, 0.06 * k]], BLOOMS[(i / 3) % 4 | 0], false, 6);
  }
}

function wateringCan(x, y, z, tone = '#568b83') {
  metal.lathe(x, y, z, [[0, 0], [0.13, 0], [0.12, 0.2], [0.09, 0.22], [0, 0.2]], tone, false, 14);
  metal.stick([x - 0.1, y + 0.06, z], [x - 0.32, y + 0.24, z], 0.022, tone, false, 7);
  metal.stick([x + 0.11, y + 0.05, z], [x + 0.2, y + 0.14, z], 0.014, tone, false, 6);
  metal.stick([x + 0.2, y + 0.14, z], [x + 0.08, y + 0.24, z], 0.014, tone, false, 6);
}

/** Frame and glass over a low wall, on both far sides. */
function glazing(tone, base, { kit = wood, step = 0.98, height = 2.35 } = {}) {
  for (const [wall, len, u] of [['back', 2 * HALF_X, 0], ['side', 5.8, 0]]) {
    on(wall, base === '#c9c3b2' ? stone : clay)(u, 0, 0, len, 0.36, 0.14, base);
    const put = on(wall, kit), n = Math.round(len / step);
    for (let i = 0; i <= n; i++) put(u - len / 2 + 0.03 + i * (len - 0.06) / n, 0.36, 0, 0.06, height - 0.36, 0.07, tone);
    for (const y of [0.36, 1.35, height - 0.05]) put(u, y, 0, len, 0.05, 0.08, tone);
    if (wall === 'back') sheet(0, 0.4, -2.825, len - 0.06, height - 0.45);
    else sheet(HALF_X - 0.075, 0.4, 0, len - 0.06, height - 0.45, true);
  }
  // Rafters lean inwards to suggest the roof without covering the beds.
  for (let i = 0; i < 5; i++) {
    const x = -3.3 + i * 1.65;
    kit.stick([x, height, -2.82], [x, height + 0.36, -2.05], 0.026, tone, false, 5);
  }
  kit.box(0, height + 0.34, -2.05, 7.0, 0.05, 0.06, tone);
}

function path() {
  for (let i = 0; i < 6; i++) stone.box(-1.45, 0, 2.4 - i * 0.78, 1.0, 0.03, 0.62, i % 2 ? '#bcb19a' : '#c6b89d');
}

const BUILD = [
  function windowsill() {
    const st = shell(1, { tone: '#c0a783' });
    pane('back', -1.9, 0.95, 2.5, 1.15, st, 4);
    curtains('back', -1.9, 0.95, 2.5, 1.17, '#d9c69c');
    for (let i = 0; i < 6; i++) herb(-2.95 + i * 0.42, 0.92, -2.56, 0.9, i);
    pane('back', 1.6, 0.95, 1.7, 1.15, st, 3);
    for (let i = 0; i < 4; i++) herb(0.98 + i * 0.41, 0.92, -2.56, 0.9, i + 3);
    pane('side', -0.6, 0.95, 2.2, 1.15, st, 4);
    for (let i = 0; i < 5; i++) herb(3.6, 0.92, -1.45 + i * 0.43, 0.9, i + 1);
    table(-2.2, 0.4, 1.7, 0.9, 0.72);
    for (let i = 0; i < 4; i++) clay.lathe(-2.75 + i * 0.27, 0.85, 0.2, [[0, 0], [0.077, 0], [0.104, 0.145], [0.11, 0.155], [0.09, 0.155], [0, 0.09]], '#a8603e', false, 12);
    wateringCan(-1.72, 0.85, 0.6);
    crate(2.95, -2.0, 0.7, 0.6, 0.34, '#5b4a38');
    sack(-3.4, -1.7, 0.95, '#3e2e22');
    crate(-3.3, 1.9, 0.6, 0.5, 0.3, '#5f8a4a');
    plant(0.0, 0.02, -2.4, 0.9);
    shelf('side', 1.75, 1.5, 1.4, 5, 'bowls', st);
  },
  function timberGreenhouse() {
    ground('clay', ['#5b4a38', '#614f3c', '#574634', '#5e4c39']);
    path();
    glazing('#8a5f3c', '#b06a4e');
    repaint(furniture(2), () => { table(1.2, -2.05, 3.6, 0.75, 0.72); table(-2.95, -1.0, 0.9, 2.6, 0.72); });
    for (let i = 0; i < 7; i++) herb(-0.35 + i * 0.52, 0.85, -2.05, 1.15, i);
    for (let i = 0; i < 5; i++) herb(-2.95, 0.85, -2.05 + i * 0.52, 1.15, i + 2);
    for (let i = 0; i < 4; i++) plant(3.35, 0.02, -1.0 + i * 0.75, 0.75 + (i % 2) * 0.15);
    lathe(-3.3, 0.02, 1.35, [[0, 0], [0.27, 0], [0.32, 0.14], [0.33, 0.61], [0.28, 0.75], [0, 0.75]], '#568b83', false, 16);
    wateringCan(-2.6, 0.02, 1.7);
    crate(-3.2, 2.4, 0.7, 0.5, 0.34, '#7d9b55');
    for (let i = 0; i < 9; i++) tuft(-3.6 + i * 0.9, -2.6, 0.9);
    // Trellis with climbers in the corner.
    for (let i = 0; i < 4; i++) wood.box(2.6 + i * 0.26, 0.4, -2.62, 0.03, 1.6, 0.03, '#b08a5c');
    for (let i = 0; i < 16; i++) foliage.lathe(2.55 + rnd() * 0.9, 0.6 + rnd() * 1.35, -2.58, [[0, 0], [0.07, 0.05], [0, 0.13]], LEAVES[i % 4], false, 5);
  },
  function dripBenches() {
    ground('tile', STYLES[3].tiles);
    glazing('#e4ddcd', '#c9c3b2', { kit: metal, step: 1.28 });
    const bench = (x, z, w, d) => {
      metal.box(x, 0.68, z, w, 0.05, d, STEEL);
      metal.box(x, 0.73, z + d / 2, w, 0.07, 0.03, STEEL);
      for (const a of [-1, 1]) for (const b of [-1, 1]) metal.box(x + a * (w / 2 - 0.08), 0, z + b * (d / 2 - 0.06), 0.05, 0.68, 0.05, '#8d9390');
    };
    bench(1.2, -2.15, 4.4, 0.72);
    bench(1.0, -0.75, 3.4, 0.72);
    bench(-2.9, -0.9, 0.8, 3.0);
    for (let i = 0; i < 9; i++) herb(-0.75 + i * 0.49, 0.73, -2.15, 1.15, i, '#e4ddcd');
    for (let i = 0; i < 7; i++) herb(-0.45 + i * 0.49, 0.73, -0.75, 1.15, i + 2, '#e4ddcd');
    for (let i = 0; i < 6; i++) herb(-2.9, 0.73, -2.15 + i * 0.5, 1.15, i + 1, '#e4ddcd');
    // Drip lines run above the benches and down to the beds.
    for (const [a, b] of [[[-0.95, 1.26, -2.15], [3.35, 1.26, -2.15]], [[-0.65, 1.26, -0.75], [2.65, 1.26, -0.75]], [[-2.9, 1.26, -2.35], [-2.9, 1.26, 0.55]]]) {
      metal.stick(a, b, 0.018, SAGE, false, 7);
      for (const p of [a, b]) metal.stick(p, [p[0], 0.7, p[2]], 0.014, SAGE, false, 6);
    }
    for (const z of [1.8, 2.8]) metal.stick([-0.85, 0.3, z], [3.15, 0.3, z], 0.014, SAGE, false, 6);
    metal.cyl(3.4, 0, 1.0, 0.32, 1.1, SAGE, false, 20);
    for (const y of [0.2, 0.85]) metal.lathe(3.4, y, 1.0, [[0.322, 0], [0.34, 0.02], [0.322, 0.04]], STEEL, false, 20);
    metal.stick([3.4, 1.1, 1.0], [3.4, 1.26, 1.0], 0.03, BRASS, false, 8);
    plant(-3.35, 0.02, 1.6, 0.95);
    plant(-3.3, 0.02, 2.4, 0.8);
  },
  function climateHouse() {
    ground('tile', ['#a9a698', '#b0ad9f', '#a4a193', '#aba89a']);
    glazing(IRON, '#c9c3b2', { kit: metal, step: 1.55 });
    // Vertical racks with grow lights.
    const racks = (x, z, w, d, along) => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) metal.box(x + a * w / 2, 0, z + b * d / 2, 0.05, 1.95, 0.05, STEEL);
      for (let s = 0; s < 3; s++) {
        const y = 0.24 + s * 0.6;
        metal.box(x, y, z, w, 0.05, d, STEEL);
        glow.box(x, y + 0.545, z, along ? w - 0.2 : 0.09, 0.02, along ? 0.09 : d - 0.2, '#ffe2ef');
        const n = Math.floor((along ? w : d) / 0.36);
        for (let i = 0; i < n; i++) {
          const o = -(along ? w : d) / 2 + (i + 0.5) * (along ? w : d) / n;
          herb(along ? x + o : x, y + 0.05, along ? z : z + o, 0.85, i + s * 2, '#e4ddcd');
        }
      }
    };
    racks(0.9, -2.3, 3.6, 0.5, true);
    racks(-2.75, -2.3, 1.5, 0.5, true);
    racks(3.4, -0.55, 0.5, 2.6, false);
    // Automatic watering over the beds.
    for (const x of [-0.95, 3.2]) metal.box(x, 0, 2.3, 0.06, 1.15, 0.06, STEEL);
    metal.box(1.12, 1.12, 2.3, 4.2, 0.06, 0.08, STEEL);
    glow.box(1.12, 1.1, 2.3, 3.9, 0.018, 0.05, '#ffe2ef');
    for (let i = 0; i < 8; i++) metal.cyl(-0.6 + i * 0.47 + (i > 3 ? 0.1 : 0), 1.02, 2.3, 0.02, 0.09, BRASS, false, 7);
    for (let i = 0; i < 2; i++) {
      metal.cyl(-3.3 + i * 0.75, 0, -0.55, 0.3, 1.25, i ? STEEL : SAGE, false, 22);
      metal.lathe(-3.3 + i * 0.75, 1.25, -0.55, [[0.3, 0], [0.18, 0.09], [0, 0.11]], STEEL, false, 22);
    }
    cabinet('side', 1.65, 1.0, 1.1, 0.4, STYLES[4], 2);
    metal.box(3.42, 1.2, 1.65, 0.06, 0.4, 0.62, IRON);
    glow.box(3.385, 1.24, 1.65, 0.01, 0.32, 0.54, '#a8d69a');
    stone.cyl(0.4, 0, -0.4, 0.62, 0.34, '#e4ddcd', false, 28);
    plant(0.4, 0.34, -0.4, 1.3);
    plant(-3.3, 0.02, 1.3, 1.0);
    plant(-3.35, 0.02, 2.3, 0.85);
  },
];

export const garden = (t) => BUILD[t.levels.estufa - 1]();
