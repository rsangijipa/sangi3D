// Production room of each phase. The benches, tools and stool never move: Tools.ts and the avatar rely on them.
import { jar, plant } from '../../rendering/geometry.js';
import { colors } from '../../data/catalog.js';
import { crate, herbRail, sack, tuft } from '../props.js';
import { benchStation, benchStool } from '../workshop.js';
import { at, BRASS, cabinet, carpet, clay, ceramic, cloth, COPPER, CREAM, curtains, festoon, foliage, furniture, glass, glow, IRON, KRAFT, LAMP, lamp, metal, on, pane, paper, parcels, repaint, SAGE, shelf, shell, STEEL, stone, wood } from './shell.js';

/** Cabinet with the five jars of the current recipe. */
function pantry(st) {
  cabinet('back', 2.28, 2.4, 0.76, 0.6, st, 4);
  for (let i = 0; i < 5; i++) jar(1.48 + i * 0.38, 0.81, -2.45, colors[i], 0.5, 0.3, 0.118);
}

function kitchen() {
  const st = shell(1);
  carpet(1, -0.6, 0.45, 4.6, 2.5);
  pane('back', -1.76, 1.0, 1.9, 1.0, st);
  curtains('back', -1.76, 1.0, 1.9, 1.02, '#d9c69c');
  plant(-2.35, 0.98, -2.6, 0.42);
  plant(-1.2, 0.98, -2.6, 0.38);
  pantry(st);
  shelf('back', 2.3, 1.5, 2.1, 6, 'bowls', st);
  // Copper pans on a rail.
  on('back', wood)(0.35, 1.95, 0.06, 1.3, 0.05, 0.06, st.trim);
  for (let i = 0; i < 4; i++) {
    const x = -0.1 + i * 0.3;
    metal.stick([x, 1.95, -2.74], [x, 1.74, -2.74], 0.01, IRON, false, 4);
    metal.box(x, 1.46 + (i % 2) * 0.05, -2.74, 0.2 + (i % 2) * 0.05, 0.24, 0.05, i % 2 ? COPPER : '#8f5e40');
  }
  // Wood stove with its chimney, then the stone sink.
  clay.box(3.42, 0, -0.95, 0.8, 0.86, 1.05, '#a8603e');
  for (let i = 0; i < 4; i++) clay.box(3.015, 0.08 + i * 0.2, -0.95, 0.03, 0.17, 1.0, i % 2 ? '#b5654a' : '#9c5840');
  metal.box(2.99, 0.2, -0.95, 0.04, 0.34, 0.46, IRON);
  glow.box(2.965, 0.27, -0.95, 0.01, 0.12, 0.3, '#ff9a4d');
  metal.box(3.42, 0.86, -0.95, 0.84, 0.05, 1.1, IRON);
  metal.cyl(3.6, 0.9, -1.2, 0.09, 1.5, '#565c58', false, 12);
  metal.lathe(3.3, 0.91, -0.75, [[0, 0], [0.17, 0], [0.18, 0.2], [0.19, 0.21], [0, 0.23]], COPPER, false, 18);
  metal.lathe(3.3, 1.13, -0.75, [[0, 0], [0.03, 0], [0.03, 0.04], [0, 0.05]], IRON, false, 8);
  cabinet('side', 0.75, 1.3, 0.84, 0.62, st, 3);
  ceramic.box(3.45, 0.86, 0.75, 0.5, 0.1, 0.75, '#dfe5da');
  ceramic.box(3.45, 0.955, 0.75, 0.38, 0.01, 0.6, '#9fb5aa');
  metal.stick([3.72, 0.95, 0.75], [3.72, 1.25, 0.75], 0.02, BRASS, false, 7);
  metal.stick([3.72, 1.25, 0.75], [3.5, 1.2, 0.75], 0.018, BRASS, false, 7);
  for (let i = 0; i < 12; i++) on('side', ceramic)(0.2 + (i % 6) * 0.22, 1.32 + Math.floor(i / 6) * 0.22, 0.01, 0.205, 0.205, 0.02, (i + Math.floor(i / 6)) % 2 ? '#dfe5da' : '#8fb3a4');
  shelf('side', 0.75, 1.86, 1.4, 5, 'bottles', st);
  pane('side', 2.15, 1.05, 0.9, 0.95, st, 2);
  sack(3.35, 2.45, 0.85, '#92955b');
  crate(2.75, 2.6, 0.55, 0.42, 0.28, '#7f9062');
  benchStation();
  benchStool();
}

/** Back of the market stall: canvas walls, string lights and crates over grass. */
function tent() {
  const st = shell(1, { walls: [] });
  const stripes = (wall, from, to, height) => {
    const n = Math.round((to - from) / 0.39), w = (to - from) / n;
    for (let i = 0; i < n; i++) on(wall, cloth)(from + (i + 0.5) * w, 0.05, 0.03 + (i % 2) * 0.012, w, height, 0.04, i % 2 ? CREAM : SAGE);
  };
  stripes('back', -3.9, 3.9, 2.2);
  stripes('side', -2.9, 0.1, 2.2);
  stripes('side', 0.1, 2.95, 0.85);
  for (const [x, z] of [[-3.82, -2.8], [3.8, -2.8], [3.8, 0.1], [3.8, 2.88]]) wood.box(x, 0, z, 0.1, 2.35, 0.1, '#7a5536');
  wood.box(0, 2.27, -2.8, 7.75, 0.09, 0.09, '#7a5536');
  wood.box(3.8, 2.27, 0.04, 0.09, 0.09, 5.75, '#7a5536');
  festoon([-3.8, 2.3, -2.7], [0, 2.3, -2.7], 8);
  festoon([0, 2.3, -2.7], [3.75, 2.3, -2.7], 8);
  festoon([3.7, 2.3, -2.7], [3.7, 2.3, 2.8], 10, 0.28);
  pantry({ ...st, wood: '#8f6240', top: '#b19668' });
  // Stacked fair crates and a hand cart ready for the next day.
  for (const [x, z, y] of [[3.35, -1.2, 0], [3.35, -0.55, 0], [3.35, -0.9, 0.36]]) {
    wood.box(x, y + 0.02, z, 0.62, 0.04, 0.56, '#9c7048');
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      wood.box(x, y + 0.06 + i * 0.15, z + s * 0.27, 0.62, 0.11, 0.03, '#b08a5c');
      wood.box(x + s * 0.3, y + 0.06 + i * 0.15, z, 0.03, 0.11, 0.52, '#a77a50');
    }
  }
  foliage.lathe(3.35, 0.3, -1.2, [[0, 0], [0.24, 0], [0.18, 0.1], [0, 0.14]], '#7d9b55', false, 9);
  foliage.lathe(3.35, 0.66, -0.9, [[0, 0], [0.24, 0], [0.18, 0.1], [0, 0.14]], '#a492a4', false, 9);
  wood.box(3.2, 0.34, 1.35, 0.72, 0.06, 1.15, '#a77a50');
  for (const s of [-1, 1]) {
    wood.box(3.2 + s * 0.34, 0.4, 1.35, 0.04, 0.2, 1.15, '#8a5f3c');
    metal.stick([3.2 + s * 0.4, 0.24, 1.35], [3.2 + s * 0.46, 0.24, 1.35], 0.24, IRON, false, 16);
    wood.stick([3.2 + s * 0.28, 0.4, 1.9], [3.2 + s * 0.28, 0.72, 2.6], 0.025, '#7a5536', false, 6);
  }
  parcels(3.2, 1.35, 4, 0.8, 0.4);
  herbRail(-3.1, 4, -2.72);
  for (let i = 0; i < 9; i++) tuft(-3.7 + i * 0.9, -2.55, 0.8);
  for (let i = 0; i < 5; i++) tuft(3.62, -2.2 + i * 1.2, 0.7);
  sack(0.45, -2.3, 0.9, '#92955b');
  sack(0.0, -2.35, 0.75, '#a38b6b');
  // Lantern on a post.
  metal.box(-3.45, 1.55, -2.3, 0.2, 0.26, 0.2, IRON);
  glow.box(-3.45, 1.59, -2.3, 0.206, 0.17, 0.12, LAMP);
  metal.stick([-3.45, 1.81, -2.3], [-3.45, 2.2, -2.62], 0.012, IRON, false, 5);
  benchStation();
  benchStool();
}

function atelier() {
  const st = shell(2);
  carpet(2, -0.6, 0.45, 4.6, 2.5);
  pane('back', -1.76, 1.05, 2.4, 1.05, st, 4);
  plant(-2.7, 1.03, -2.6, 0.45);
  plant(-0.9, 1.03, -2.6, 0.45);
  herbRail(-0.12, 3, -2.74);
  pantry(st);
  shelf('back', 2.28, 1.45, 2.2, 7, 'bottles', st);
  shelf('back', 2.28, 1.88, 2.2, 6, 'bowls', st);
  // Apothecary drawers on the side wall.
  cabinet('side', -1.1, 1.7, 1.0, 0.5, st, 4);
  for (let i = 0; i < 12; i++) {
    const u = -1.72 + (i % 4) * 0.42, y = 1.06 + Math.floor(i / 4) * 0.27;
    on('side', wood)(u, y, 0.16, 0.4, 0.25, 0.32, '#8a5f3c');
    on('side', wood)(u, y + 0.03, 0.33, 0.34, 0.19, 0.02, '#b08a5c');
    on('side', metal)(u, y + 0.11, 0.35, 0.06, 0.03, 0.02, BRASS);
  }
  plant(3.5, 1.87, -1.1, 0.42);
  pane('side', 1.05, 1.02, 1.7, 1.05, st, 3);
  wood.box(3.5, 0.42, 1.05, 0.5, 0.07, 1.5, st.top);
  for (const z of [0.45, 1.65]) wood.box(3.5, 0, z, 0.42, 0.42, 0.08, st.wood);
  cloth.box(3.5, 0.49, 1.05, 0.46, 0.07, 1.4, SAGE);
  cloth.box(3.5, 0.56, 0.6, 0.3, 0.1, 0.34, '#c98f62');
  plant(3.45, 0.02, 2.5, 0.9);
  for (const x of [-1.9, 0.2]) lamp(x, -0.55);
  repaint(furniture(2), benchStation);
  benchStool();
}

function backOfShop() {
  const st = shell(3);
  carpet(3, -0.6, 0.45, 4.6, 2.5);
  pane('back', -2.2, 1.12, 1.7, 1.0, st, 3);
  shelf('back', 0.05, 1.2, 1.7, 7, 'boxes', st);
  shelf('back', 0.05, 1.65, 1.7, 6, 'bottles', st);
  pantry(st);
  // Glazed tiles behind the jars.
  for (let i = 0; i < 20; i++) on('back', ceramic)(1.21 + (i % 10) * 0.238, 0.98 + Math.floor(i / 10) * 0.2, 0.05, 0.225, 0.188, 0.02, (i * 3) % 7 ? '#dfe5da' : '#8fb3a4');
  shelf('back', 2.28, 1.55, 2.3, 8, 'bottles', st);
  // Packing counter with paper roll, ribbon and parcels.
  cabinet('side', -0.35, 2.6, 0.9, 0.62, st, 5);
  metal.stick([3.45, 1.12, -1.35], [3.45, 1.12, -0.75], 0.02, BRASS, false, 7);
  paper.stick([3.45, 1.12, -1.3], [3.45, 1.12, -0.8], 0.12, KRAFT, false, 14);
  paper.box(3.28, 0.95, -1.05, 0.36, 0.008, 0.46, KRAFT);
  for (let i = 0; i < 3; i++) cloth.stick([3.6, 1.04, -0.5 + i * 0.12], [3.6, 1.04, -0.42 + i * 0.12], 0.08, [SAGE, '#b5654a', '#d8b46a'][i], false, 12);
  parcels(3.4, 0.4, 5, 0.85, 0.95);
  shelf('side', -0.35, 1.5, 2.5, 9, 'boxes', st);
  shelf('side', -0.35, 1.9, 2.5, 8, 'boxes', st);
  pane('side', 1.95, 1.1, 1.4, 1.0, st, 2);
  parcels(3.3, 2.05, 4, 1.1);
  plant(2.75, 0.02, 2.65, 0.7);
  for (const x of [-1.9, 0.2]) lamp(x, -0.55);
  repaint(furniture(3), benchStation);
  benchStool();
}

function factory() {
  const st = { ...shell(3, { brick: true, tone: '#c9c3b2' }), trim: IRON, trimKit: metal, wood: '#5f7263' };
  for (const u of [-2.3, 0.1]) pane('back', u, 1.28, 2.0, 0.9, st, 5, 3);
  pantry(st);
  shelf('back', 2.35, 1.4, 2.2, 8, 'boxes', st);
  // Steel frame overhead with work lights.
  for (const x of [-3.7, 0, 3.7]) metal.box(x, 0, -2.68, 0.12, 2.35, 0.12, IRON);
  metal.box(0, 2.27, -2.6, 7.7, 0.1, 0.1, IRON);
  for (const x of [-1.9, 0.2]) lamp(x, -0.55, 1.95, SAGE);
  // Conveyor with sealed parcels along the side wall.
  metal.box(3.35, 0.56, 0.1, 0.62, 0.08, 4.1, STEEL);
  for (const s of [-1, 1]) metal.box(3.35 + s * 0.33, 0.6, 0.1, 0.04, 0.12, 4.1, '#6f8a76');
  for (let i = 0; i < 16; i++) metal.stick([3.08, 0.65, -1.85 + i * 0.26], [3.62, 0.65, -1.85 + i * 0.26], 0.035, '#8d9390', false, 7);
  for (const z of [-1.8, -0.5, 0.8, 2.0]) for (const s of [-1, 1]) metal.box(3.35 + s * 0.26, 0, z, 0.06, 0.56, 0.06, IRON);
  for (let i = 0; i < 6; i++) {
    paper.box(3.35, 0.685, -1.6 + i * 0.66, 0.4, 0.26 + (i % 2) * 0.06, 0.4, i % 2 ? KRAFT : '#bb9d6c');
    cloth.box(3.35, 0.685, -1.6 + i * 0.66, 0.406, 0.264 + (i % 2) * 0.06, 0.06, SAGE);
  }
  on('side', metal)(-0.4, 1.35, 0.1, 1.1, 0.75, 0.2, '#6f8a76');
  for (let i = 0; i < 3; i++) glow.cyl(3.6, 1.0, -0.7 + i * 0.3, 0.04, 0.05, [LAMP, '#a8d69a', '#f0b27a'][i], false, 10);
  for (let i = 0; i < 6; i++) on('side', glow)(-0.75 + i * 0.14, 1.9, 0.21, 0.08, 0.06, 0.01, i % 3 ? '#a8d69a' : LAMP);
  pane('side', 1.75, 1.28, 1.7, 0.9, st, 4, 3);
  for (const [x, z] of [[-3.45, -2.2], [-3.0, -2.35]]) {
    metal.cyl(x, 0, z, 0.22, 0.62, '#6f8a76', false, 16);
    for (const y of [0.18, 0.42]) metal.lathe(x, y, z, [[0.222, 0], [0.235, 0.015], [0.222, 0.03]], STEEL, false, 16);
  }
  repaint(furniture(3), benchStation);
  benchStool();
}

function brandLab() {
  const st = shell(4);
  carpet(4, -0.6, 0.45, 4.6, 2.5);
  pane('back', -2.35, 1.1, 1.9, 1.05, st, 3);
  // Lit walnut niches filled with the house collection.
  const niches = (wall, u, cols) => {
    const put = on(wall, wood), w = cols * 0.62;
    put(u, 0.98, 0.17, w + 0.1, 1.24, 0.34, '#4a3426');
    for (let i = 0; i < cols * 2; i++) {
      const nu = u - w / 2 + (i % cols + 0.5) * 0.62, y = 1.04 + Math.floor(i / cols) * 0.58, [x, z] = at(wall, nu, 0.38);
      on(wall, glow)(nu, y, 0.345, 0.54, 0.5, 0.012, '#f3dfb4');
      put(nu, y - 0.02, 0.42, 0.56, 0.03, 0.16, '#6b4a33');
      for (let k = 0; k < 3; k++) {
        const [bx, bz] = wall === 'back' ? [x + (k - 1) * 0.16, z + 0.04] : [x - 0.04, z + (k - 1) * 0.16];
        if (i % 2) ceramic.lathe(bx, y + 0.01, bz, [[0, 0], [0.05, 0], [0.055, 0.14], [0.02, 0.18], [0.02, 0.24], [0, 0.24]], ['#8fb3a4', '#c98f62', '#7f9474'][(i + k) % 3], false, 10);
        else { paper.box(bx, y + 0.01, bz, 0.12, 0.2, 0.1, k % 2 ? '#e9dcc0' : SAGE); metal.box(bx, y + 0.12, bz, 0.124, 0.02, 0.104, BRASS); }
      }
    }
  };
  niches('back', 0.05, 3);
  pantry(st);
  shelf('back', 2.28, 1.45, 2.3, 8, 'bottles', st);
  shelf('back', 2.28, 1.88, 2.3, 8, 'boxes', st);
  cabinet('side', -0.6, 2.9, 0.92, 0.62, st, 5);
  niches('side', -0.6, 4);
  // Glassware line: flask, column and collector.
  for (let i = 0; i < 3; i++) {
    const z = -1.45 + i * 0.75;
    metal.cyl(3.4, 0.98, z, 0.13, 0.03, BRASS, false, 16);
    glass.lathe(3.4, 1.01, z, [[0, 0], [0.1, 0.02], [0.13, 0.1], [0.05, 0.22], [0.045, 0.32], [0.06, 0.33]], '#cfe3d6', false, 16);
    ceramic.lathe(3.4, 1.02, z, [[0, 0], [0.09, 0.02], [0.11, 0.08], [0, 0.09]], ['#c9a24a', '#9fb56a', '#b97a6a'][i], false, 14);
  }
  metal.stick([3.4, 1.38, -1.45], [3.4, 1.38, 0.05], 0.016, COPPER, false, 7);
  pane('side', 1.85, 1.1, 1.6, 1.05, st, 3);
  stone.cyl(3.35, 0, 1.75, 0.3, 0.5, '#e4ddcd', false, 20);
  plant(3.35, 0.5, 1.75, 0.75);
  stone.cyl(3.3, 0, 2.55, 0.26, 0.3, '#e4ddcd', false, 20);
  plant(3.3, 0.3, 2.55, 0.6);
  for (const x of [-1.9, 0.2]) lamp(x, -0.55);
  repaint(furniture(4), benchStation);
  benchStool();
}

const ROOMS = [kitchen, tent, atelier, backOfShop, factory, brandLab];
export const bench = (t) => ROOMS[t.phase - 1]();
