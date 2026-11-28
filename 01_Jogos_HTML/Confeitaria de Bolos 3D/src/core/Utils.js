export const $ = (id) => document.getElementById(id);

export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export const lerp = (a, b, t) => a + (b - a) * t;

export const copy = (value) => structuredClone(value);

export function rng(seed) {
  let value = (seed >>> 0) || 1;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function mixHexColors(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, clamp(t, 0, 1)));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, clamp(t, 0, 1)));
  const bl = Math.round(lerp(a & 255, b & 255, clamp(t, 0, 1)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}
