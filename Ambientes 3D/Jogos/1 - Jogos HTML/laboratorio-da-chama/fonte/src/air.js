// Correntes de ar virtuais: soprador, sopros desenhados com o ponteiro e deriva do ambiente.
// Intensidades são adimensionais (relativas), não velocidades medidas.
export class Air {
  constructor() { this.reset(); }
  reset() { this.nozzle = { angle: Math.PI * 0.92, strength: 0, mode: 'continuo' }; this.drift = 0.04; this.gusts = []; this.t = 0; this.w = { x: 0, z: 0, mag: 0, turb: 0 }; }
  gust(x, z, power = 1, dur = 0.35) { if (this.gusts.length > 12) this.gusts.shift(); this.gusts.push({ x: x * power, z: z * power, age: 0, dur }); }
  nozzleEnvelope() {
    const { mode } = this.nozzle, t = this.t;
    if (mode === 'pulsado') return Math.pow(0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 1.1), 2.2) * 1.35;
    if (mode === 'turbulento') return 0.75 + 0.28 * Math.sin(t * 17.3) * Math.sin(t * 7.1) + 0.2 * Math.sin(t * 31.7 + 1.3);
    return 1;
  }
  step(dt) {
    this.t += dt;
    const n = this.nozzle, s = n.strength * this.nozzleEnvelope(), t = this.t;
    // o soprador fica no ângulo "angle" e sopra em direção à vela
    let x = -Math.cos(n.angle) * s, z = -Math.sin(n.angle) * s;
    x += this.drift * (Math.sin(t * 0.73) + 0.5 * Math.sin(t * 1.91 + 2));
    z += this.drift * (Math.sin(t * 0.57 + 4) + 0.5 * Math.sin(t * 2.27));
    for (const g of this.gusts) { g.age += dt; const k = g.age / g.dur; const e = k < 0.2 ? k / 0.2 : Math.exp(-(k - 0.2) * 3.2); x += g.x * e; z += g.z * e; }
    this.gusts = this.gusts.filter(g => g.age < g.dur * 2.2);
    const turb = (n.mode === 'turbulento' ? n.strength : n.strength * 0.18) + Math.min(1, this.gusts.reduce((a, g) => a + Math.hypot(g.x, g.z) * Math.exp(-g.age * 4), 0)) * 0.5;
    this.w = { x, z, mag: Math.hypot(x, z), turb };
    return this.w;
  }
  snapshot() { return { t: this.t, w: { ...this.w }, gusts: this.gusts.map(g => ({ ...g })) }; }
  restore(s) { this.t = s.t; this.w = { ...s.w }; this.gusts = s.gusts.map(g => ({ ...g })); }
}
