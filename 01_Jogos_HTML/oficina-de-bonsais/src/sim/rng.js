// Utilitários determinísticos, matemáticos e sanitização de texto

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function rng(seed) {
  let n = (seed >>> 0) || 1;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

export function clone(x) {
  return JSON.parse(JSON.stringify(x));
}

export function sanitizeText(str, maxLen = 140) {
  if (typeof str !== 'string') return '';
  return str.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export const addV = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mulV = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const subV = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const lenV = (a) => Math.hypot(a[0], a[1], a[2]);
export function normV(a) {
  const l = lenV(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
