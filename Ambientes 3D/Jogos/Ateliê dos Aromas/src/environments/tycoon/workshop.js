// Processing room: the shell follows the phase, each piece of equipment follows its own station level.
// The drying rack keeps its place because trays, curing bodies and the avatar use it.
import { bowl, jar, mortar, plant, table } from '../../rendering/geometry.js';
import { colors } from '../../data/catalog.js';
import { crate, dryingShelves, sack } from '../props.js';
import { cones, hero } from './heroes.js';
import { BRASS, cabinet, carpet, clay, cloth, COPPER, foliage, furniture, glass, glow, IRON, KRAFT, LAMP, lamp, metal, on, pane, repaint, SAGE, sheet, shelf, shell, STEEL, stone, STYLES, wood } from './shell.js';

const HERBS = ['#7f9062', '#92955b', '#8c9a5a', '#a492a4', '#a38b6b'];

/** Bunch of herbs hanging by its stems. */
function bunch(x, y, z, i, k = 1) {
  cloth.stick([x, y, z], [x, y - 0.1 * k, z], 0.006, '#c9a46a', false, 4);
  cloth.cyl(x, y - 0.13 * k, z, 0.024 * k, 0.035 * k, '#8c4a3a', false, 7);
  for (let j = 0; j < 6; j++) {
    const a = j * 1.05 + i;
    foliage.stick([x, y - 0.12 * k, z], [x + Math.cos(a) * 0.085 * k, y - (0.36 + (j % 3) * 0.04) * k, z + Math.sin(a) * 0.085 * k], 0.02 * k, HERBS[(i + j) % HERBS.length], false, 5);
  }
}

/** Shallow tray filled with herbs. */
function herbTray(x, y, z, w, d, i, frame = '#b08a5c') {
  wood.box(x, y, z, w, 0.03, d, frame);
  foliage.box(x, y + 0.03, z, w - 0.07, 0.03, d - 0.07, HERBS[i % HERBS.length]);
}

const drying = [
  () => {
    // Washing line between two posts.
    for (const z of [-2.35, -0.55]) {
      wood.box(3.3, 0, z, 0.08, 2.1, 0.08, '#7a5536');
      wood.box(3.3, 0, z, 0.4, 0.05, 0.4, '#624d37');
      wood.box(3.3, 2.02, z, 0.6, 0.06, 0.06, '#7a5536');
    }
    for (const x of [3.08, 3.52]) {
      cloth.stick([x, 2.05, -2.35], [x, 1.98, -1.45], 0.01, '#c9a46a', false, 4);
      cloth.stick([x, 1.98, -1.45], [x, 2.05, -0.55], 0.01, '#c9a46a', false, 4);
      for (let i = 0; i < 6; i++) bunch(x, 2.02 - Math.sin((i + 0.5) / 6 * Math.PI) * 0.05, -2.2 + i * 0.3, i + (x > 3.3 ? 2 : 0), 1.25);
    }
    sack(3.3, -1.9, 0.8, '#92955b');
    sack(3.25, -1.2, 0.95, '#a38b6b');
  },
  () => {
    // Wooden tray rack with a fan at the end.
    for (const x of [3.0, 3.66]) for (const z of [-2.55, -1.05]) wood.box(x, 0, z, 0.07, 1.85, 0.07, '#8a5f3c');
    for (let i = 0; i < 5; i++) herbTray(3.33, 0.3 + i * 0.36, -1.8, 0.62, 1.42, i);
    metal.cyl(3.3, 0, -0.55, 0.2, 0.05, IRON, false, 16);
    metal.stick([3.3, 0.05, -0.55], [3.3, 0.85, -0.55], 0.025, IRON, false, 8);
    metal.stick([3.3, 1.05, -0.58], [3.3, 1.05, -0.48], 0.29, SAGE, false, 22);
    metal.stick([3.3, 1.05, -0.63], [3.3, 1.05, -0.575], 0.05, BRASS, false, 10);
    for (let i = 0; i < 4; i++) metal.stick([3.3, 1.05, -0.6], [3.3 + Math.cos(i * 1.57) * 0.24, 1.05 + Math.sin(i * 1.57) * 0.24, -0.6], 0.035, '#d9d5c8', false, 4);
  },
  () => {
    // Closed dryer with louvred doors and a chimney.
    wood.box(3.4, 0.08, -1.6, 0.72, 1.8, 1.9, SAGE);
    wood.box(3.4, 0, -1.6, 0.66, 0.08, 1.84, '#3b2a1d');
    wood.box(3.38, 1.88, -1.6, 0.8, 0.07, 1.98, '#e0d6c0');
    for (let d = 0; d < 3; d++) {
      const z = -2.22 + d * 0.62;
      wood.box(3.03, 0.16, z, 0.03, 1.64, 0.57, '#8fa185');
      for (let i = 0; i < 9; i++) wood.box(3.005, 0.28 + i * 0.16, z, 0.03, 0.05, 0.44, '#63725d');
      metal.box(2.985, 0.95, z + 0.22, 0.025, 0.16, 0.025, BRASS);
    }
    metal.cyl(3.5, 1.95, -2.1, 0.1, 0.4, COPPER, false, 14);
    metal.stick([2.99, 1.78, -0.78], [2.96, 1.78, -0.78], 0.07, BRASS, false, 16);
    crate(3.35, -0.3, 0.55, 0.42, 0.3, '#92955b');
  },
  () => {
    // Humidity-controlled glass chamber.
    metal.box(3.35, 0, -1.6, 0.84, 0.12, 2.1, IRON);
    metal.box(3.35, 1.98, -1.6, 0.84, 0.12, 2.1, STEEL);
    for (const x of [2.95, 3.75]) for (const z of [-2.63, -1.6, -0.57]) metal.box(x, 0.12, z, 0.045, 1.86, 0.045, STEEL);
    glow.box(3.35, 1.965, -1.6, 0.1, 0.014, 1.9, LAMP);
    for (let i = 0; i < 5; i++) for (const z of [-2.1, -1.1]) herbTray(3.36, 0.24 + i * 0.34, z, 0.66, 0.9, i + (z > -2 ? 2 : 0), STEEL);
    sheet(2.94, 0.12, -1.6, 2.08, 1.86, true);
    sheet(3.35, 0.12, -0.56, 0.8, 1.86);
    metal.box(2.92, 0.95, -0.72, 0.05, 0.34, 0.2, IRON);
    glow.box(2.89, 1.12, -0.72, 0.01, 0.12, 0.15, '#a8d69a');
  },
];

const curing = [
  () => {
    table(-2.6, -2.35, 1.3, 0.66, 0.78);
    wood.box(-2.6, 0.915, -2.35, 1.0, 0.03, 0.46, '#c1a17c');
    cones(-2.6, 0.945, -2.35, 0.92, 0.38, 7, 3);
  },
  () => {
    for (const x of [-3.6, -1.6]) for (const z of [-2.68, -2.12]) wood.box(x, 0, z, 0.07, 1.8, 0.07, '#8a5f3c');
    for (let i = 0; i < 4; i++) {
      const y = 0.32 + i * 0.44;
      wood.box(-2.6, y, -2.4, 2.02, 0.04, 0.6, '#b08a5c');
      for (const s of [-0.5, 0.5]) cones(-2.6 + s, y + 0.04, -2.4, 0.86, 0.44, 6, 3, i % 2 ? '#8c5538' : '#6f7a4e');
    }
  },
  () => {
    hero('armario-cura', () => { for (let i = 0; i < 5; i++) cones(0, 0.205 + i * 0.26, 0.02, 0.98, 0.44, 7, 3, i % 2 ? '#6f7a4e' : '#8c5538'); });
    cabinet('back', -1.6, 0.6, 0.8, 0.5, STYLES[3], 1);
    plant(-1.6, 0.86, -2.55, 0.5);
  },
  () => {
    // Climate room behind glass.
    metal.box(-2.5, 0, -2.36, 2.4, 0.1, 0.86, IRON);
    metal.box(-2.5, 2.0, -2.36, 2.4, 0.12, 0.86, STEEL);
    for (const x of [-3.68, -2.9, -2.1, -1.32]) metal.box(x, 0.1, -1.95, 0.045, 1.9, 0.045, STEEL);
    glow.box(-2.5, 1.985, -2.36, 2.2, 0.014, 0.1, LAMP);
    for (let i = 0; i < 5; i++) {
      const y = 0.22 + i * 0.35;
      metal.box(-2.5, y, -2.42, 2.28, 0.03, 0.58, STEEL);
      for (let k = 0; k < 3; k++) cones(-3.26 + k * 0.76, y + 0.03, -2.42, 0.66, 0.42, 5, 3, (i + k) % 2 ? '#8c5538' : '#6f7a4e');
    }
    sheet(-2.5, 0.1, -1.94, 2.34, 1.9);
    metal.box(-1.27, 1.0, -2.1, 0.03, 0.34, 0.22, IRON);
    glow.box(-1.25, 1.16, -2.1, 0.01, 0.1, 0.15, '#a8d69a');
  },
];

const preparing = [
  () => {
    mortar(-2.0, 0.99, 0.6, 0.3);
    wood.stick([-2.02, 1.15, 0.6], [-1.72, 1.52, 0.42], 0.035, '#c1a17c', false, 9);
    bowl(-1.4, 0.98, 0.32, 0.2, '#bc8053');
    bowl(-1.4, 0.98, 0.86, 0.17, '#9f7551');
  },
  () => {
    // Hand mill: hopper, crank and drawer.
    wood.box(-1.98, 0.98, 0.5, 0.44, 0.34, 0.44, '#8a5f3c');
    wood.box(-1.98, 1.03, 0.73, 0.3, 0.16, 0.02, '#b08a5c');
    metal.lathe(-1.98, 1.32, 0.5, [[0.06, 0], [0.2, 0.16], [0.22, 0.17], [0, 0.1]], BRASS, false, 18);
    metal.stick([-1.98, 1.46, 0.5], [-1.98, 1.62, 0.5], 0.018, IRON, false, 6);
    metal.stick([-1.98, 1.62, 0.5], [-1.68, 1.62, 0.6], 0.016, IRON, false, 6);
    wood.stick([-1.68, 1.62, 0.6], [-1.68, 1.72, 0.6], 0.03, '#b08a5c', false, 9);
    mortar(-1.36, 0.99, 0.34, 0.19);
    bowl(-1.38, 0.98, 0.86, 0.18, '#bc8053');
  },
  () => {
    // Electric mill with a steel jar and collector.
    metal.box(-1.95, 0.98, 0.52, 0.46, 0.3, 0.46, SAGE);
    metal.lathe(-1.95, 1.28, 0.52, [[0, 0], [0.19, 0], [0.2, 0.26], [0.15, 0.33], [0.03, 0.34], [0.03, 0.38], [0, 0.38]], STEEL, false, 20);
    for (let i = 0; i < 2; i++) metal.stick([-2.06 + i * 0.22, 1.13, 0.75], [-2.06 + i * 0.22, 1.13, 0.78], 0.045, BRASS, false, 12);
    glow.box(-1.95, 1.21, 0.752, 0.05, 0.03, 0.01, '#a8d69a');
    metal.lathe(-1.36, 0.98, 0.5, [[0, 0], [0.18, 0], [0.24, 0.16], [0.23, 0.17], [0, 0.05]], STEEL, false, 20);
    clay.lathe(-1.36, 1.04, 0.5, [[0, 0], [0.19, 0.04], [0, 0.11]], '#9f7551', false, 14);
  },
  () => {
    // Planetary mixer standing on the floor, with dosing silos beside it.
    metal.box(-1.72, 0, 0.45, 0.66, 0.16, 0.8, IRON);
    metal.box(-1.72, 0.16, 0.22, 0.34, 1.3, 0.28, SAGE);
    metal.box(-1.72, 1.3, 0.48, 0.42, 0.3, 0.72, SAGE);
    metal.lathe(-1.72, 0.42, 0.62, [[0, 0], [0.2, 0.02], [0.33, 0.22], [0.34, 0.5], [0.36, 0.52], [0.31, 0.5], [0, 0.32]], STEEL, false, 24);
    clay.lathe(-1.72, 0.78, 0.62, [[0, 0], [0.3, 0], [0.12, 0.07], [0, 0.08]], '#9f7551', false, 16);
    metal.stick([-1.72, 0.8, 0.62], [-1.72, 1.3, 0.62], 0.04, STEEL, false, 9);
    glow.box(-1.72, 1.42, 0.845, 0.2, 0.09, 0.01, '#a8d69a');
    for (let i = 0; i < 2; i++) {
      metal.lathe(-2.6, 0.55, 0.2 + i * 0.6, [[0.05, 0], [0.24, 0.24], [0.24, 0.86], [0.2, 0.94], [0, 0.95]], STEEL, false, 20);
      for (let k = 0; k < 3; k++) metal.stick([-2.6 + Math.cos(k * 2.1) * 0.2, 0, 0.2 + i * 0.6 + Math.sin(k * 2.1) * 0.2], [-2.6 + Math.cos(k * 2.1) * 0.2, 0.8, 0.2 + i * 0.6 + Math.sin(k * 2.1) * 0.2], 0.02, IRON, false, 5);
    }
  },
];

const shaping = [
  () => {
    wood.box(0.2, 0.98, 0.5, 1.1, 0.03, 0.7, '#c1a17c');
    for (let i = 0; i < 6; i++) clay.stick([-0.2, 1.03, 0.26 + i * 0.07], [0.24, 1.03, 0.27 + i * 0.07], 0.018, '#78503b', false, 6);
    cones(0.5, 1.01, 0.5, 0.36, 0.5, 3, 4);
  },
  () => {
    for (let i = 0; i < 3; i++) {
      wood.box(-0.2 + i * 0.4, 0.98, 0.35, 0.34, 0.09, 0.5, ['#b08661', '#967353', '#ae8967'][i]);
      for (let k = 0; k < 6; k++) clay.cyl(-0.28 + i * 0.4 + (k % 2) * 0.16, 1.071, 0.2 + Math.floor(k / 2) * 0.15, 0.045, 0.006, '#4a3426', false, 10);
    }
    cones(0.2, 0.985, 0.88, 1.1, 0.2, 9, 1);
    wood.stick([-0.35, 1.02, 0.72], [0.1, 1.02, 0.76], 0.035, '#c1a17c', false, 9);
  },
  () => {
    // Screw press.
    metal.box(0, 0.98, 0.45, 0.62, 0.07, 0.5, IRON);
    for (const x of [-0.24, 0.24]) metal.box(x, 1.05, 0.45, 0.07, 0.66, 0.1, SAGE);
    metal.box(0, 1.68, 0.45, 0.62, 0.1, 0.16, SAGE);
    metal.stick([0, 1.3, 0.45], [0, 1.95, 0.45], 0.035, STEEL, false, 10);
    metal.stick([-0.3, 1.93, 0.45], [0.3, 1.93, 0.45], 0.022, BRASS, false, 8);
    metal.box(0, 1.24, 0.45, 0.38, 0.07, 0.36, STEEL);
    wood.box(0, 1.05, 0.45, 0.36, 0.06, 0.34, '#b08a5c');
    wood.box(0.64, 0.98, 0.5, 0.44, 0.03, 0.7, '#c1a17c');
    cones(0.64, 1.01, 0.5, 0.38, 0.62, 4, 6);
  },
  () => hero('extrusora-linha', () => { for (let i = 0; i < 5; i++) clay.box(0.22 + i * 0.18, 0.72, 0.12, 0.12, 0.025, 0.05, '#78503b'); }),
];

/** Work table in the style of the equipment on it. */
const stationTable = (level, x, w) => repaint(furniture(level), () => table(x, 0.5, w, 1.1, 0.85));

function rack(level, st) {
  repaint(level < 2 ? {} : { '#b19668': [st.top === '#e4ddcd' ? '#c1a17c' : st.top, 'wood'], '#7c4b32': [level > 3 ? STEEL : BRASS, 'metal'], '#654c31': [level > 3 ? STEEL : st.wood, level > 3 ? 'metal' : 'wood'], ...furniture(level) }, dryingShelves);
  if (level > 2) for (const z of [-0.13, 1.48]) metal.box(2.7, 1.86, z, 1.38, 0.04, 0.05, level > 3 ? STEEL : BRASS);
}

export function workshop(t) {
  const { phase, levels } = t, style = [1, 1, 2, 3, 3, 4][phase - 1];
  const st = shell(style, { brick: phase === 5, tone: phase === 5 ? '#c9c3b2' : undefined });
  carpet(style, -0.3, 1.95, 3.2, 1.2);
  // Ingredient wall.
  cabinet('back', 1.15, 2.7, 0.86, 0.5, st, 5);
  for (let row = 0; row < 2; row++) {
    if (row) on('back', wood)(1.15, 1.34, 0.17, 2.7, 0.05, 0.34, st.top);
    for (let i = 0; i < 6; i++) jar(0 + i * 0.46, row ? 1.39 : 0.91, -2.62, colors[(row * 7 + i * 2) % colors.length], 0.6, 0.27 + (i % 3) * 0.03, 0.115);
  }
  shelf('back', 1.15, 1.86, 2.6, phase < 3 ? 6 : 9, phase < 3 ? 'bowls' : 'boxes', st);
  pane('side', 0.65, 1.15, 1.7, 0.95, st, phase === 5 ? 4 : 3, phase === 5 ? 3 : 2);
  if (levels.cura < 3) shelf('back', -2.6, 1.95, 1.7, 6, 'bottles', st, 0.2);
  if (!levels.destilador) {
    crate(3.3, 2.3, 0.7, 0.55, 0.36, '#a492a4');
    sack(2.6, 2.6, 0.85, '#7f9062');
  } else {
    hero('destilador-cobre');
    if (levels.destilador > 1) {
      stone.box(2.42, 0, 2.62, 0.5, 0.5, 0.5, '#c4baa4');
      metal.lathe(2.42, 0.5, 2.62, [[0, 0], [0.16, 0], [0.21, 0.12], [0.17, 0.27], [0.06, 0.34], [0.05, 0.5], [0, 0.52]], COPPER, false, 20);
      metal.stick([2.42, 1.0, 2.62], [2.86, 0.9, 2.5], 0.022, COPPER, false, 8);
    }
    on('side', wood)(2.2, 1.72, 0.1, 1.1, 0.04, 0.2, st.top);
    for (let i = 0; i < 6; i++) {
      glass.cyl(3.72, 1.76, 1.78 + i * 0.17, 0.045, 0.14, '#cfe3d6', false, 9);
      clay.cyl(3.72, 1.765, 1.78 + i * 0.17, 0.036, 0.08, ['#d8b46a', '#9fb56a', '#b97a6a'][i % 3], false, 8);
    }
  }
  drying[levels.secagem - 1]();
  curing[levels.cura - 1]();
  if (levels.preparo < 4) stationTable(levels.preparo, -1.75, 1.5);
  preparing[levels.preparo - 1]();
  if (levels.modelagem < 4) stationTable(levels.modelagem, 0.2, 1.7);
  shaping[levels.modelagem - 1]();
  rack(levels.secagem, st);
  if (style > 1) for (const x of [-1.7, 0.2]) lamp(x, -0.55, 1.95, phase === 5 ? SAGE : BRASS);
  plant(-3.45, 0.02, 2.4, 0.85);
  if (phase > 4) for (let i = 0; i < 4; i++) {
    clay.box(-3.3 + (i % 2) * 0.5, Math.floor(i / 2) * 0.34, -0.9, 0.46, 0.33, 0.5, i % 2 ? KRAFT : '#bb9d6c');
  }

}
