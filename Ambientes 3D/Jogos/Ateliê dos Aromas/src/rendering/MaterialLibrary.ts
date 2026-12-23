// Procedural PBR material library (GDD §13.3): aged wood, mortar granite,
// terracotta, glazed ceramic, floor tiles, plaster, linen/paper and plants.
// Textures are generated once on canvases (albedo detail + bump/roughness);
// meshes are classified by their authored colour so geometry code stays simple.
import type * as THREE_NS from 'three';

type T3 = typeof THREE_NS;
export type Surface = 'wood' | 'stone' | 'clay' | 'ceramic' | 'tile' | 'plaster' | 'paper' | 'plant' | 'metal' | 'glass' | 'skin' | 'cloth' | 'glow' | 'plain';

const WOOD = new Set(['#9c7048', '#69482d', '#805333', '#a77a50', '#624d37', '#765c3e', '#a17b4f', '#b19668', '#654c31', '#7a5536', '#5e4029', '#6a4a30', '#715334', '#946c48', '#b48756', '#5d4831', '#c1a17c', '#7c4b32', '#8c5538', '#b5ac82', '#bcac7e', '#8a6a4a', '#7e5f42', '#93714f', '#86664a', '#9a7754', '#8f6d4c', '#3b2a1d']);
// Woven rugs and hanging textiles.
const CLOTH = new Set(['#8c4a3a', '#c9a46a', '#3f5a4c', '#a8623f', '#6d3b30', '#a08660']);
const STONE = new Set(['#8e8a80', '#6e6a62', '#bcb19a', '#c6b89d', '#433e30']);
const CLAY = new Set(['#a8603e', '#a66e49', '#bc8053', '#8f6240', '#9f7551', '#ae9467', '#b47750', '#98693e']);
const CERAMIC = new Set(['#516b59', '#a9977d', '#568b83', '#47685c', '#4d4234']);
const TILE = new Set(['#77735b', '#858169', '#696957', '#8e846a', '#b8957a', '#b28e72', '#bd9b80', '#ad8a6f']);
// Packed soil in the greenhouse.
const SOIL = new Set(['#5b4a38', '#614f3c', '#574634', '#5e4c39']);
const PLASTER = new Set(['#71806b', '#9a9b79']);
const PAPER = new Set(['#e2d5ab', '#eadcb2', '#e8d7a8', '#807451', '#b9a779', '#e2d2a8']);
const PLANT = new Set(['#486643', '#668650', '#3d694d', '#859b5b', '#5f8a4a', '#4c7a45', '#7d9b55', '#3f6b47', '#4a6a3c', '#7fa060', '#557b56', '#7f9062', '#92955b', '#6f9a52', '#8c9a5a']);
const SKIN = new Set(['#c99a74', '#e0b48f', '#a8744f', '#7d5236', '#5b3a26']);

/** The Império rooms name the surface themselves; classic parts are recognised by colour. */
const TAGS = new Set<string>(['wood', 'stone', 'clay', 'ceramic', 'tile', 'plaster', 'paper', 'plant', 'metal', 'glass', 'cloth', 'glow']);

export function classify(color: string, tag: string): Surface {
  if (typeof color !== 'string') return 'plain';
  if (TAGS.has(tag)) return tag as Surface;
  const c = color.toLowerCase();
  if (WOOD.has(c)) return 'wood';
  if (STONE.has(c)) return 'stone';
  if (CLAY.has(c) || SOIL.has(c)) return 'clay';
  if (CERAMIC.has(c)) return 'ceramic';
  if (TILE.has(c)) return 'tile';
  if (PLASTER.has(c)) return 'plaster';
  if (PAPER.has(c)) return 'paper';
  if (PLANT.has(c)) return 'plant';
  if (SKIN.has(c)) return 'skin';
  if (CLOTH.has(c)) return 'cloth';
  return 'plain';
}

// ---- texture generation ----------------------------------------------------------

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!] as const;
}

/** Cheap value noise for texture synthesis. */
function noise2(seed: number) {
  const p = new Uint8Array(512);
  let s = seed;
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y);
    const a = p[p[xi] + yi] / 255, b = p[p[xi + 1] + yi] / 255, c = p[p[xi] + yi + 1] / 255, d = p[p[xi + 1] + yi + 1] / 255;
    const u = fade(xf), v = fade(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbm(n: (x: number, y: number) => number, x: number, y: number, oct = 4) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += a * n(x * f, y * f); a *= 0.5; f *= 2; }
  return v;
}

/** Grey detail map (multiplied with the mesh colour) and a matching bump map. */
function synth(size: number, fn: (x: number, y: number) => number) {
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(1, fn(x / size, y / size)));
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(v * 255);
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

const N1 = noise2(11), N2 = noise2(29), N3 = noise2(53);
const PATTERNS: Record<string, (x: number, y: number) => number> = {
  // Long grain with rings and dark knots.
  wood: (x, y) => {
    const grain = Math.sin((x * 3 + fbm(N1, x * 2, y * 18) * 2.2) * Math.PI * 6) * 0.5 + 0.5;
    const knot = Math.max(0, 1 - Math.hypot(((x * 2) % 1) - 0.5, ((y * 0.7) % 1) - 0.5) * 6);
    return 0.62 + grain * 0.28 + fbm(N2, x * 20, y * 3) * 0.12 - knot * 0.35;
  },
  stone: (x, y) => 0.55 + fbm(N1, x * 14, y * 14) * 0.35 + (N3(x * 90, y * 90) > 0.82 ? 0.18 : 0) - (N2(x * 70, y * 70) > 0.88 ? 0.2 : 0),
  clay: (x, y) => 0.7 + fbm(N2, x * 9, y * 9) * 0.25 + Math.sin(y * 120) * 0.03,
  ceramic: (x, y) => 0.82 + fbm(N3, x * 4, y * 4) * 0.18 + (N1(x * 60, y * 60) > 0.93 ? -0.25 : 0),
  // Worn stone tiles with grout lines.
  tile: (x, y) => {
    const gx = Math.min(x % 0.5, 0.5 - (x % 0.5)), gy = Math.min(y % 0.5, 0.5 - (y % 0.5));
    const grout = Math.min(gx, gy) < 0.012 ? 0.45 : 1;
    return grout * (0.62 + fbm(N2, x * 10, y * 10) * 0.35);
  },
  plaster: (x, y) => 0.72 + fbm(N3, x * 6, y * 6) * 0.25 + fbm(N1, x * 40, y * 40) * 0.06,
  paper: (x, y) => 0.85 + fbm(N1, x * 30, y * 30) * 0.12 + (Math.sin(x * 400) > 0.97 ? -0.05 : 0),
  plant: (x, y) => 0.75 + Math.abs(Math.sin((x - 0.5) * 30)) * 0.08 + fbm(N2, x * 8, y * 8) * 0.2,
  cloth: (x, y) => 0.78 + (Math.sin(x * 260) * Math.sin(y * 260)) * 0.08 + fbm(N3, x * 12, y * 12) * 0.12,
};

export function createMaterialLibrary(T: T3, maxAnisotropy = 4) {
  const textures = new Map<string, THREE_NS.Texture>();
  const tex = (kind: string, repeat: number) => {
    const key = kind + repeat;
    if (!textures.has(key)) {
      const t = new T.CanvasTexture(synth(256, PATTERNS[kind]));
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(repeat, repeat);
      t.anisotropy = maxAnisotropy;
      t.colorSpace = T.NoColorSpace; // grey detail multiplier, not a colour
      textures.set(key, t);
    }
    return textures.get(key)!;
  };
  const cache = new Map<string, THREE_NS.Material>();
  let warned = false;

  const SURFACES: Record<Surface, (c: string) => THREE_NS.Material> = {
    wood: (c) => new T.MeshStandardMaterial({ color: c, map: tex('wood', 1.5), bumpMap: tex('wood', 1.5), bumpScale: 1.2, roughness: 0.72 }),
    stone: (c) => new T.MeshStandardMaterial({ color: c, map: tex('stone', 2), bumpMap: tex('stone', 2), bumpScale: 1.6, roughness: 0.88 }),
    clay: (c) => new T.MeshStandardMaterial({ color: c, map: tex('clay', 2), bumpMap: tex('clay', 2), bumpScale: 0.8, roughness: 0.9 }),
    ceramic: (c) => new T.MeshPhysicalMaterial({ color: c, map: tex('ceramic', 2), roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    tile: (c) => new T.MeshStandardMaterial({ color: c, map: tex('tile', 1), bumpMap: tex('tile', 1), bumpScale: 2, roughness: 0.85 }),
    plaster: (c) => new T.MeshStandardMaterial({ color: c, map: tex('plaster', 1), bumpMap: tex('plaster', 1), bumpScale: 1, roughness: 0.95 }),
    paper: (c) => new T.MeshStandardMaterial({ color: c, map: tex('paper', 2), roughness: 0.92, side: T.DoubleSide }),
    plant: (c) => new T.MeshStandardMaterial({ color: c, map: tex('plant', 1), roughness: 0.6, side: T.DoubleSide }),
    cloth: (c) => new T.MeshStandardMaterial({ color: c, map: tex('cloth', 3), roughness: 0.95 }),
    skin: (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.6 }),
    metal: (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0.85 }),
    glass: (c) => new T.MeshPhysicalMaterial({ color: c, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.26, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.4 }),
    // Lamps, lit niches and daylight behind the panes.
    glow: (c) => new T.MeshBasicMaterial({ color: c }),
    plain: (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.78, side: T.DoubleSide }),
  };

  const tinted = new Map<Surface, THREE_NS.Material>();

  return {
    /**
     * Shared white-based material for a surface; the authored colour comes from a vertex
     * colour attribute. Lets a whole room batch into one draw per surface (S3D-01).
     */
    tinted(surface: Surface): THREE_NS.Material {
      if (!tinted.has(surface)) {
        const m = SURFACES[surface]('#ffffff') as THREE_NS.MeshStandardMaterial;
        m.vertexColors = true;
        m.envMapIntensity = surface === 'ceramic' || surface === 'metal' ? 0.5 : 0.12;
        tinted.set(surface, m);
      }
      return tinted.get(surface)!;
    },
    get(color: string, tag: string, dynamic = false): THREE_NS.Material {
      // Small per-frame dynamic props skip textures: they have no UVs.
      if (typeof color !== 'string') {
        if (!warned) console.warn('Mesh sem cor; usando cor neutra');
        warned = true;
        color = '#a58b59';
      }
      const surface = classify(color, tag);
      const s: Surface = dynamic && !['glass', 'metal', 'ceramic', 'skin'].includes(surface) ? 'plain' : surface;
      const key = color + s;
      if (!cache.has(key)) {
        const m = SURFACES[s](color) as THREE_NS.MeshStandardMaterial;
        // The room environment is bright: keep reflections subtle except on glass and glaze.
        m.envMapIntensity = s === 'glass' ? 0.45 : s === 'ceramic' || s === 'metal' ? 0.5 : 0.12;
        cache.set(key, m);
      }
      return cache.get(key)!;
    },
  };
}

/** Box-projected UVs from vertex positions and normals (world-space scale). */
export function addBoxUVs(T: T3, g: THREE_NS.BufferGeometry, scale = 1.2): void {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv[i * 2] = u * scale;
    uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
}
