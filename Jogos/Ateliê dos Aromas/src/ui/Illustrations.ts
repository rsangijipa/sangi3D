import { RECIPES } from '../data/recipes.js';
import { BASES, color } from '../data/catalog.js';

const recipeArt = import.meta.glob('../assets/recipe-art/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export function recipeIllustration(recipeId: string): string {
  return recipeArt[`../assets/recipe-art/${recipeId}.webp`] ?? recipeArt['../assets/recipe-art/r01.webp'];
}

interface Lot {
  recipe: number;
  shape?: string;
  packaging?: string;
  ingredients?: Record<string, number>;
  name?: string;
  q?: number;
  day?: number;
  mode?: string;
}

const WIDTH = 512;
const HEIGHT = 320;
const herbs = new Set(['Alecrim', 'Arruda', 'Capim-limão', 'Eucalipto', 'Hortelã', 'Louro', 'Manjericão', 'Patchouli', 'Sálvia branca', 'Tomilho', 'Vetiver']);
const petals = new Map([['Lavanda', '#a991c0'], ['Camomila', '#e8dcac'], ['Rosa', '#bd8497'], ['Jasmim', '#ebdcc8'], ['Hibisco', '#b96273'], ['Calêndula', '#d8a34b']]);
const peels = new Map([['Casca de laranja', '#d48a4a'], ['Casca de limão', '#d1bf66'], ['Casca de maçã', '#ba7461'], ['Casca de banana', '#bb9a61']]);

function randomFrom(text: string): () => number {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function makeCanvas(label: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  canvas.className = 'botanical-illustration';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  return canvas;
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, angle = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

function radial(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, ...colors: string[]): CanvasGradient {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  colors.forEach((value, index) => gradient.addColorStop(index / (colors.length - 1), value));
  return gradient;
}

function tabletop(ctx: CanvasRenderingContext2D, random: () => number): void {
  ctx.fillStyle = radial(ctx, 169, 54, 470, '#78604a', '#514030', '#29271f');
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < 1950; i++) {
    ctx.fillStyle = i % 2 ? '#eee6cf12' : '#24191324';
    ctx.fillRect(random() * WIDTH, random() * HEIGHT, random() * 4 + 1, 1);
  }
  ctx.fillStyle = '#46543ed0';
  ctx.beginPath();
  ctx.moveTo(0, 245);
  ctx.lineTo(182, 162);
  ctx.lineTo(289, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.fill();
}

function ingredient(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, scale: number, random: () => number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-.51 + random() * .86);
  const leaf = herbs.has(name);
  const petal = petals.get(name);
  const peel = peels.get(name);
  const pigment = petal ?? peel ?? color(name);

  if (leaf) {
    ctx.strokeStyle = '#a6a477';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-33, 22);
    ctx.quadraticCurveTo(-10, -5, 29, -29);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const dx = -26 + i * 7.7;
      const dy = 18 - i * 7;
      ellipse(ctx, dx + 3, dy + 3, 11, 4, '#211e17a0', i % 2 ? .14 : -1.7);
      ellipse(ctx, dx, dy, 11, 4, i % 2 ? '#8a9b67' : '#607c49', i % 2 ? .14 : -1.7);
    }
  } else if (petal) {
    for (let head = 0; head < 3; head++) {
      const dx = (head - 1) * 18;
      const dy = 13 - head * 15;
      const n = name === 'Camomila' ? 13 : 8;
      ellipse(ctx, dx + 3, dy + 5, 15, 14, '#281d16a0');
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        ellipse(ctx, dx + Math.cos(a) * 8, dy + Math.sin(a) * 8, 8.5, 4.2, pigment, a);
      }
      ellipse(ctx, dx, dy, 4.3, 4.3, name === 'Rosa' || name === 'Lavanda' ? '#865e78' : '#c09949');
    }
  } else if (peel) {
    for (let i = 0; i < 2; i++) {
      const dx = i * 22 - 13;
      const dy = i * -14;
      ellipse(ctx, dx + 2, dy + 3, 20, 18, '#21160eba');
      ellipse(ctx, dx, dy, 20, 18, '#dcc288');
      ellipse(ctx, dx, dy, 17, 15, peel);
      ctx.strokeStyle = '#f1d9a1af';
      for (let j = 0; j < 8; j++) {
        const a = j * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx + Math.cos(a) * 17, dy + Math.sin(a) * 15);
        ctx.stroke();
      }
    }
  } else {
    for (let i = 0; i < 18; i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 29;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r * .68;
      const size = 2 + random() * 6;
      ellipse(ctx, px + 2, py + 2, size, size * .66, '#271d16a0', a);
      ellipse(ctx, px, py, size, size * .65, pigment, a);
      ellipse(ctx, px - size * .31, py - size * .18, size * .39, size * .16, '#efe7ba49', a);
    }
  }
  ctx.restore();
}

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, random: () => number): void {
  ellipse(ctx, x + 7, y + 14, 131, 94, '#171a14b0');
  ellipse(ctx, x, y, 135, 94, radial(ctx, x - 36, y - 36, 172, '#dcc8a1', '#bc9f75', '#846648'));
  ellipse(ctx, x, y, 113, 76, radial(ctx, x + 25, y + 35, 150, '#c2a583', '#a88866', '#825d43'));
  for (let i = 0; i < 520; i++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random());
    ctx.fillStyle = i % 2 ? '#f1e5c638' : '#714b312c';
    ctx.fillRect(x + Math.cos(a) * 130 * r, y + Math.sin(a) * 88 * r, 1, 1);
  }
}

function wrapper(ctx: CanvasRenderingContext2D, x: number, y: number, packaging: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(.15);
  const box = packaging === 'box';
  ctx.fillStyle = '#201914b0';
  ctx.fillRect(-58, -36, 130, 86);
  ctx.fillStyle = box ? '#425847' : '#94704d';
  ctx.fillRect(-68, -44, 130, 86);
  ctx.fillStyle = box ? '#597360' : '#c3a071';
  ctx.fillRect(-71, -49, 132, 83);
  ctx.strokeStyle = box ? '#9da880' : '#785638';
  ctx.strokeRect(-63, -41, 116, 67);
  ctx.fillStyle = box ? '#ccad79' : '#eee1bd';
  ctx.fillRect(-73, -11, 136, 19);
  ctx.fillRect(-8, -51, 12, 87);
  ellipse(ctx, -2, -1, 13, 12, box ? '#b29a68' : '#896949');
  ctx.restore();
}

function product(ctx: CanvasRenderingContext2D, x: number, y: number, shape: string, random: () => number): void {
  if (shape === 'Vareta') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.58);
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const line = i * 9 - 18;
      const tip = 71 + random() * 7;
      ctx.strokeStyle = '#3d291d90';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-79, line + 4);
      ctx.lineTo(tip, line + 4);
      ctx.stroke();
      ctx.strokeStyle = '#bb965e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-81, line);
      ctx.lineTo(-43, line);
      ctx.stroke();
      const finish = ctx.createLinearGradient(0, line - 4, 0, line + 4);
      finish.addColorStop(0, '#91765a');
      finish.addColorStop(.36, '#6a4e38');
      finish.addColorStop(1, '#473627');
      ctx.strokeStyle = finish;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-45, line);
      ctx.lineTo(tip, line);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const spheres = shape === 'Bolinha';
  const count = spheres ? 7 : 3;
  const offsets = [[-40, 18], [25, 23], [0, -22], [24, -29], [-22, -26], [46, 3], [-1, 14]];
  for (let i = 0; i < count; i++) {
    const px = x + offsets[i][0];
    const py = y + offsets[i][1];
    const size = (spheres ? 13 : 24) + random() * 3;
    ellipse(ctx, px + 5, py + 6, size * 1.11, size * .59, '#2c211791');
    if (spheres) {
      ellipse(ctx, px, py, size, size, radial(ctx, px - 6, py - 7, 26, '#b8916a', '#7c5c42', '#483222'));
    } else {
      const shade = ctx.createLinearGradient(px - size, py - 15, px + size, py + 5);
      shade.addColorStop(0, '#b18a65');
      shade.addColorStop(.35, '#94704f');
      shade.addColorStop(1, '#523e2f');
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(px - size, py);
      ctx.bezierCurveTo(px - size + 4, py - 12, px - 11, py - 40, px - 4, py - 47);
      ctx.bezierCurveTo(px + 1, py - 54, px + size - 6, py - 13, px + size, py);
      ctx.ellipse(px, py, size, size * .42, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }
    for (let j = 0; j < 7; j++) {
      ctx.fillStyle = '#e5bb8c66';
      ctx.fillRect(px + (random() - .5) * size, py + (random() - .5) * size * .66, 1, 1);
    }
  }
}

export function lotIllustration(lot: Lot): HTMLCanvasElement {
  const recipe = RECIPES[lot.recipe] ?? RECIPES[0];
  const shape = lot.shape || 'Cone';
  const contents = Object.entries(lot.ingredients ?? recipe.items).filter((entry): entry is [string, number] => Number(entry[1]) > 0);
  const botanicals = contents.filter(([name]) => !BASES.includes(name)).slice(0, 3);
  const visible = botanicals.length ? botanicals : contents.slice(0, 3);
  const packaging = lot.packaging === 'box' ? 'caixa botânica' : lot.packaging === 'kraft' ? 'papel kraft' : '';
  const itemName = lot.name || (lot.mode === 'free' ? 'Mistura autoral' : recipe.name);
  const names = visible.map(([name]) => name);
  const canvas = makeCanvas(`${itemName}, formato ${shape.toLowerCase()}${packaging ? `, com ${packaging}` : ''}${names.length ? `, com ${names.join(', ')}` : ''}`);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const random = randomFrom(JSON.stringify([recipe.id, lot.day, lot.q, shape, lot.packaging, lot.name, contents]));
  const x = 302 + Math.round(random() * 19);
  const y = 154 + Math.round(random() * 13);
  tabletop(ctx, random);
  plate(ctx, x, y, random);
  if (packaging) wrapper(ctx, 139, 231, lot.packaging!);
  visible.forEach(([name, quantity], i) => {
    const positions = [[97, 113], [105, packaging ? 174 : 216], [438, 248]];
    ingredient(ctx, name, positions[i][0], positions[i][1], Math.min(1.3, .8 + quantity * .07), random);
  });
  product(ctx, x, y, shape, random);
  return canvas;
}

export function ingredientIllustration(name: string): HTMLCanvasElement {
  const canvas = makeCanvas(`Ilustração botânica de ${name}`);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const random = randomFrom(name);
  tabletop(ctx, random);
  plate(ctx, 256, 162, random);
  ingredient(ctx, name, 250, 162, 2.75, random);
  return canvas;
}
