// Sangi3D Shared Procedural Materials — cache com contagem de referência explícita.
// Destruir uma cena não invalida texturas compartilhadas ainda em uso por outra cena.

const bumpCache = new Map();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Adquire uma CanvasTexture de micro-relevo (bumpMap) com contagem de referência.
 * Sempre parear com releaseProceduralBump(key) no dispose da cena consumidora.
 */
export function acquireProceduralBump(THREE, { seed = 99, size = 256 } = {}) {
  const key = `bump:${seed}:${size}`;
  const existing = bumpCache.get(key);
  if (existing) {
    existing.refs++;
    return { key, texture: existing.texture };
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed + 401);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6000; i++) {
    const v = Math.floor(100 + rand() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 1.5 + rand() * 3, 1.5 + rand() * 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  bumpCache.set(key, { texture, refs: 1 });
  return { key, texture };
}

export function releaseProceduralBump(key) {
  const entry = bumpCache.get(key);
  if (!entry) return;
  entry.refs--;
  if (entry.refs <= 0) {
    entry.texture.dispose();
    bumpCache.delete(key);
  }
}
