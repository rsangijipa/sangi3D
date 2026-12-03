// Gerador de texturas procedurais PBR compartilhadas (casca por espécie, madeira morta, pedra, água)
import * as THREE from 'three';
import { rng } from '../sim/rng.js';

const texCache = new Map();
const bumpCache = new Map();

export function getProceduralBumpTexture(seed = 99) {
  if (bumpCache.has(seed)) return bumpCache.get(seed);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const r = rng(seed + 401);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6000; i++) {
    const v = Math.floor(100 + r() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(r() * size, r() * size, 1.5 + r() * 3, 1.5 + r() * 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  bumpCache.set(seed, tex);
  return tex;
}

export function getProceduralTexture(type, baseHex = '#76624c', seed = 99) {
  const key = `${type}:${baseHex}:${seed}`;
  if (texCache.has(key)) return texCache.get(key);

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const r = rng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (type === 'wood') {
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(20,10,4,0.05)';
      ctx.fillRect(0, r() * size, size, 1 + r() * 4);
    }
    for (let i = 0; i < 45; i++) {
      ctx.strokeStyle = 'rgba(65, 38, 20, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const sx = r() * size;
      ctx.moveTo(sx, 0);
      ctx.bezierCurveTo(sx + 15, size * 0.4, sx - 10, size * 0.75, sx + 5, size);
      ctx.stroke();
    }
  } else if (type === 'stone') {
    for (let i = 0; i < 28000; i++) {
      const a = r() * size;
      const b = r() * size;
      ctx.fillStyle = r() > 0.5 ? `rgba(20, 24, 22, ${r() * 0.25})` : `rgba(240, 245, 240, ${r() * 0.20})`;
      ctx.fillRect(a, b, 1.5 + r() * 3, 1.5 + r() * 3);
    }
  } else if (type === 'fissured_plates') {
    // Casca em placas profundas de Pinheiro Negro
    for (let i = 0; i < 160; i++) {
      const x = r() * size;
      const y = r() * size;
      const w = 14 + r() * 26;
      const h = 34 + r() * 55;
      ctx.fillStyle = r() > 0.45 ? 'rgba(22, 16, 12, 0.35)' : 'rgba(135, 112, 92, 0.22)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(12, 8, 6, 0.52)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x, y, w, h);
    }
  } else if (type === 'stringy_twisted') {
    // Fibras espiraladas de Junípero
    for (let i = 0; i < 420; i++) {
      ctx.strokeStyle = r() > 0.4 ? 'rgba(38, 20, 12, 0.28)' : 'rgba(165, 122, 95, 0.22)';
      ctx.lineWidth = 1.5 + r() * 2.5;
      ctx.beginPath();
      const x = r() * size;
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 48, size * 0.33, x - 36, size * 0.66, x + 24, size);
      ctx.stroke();
    }
  } else if (type === 'peeling_mottled') {
    // Casca marmorizada característica da Jabuticabeira
    for (let i = 0; i < 130; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(218, 194, 162, 0.34)' : 'rgba(78, 52, 38, 0.30)';
      ctx.beginPath();
      ctx.ellipse(r() * size, r() * size, 12 + r() * 28, 20 + r() * 44, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'deadwood') {
    // Madeira morta Jin/Shari esbranquiçada e fissurada
    for (let i = 0; i < 520; i++) {
      ctx.strokeStyle = r() > 0.35 ? 'rgba(255, 252, 245, 0.30)' : 'rgba(95, 86, 74, 0.32)';
      ctx.lineWidth = 1 + r() * 2;
      ctx.beginPath();
      const x = r() * size;
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (r() - 0.5) * 18, size);
      ctx.stroke();
    }
  } else {
    // Casca lisa/orgânica com lenticelas e sulcos sutis (Ácer, Ficus, Azaleia, etc.)
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(25, 20, 15, 0.14)' : 'rgba(220, 210, 195, 0.10)';
      ctx.fillRect(r() * size, r() * size, 1 + r() * 6, 6 + r() * 24);
    }
    if (type === 'smooth_lenticels') {
      for (let i = 0; i < 180; i++) {
        ctx.fillStyle = 'rgba(215, 205, 188, 0.25)';
        ctx.fillRect(r() * size, r() * size, 8 + r() * 14, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

export function disposeCachedTextures() {
  for (const tex of texCache.values()) tex.dispose();
  texCache.clear();
  for (const tex of bumpCache.values()) tex.dispose();
  bumpCache.clear();
}
