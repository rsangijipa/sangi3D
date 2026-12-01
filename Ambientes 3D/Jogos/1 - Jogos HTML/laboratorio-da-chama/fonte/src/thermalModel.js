// Versão em JS do campo térmico ilustrativo (mantida em paralelo ao GLSL).
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export function profileR(u) {
  if (u < -0.07 || u > 1) return 0;
  if (u < 0.27) { const a = (0.27 - u) / 0.345; return Math.sqrt(Math.max(0, 1 - a * a)); }
  const b = (u - 0.27) / 0.73; return Math.pow(Math.max(0, 1 - b * b), 0.95) * (1 - 0.22 * b);
}
export function tempField(u, r, R) {
  const rn = r / Math.max(R, 0.05);
  const axial = mix(620, 1200, ss(0.08, 0.55, u));
  const sheath = mix(900, 1400, ss(0, 0.25, u)) - 150 * ss(0.75, 1, u);
  const inside = mix(axial, sheath, ss(0.35, 0.98, rn));
  const outer = 25 + (sheath - 25) * Math.exp(-Math.pow(Math.max(r - R, 0) / (0.28 + 0.22 * Math.max(u, 0)), 2));
  let t = r < R ? inside : outer;
  if (u > 0.9) {
    const up = u - 0.9, wid = 0.22 + 0.34 * up;
    const plume = 25 + 1100 / (1 + 1.15 * up * up + 0.5 * up) * Math.exp(-Math.pow(r / wid, 2));
    t = mix(t, plume, ss(0.9, 1.06, u));
  }
  if (u < 0) t = mix(t, 25, ss(0, -0.22, u));
  return t;
}
