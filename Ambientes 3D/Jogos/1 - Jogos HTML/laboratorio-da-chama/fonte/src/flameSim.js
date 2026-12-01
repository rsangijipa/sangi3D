// Dinâmica reduzida (aproximação visual, não é CFD): o vento sobe pela chama com atraso
// (advecção) e cada nó do eixo responde como mola amortecida.
import { SPINE_N, SPINE_TOP, FLAME, PUFF_HZ, EXTINGUISH_LIMIT } from './config.js';
const HIST = 96, HIST_DT = 1 / 240;
export class FlameSim {
  constructor() { this.bundle = false; this.reset(); }
  reset() {
    this.t = 0; this.lit = 1; this.alive = true; this.stress = 0; this.outAge = 0; this.igniting = 0;
    this.pos = new Float32Array(SPINE_N * 2); this.vel = new Float32Array(SPINE_N * 2);
    this.hist = new Float32Array(HIST * 2); this.hHead = 0; this.hAcc = 0;
    this.H = FLAME.height; this.W = FLAME.radius; this.turb = 0.12; this.intensity = 1; this.puffPhase = 0; this.puff = 0;
  }
  extinguish() { if (this.alive) { this.alive = false; this.outAge = 0; } }
  ignite() { if (!this.alive) { this.alive = true; this.stress = 0; this.igniting = 1; this.lit = 0.02; } }
  step(dt, w, canBlowOut = true) {
    this.t += dt;
    this.hAcc += dt;
    while (this.hAcc >= HIST_DT) { this.hAcc -= HIST_DT; this.hHead = (this.hHead + 1) % HIST; this.hist[this.hHead * 2] = w.x; this.hist[this.hHead * 2 + 1] = w.z; }
    for (let i = 0; i < SPINE_N; i++) {
      const u = i / (SPINE_N - 1) * SPINE_TOP;
      const d = Math.min(HIST - 1, Math.round(u * 0.085 / HIST_DT));
      const k = ((this.hHead - d) % HIST + HIST) % HIST;
      const lever = Math.pow(u, 1.55) * 2.15;
      const wob = (this.bundle ? 0.05 : 0.016) * u * u;
      let tx = this.hist[k * 2] * lever + wob * Math.sin(this.t * 13.1 - u * 7.0) + wob * 0.6 * Math.sin(this.t * 21.7 - u * 11);
      let tz = this.hist[k * 2 + 1] * lever + wob * Math.sin(this.t * 11.3 - u * 6.1 + 2) + wob * 0.6 * Math.sin(this.t * 24.9 - u * 9);
      const L = Math.hypot(tx, tz), max = 3.6 * Math.min(1, u); // limite de inclinação
      if (L > max && L > 0) { tx *= max / L; tz *= max / L; }
      for (let a = 0; a < 2; a++) {
        const j = i * 2 + a, target = a ? tz : tx;
        this.vel[j] += ((target - this.pos[j]) * 900 - this.vel[j] * 34) * dt;
        this.pos[j] += this.vel[j] * dt;
      }
    }
    if (this.alive && canBlowOut) {
      this.stress = Math.max(0, this.stress + (w.mag > EXTINGUISH_LIMIT ? (w.mag - EXTINGUISH_LIMIT) * dt * 17 : -dt * 2));
      if (this.stress > 1) this.extinguish();
    }
    if (this.alive) { this.lit = Math.min(1, this.lit + dt * (this.igniting ? 1.15 : 4)); if (this.lit >= 1) this.igniting = 0; }
    else { this.lit = Math.max(0, this.lit - dt * 9); this.outAge += dt; }
    if (this.bundle) this.puffPhase = (this.puffPhase + dt * PUFF_HZ) % 1;
    this.puff += ((this.bundle ? 1 : 0) - this.puff) * Math.min(1, dt * 5);
    const squash = 1 - Math.min(0.42, w.mag * 0.27);
    const grow = this.igniting ? 0.25 + 0.75 * this.lit : 0.4 + 0.6 * this.lit;
    const breathe = 1 + 0.012 * Math.sin(this.t * 8.3) + 0.008 * Math.sin(this.t * 15.9 + 1);
    const hT = FLAME.height * (this.bundle ? 1.28 : 1) * squash * grow * breathe;
    this.H += (hT - this.H) * Math.min(1, dt * 22);
    this.W += (FLAME.radius * (this.bundle ? 1.38 : 1) * (0.55 + 0.45 * grow) - this.W) * Math.min(1, dt * 18);
    this.turb += (0.1 + w.turb * 0.75 + w.mag * 0.16 - this.turb) * Math.min(1, dt * 9);
    const puffMod = this.bundle ? 0.04 * Math.sin(this.puffPhase * 2 * Math.PI) : 0;
    this.intensity = this.lit * (1 - Math.min(0.35, w.mag * 0.2)) * (1 + (breathe - 1) * 1.5 + puffMod) * (this.bundle ? 1.35 : 1);
  }
  // posição no mundo de um ponto do eixo, u em alturas de chama
  axis(u, out) {
    const f = Math.min(1, Math.max(0, u / SPINE_TOP)) * (SPINE_N - 1), i = Math.min(SPINE_N - 2, Math.floor(f)), k = f - i;
    return out.set(this.pos[i * 2] * (1 - k) + this.pos[i * 2 + 2] * k, FLAME.baseY + u * this.H, this.pos[i * 2 + 1] * (1 - k) + this.pos[i * 2 + 3] * k);
  }
  snapshot() { return { s: [this.t, this.lit, this.alive, this.stress, this.outAge, this.igniting, this.hHead, this.hAcc, this.H, this.W, this.turb, this.intensity, this.puffPhase, this.puff], pos: this.pos.slice(), vel: this.vel.slice(), hist: this.hist.slice() }; }
  restore(o) { [this.t, this.lit, this.alive, this.stress, this.outAge, this.igniting, this.hHead, this.hAcc, this.H, this.W, this.turb, this.intensity, this.puffPhase, this.puff] = o.s; this.pos.set(o.pos); this.vel.set(o.vel); this.hist.set(o.hist); }
}
