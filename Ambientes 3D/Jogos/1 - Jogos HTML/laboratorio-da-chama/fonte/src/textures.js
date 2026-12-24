// Microtexturas procedurais reproduzíveis (semente fixa).
import * as THREE from 'three';
import { TEX_SCALE } from './config.js';
function rng(s) { return () => (s = (s * 48271) % 2147483647) / 2147483647; }
function grid(seed, n) { const r = rng(seed), g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const at = (a, b) => g[((b % n + n) % n) * n + ((a % n + n) % n)]; const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx, bot = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx; return top + (bot - top) * sy; }; }
export function fieldTexture(size, seed, fn, color = false, repeat = 1) {
  size = Math.round(size * TEX_SCALE);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'), img = ctx.createImageData(size, size), n = grid(seed, 64);
  const fbm = (u, v, f) => (n(u * f, v * f) * .55 + n(u * f * 2, v * f * 2) * .3 + n(u * f * 4, v * f * 4) * .15);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = fn(x / size, y / size, fbm), i = (y * size + x) * 4;
    const rgb = Array.isArray(v) ? v : [v, v, v];
    img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Tampo de ardósia com escala radial em centímetros gravada.
export function benchTexture(R) {
  const size = 2048, c = document.createElement('canvas'); c.width = c.height = size * TEX_SCALE;
  const ctx = c.getContext('2d'); ctx.scale(TEX_SCALE, TEX_SCALE);
  const base = fieldTexture(512, 17, (u, v, f) => { const a = f(u, v, 8), b = f(u + .37, v + .11, 32), s = f(u, v, 64); const k = 44 + a * 30 + (b - .5) * 18 + (s > .72 ? 12 : 0); return [k * .96, k, k * 1.05]; });
  ctx.drawImage(base.image, 0, 0, size, size); base.dispose();
  const r = rng(99);
  ctx.lineWidth = 1;
  for (let i = 0; i < 420; i++) { const x = r() * size, y = r() * size, a = r() * 6.28, L = 6 + r() * 60; ctx.strokeStyle = `rgba(200,205,215,${0.03 + r() * 0.07})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke(); }
  const m = size / (2 * R), cx = size / 2;
  ctx.strokeStyle = 'rgba(215,196,150,0.55)'; ctx.fillStyle = 'rgba(225,208,165,0.75)'; ctx.font = '26px ui-monospace, monospace'; ctx.textAlign = 'center';
  for (let cm = 5; cm <= 25; cm += 5) { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cx, cm * m, 0, 6.2832); ctx.stroke(); ctx.fillText(cm + ' cm', cx, cx + cm * m - 8); }
  for (let d = 0; d < 360; d += 5) { const a = d * Math.PI / 180, r0 = 25 * m, r1 = r0 + (d % 30 === 0 ? 34 : 14); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cx + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cx + Math.sin(a) * r1); ctx.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
