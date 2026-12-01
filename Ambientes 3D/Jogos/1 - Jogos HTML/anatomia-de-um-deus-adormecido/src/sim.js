// Simulação: oscilador respiratório compartilhado, pulso e grafo de vasos (vazão ≈ ΔP/R).
// Modelo ILUSTRATIVO e fictício; não é fisiologia nem CFD.

export const TAU = Math.PI * 2;
export const DT = 1 / 30; // passo fixo
export const LIMITS = {
  breath: [0.05, 0.25], // Hz (ciclos/s)
  circ: [0.5, 1.5], // atividade circulatória (relativa)
  temp: [0, 1], // 0..1, exibida como escala fictícia 34–40
};
export const PARAMS_DEFAULT = { breath: 0.1, circ: 1.0, temp: 0.5 };

// Nós: 0 HOUT (pressão imposta), 1..3 artérias, 4..6 leitos capilares, 7 veia coletora, 8 HIN (reservatório).
const N_RES = 8;
export const EDGES = [
  { a: 0, b: 1, R: 1.0, name: 'Tronco arterial', kind: 'artéria' },
  { a: 1, b: 2, R: 1.6, name: 'Ramo arterial ocidental', kind: 'artéria' },
  { a: 1, b: 3, R: 1.6, name: 'Ramo arterial oriental', kind: 'artéria' },
  { a: 2, b: 4, R: 3.4, name: 'Arteríola do leito A', kind: 'arteríola' },
  { a: 2, b: 5, R: 3.4, name: 'Arteríola do leito B', kind: 'arteríola' },
  { a: 3, b: 6, R: 3.4, name: 'Arteríola do leito C', kind: 'arteríola' },
  { a: 4, b: 7, R: 3.0, name: 'Vênula do leito A', kind: 'vênula' },
  { a: 5, b: 7, R: 3.0, name: 'Vênula do leito B', kind: 'vênula' },
  { a: 6, b: 7, R: 3.0, name: 'Vênula do leito C', kind: 'vênula' },
  { a: 7, b: 8, R: 0.7, name: 'Veia de retorno', kind: 'veia' },
];
export const VEIN_EDGE = 9;
const VOL = [0, 10, 10, 10, 10, 10, 10, 14, 60];
const CONSUME = 0.18; // consumo nos leitos
const PRODUCE = 2.4; // produção no reservatório

export class Sim {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.params = { ...PARAMS_DEFAULT };
    this.t = 0;
    this.bph = 0; // fase respiratória acumulada (sem saltos ao mudar a frequência)
    this.pph = 0; // fase do pulso
    this.cycles = 0; // ciclos respiratórios completos
    this.onCycle = null;
    this.onPulse = null;
    this.p = new Float32Array(9);
    this.flow = new Float32Array(EDGES.length);
    this.flowAvg = new Float32Array(EDGES.length);
    this.n = new Float64Array(9);
    for (let i = 1; i <= 8; i++) this.n[i] = VOL[i] * 1.0;
    this.initial = this.n.reduce((s, v) => s + v, 0);
    this.consumed = 0;
    this.produced = 0;
    this.insp = 0.5;
    this.pulse = 0;
    this.stat = { insSum: 0, insN: 0, expSum: 0, expN: 0 };
    this._solve();
  }

  setParam(k, v) {
    const [lo, hi] = LIMITS[k];
    this.params[k] = Math.min(hi, Math.max(lo, +v));
  }

  get pulseHz() {
    return 0.8 * this.params.circ * (0.9 + 0.25 * this.params.temp);
  }

  step(dt = DT) {
    const pr = this.params;
    this.t += dt;
    const b0 = Math.floor(this.bph / TAU);
    this.bph += TAU * pr.breath * dt;
    if (Math.floor(this.bph / TAU) > b0) {
      this.cycles++;
      if (this.onCycle) this.onCycle(this.cycles);
    }
    const p0 = Math.floor(this.pph / TAU);
    this.pph += TAU * this.pulseHz * dt;
    if (Math.floor(this.pph / TAU) > p0 && this.onPulse) this.onPulse();
    // 0..1 (1 = inspiração máxima, tórax expandido)
    this.insp = 0.5 + 0.5 * Math.sin(this.bph);
    const ps = 0.5 + 0.5 * Math.sin(this.pph);
    this.pulse = ps * ps;
    this._solve();
    this._nutrients(dt);
    const k = 1 - Math.exp(-dt * 6);
    for (let e = 0; e < EDGES.length; e++) this.flowAvg[e] += (this.flow[e] - this.flowAvg[e]) * k;
    // estatística do retorno venoso em inspiração × expiração (para a hipótese do diário)
    const vf = this.flow[VEIN_EDGE];
    if (this.insp > 0.9) { this.stat.insSum += vf; this.stat.insN++; }
    else if (this.insp < 0.1) { this.stat.expSum += vf; this.stat.expN++; }
  }

  _solve() {
    const pr = this.params;
    const vasoact = 1.4 - 0.8 * pr.temp; // calor dilata (R menor)
    const circR = 1 / (0.55 + 0.9 * pr.circ);
    const P = this.p;
    P[0] = 100 + 38 * this.pulse * pr.circ;
    P[8] = 5 - 4.5 * this.insp; // expansão torácica reduz a pressão de retorno
    for (let i = 1; i <= 7; i++) if (!P[i]) P[i] = 50;
    const Rm = EDGES.map((e) => {
      let r = e.R * vasoact * circR;
      if (e.kind === 'veia' || e.kind === 'vênula') r *= 1.25 - 0.45 * this.insp; // inspiração alarga o retorno
      return r;
    });
    for (let it = 0; it < 28; it++) {
      for (let i = 1; i <= 7; i++) {
        let num = 0;
        let den = 0;
        for (let e = 0; e < EDGES.length; e++) {
          const ed = EDGES[e];
          if (ed.a === i) { num += P[ed.b] / Rm[e]; den += 1 / Rm[e]; }
          else if (ed.b === i) { num += P[ed.a] / Rm[e]; den += 1 / Rm[e]; }
        }
        P[i] = num / den;
      }
    }
    for (let e = 0; e < EDGES.length; e++) this.flow[e] = (P[EDGES[e].a] - P[EDGES[e].b]) / Rm[e];
  }

  _conc(i) {
    const r = i === 0 ? N_RES : i;
    return this.n[r] / VOL[r];
  }

  _nutrients(dt) {
    const n = this.n;
    for (let e = 0; e < EDGES.length; e++) {
      const { a, b } = EDGES[e];
      const f = this.flow[e];
      const up = f >= 0 ? a : b;
      const down = f >= 0 ? b : a;
      const upN = up === 0 ? N_RES : up;
      const downN = down === 0 ? N_RES : down;
      let amt = Math.abs(f) * dt * this._conc(up);
      amt = Math.min(amt, n[upN] * 0.5);
      n[upN] -= amt;
      n[downN] += amt;
    }
    const k = CONSUME * (0.6 + 0.8 * this.params.temp) * dt;
    for (let i = 4; i <= 6; i++) {
      const c = n[i] * k;
      n[i] -= c;
      this.consumed += c;
    }
    const prod = PRODUCE * dt;
    n[N_RES] += prod;
    this.produced += prod;
    for (let i = 1; i <= 8; i++) if (n[i] < 0) n[i] = 0;
  }

  /** Erro de conservação: estoque + consumido − produzido − inicial (deve ficar ≈ 0). */
  balanceError() {
    const stock = this.n.reduce((s, v) => s + v, 0);
    return stock + this.consumed - this.produced - this.initial;
  }

  /** Retorno venoso médio medido em inspiração e expiração; null enquanto não houver amostra. */
  hypothesisData() {
    const s = this.stat;
    if (s.insN < 5 || s.expN < 5) return null;
    return { ins: s.insSum / s.insN, exp: s.expSum / s.expN };
  }

  toJSON() { return { params: this.params, cycles: this.cycles }; }
}
