// Where customers come in. The setting follows the phase; counter and display follow the shop level.
import { bowl, lathe, plant, table } from '../../rendering/geometry.js';
import { crate, sack, tuft } from '../props.js';
import { goodsRow, hero } from './heroes.js';
import { BRASS, cabinet, carpet, ceramic, clay, cloth, CREAM, curtains, festoon, foliage, furniture, glass, glow, ground, IRON, KRAFT, LAMP, lamp, metal, on, pane, paper, parcels, repaint, SAGE, shelf, shell, STEEL, stone, wood } from './shell.js';

const COBBLE = ['#8e8a80', '#99958a', '#858177', '#938f84'];

function door(wall, u, st, tone) {
  const put = on(wall, wood);
  put(u, 0, 0.03, 1.06, 2.08, 0.08, st.trimKit === wood ? st.trim : st.wood);
  put(u, 0.02, 0.08, 0.88, 1.98, 0.05, tone);
  for (const y of [0.22, 1.1]) put(u, y, 0.115, 0.62, 0.7, 0.02, st.top === '#e4ddcd' ? '#6b4a33' : st.top);
  on(wall, metal)(u - 0.34, 0.95, 0.14, 0.05, 0.14, 0.05, BRASS);
}

function hedge(x, z, w, d, h = 0.75) {
  const n = Math.max(1, Math.round(Math.max(w, d) / 0.34));
  for (let i = 0; i < n; i++) {
    const o = (i + 0.5) / n - 0.5;
    foliage.lathe(x + (w > d ? o * w : 0), 0, z + (w > d ? 0 : o * d), [[0.2, 0], [0.25, h * 0.4], [0.2, h * 0.85], [0, h + (i % 3) * 0.05]], ['#486643', '#5f8a4a', '#557b56'][i % 3], false, 8);
  }
}

const SCENES = [
  function doorstep() {
    // The street side of the house.
    const st = shell(1, { walls: ['back'], tone: '#d3bd94', paving: COBBLE });
    on('back', clay)(0.04, 2.35, 0.12, 7.95, 0.1, 0.5, '#a8603e');
    for (let i = 0; i < 20; i++) on('back', clay)(-3.75 + i * 0.4, 2.42, 0.14, 0.3, 0.07, 0.52, i % 2 ? '#b5654a' : '#a8603e');
    door('back', 0.35, st, '#4f6f5f');
    stone.box(0.35, 0, -2.5, 1.3, 0.12, 0.6, '#bcb19a');
    for (const u of [-2.1, 2.35]) {
      pane('back', u, 1.0, 1.4, 1.0, st);
      curtains('back', u, 1.0, 1.2, 1.0, '#d9c69c');
      wood.box(u, 0.72, -2.6, 1.5, 0.2, 0.28, '#8a5f3c');
      for (let i = 0; i < 6; i++) foliage.lathe(u - 0.6 + i * 0.24, 0.88, -2.6, [[0.09, 0], [0.12, 0.1], [0, 0.24]], ['#7d9b55', '#c4566a', '#a689c9'][i % 3], false, 6);
    }
    hedge(3.65, 0.1, 0.4, 5.2, 0.95);
    for (let i = 0; i < 7; i++) wood.box(3.3, 0.02, -2.2 + i * 0.75, 0.05, 0.8, 0.13, CREAM);
    for (const y of [0.25, 0.6]) wood.box(3.33, y, 0.05, 0.03, 0.06, 5.0, CREAM);
    metal.box(1.15, 1.75, -2.6, 0.16, 0.22, 0.16, IRON);
    glow.box(1.15, 1.79, -2.6, 0.17, 0.13, 0.1, LAMP);
    table(-0.6, -0.1, 1.5, 0.85, 0.62);
    for (let i = 0; i < 3; i++) bowl(-1.05 + i * 0.45, 0.75, -0.1, 0.17, ['#bc8053', '#9f7551', '#ae9467'][i]);
    plant(-3.3, 0.02, -2.2, 0.95);
    plant(-3.35, 0.02, -1.35, 0.7);
    sack(-2.9, -0.2, 0.85, '#92955b');
  },
  function fair() {
    ground('stone', COBBLE);
    // Neighbour stalls closing the square.
    const neighbour = (x, z, side, tones) => {
      const w = 2.0, box = (u, y, v, a, h, b, kit, c) => side ? kit.box(x + v, y, z + u, b, h, a, c) : kit.box(x + u, y, z + v, a, h, b, c);
      box(0, 0, 0, w, 0.82, 0.6, wood, '#8a5f3c');
      box(0, 0.82, 0, w + 0.1, 0.05, 0.7, wood, '#b08a5c');
      for (const u of [-w / 2 + 0.05, w / 2 - 0.05]) box(u, 0, side ? 0.3 : -0.3, 0.08, 2.05, 0.08, wood, '#7a5536');
      for (let i = 0; i < 8; i++) {
        const u = -w / 2 + (i + 0.5) * w / 8;
        box(u, 1.98 - 0, side ? 0.1 : -0.1, w / 8, 0.05, 0.95, cloth, tones[i % 2]);
        box(u, 1.78, side ? -0.38 : 0.38, w / 8, 0.22, 0.03, cloth, tones[i % 2]);
      }
      for (let i = 0; i < 4; i++) {
        box(-0.72 + i * 0.48, 0.87, 0, 0.4, 0.12, 0.42, wood, '#9c7048');
        for (let k = 0; k < 4; k++) {
          const u = -0.82 + i * 0.48 + (k % 2) * 0.2, v = -0.1 + Math.floor(k / 2) * 0.2;
          clay.lathe(side ? x + v : x + u, 0.97, side ? z + u : z + v, [[0, 0], [0.085, 0.03], [0.07, 0.1], [0, 0.13]], [['#b5654a', '#d8b46a'], ['#7d9b55', '#c98f62'], ['#a689c9', '#b5654a'], ['#d8b46a', '#5f8a4a']][i][k % 2], false, 7);
        }
      }
    };
    neighbour(-2.3, -2.35, false, ['#b5654a', CREAM]);
    neighbour(0.4, -2.35, false, ['#d8b46a', CREAM]);
    neighbour(3.3, -1.2, true, ['#7b8fa3', CREAM]);
    for (const [x, z] of [[-3.75, -2.75], [3.75, -2.75], [3.75, 2.6]]) {
      wood.box(x, 0, z, 0.1, 2.6, 0.1, '#7a5536');
      metal.lathe(x, 2.6, z, [[0, 0], [0.07, 0.03], [0, 0.12]], BRASS, false, 9);
    }
    festoon([-3.75, 2.55, -2.75], [3.75, 2.55, -2.75], 16, 0.35);
    festoon([3.75, 2.55, -2.75], [3.75, 2.55, 2.6], 12, 0.3);
    for (let i = 0; i < 14; i++) cloth.box(3.72, 2.12 - Math.sin((i + 0.5) / 14 * Math.PI) * 0.25, -2.4 + i * 0.36, 0.015, 0.2, 0.2, ['#b5654a', '#d8b46a', SAGE][i % 3]);
    hero('banca-feira', () => { goodsRow(0, 0.84, 0.28, 0.74, 5); goodsRow(0, 1.24, -0.34, 1.3, 9, 1); });
    hedge(-3.6, -1.0, 0.4, 0.9, 0.6);
    crate(3.35, 1.0, 0.55, 0.5, 0.34, '#d8b46a');
    crate(3.3, 1.6, 0.6, 0.5, 0.3, '#7d9b55');
    sack(3.3, 2.3, 0.85, '#cea46b');
    for (let i = 0; i < 5; i++) tuft(-3.7 + i * 0.35, -0.3 + (i % 2) * 0.12, 0.8);
  },
  function atelierShop() {
    const st = shell(2);
    carpet(2, -0.6, 1.0, 3.6, 1.9);
    door('back', -2.9, st, '#71806b');
    pane('back', -1.0, 1.05, 1.9, 1.1, st, 3);
    cabinet('back', 1.85, 3.0, 0.88, 0.5, st, 5);
    shelf('back', 1.85, 1.3, 2.9, 10, 'bottles', st);
    shelf('back', 1.85, 1.78, 2.9, 10, 'boxes', st);
    for (let i = 0; i < 5; i++) bowl(0.75 + i * 0.55, 0.93, -2.55, 0.17, ['#516b59', '#a9977d', '#568b83', '#bc8053', '#47685c'][i]);
    pane('side', -1.1, 1.05, 1.7, 1.1, st, 3);
    shelf('side', 1.5, 1.3, 1.7, 6, 'boxes', st);
    shelf('side', 1.5, 1.75, 1.7, 5, 'bowls', st);
    repaint(furniture(2), () => table(-0.6, -0.1, 1.9, 0.95, 0.72));
    goodsRow(-0.6, 0.85, 0.12, 1.5, 9);
    for (let i = 0; i < 3; i++) lathe(-1.1 + i * 0.5, 0.85, -0.28, [[0, 0], [0.12, 0], [0.14, 0.2], [0.08, 0.26], [0, 0.26]], ['#516b59', '#a9977d', '#568b83'][i], false, 16);
    plant(3.45, 0.02, -2.0, 0.9);
    plant(-3.4, 0.02, -1.5, 0.85);
    for (const x of [-1.5, 0.3]) lamp(x, 0.0);
  },
  function streetShop() {
    const st = shell(3);
    // Shop window with the door in the middle of the side wall and a full wall of stock.
    carpet(3, -0.6, 1.0, 3.6, 1.9);
    cabinet('back', 0, 7.0, 0.88, 0.5, st, 11);
    for (const y of [1.24, 1.64, 2.02]) shelf('back', 0, y, 6.8, 21, y === 1.64 ? 'bottles' : 'boxes', st, 0.24);
    for (let i = 0; i < 6; i++) ceramic.lathe(-3.0 + i * 1.2, 0.93, -2.55, [[0, 0], [0.1, 0], [0.14, 0.12], [0.1, 0.22], [0.06, 0.24], [0, 0.24]], ['#8fb3a4', '#dfe5da', '#c98f62'][i % 3], false, 14);
    pane('side', -1.55, 0.7, 1.9, 1.5, st, 3);
    door('side', 0.35, st, '#71806b');
    pane('side', 2.0, 0.7, 1.4, 1.5, st, 2);
    // Round table in the middle with a small pyramid of boxes.
    wood.lathe(-0.6, 0, -0.1, [[0, 0], [0.34, 0], [0.1, 0.08], [0.08, 0.7], [0.62, 0.74], [0.62, 0.8], [0, 0.8]], '#e0d6c0', false, 26);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6 - j * 2; i++) {
      const a = i * 2 * Math.PI / (6 - j * 2);
      paper.box(-0.6 + Math.cos(a) * (0.36 - j * 0.12), 0.8 + j * 0.16, -0.1 + Math.sin(a) * (0.36 - j * 0.12), 0.18, 0.155, 0.18, [SAGE, CREAM, KRAFT][(i + j) % 3]);
    }
    plant(3.45, 0.02, -2.35, 0.7);
    plant(-3.4, 0.02, -1.6, 0.9);
    for (const x of [-2.3, -0.6, 1.1]) lamp(x, 0.0);
  },
  function dispatch() {
    const st = { ...shell(3, { brick: true, tone: '#c9c3b2' }), trim: IRON, trimKit: metal, wood: '#5f7263' };
    // Roller door, pallets and the parcel shelf of the wholesale desk.
    for (let i = 0; i < 13; i++) on('back', metal)(-2.0, 0.05 + i * 0.16, 0.05, 2.5, 0.15, 0.06, i % 2 ? '#7d8c80' : '#6f7f73');
    for (const u of [-3.32, -0.68]) on('back', metal)(u, 0, 0.08, 0.12, 2.25, 0.14, IRON);
    on('back', metal)(-2.0, 2.12, 0.12, 2.8, 0.2, 0.24, IRON);
    for (const x of [0.2, 1.75, 3.3]) for (const z of [-2.7, -2.2]) metal.box(x, 0, z, 0.07, 2.15, 0.07, IRON);
    for (let s = 0; s < 3; s++) {
      metal.box(1.75, 0.35 + s * 0.68, -2.45, 3.2, 0.06, 0.6, '#c98f62');
      for (let i = 0; i < 6; i++) paper.box(0.45 + i * 0.52, 0.41 + s * 0.68, -2.45, 0.44, 0.34 + ((i + s) % 3) * 0.07, 0.46, (i + s) % 2 ? KRAFT : '#bb9d6c');
    }
    pane('side', -1.0, 1.28, 2.2, 0.9, st, 5, 3);
    pane('side', 1.7, 1.28, 1.8, 0.9, st, 4, 3);
    const pallet = (x, z, n) => {
      for (let i = 0; i < 4; i++) wood.box(x - 0.36 + i * 0.24, 0.08, z, 0.19, 0.04, 0.85, '#b08a5c');
      for (const s of [-1, 0, 1]) wood.box(x, 0, z + s * 0.34, 0.92, 0.08, 0.09, '#8a5f3c');
      for (let i = 0; i < n; i++) paper.box(x - 0.21 + (i % 2) * 0.42, 0.12 + Math.floor(i / 4) * 0.34, z - 0.2 + (Math.floor(i / 2) % 2) * 0.4, 0.4, 0.33, 0.38, i % 3 ? KRAFT : '#bb9d6c');
    };
    pallet(-1.2, -0.2, 8);
    pallet(0.0, -0.2, 6);
    pallet(3.25, -1.0, 7);
    metal.box(-3.0, 0.12, -0.9, 0.5, 0.05, 0.9, SAGE);
    metal.stick([-3.2, 0.12, -1.3], [-3.2, 1.05, -1.5], 0.025, SAGE, false, 7);
    metal.stick([-2.8, 0.12, -1.3], [-2.8, 1.05, -1.5], 0.025, SAGE, false, 7);
    metal.stick([-3.2, 1.05, -1.5], [-2.8, 1.05, -1.5], 0.025, SAGE, false, 7);
    parcels(-3.0, -0.85, 2, 1, 0.17);
    for (const x of [-1.6, 0.4]) lamp(x, 0.3, 1.95, SAGE);
    metal.box(0, 2.27, -2.0, 7.6, 0.1, 0.1, IRON);
  },
  function brandHall() {
    const st = shell(4);
    carpet(4, -0.6, 0.75, 4.4, 2.6);
    // Lit wall of the house collection.
    for (let i = 0; i < 5; i++) {
      const u = -2.9 + i * 1.35;
      on('back', wood)(u, 0.98, 0.1, 1.2, 1.2, 0.2, '#4a3426');
      on('back', glow)(u, 1.04, 0.205, 1.08, 1.08, 0.012, '#f3dfb4');
      for (const y of [1.04, 1.4, 1.76]) {
        on('back', wood)(u, y, 0.27, 1.1, 0.025, 0.14, '#6b4a33');
        goodsRow(u, y + 0.025, -2.55, 1.0, 6, i);
      }
    }
    cabinet('back', -0.2, 6.9, 0.92, 0.5, st, 10);
    pane('side', -1.5, 0.5, 2.0, 1.7, st, 3);
    // Banners of the Grande Feira.
    for (const [u, tone] of [[0.1, SAGE], [2.6, SAGE]]) {
      on('side', cloth)(u, 0.75, 0.08, 0.6, 1.45, 0.03, tone);
      on('side', metal)(u, 2.18, 0.08, 0.74, 0.04, 0.06, BRASS);
      on('side', cloth)(u, 1.25, 0.1, 0.3, 0.3, 0.01, '#d8b46a');
      on('side', cloth)(u, 0.82, 0.1, 0.6, 0.05, 0.01, '#d8b46a');
    }
    door('side', 1.35, st, '#71806b');
    hero('expositor-feira', () => {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) goodsRow(s * 0.62, 0.65 + i * 0.4, -0.38, 0.46, 4, i);
      ceramic.lathe(0, 0.855, 0.12, [[0, 0], [0.12, 0], [0.15, 0.1], [0.1, 0.2], [0.05, 0.24], [0.06, 0.28], [0, 0.28]], '#8fb3a4', false, 18);
    });
    for (const x of [-2.1, 0.9]) {
      metal.cyl(x, 0, 1.05, 0.1, 0.03, BRASS, false, 14);
      metal.stick([x, 0.03, 1.05], [x, 0.75, 1.05], 0.02, BRASS, false, 8);
      metal.lathe(x, 0.75, 1.05, [[0.03, 0], [0.045, 0.04], [0, 0.08]], BRASS, false, 10);
    }
    cloth.stick([-2.1, 0.7, 1.05], [-0.6, 0.52, 1.05], 0.025, '#8c4a3a', false, 6);
    cloth.stick([-0.6, 0.52, 1.05], [0.9, 0.7, 1.05], 0.025, '#8c4a3a', false, 6);
    for (const [x, z] of [[3.4, -2.35], [-3.45, -1.4]]) {
      stone.cyl(x, 0, z, 0.28, 0.42, '#e4ddcd', false, 20);
      plant(x, 0.42, z, 0.8);
    }
    for (const x of [-2.1, 0.9]) lamp(x, 0.1, 2.05);
  },
];

const COUNTER = [
  function tableTop() {
    wood.box(-1.3, 0.82, 2.62, 1.36, 0.06, 0.42, '#a77a50');
    for (const x of [-1.9, -0.7]) for (const z of [2.47, 2.77]) wood.box(x, 0, z, 0.07, 0.82, 0.07, '#7a5536');
    cloth.box(-1.3, 0.88, 2.62, 1.1, 0.008, 0.44, CREAM);
    cloth.box(-1.3, 0.6, 2.838, 1.1, 0.285, 0.008, CREAM);
    wood.box(-0.85, 0.89, 2.62, 0.24, 0.12, 0.2, '#8a5f3c');
    goodsRow(-1.5, 0.89, 2.62, 0.6, 4);
    table(2.2, 0.62, 1.7, 1.1, 0.72);
    for (let i = 0; i < 4; i++) {
      wood.box(1.65 + i * 0.37, 0.85, 0.42, 0.32, 0.1, 0.4, '#b08a5c');
      goodsRow(1.65 + i * 0.37, 0.95, 0.42, 0.26, 2, i);
    }
    goodsRow(2.2, 0.85, 0.92, 1.3, 7, 2);
  },
  function counterAndShelf() {
    wood.box(-1.3, 0, 2.62, 1.3, 0.88, 0.36, '#8a5f3c');
    for (let i = 0; i < 3; i++) wood.box(-1.72 + i * 0.42, 0.12, 2.81, 0.36, 0.62, 0.02, '#b08a5c');
    wood.box(-1.3, 0.88, 2.62, 1.42, 0.06, 0.46, '#c1a17c');
    metal.box(-0.86, 0.94, 2.6, 0.3, 0.16, 0.24, BRASS);
    metal.box(-0.86, 1.1, 2.54, 0.26, 0.14, 0.06, BRASS);
    goodsRow(-1.55, 0.94, 2.62, 0.6, 4);
    repaint(furniture(2), () => table(2.2, 0.62, 1.8, 1.2, 0.6));
    for (let s = 0; s < 3; s++) {
      wood.box(2.2, 0.73, 0.86 - s * 0.32, 1.7, 0.1 + s * 0.2, 0.32, s % 2 ? '#8a5f3c' : '#9c7048');
      goodsRow(2.2, 0.83 + s * 0.2, 0.86 - s * 0.32, 1.55, 9, s);
    }
  },
  function litShowcase() {
    wood.box(-1.3, 0, 2.62, 1.3, 0.9, 0.36, SAGE);
    for (let i = 0; i < 4; i++) wood.box(-1.78 + i * 0.32, 0.1, 2.81, 0.27, 0.7, 0.02, '#8fa185');
    metal.box(-1.3, 0.86, 2.62, 1.34, 0.04, 0.4, BRASS);
    stone.box(-1.3, 0.9, 2.62, 1.42, 0.06, 0.46, '#e0d6c0');
    metal.box(-0.86, 0.96, 2.6, 0.28, 0.14, 0.22, IRON);
    glow.box(-0.86, 1.12, 2.5, 0.22, 0.13, 0.015, '#d9e8d8');
    paper.box(-1.55, 0.96, 2.62, 0.3, 0.2, 0.16, CREAM);
    hero('vitrine-loja', () => { for (let i = 0; i < 3; i++) goodsRow(0, [0.475, 0.805, 1.125][i], 0.04, 1.36, 9, i); });
    goodsRow(2.2, 1.5, 0.62, 1.2, 6, 1);
  },
  function showroom() {
    wood.box(-1.3, 0.06, 2.62, 1.3, 0.84, 0.36, '#4a3426');
    glow.box(-1.3, 0.03, 2.8, 1.24, 0.03, 0.015, LAMP);
    for (let i = 0; i < 9; i++) metal.box(-1.86 + i * 0.14, 0.14, 2.805, 0.02, 0.68, 0.015, BRASS);
    stone.box(-1.3, 0.9, 2.62, 1.44, 0.07, 0.48, '#e4ddcd');
    metal.stick([-0.88, 0.97, 2.6], [-0.88, 1.08, 2.6], 0.02, STEEL, false, 7);
    metal.box(-0.88, 1.08, 2.6, 0.34, 0.24, 0.03, IRON);
    glow.box(-0.88, 1.1, 2.618, 0.3, 0.2, 0.006, '#d9e8d8');
    glass.cyl(-1.62, 0.97, 2.62, 0.09, 0.24, '#dbeee6', false, 14);
    clay.lathe(-1.62, 0.97, 2.62, [[0.05, 0], [0.03, 0.08], [0, 0.15]], '#8c5538', false, 9);
    // Lit island with glass domes.
    wood.box(2.2, 0.08, 0.62, 1.7, 0.66, 1.1, '#4a3426');
    glow.box(2.2, 0.04, 0.62, 1.62, 0.04, 1.02, LAMP);
    metal.box(2.2, 0.72, 0.62, 1.74, 0.025, 1.14, BRASS);
    stone.box(2.2, 0.745, 0.62, 1.8, 0.07, 1.2, '#e4ddcd');
    for (let i = 0; i < 3; i++) {
      const x = 1.65 + i * 0.55;
      metal.cyl(x, 0.815, 0.4, 0.2, 0.03, BRASS, false, 20);
      glass.lathe(x, 0.845, 0.4, [[0.18, 0], [0.18, 0.3], [0.12, 0.4], [0, 0.44]], '#dbeee6', false, 18);
      paper.box(x, 0.845, 0.4, 0.14, 0.24, 0.12, [SAGE, CREAM, '#8c4a3a'][i]);
      metal.box(x, 0.95, 0.4, 0.144, 0.025, 0.124, BRASS);
    }
    goodsRow(2.2, 0.815, 0.96, 1.5, 9, 1);
  },
];

export function market(t) {
  SCENES[t.phase - 1]();
  COUNTER[t.levels.loja - 1]();
}
