// Canvas fallback shares the WebGL room layout and orthographic camera.
import { frameInterval, sampleFrame } from '../core/Quality';
import { burnTip } from '../physics/MaterialFX';
import { clock } from '../core/GameClock';
import { G } from '../core/state.js';
import { $, clamp } from '../core/util.js';
import { cameraProjection, worldToScreen } from '../environments/locations.js';
import { dynamic, roomMeshes } from './geometry.js';
import { moving, prefersReducedMotion } from './animated.js';

export const canvas = $('scene');
export const ctx = canvas.getContext('2d');

const roomColors = {
  bench: ['#21352b', '#3c4c3f'],
  workshop: ['#322920', '#4e4436'],
  garden: ['#273d36', '#486055'],
  market: ['#3c2e26', '#5b493b'],
};

export function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

export const colorCache = new Map();

export function shade(color, light) {
  let bytes = colorCache.get(color);
  if (!bytes) {
    bytes = rgb(color);
    colorCache.set(color, bytes);
  }
  return 'rgb(' + bytes.map((value) => Math.round(clamp(value * light, 0, 255))).join(',') + ')';
}

export function project(point) {
  return worldToScreen(point, cameraProjection(G));
}

function paintSmoke(t, camera) {
  const base = worldToScreen(burnTip(), camera);
  const motionTime = prefersReducedMotion() ? 0 : t;
  for (let i = 0; i < 12; i++) {
    const progress = (motionTime * 0.00013 + (i + 0.5) / 12) % 1;
    const h = progress * G.H * 0.17;
    const x = base[0] + Math.sin(progress * 8 + motionTime * 0.001) * progress * 15;
    const r = 3 + progress * 17;
    const plume = ctx.createRadialGradient(x, base[1] - h, 0, x, base[1] - h, r);
    plume.addColorStop(0, 'rgba(230,226,203,' + 0.19 * (1 - progress) + ')');
    plume.addColorStop(1, 'rgba(230,226,203,0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.arc(x, base[1] - h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

const split = new WeakMap();

/**
 * The diorama view looks along two walls, where one depth per face puts long shelves over what stands on them.
 * Cuts long faces into short ones and keeps anything lying on the floor underneath the rest.
 */
function splitForDepth(part) {
  if (split.has(part)) return split.get(part);
  const top = Math.max(...part.v.map((point) => point[1]));
  const result = { v: part.v, f: part.f, floor: top < 0.03 ? top * 100 - 100 : undefined };
  const mix = (p, q, t) => p.map((value, i) => value + (q[i] - value) * t);
  const pieces = (p, q) => Math.ceil(Math.hypot(...p.map((value, i) => value - q[i])) / 0.7);
  if (result.floor == null && part.f.some((face) => face.length === 4 && Math.max(pieces(part.v[face[0]], part.v[face[1]]), pieces(part.v[face[1]], part.v[face[2]])) > 1)) {
    result.v = [];
    result.f = [];
    for (const face of part.f) {
      const corners = face.map((i) => part.v[i]);
      const [a, b, c, d] = corners;
      const nu = face.length === 4 ? pieces(a, b) : 1;
      const nv = face.length === 4 ? pieces(b, c) : 1;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const at = (u, w) => mix(mix(a, b, u / nu), mix(d, c, u / nu), w / nv);
        const cell = nu * nv > 1 ? [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] : corners;
        result.f.push(cell.map((_, k) => result.v.length + k));
        result.v.push(...cell);
      }
    }
  }
  split.set(part, result);
  return result;
}

export function paint(t) {
  const room = G.location?.room ?? 'bench';
  const gradient = ctx.createLinearGradient(0, 0, 0, G.H);
  const [top, bottom] = roomColors[G.S.tycoon ? 'bench' : room];
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, G.W, G.H);
  const camera = cameraProjection(G);
  const faces = [];
  for (const part of [...roomMeshes[room], ...dynamic]) {
    const { v, f, floor } = G.S.tycoon ? splitForDepth(part) : part;
    const points = v.map((point) => worldToScreen(point, camera));
    for (const face of f) {
      const [a, b, c] = face.slice(0, 3).map((i) => v[i]);
      const u = b.map((value, i) => value - a[i]);
      const w = c.map((value, i) => value - a[i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const length = Math.hypot(...n) || 1;
      const light = 0.76 + 0.34 * Math.abs(n[1] / length) + 0.12 * (-n[0] + n[2]) / length;
      const polygon = face.map((i) => points[i]);
      if (polygon.every(([x]) => x < 0) || polygon.every(([x]) => x > G.W)
        || polygon.every(([, y]) => y < 0) || polygon.every(([, y]) => y > G.H)) continue;
      faces.push({ polygon, depth: floor ?? polygon.reduce((sum, point) => sum + point[2], 0) / polygon.length,
        color: shade(part.c, light), glass: part.k === 'glass' });
    }
  }

  // Approximate depth for the inexpensive fallback, with translucent jar walls.
  faces.sort((a, b) => a.depth - b.depth);
  for (const face of faces) {
    ctx.beginPath();
    face.polygon.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.globalAlpha = face.glass ? 0.26 : 1;
    ctx.fillStyle = face.color;
    ctx.strokeStyle = face.color;
    ctx.lineWidth = 0.45;
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (room === 'bench' && G.S.step === 6 && G.S.burn) paintSmoke(t, camera);
}

export function resize() {
  const rect = canvas.getBoundingClientRect();
  G.W = rect.width;
  G.H = rect.height;
  const scale = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = Math.max(1, G.W * scale);
  canvas.height = Math.max(1, G.H * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  G.three?.resize();
}

export function frame(t) {
  requestAnimationFrame(frame);
  clock.update();
  if (document.hidden || clock.paused || t - G.last < frameInterval() - 2
    || document.body.matches('.archive-view:not(.collapsed)')) return;
  G.last = t;
  sampleFrame(t);
  const progress = prefersReducedMotion() ? 1 : 0.2;
  G.yaw += (G.targetYaw - G.yaw) * progress;
  G.zoom += (G.targetZoom - G.zoom) * progress;
  G.pitch = (G.pitch ?? 0) + ((G.targetPitch ?? 0) - (G.pitch ?? 0)) * progress;
  if (G.camera && G.cameraTarget) {
    for (const key of ['x', 'y', 'z', 'width', 'height', 'elevation']) {
      G.camera[key] += (G.cameraTarget[key] - G.camera[key]) * progress;
    }
  }
  G.shake *= 0.9;
  moving(t);
  if (G.three) G.three.draw(t);
  else paint(t);
}
