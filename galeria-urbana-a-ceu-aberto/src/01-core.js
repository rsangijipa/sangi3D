import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ===== Núcleo: utilidades, semente e barramento de eventos (contrato para passes 06–07) ===== */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry(1907);
const R = (a, b) => a + (b - a) * rnd();

const Bus = {
  map: new Map(),
  on(e, f) { if (!this.map.has(e)) this.map.set(e, new Set()); this.map.get(e).add(f); return () => this.map.get(e).delete(f); },
  emit(e, d) { this.map.get(e)?.forEach((f) => { try { f(d); } catch (err) { console.error(err); } }); },
};
const isTouch = matchMedia('(pointer: coarse)').matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('beco.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('beco.' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};
