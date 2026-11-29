// Open-front rooms share the logical coordinates used by tools, lots and avatar jobs.
import { G } from '../core/state.js';
import { bowl, box, buildRoom, cyl, jar, lathe, leaf, mortar, plant, rnd, stick, table } from '../rendering/geometry.js';
import { colors } from '../data/catalog.js';

// Same positions as LAMPS in rendering/RenderPipeline.ts (kept here to avoid importing Three).
const LAMPS = [[-2.35, 2.17, -2.36], [0.1, 2.17, -2.36], [2.35, 2.17, -2.36]];

const oak = '#9c7048';
const walnut = '#624d37';
const sand = '#b19668';
const sage = '#71806b';

function floor(width, depth, palette, offsetZ = 0) {
  box(0, -0.25, offsetZ, width + 0.24, 0.16, depth + 0.24, '#433e30');
  const columns = Math.ceil(width / 0.78);
  const rows = Math.ceil(depth / 0.78);
  const tileWidth = width / columns;
  const tileDepth = depth / rows;
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const x = (i + 0.5) * tileWidth - width / 2;
      const z = offsetZ + (j + 0.5) * tileDepth - depth / 2;
      box(x, -0.09, z, tileWidth - 0.014, 0.09, tileDepth - 0.014, palette[(i + j * 3) % palette.length]);
    }
  }
}

function wall(width, z, color, height = 2.35) {
  box(0, 0, z, width, height, 0.15, color);
  box(0, 0.02, z + 0.1, width, 0.09, 0.1, walnut);
  box(0, height - 0.08, z + 0.1, width, 0.08, 0.1, walnut);
}

function windowFrame(x, y, z, w, h) {
  box(x, y - 0.07, z, w + 0.2, 0.11, 0.23, sand);
  box(x, y, z - 0.045, w, h, 0.045, '#486654');
  for (let i = 0; i <= 4; i++) box(x - w / 2 + w * i / 4, y, z, 0.045, h, 0.06, '#b5ac82');
  for (let i = 0; i <= 2; i++) box(x, y + h * i / 2, z, w, 0.045, 0.06, '#b5ac82');
}

function balance(x, z) {
  box(x, 1.18, z, 0.54, 0.066, 0.45, '#47685c');
  G.MAT = 'metal';
  cyl(x, 1.246, z, 0.19, 0.044, '#967b54', false, 24);
  lathe(x, 1.29, z, [[0, 0], [0.16, 0], [0.205, 0.07], [0.205, 0.084], [0.188, 0.084], [0.147, 0.026], [0, 0.026]], '#bb9f65', false, 24);
  G.MAT = '';
  box(x, 1.247, z + 0.19, 0.18, 0.018, 0.081, '#2b3f35');
  for (let i = 0; i < 5; i++) box(x - 0.06 + i * 0.03, 1.266, z + 0.19, 0.012, 0.002, 0.024, '#e2d2a8');
}

/** Staggered oak boards running along X; warmer and calmer than tiles under the overhead camera. */
function planks(width, depth, palette) {
  box(0, -0.25, 0, width + 0.24, 0.16, depth + 0.24, '#3b2a1d');
  const rows = Math.round(depth / 0.32);
  const boardDepth = depth / rows;
  for (let j = 0; j < rows; j++) {
    const z = (j + 0.5) * boardDepth - depth / 2;
    let x = -width / 2;
    const offset = ((j * 0.37) % 1) * 1.3;
    let k = 0;
    for (let edge = -width / 2 + 0.6 + offset; x < width / 2; edge += 1.6 + ((j + k) % 3) * 0.35) {
      const end = Math.min(width / 2, edge);
      if (end - x > 0.05) box((x + end) / 2, -0.09, z, end - x - 0.012, 0.09, boardDepth - 0.014, palette[(j * 2 + k) % palette.length]);
      x = end;
      k++;
    }
  }
}

/** Flat woven rug: border, field and simple diamond medallion. No collision. */
function rug(x, z, w, d) {
  box(x, 0.0, z, w, 0.008, d, '#6d3b30');
  box(x, 0.008, z, w - 0.16, 0.004, d - 0.16, '#8c4a3a');
  box(x, 0.012, z, w - 0.32, 0.003, d - 0.32, '#a8623f');
  for (const s of [-1, 1]) box(x, 0.0125, z + s * (d / 2 - 0.12), w - 0.2, 0.002, 0.025, '#c9a46a');
  for (let i = 0; i < 5; i++) {
    const r = 0.45 - i * 0.08;
    box(x, 0.0145 + i * 0.0006, z, r * 1.6, 0.001, r, i % 2 ? '#3f5a4c' : '#c9a46a');
  }
  // Fringe as one strip per end (each box is its own draw call).
  for (const s of [-1, 1]) box(x, 0.0, z + s * (d / 2 + 0.03), w - 0.04, 0.004, 0.06, '#c9a46a');
}

/** Brass pendant shade with cord: gives the rear lamp lights a visible source. */
function pendant(x, y, z) {
  stick([x, 2.35, z], [x, y + 0.16, z], 0.008, '#3b2a1d', false, 5);
  G.MAT = 'metal';
  lathe(x, y, z, [[0.16, 0], [0.155, 0.02], [0.09, 0.12], [0.03, 0.16], [0, 0.17]], '#b08a4a', false, 18);
  G.MAT = '';
  lathe(x, y - 0.02, z, [[0, 0], [0.05, 0], [0.05, 0.04], [0, 0.06]], '#f6e7c4', false, 10);
}

/** Hanging herb bundles drying on a wall rail. */
function herbRail(x0, count, z) {
  box(x0 + (count - 1) * 0.21, 2.05, z, count * 0.42, 0.04, 0.05, walnut);
  const tones = ['#7f9062', '#92955b', '#8c9a5a', '#a492a4', '#a38b6b'];
  for (let i = 0; i < count; i++) {
    const x = x0 + i * 0.42;
    stick([x, 2.05, z + 0.03], [x, 1.86, z + 0.03], 0.006, '#bdab78', false, 4);
    cyl(x, 1.84, z + 0.03, 0.022, 0.03, '#8c4a3a', false, 8);
    for (let j = 0; j < 6; j++) {
      const a = j * 1.05 + rnd();
      stick([x, 1.86, z + 0.03], [x + Math.cos(a) * 0.07, 1.6 + rnd() * 0.08, z + 0.05 + Math.abs(Math.sin(a)) * 0.05],
        0.018, tones[(i + j) % tones.length], false, 5);
    }
  }
}

/** Burlap sack, slightly slumped, with a tied neck and a spill of its contents on top. */
function sack(x, z, k, fill) {
  lathe(x, 0.0, z, [[0, 0], [0.2 * k, 0], [0.25 * k, 0.12 * k], [0.24 * k, 0.32 * k], [0.17 * k, 0.43 * k], [0.08 * k, 0.47 * k], [0, 0.47 * k]], '#a08660', false, 14);
  cyl(x, 0.43 * k, z, 0.085 * k, 0.04 * k, '#6d3b30', false, 10);
  cyl(x, 0.465 * k, z, 0.1 * k, 0.02, fill, false, 10);
}

/** Open slatted crate. */
function crate(x, z, w, d, h, fill) {
  for (const s of [-1, 1]) {
    box(x, 0.0, z + s * (d / 2 - 0.02), w, h, 0.04, oak);
    box(x + s * (w / 2 - 0.02), 0.0, z, 0.04, h, d - 0.08, oak);
  }
  box(x, 0.02, z, w - 0.08, 0.02, d - 0.08, walnut);
  if (fill) box(x, h - 0.08, z, w - 0.1, 0.05, d - 0.1, fill);
}

/** Low tuft of grass/leaves for soil edges. */
function tuft(x, z, k = 1) {
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + rnd();
    leaf([x, 0.0, z], a, 0.6 + rnd() * 0.4, 0.14 * k, 0.025 * k, ['#5f8a4a', '#7d9b55', '#4c7a45'][i % 3]);
  }
}

function benchRoom() {
  planks(7.8, 5.95, ['#93714f', '#8a6a4a', '#9a7754', '#8f6d4c']);
  rug(-0.6, 0.45, 4.6, 2.5);
  wall(7.8, -2.9, sage);
  for (const [x, y, z] of LAMPS) pendant(x, y, z);
  herbRail(-0.2, 3, -2.78);
  // Wall shelf with stoppered bottles above the jar cabinet.
  box(2.28, 1.55, -2.72, 2.2, 0.05, 0.26, sand);
  for (const x of [1.35, 3.21]) box(x, 1.38, -2.78, 0.05, 0.17, 0.12, walnut);
  for (let i = 0; i < 6; i++) {
    const x = 1.45 + i * 0.34;
    const h = 0.16 + (i % 3) * 0.05;
    G.MAT = 'glass';
    lathe(x, 1.6, -2.7, [[0, 0], [0.06, 0], [0.065, h * 0.7], [0.025, h * 0.85], [0.025, h], [0, h]], '#cfe3d6', false, 12);
    G.MAT = '';
    cyl(x, 1.6, -2.7, 0.052, h * 0.55, colors[(i * 3 + 1) % colors.length], false, 10);
    cyl(x, 1.6 + h, -2.7, 0.028, 0.03, '#b08a5a', false, 8);
  }
  windowFrame(-1.76, 1.0, -2.8, 2.45, 1.1);
  plant(-2.7, 1.04, -2.55, 0.5);
  plant(-0.86, 1.04, -2.55, 0.5);
  box(2.28, 0, -2.12, 2.4, 0.74, 0.54, walnut);
  box(2.28, 0.74, -2.12, 2.5, 0.065, 0.63, sand);
  for (let i = 0; i < 5; i++) jar(1.48 + i * 0.38, 0.807, -2.03, colors[i], 0.5, 0.3, 0.118);
  table(-0.6, 0.45, 3.7, 1.8);
  table(-2.9, 0.6, 1.25, 2.5, 0.88);

  balance(-1.72, 0.13);
  mortar(-0.7, 1.18, 0.42, 0.4);
  bowl(0.48, 1.18, 0.22, 0.35, '#bc8053');
  bowl(-1.65, 1.18, 1.07, 0.26, '#9f7551');
  cyl(-1.65, 1.27, 1.07, 0.17, 0.09, '#9a829e');
  bowl(0.52, 1.18, 0.95, 0.21, '#ae9467');
  cyl(0.52, 1.27, 0.95, 0.15, 0.07, '#b78b42');
  box(-0.45, 1.18, 0.97, 0.67, 0.016, 0.36, '#e2d5ab');
  for (let i = 0; i < 5; i++) box(-0.45, 1.197, 0.85 + i * 0.055, 0.54, 0.002, 0.01, '#927e58');

  jar(1.0, 1.18, 0.15, '#6f8a55', 0.68, 0.26, 0.09);
  jar(1.08, 1.18, 0.43, '#b0503c', 0.46, 0.22, 0.08);
  bowl(-2.88, 1.01, 0.25, 0.29, '#516b59');
  cyl(-2.88, 1.03, 0.25, 0.12, 0.04, '#4d4234');
  box(-2.91, 1.01, 1.0, 0.82, 0.06, 0.22, '#b48756');
  for (let i = 0; i < 3; i++) lathe(-3.13 + i * 0.2, 1.07, 1, [[0.075, 0], [0.055, 0.1], [0, 0.22]], '#8c5538');
  plant(-3.34, 1.01, -0.28, 0.65);
  plant(3.5, 0.02, 2.5, 0.95);

  box(-0.3, 0.012, 2.12, 2.9, 0.025, 1.12, '#807451');
  for (let i = 0; i < 10; i++) box(-1.55 + i * 0.28, 0.04, 2.12, 0.025, 0.004, 1.08, '#b9a779');
  cyl(0.15, 0.55, 1.72, 0.29, 0.1, '#946c48');
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094;
    stick([0.15 + Math.cos(a) * 0.2, 0.58, 1.72 + Math.sin(a) * 0.2],
      [0.15 + Math.cos(a) * 0.28, 0.03, 1.72 + Math.sin(a) * 0.28], 0.043, '#715334');
  }
}

function dryingShelves() {
  table(2.75, 0.75, 1.45, 2.25, 0.9);
  for (let i = 0; i < 3; i++) {
    const y = 1.04 + i * 0.35;
    // Open slats reveal lower trays from the inspection camera.
    for (let j = 0; j < 8; j++) box(2.18 + j * 0.15, y, 0.66, 0.062, 0.055, 1.53, sand);
    for (const edge of [-1, 1]) box(2.7, y, 0.66 + edge * 0.7, 1.32, 0.082, 0.1, '#7c4b32');
  }
  for (const x of [2.05, 3.36]) for (const z of [-0.13, 1.48]) box(x, 0.98, z, 0.07, 0.87, 0.07, '#654c31');
}

function workshopRoom() {
  planks(7.8, 5.95, ['#86664a', '#7e5f42', '#8a6a4a', '#806147']);
  rug(-0.2, 2.0, 3.4, 1.5);
  wall(7.8, -2.9, '#ab9173');
  sack(-3.35, 0.25, 1, '#92955b');
  sack(-3.4, -0.45, 0.85, '#a38b6b');
  crate(3.3, 2.55, 0.7, 0.5, 0.36, '#a492a4');
  sack(2.6, 2.6, 0.8, '#7f9062');
  windowFrame(1.9, 0.98, -2.8, 2.18, 1.06);
  box(-1.6, 0.04, -2.39, 3.32, 2.09, 0.49, walnut);
  for (let row = 0; row < 3; row++) {
    const y = 0.47 + row * 0.51;
    box(-1.6, y, -2.06, 3.3, 0.062, 0.47, sand);
    for (let col = 0; col < 7; col++) {
      jar(-2.92 + col * 0.44, y + 0.065, -1.99, colors[(row * 7 + col) % colors.length],
        0.65, 0.26 + (col % 3) * 0.037, 0.11);
    }
  }
  for (const x of [-3.31, 0.065]) box(x, 0.05, -2.14, 0.08, 2.18, 0.52, sand);
  dryingShelves();

  const anchor = -1.55;
  table(anchor, 0.65, 2.2, 1.27, 1.05);
  mortar(-0.7, 1.18, 0.42, 0.36);
  for (let i = 0; i < 3; i++) {
    const x = -2.32 + 0.36 * i;
    box(x, 1.18, 0.85, 0.28, 0.12, 0.37, ['#b08661', '#967353', '#ae8967'][i]);
    box(x, 1.303, 0.85, 0.11, 0.002, 0.18, '#e2d2a8');
  }
  for (let i = 0; i < 4; i++) {
    const x = 0.2 + i * 0.47;
    stick([x, 2.21, -1.01], [x, 1.96, -1.01], 0.012, '#bdab78');
    for (let j = 0; j < 7; j++) {
      const xx = x + (rnd() - 0.5) * 0.24;
      stick([x, 1.99, -1.01], [xx, 1.64 + rnd() * 0.18, -0.99 + (rnd() - 0.5) * 0.15],
        0.026, ['#7f9062', '#a38b6b', '#a492a4', '#92955b'][i], false, 5);
    }
  }
  box(0.02, 2.18, -1.13, 2.03, 0.06, 0.09, walnut);
  plant(-3.14, 0.02, 1.98, 0.78);
}

function gardenRoom() {
  floor(6.9, 5.55, ['#5b4a38', '#614f3c', '#574634', '#5e4c39'], 0.37);
  // Gravel aisle under the stepping stones, grass at the glazing and side frames.
  box(-0.1, 0.0, 0.55, 1.5, 0.012, 3.5, '#6e6a62');
  for (let i = 0; i < 12; i++) tuft(-3.15 + i * 0.57, -2.15 + rnd() * 0.08, 0.9 + rnd() * 0.4);
  for (let i = 0; i < 5; i++) {
    tuft(-3.15 + rnd() * 0.1, -0.9 + i * 0.85, 0.8);
    tuft(3.15 - rnd() * 0.1, -0.9 + i * 0.85, 0.8);
  }
  sack(2.95, 0.4, 0.85, '#3e2e22');
  crate(2.85, -0.45, 0.55, 0.45, 0.3, '#3e2e22');
  for (let i = 0; i < 3; i++) lathe(2.2 + i * 0.26, 0.0, -1.7, [[0, 0], [0.07, 0], [0.095, 0.13], [0.1, 0.14], [0, 0.12]], '#a8603e', false, 12);
  const frameColor = '#425e52';
  // Rear glazing and low side frames keep the raised beds unobscured from above.
  box(0, 0.04, -2.34, 6.85, 0.33, 0.13, '#61806c');
  for (let i = 0; i <= 6; i++) box(-3.4 + i * 1.13, 0.36, -2.34, 0.07, 2.05, 0.075, frameColor);
  for (const y of [0.36, 1.36, 2.35]) box(0, y, -2.34, 6.9, 0.05, 0.067, frameColor);
  G.MAT = 'glass';
  box(0, 0.41, -2.345, 6.78, 1.92, 0.025, '#b0d6c6');
  G.MAT = '';
  for (const x of [-3.34, 3.34]) box(x, 0.012, 0.32, 0.16, 0.18, 5.35, frameColor);

  for (let i = 0; i < 8; i++) {
    const x = -2.85 + (i % 4) * 0.55;
    const z = -1.77 + Math.floor(i / 4) * 0.6;
    plant(x, 0.02, z, 0.68 + (i % 3) * 0.13);
  }
  for (let i = 0; i < 5; i++) box(-0.1, 0.02, 1.95 - i * 0.7, 1.16, 0.025, 0.48, '#b8a98c');
  table(-1.98, 1.12, 1.45, 0.74, 0.81);
  for (let i = 0; i < 4; i++) {
    const x = -2.43 + i * 0.29;
    lathe(x, 0.95, 1.09, [[0, 0], [0.077, 0], [0.104, 0.145], [0.11, 0.155], [0.09, 0.155], [0, 0.09]], '#a8603e', false, 12);
  }
  // Rain barrel and watering can by the bed aisle.
  lathe(2.9, 0.02, -1.66, [[0, 0], [0.27, 0], [0.32, 0.14], [0.33, 0.61], [0.28, 0.75], [0, 0.75]], '#568b83', false, 16);
  for (const y of [0.13, 0.62]) lathe(2.9, y, -1.66, [[0.322, 0], [0.33, 0.014], [0.322, 0.033]], '#435e54', false, 16);
  cyl(-1.67, 0.951, 1.15, 0.18, 0.15, '#568b83');
  stick([-1.61, 1.01, 1.16], [-1.38, 1.18, 1.35], 0.034, '#568b83');
  cyl(-1.38, 1.16, 1.35, 0.049, 0.043, '#52736a');
}

function marketRoom() {
  floor(7.65, 5.95, ['#b8957a', '#b28e72', '#bd9b80', '#ad8a6f']);
  rug(0.94, -0.75, 3.6, 0.9);
  wall(7.65, -2.9, '#a0725b');
  sack(-3.3, 1.2, 0.9, '#cea46b');
  sack(-2.85, 1.35, 0.75, '#bb7659');
  crate(3.2, -0.6, 0.6, 0.5, 0.34, '#9d8b6b');
  crate(3.25, 0.0, 0.55, 0.45, 0.3, '#cea46b');
  windowFrame(-2.32, 1.01, -2.8, 1.95, 1.09);
  // Stall with a high back and its canopy set behind the selling surface.
  for (const x of [-0.99, 2.88]) box(x, 0.03, -2.02, 0.095, 2.35, 0.1, walnut);
  box(0.94, 0.06, -1.88, 3.81, 0.93, 0.64, '#805333');
  box(0.94, 0.99, -1.85, 3.98, 0.065, 0.79, sand);
  for (let i = 0; i < 12; i++) {
    box(-0.865 + i * 0.328, 2.11, -2.23, 0.328, 0.07, 0.58, i % 2 ? '#d2a581' : '#946854');
  }
  for (let i = 0; i < 9; i++) {
    const x = -0.68 + i * 0.4;
    jar(x, 1.057, -1.81, colors[(5 + i * 2) % colors.length], 0.42 + i % 3 * 0.16, 0.25 + 0.055 * (i % 3), 0.11);
  }
  table(1.98, 0.62, 1.84, 1.28, 0.84);
  for (let i = 0; i < 6; i++) {
    const x = 1.52 + (i % 3) * 0.44;
    const z = 0.40 + Math.floor(i / 3) * 0.42;
    box(x, 0.97, z, 0.32, 0.14, 0.29, i % 2 ? '#b39a72' : '#8e624d');
    box(x, 1.113, z, 0.09, 0.004, 0.29, i % 2 ? '#715334' : '#e2d2a8');
  }
  for (let i = 0; i < 3; i++) {
    const x = -2.89 + i * 0.54;
    box(x, 0.01, 0.04, 0.46, 0.26, 0.53, oak);
    for (let j = 0; j < 5; j++) cyl(x + (rnd() - 0.5) * 0.28, 0.27, 0.04 + (rnd() - 0.5) * 0.33, 0.055, 0.045, ['#cea46b', '#bb7659', '#9d8b6b'][i], false, 8);
  }
  box(-1.3, 0, 2.62, 1.3, 0.9, 0.34, '#7a5536');
  box(-1.3, 0.9, 2.62, 1.42, 0.05, 0.44, '#a77a50');
  for (let i = 0; i < 3; i++) box(-1.72 + i * 0.42, 0.1, 2.795, 0.3, 0.63, 0.01, '#6a4a30');
  lathe(-0.78, 0.95, 2.62, [[0, 0], [0.05, 0], [0.05, 0.01], [0.035, 0.03], [0.012, 0.07], [0.02, 0.08], [0, 0.085]], '#c9a86a', false, 14);
  plant(3.14, 0.02, 2.14, 0.8);
}

export function build() {
  buildRoom('bench', benchRoom);
  buildRoom('workshop', workshopRoom);
  buildRoom('garden', gardenRoom);
  buildRoom('market', marketRoom);
}
