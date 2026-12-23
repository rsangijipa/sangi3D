// Império set kit: tagged materials, room shells in four styles and wall-mounted pieces.
import { G } from '../../core/state.js';
import { box, cyl, lathe, mesh, roomParts, stick } from '../../rendering/geometry.js';
import { floor, planks, rug } from '../props.js';

/** Primitives that carry their surface, so every tone finds its material. */
const kit = (tag) => {
  const as = (make) => (...args) => {
    const previous = G.MAT;
    G.MAT = tag;
    try { return make(...args); } finally { G.MAT = previous; }
  };
  return { box: as(box), cyl: as(cyl), lathe: as(lathe), stick: as(stick) };
};
export const wood = kit('wood'), stone = kit('stone'), clay = kit('clay'), ceramic = kit('ceramic'), tile = kit('tile'),
  plaster = kit('plaster'), paper = kit('paper'), foliage = kit('plant'), cloth = kit('cloth'), metal = kit('metal'),
  glass = kit('glass'), glow = kit('glow');

export const BRASS = '#bb9f65', STEEL = '#a9aeab', IRON = '#4b524f', COPPER = '#c0794e', SAGE = '#7f9474', CREAM = '#e9dcc0',
  KRAFT = '#c9ae80', MARBLE = '#e4ddcd', LAMP = '#fff1cf', DAYLIGHT = '#d9e8d8';

/** 1 worn wood and clay, 2 treated wood, 3 pale stone and brass, 4 walnut, glass and steel. */
export const STYLES = {
  1: { floor: ['#86664a', '#7e5f42', '#8a6a4a', '#7a5c40'], wall: '#b59a78', wood: '#7a5536', top: '#9c7048', trim: '#624d37', handle: IRON, trimKit: wood },
  2: { floor: ['#93714f', '#8a6a4a', '#9a7754', '#8f6d4c'], wall: '#8b987d', wains: '#9c7048', wood: '#8a5f3c', top: '#b08a5c', trim: '#654c31', handle: BRASS, trimKit: wood },
  3: { tiles: ['#c4baa4', '#b9af98', '#cbc2ad', '#beb49e'], wall: '#ddd2b8', wains: '#71806b', wood: '#71806b', top: '#e0d6c0', trim: '#c9a878', handle: BRASS, trimKit: wood },
  4: { floor: ['#5a4030', '#513a2b', '#614636', '#563d2d'], wall: '#5d7162', wains: '#4a3426', wood: '#4a3426', top: MARBLE, trim: BRASS, handle: BRASS, trimKit: metal },
};

export const HALF_X = 3.9, HALF_Z = 2.975;
const FACE = { back: -2.825, side: 3.825 };

/** Places boxes on a wall: `u` runs along it, `off` is the distance from its inner face. */
export function on(wall, material) {
  return (u, y, off, w, h, d, c) => wall === 'back'
    ? material.box(u, y, FACE.back + off, w, h, d, c)
    : material.box(FACE.side - off, y, u, d, h, w, c);
}
export const at = (wall, u, off) => wall === 'back' ? [u, FACE.back + off] : [FACE.side - off, u];

/** Repaints what `make` builds, so classic furniture follows the style of the room. */
export function repaint(tones, make) {
  const parts = roomParts(), start = parts.length;
  make();
  for (let i = start; i < parts.length; i++) {
    const tone = tones[parts[i].c];
    if (tone) [parts[i].c, parts[i].k] = tone;
  }
}
/** Table tones of props.js mapped to a style. */
export const furniture = (style) => {
  const { wood: body, top } = STYLES[style], topTag = style === 4 ? 'stone' : 'wood';
  return style < 2 ? {} : {
    '#9c7048': [body, 'wood'], '#a77a50': [top, topTag], '#5e4029': [body, 'wood'], '#69482d': [body, 'wood'], '#805333': [body, 'wood'],
  };
};

function wallPanel(wall, st, { height = 2.35, brick }) {
  const put = on(wall, plaster), len = wall === 'back' ? 2 * HALF_X + 0.075 : 2 * HALF_Z, u = wall === 'back' ? 0.0375 : 0;
  put(u, 0, -0.075, len, height, 0.15, st.wall);
  if (brick) {
    const row = on(wall, clay);
    for (let j = 0; j < 6; j++) {
      const n = Math.round(len / 0.62), w = len / n;
      for (let i = 0; i < n; i++) row(u - len / 2 + (i + 0.5) * w + (j % 2 ? w / 4 : -w / 4) * (i && i < n - 1 ? 1 : 0), 0.1 + j * 0.17, 0.02, w - 0.03, 0.15, 0.04, ['#a45a42', '#b06a4e', '#99523d'][(i * 2 + j) % 3]);
    }
  } else if (st.wains) {
    const panel = on(wall, wood), n = Math.round(len / 0.65);
    panel(u, 0.1, 0.015, len, 0.82, 0.03, st.wains);
    for (let i = 0; i <= n; i++) panel(u - len / 2 + 0.04 + i * (len - 0.08) / n, 0.1, 0.04, 0.05, 0.82, 0.03, st.wains);
  }
  const trim = on(wall, st.trimKit);
  if (st.wains || brick) trim(u, brick ? 1.12 : 0.92, 0.04, len, 0.05, 0.08, st.trim);
  on(wall, wood)(u, 0, 0.035, len, 0.1, 0.07, st.wood);
  trim(u, height - 0.08, 0.04, len, 0.08, 0.09, st.trim);
}

/** Boards for wood, laid pieces for anything else. */
export function ground(tag, tones) {
  const previous = G.MAT;
  G.MAT = tag;
  try { (tag === 'wood' ? planks : floor)(2 * HALF_X, 2 * HALF_Z, tones); } finally { G.MAT = previous; }
}

/** Floor plus the two far walls; either wall can be left out for tents, glazing or open air. */
export function shell(style, { walls = ['back', 'side'], tone, brick, height, paving } = {}) {
  const st = { ...STYLES[style], ...(tone ? { wall: tone } : {}) };
  if (paving) ground('stone', paving);
  else ground(st.tiles ? 'tile' : 'wood', st.tiles ?? st.floor);
  for (const wall of walls) wallPanel(wall, st, { brick, height });
  return st;
}

/** Single sheet of glass facing the front (or the left side), so only one layer dims what is behind it. */
export function sheet(x, y, z, w, h, side = false) {
  const previous = G.MAT, a = w / 2;
  G.MAT = 'glass';
  const corners = side ? [[x, y, z - a], [x, y, z + a], [x, y + h, z + a], [x, y + h, z - a]] : [[x - a, y, z], [x + a, y, z], [x + a, y + h, z], [x - a, y + h, z]];
  mesh(corners, [[0, 1, 2, 3]], '#8db5a6');
  G.MAT = previous;
}

/** Woven rug in tones that suit the room style. */
export function carpet(style, ...place) {
  const tones = style < 3
    ? { '#8c4a3a': ['#7d4a3c', 'cloth'], '#a8623f': ['#8f6148', 'cloth'] }
    : { '#6d3b30': ['#3f5245', 'cloth'], '#8c4a3a': ['#566b59', 'cloth'], '#a8623f': ['#74876f', 'cloth'], '#3f5a4c': ['#e0d6c0', 'cloth'] };
  repaint(tones, () => rug(...place));
}

/** Paned window with daylight behind it. */
export function pane(wall, u, y, w, h, st, cols = 3, rows = 2) {
  const frame = on(wall, st.trimKit), light = on(wall, glow);
  light(u, y, 0.01, w, h, 0.02, DAYLIGHT);
  for (let i = 0; i <= cols; i++) frame(u - w / 2 + w * i / cols, y, 0.03, i % cols ? 0.035 : 0.07, h, 0.05, st.trim);
  for (let i = 0; i <= rows; i++) frame(u, y + h * i / rows - 0.02, 0.03, w + 0.07, i % rows ? 0.035 : 0.06, 0.05, st.trim);
  on(wall, wood)(u, y - 0.09, 0.1, w + 0.22, 0.06, 0.24, st.top);
}

export function curtains(wall, u, y, w, h, tone) {
  const put = on(wall, cloth);
  on(wall, metal)(u, y + h, 0.12, w + 0.3, 0.03, 0.03, BRASS);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(u + s * (w / 2 + 0.05 - i * 0.09), y - 0.1, 0.1 + (i % 2) * 0.025, 0.09, h + 0.1, 0.03, tone);
}

const GLAZES = ['#8fb3a4', '#c98f62', '#d8c49c', '#7f9474', '#b5654a', '#dfe5da'];
/** Shelf board with bottles, boxes or bowls. */
export function shelf(wall, u, y, w, n, goods, st, depth = 0.26) {
  on(wall, wood)(u, y, depth / 2, w, 0.045, depth, st.top);
  for (const s of [-1, 1]) on(wall, st.trimKit)(u + s * (w / 2 - 0.12), y - 0.13, 0.06, 0.04, 0.13, 0.1, st.trim);
  for (let i = 0; i < n; i++) {
    const [x, z] = at(wall, u - w / 2 + (i + 0.5) * w / n, depth / 2), tone = GLAZES[(i * 5 + Math.round(u * 3 + y * 7)) % GLAZES.length];
    if (goods === 'boxes') {
      const h = 0.13 + (i % 3) * 0.04;
      paper.box(x, y + 0.045, z, 0.17, h, 0.15, i % 2 ? KRAFT : '#dccba4');
      cloth.box(x, y + 0.045, z, 0.176, h + 0.004, 0.03, i % 3 ? SAGE : '#b5654a');
    } else if (goods === 'bowls') ceramic.lathe(x, y + 0.045, z, [[0, 0], [0.04, 0], [0.09, 0.07], [0.095, 0.08], [0.06, 0.05], [0, 0.03]], tone, false, 12);
    else {
      const h = 0.15 + (i % 3) * 0.045;
      ceramic.lathe(x, y + 0.045, z, [[0, 0], [0.055, 0], [0.06, h * 0.65], [0.024, h * 0.82], [0.024, h], [0, h]], tone, false, 10);
      wood.cyl(x, y + 0.045 + h, z, 0.026, 0.03, '#b08a5a', false, 7);
    }
  }
}

/** Closed cabinet standing against a wall. */
export function cabinet(wall, u, w, h, depth, st, doors = 2) {
  const body = on(wall, wood), knob = on(wall, metal);
  body(u, 0.06, depth / 2, w, h - 0.06, depth, st.wood);
  body(u, 0, depth / 2 - 0.03, w - 0.08, 0.06, depth - 0.06, '#3b2a1d');
  on(wall, st.top === MARBLE ? stone : wood)(u, h, depth / 2 + 0.02, w + 0.08, 0.05, depth + 0.06, st.top);
  for (let i = 0; i < doors; i++) {
    const du = u - w / 2 + (i + 0.5) * w / doors;
    body(du, 0.12, depth + 0.01, w / doors - 0.06, h - 0.2, 0.025, st.wood);
    knob(du + (i % 2 ? -1 : 1) * (w / doors / 2 - 0.09), h * 0.55, depth + 0.035, 0.03, 0.09, 0.025, st.handle);
  }
}

/** Ceiling lamp with a lit bulb. */
export function lamp(x, z, y = 1.95, tone = BRASS) {
  metal.stick([x, 2.6, z], [x, y + 0.14, z], 0.013, IRON, false, 5);
  metal.lathe(x, y, z, [[0.24, 0], [0.23, 0.03], [0.1, 0.15], [0.035, 0.19], [0, 0.2]], tone, false, 18);
  glow.lathe(x, y - 0.05, z, [[0, 0], [0.07, 0.02], [0.075, 0.06], [0, 0.09]], LAMP, false, 10);
}

/** Sagging string of small lit bulbs between two points. */
export function festoon(a, b, n = 7, sag = 0.18) {
  let previous = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, point = a.map((v, k) => v + (b[k] - v) * t);
    point[1] -= Math.sin(t * Math.PI) * sag;
    cloth.stick(previous, point, 0.007, '#3b2a1d', false, 4);
    if (i < n) glow.lathe(point[0], point[1] - 0.075, point[2], [[0, 0], [0.03, 0.02], [0.026, 0.05], [0, 0.07]], LAMP, false, 7);
    previous = point;
  }
}

/** Neat stack of closed parcels. */
export function parcels(x, z, n, k = 1, y = 0) {
  for (let i = 0; i < n; i++) {
    const w = (0.42 - (i % 3) * 0.05) * k, h = 0.24 * k, base = y + Math.floor(i / 2) * h, dx = (i % 2 ? 0.24 : -0.2) * k;
    paper.box(x + dx, base, z + (i % 3 - 1) * 0.03, w, h - 0.012, 0.36 * k, i % 2 ? KRAFT : '#bb9d6c');
    paper.box(x + dx, base, z + (i % 3 - 1) * 0.03, 0.05 * k, h - 0.008, 0.365 * k, '#e2d5ab');
  }
}
