// Furniture and set dressing shared by the classic rooms and the Império rooms.
import { G } from '../core/state.js';
import { box, cyl, lathe, leaf, rnd, stick, table } from '../rendering/geometry.js';

// Same positions as LAMPS in rendering/RenderPipeline.ts (kept here to avoid importing Three).
export const LAMPS = [[-2.35, 2.17, -2.36], [0.1, 2.17, -2.36], [2.35, 2.17, -2.36]];

export const oak = '#9c7048';
export const walnut = '#624d37';
export const sand = '#b19668';
export const sage = '#71806b';

export function floor(width, depth, palette, offsetZ = 0) {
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

export function wall(width, z, color, height = 2.35) {
  box(0, 0, z, width, height, 0.15, color);
  box(0, 0.02, z + 0.1, width, 0.09, 0.1, walnut);
  box(0, height - 0.08, z + 0.1, width, 0.08, 0.1, walnut);
}

export function windowFrame(x, y, z, w, h) {
  box(x, y - 0.07, z, w + 0.2, 0.11, 0.23, sand);
  box(x, y, z - 0.045, w, h, 0.045, '#486654');
  for (let i = 0; i <= 4; i++) box(x - w / 2 + w * i / 4, y, z, 0.045, h, 0.06, '#b5ac82');
  for (let i = 0; i <= 2; i++) box(x, y + h * i / 2, z, w, 0.045, 0.06, '#b5ac82');
}

export function balance(x, z) {
  box(x, 1.18, z, 0.54, 0.066, 0.45, '#47685c');
  G.MAT = 'metal';
  cyl(x, 1.246, z, 0.19, 0.044, '#967b54', false, 24);
  lathe(x, 1.29, z, [[0, 0], [0.16, 0], [0.205, 0.07], [0.205, 0.084], [0.188, 0.084], [0.147, 0.026], [0, 0.026]], '#bb9f65', false, 24);
  G.MAT = '';
  box(x, 1.247, z + 0.19, 0.18, 0.018, 0.081, '#2b3f35');
  for (let i = 0; i < 5; i++) box(x - 0.06 + i * 0.03, 1.266, z + 0.19, 0.012, 0.002, 0.024, '#e2d2a8');
}

/** Staggered oak boards running along X; warmer and calmer than tiles under the overhead camera. */
export function planks(width, depth, palette) {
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
export function rug(x, z, w, d) {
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
export function pendant(x, y, z) {
  stick([x, 2.35, z], [x, y + 0.16, z], 0.008, '#3b2a1d', false, 5);
  G.MAT = 'metal';
  lathe(x, y, z, [[0.16, 0], [0.155, 0.02], [0.09, 0.12], [0.03, 0.16], [0, 0.17]], '#b08a4a', false, 18);
  G.MAT = '';
  lathe(x, y - 0.02, z, [[0, 0], [0.05, 0], [0.05, 0.04], [0, 0.06]], '#f6e7c4', false, 10);
}

/** Hanging herb bundles drying on a wall rail. */
export function herbRail(x0, count, z) {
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
export function sack(x, z, k, fill) {
  lathe(x, 0.0, z, [[0, 0], [0.2 * k, 0], [0.25 * k, 0.12 * k], [0.24 * k, 0.32 * k], [0.17 * k, 0.43 * k], [0.08 * k, 0.47 * k], [0, 0.47 * k]], '#a08660', false, 14);
  cyl(x, 0.43 * k, z, 0.085 * k, 0.04 * k, '#6d3b30', false, 10);
  cyl(x, 0.465 * k, z, 0.1 * k, 0.02, fill, false, 10);
}

/** Open slatted crate. */
export function crate(x, z, w, d, h, fill) {
  for (const s of [-1, 1]) {
    box(x, 0.0, z + s * (d / 2 - 0.02), w, h, 0.04, oak);
    box(x + s * (w / 2 - 0.02), 0.0, z, 0.04, h, d - 0.08, oak);
  }
  box(x, 0.02, z, w - 0.08, 0.02, d - 0.08, walnut);
  if (fill) box(x, h - 0.08, z, w - 0.1, 0.05, d - 0.1, fill);
}

/** Low tuft of grass/leaves for soil edges. */
export function tuft(x, z, k = 1) {
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + rnd();
    leaf([x, 0.0, z], a, 0.6 + rnd() * 0.4, 0.14 * k, 0.025 * k, ['#5f8a4a', '#7d9b55', '#4c7a45'][i % 3]);
  }
}

export function dryingShelves() {
  table(2.75, 0.75, 1.45, 2.25, 0.9);
  for (let i = 0; i < 3; i++) {
    const y = 1.04 + i * 0.35;
    // Open slats reveal lower trays from the inspection camera.
    for (let j = 0; j < 8; j++) box(2.18 + j * 0.15, y, 0.66, 0.062, 0.055, 1.53, sand);
    for (const edge of [-1, 1]) box(2.7, y, 0.66 + edge * 0.7, 1.32, 0.082, 0.1, '#7c4b32');
  }
  for (const x of [2.05, 3.36]) for (const z of [-0.13, 1.48]) box(x, 0.98, z, 0.07, 0.87, 0.07, '#654c31');
}
