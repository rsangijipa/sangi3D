// ─────────────────────────────────────────────────────────────────────────────
// O Vácuo como Cristal — simulação (fonte de verdade, sem renderer).
//
// Modelo declarado (ver MODEL.md):
// - Campo dipolar analítico |B| = M·B0·(R*/r)³, direção = eixo do dipolo.
// - Meio anisotrópico efetivo de 1ª ordem: Δn(p) ∝ |B(p)| (regime de campo fraco).
// - Retardamento acumulado δ = κ·∫|B| ds ao longo do raio amostrado.
// - Polarização de entrada linear a 45° do eixo rápido na emissão (fixa, semente
//   determinística); Stokes de saída com elipse rotacionada por δ/2.
// - Analisador linear por lei de Malus generalizada: I(θ) = ½(I + Q cos2θ + U sin2θ).
// - Campo zero ⇒ luz tratada como não polarizada (Q = U = 0): curva plana.
// Tudo em unidades normalizadas (u.n.) declaradas; nenhum valor SI real da QED.
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export const STAR_RADIUS = 12;        // metros (escala de cena, não astrofísica)
export const KAPPA = 0.19;            // rad/(u.n.·m) — acoplamento didático
export const INPUT_CHI = 30 * DEG;    // polarização de entrada vs eixo rápido
const EPS = 1e-9;

export const PRESETS = {
  inicial:  { fieldMagnitude: 0.45, dipoleAz: 35,  dipoleElev: 20, fieldOn: true,  obsAz: 0,   obsElev: 8,  obsDist: 34,  analyzer: 20 },
  contraste:{ fieldMagnitude: 0.15, dipoleAz: 110, dipoleElev: 35, fieldOn: true,  obsAz: 40,  obsElev: 2,  obsDist: 62,  analyzer: 60 },
  extremo:  { fieldMagnitude: 1.0,  dipoleAz: 200, dipoleElev: 60, fieldOn: true,  obsAz: 300, obsElev: 25, obsDist: 27,  analyzer: 105 },
};

const LIMITS = {
  fieldMagnitude: [0, 1],
  dipoleAz: [0, 360],
  dipoleElev: [-88, 88],
  obsAz: [0, 360],
  obsElev: [-30, 45],
  obsDist: [2.2 * STAR_RADIUS, 7.5 * STAR_RADIUS],
};

const V3 = () => ({ x: 0, y: 0, z: 0 });

function set(out, x, y, z) { out.x = x; out.y = y; out.z = z; return out; }
function copy(out, a) { return set(out, a.x, a.y, a.z); }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function len(a) { return Math.hypot(a.x, a.y, a.z); }
function normalize(out, a) {
  const l = len(a) || 1;
  return set(out, a.x / l, a.y / l, a.z / l);
}
function cross(out, a, b) {
  return set(out, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}
function addScaled(out, a, b, s) { return set(out, a.x + b.x * s, a.y + b.y * s, a.z + b.z * s); }

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

export function dipoleAxis(azDeg, elevDeg, out = V3()) {
  const az = finite(azDeg) * DEG, el = finite(elevDeg) * DEG;
  return set(out, Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
}

// |B|(p) escalar: M·B0·(R*/r)³·√(1+3cos²θ) — B0 = 1 u.n. em r = R* (dipolo completo).
export function fieldMagnitudeAt(state, px, py, pz) {
  const dx = px, dy = py, dz = pz;
  const r = Math.hypot(dx, dy, dz);
  if (r < EPS) return 0;
  const ratio = STAR_RADIUS / r;
  const axis = dipoleAxis(state.dipoleAz, state.dipoleElev, _axis);
  const c = (axis.x * dx + axis.y * dy + axis.z * dz) / r;
  return (state.fieldOn ? state.fieldMagnitude : 0) * ratio * ratio * ratio * Math.sqrt(1 + 3 * c * c);
}

const _axis = V3();

// Vetor B(p) completo: M·(R*/r)³·(3(m·r̂)r̂ − m).
export function fieldVectorAt(state, px, py, pz, out = V3()) {
  const axis = dipoleAxis(state.dipoleAz, state.dipoleElev, _axis);
  const dx = px, dy = py, dz = pz;
  const r = Math.hypot(dx, dy, dz);
  if (r < EPS) return set(out, 0, 0, 0);
  const scale = state.fieldOn ? state.fieldMagnitude * (STAR_RADIUS / r) ** 3 : 0;
  const k = 3 * (axis.x * (dx / r) + axis.y * (dy / r) + axis.z * (dz / r));
  return set(out,
    scale * (k * axis.x - (dx / r)),
    scale * (k * axis.y - (dy / r)),
    scale * (k * axis.z - (dz / r)));
}

export function observerPosition(state, out = V3()) {
  const az = finite(state.obsAz) * DEG, el = finite(state.obsElev) * DEG;
  const d = finite(state.obsDist);
  return set(out,
    d * Math.cos(el) * Math.cos(az),
    d * Math.sin(el),
    d * Math.cos(el) * Math.sin(az));
}

// ── Integração ao longo do raio superfície → observador ──────────────────────

const _k = V3(), _p = V3(), _Bv = V3(), _fast = V3(), _eH = V3(), _eV = V3(), _up = set(V3(), 0, 1, 0), _t = V3();

// Retornos: { delta, beta } — δ em rad, β = ângulo do eixo rápido no plano do observador.
export function integratePath(state, dirU, observer, samples = 48, out = { delta: 0, beta: 0 }) {
  // raio: p(t) = R*·u + t·(obs − R*·u), t ∈ [0, 1]
  const sx = dirU.x * STAR_RADIUS, sy = dirU.y * STAR_RADIUS, sz = dirU.z * STAR_RADIUS;
  set(_k, observer.x - sx, observer.y - sy, observer.z - sz);
  const L = len(_k);
  if (L < EPS) { out.delta = 0; out.beta = 0; return out; }
  normalize(_k, _k);
  // base do plano perpendicular à propagação (quadro do observador)
  if (Math.abs(dot(_k, _up)) > 0.999) set(_up, 0, 0, 1); else set(_up, 0, 1, 0);
  cross(_eH, _k, _up); normalize(_eH, _eH);
  cross(_eV, _eH, _k); normalize(_eV, _eV);

  const ds = L / samples;
  let delta = 0, bxE = 0, byE = 0;
  for (let i = 0; i < samples; i++) {
    const t = (i + 0.5) / samples;
    addScaled(_p, set(_t, sx, sy, sz), _k, t * L);
    if (!state.fieldOn) continue; // campo desligado: nenhum retardamento acumulado
    fieldVectorAt(state, _p.x, _p.y, _p.z, _Bv);
    const B = len(_Bv);
    if (B > EPS) {
      // eixo rápido = B projetado no plano ⊥ k
      addScaled(_fast, _Bv, _k, -dot(_Bv, _k));
      if (len(_fast) > EPS) {
        normalize(_fast, _fast);
        const bx = dot(_fast, _eH), by = dot(_fast, _eV);
        bxE += bx; byE += by; // média do eixo rápido ao longo do caminho (simplificação declarada)
      }
      delta += KAPPA * B * ds;
    }
  }
  out.delta = delta;
  out.beta = Math.atan2(byE, bxE); // 0 se campo nulo (sem eixo definido)
  return out;
}

// ── Stokes e analisador ──────────────────────────────────────────────────────

// Stokes no quadro do observador para um raio de superfície com direção u.
export function stokesFor(state, dirU, observer, samples = 48, out = { I: 1, Q: 0, U: 0, V: 0, delta: 0, beta: 0 }) {
  const { delta, beta } = integratePath(state, dirU, observer, samples, out);
  const I = 1;
  let Q, U, V;
  if (state.fieldOn && state.fieldMagnitude > 0 && delta > EPS) {
    // lâmina de retardamento: Q' = I·cos2χ, U' = I·sin2χ·cosδ, V' = I·sin2χ·sinδ
    const Qs = I * Math.cos(2 * INPUT_CHI);
    const Us = I * Math.sin(2 * INPUT_CHI) * Math.cos(delta);
    const Vs = I * Math.sin(2 * INPUT_CHI) * Math.sin(delta);
    const c2 = Math.cos(2 * beta), s2 = Math.sin(2 * beta);
    Q = Qs * c2 - Us * s2; U = Qs * s2 + Us * c2; V = Vs;
  } else {
    Q = 0; U = 0; V = 0; // campo desligado: luz não polarizada (contribuição ilustrativa desativada)
  }
  out.I = I; out.Q = finite(Q); out.U = finite(U); out.V = finite(V);
  out.delta = delta; out.beta = beta;
  return out;
}

// Malus generalizado para um analisador linear a θ (rad) no plano do observador.
export function analyzerIntensity(st, thetaRad) {
  return 0.5 * (st.I + st.Q * Math.cos(2 * thetaRad) + st.U * Math.sin(2 * thetaRad));
}

export function degreeOfPolarization(st) {
  return Math.hypot(st.Q, st.U) / (st.I || 1);
}

export function dominantAngleDeg(st) {
  let deg = 0.5 * Math.atan2(st.U, st.Q) / DEG;
  deg = ((deg % 180) + 180) % 180;
  return deg;
}

// ── Estado serializável + presets ────────────────────────────────────────────

export function createSimulation(initial = {}) {
  const base = { ...PRESETS.inicial, ...(initial && typeof initial === 'object' ? initial : {}) };
  const state = {
    fieldOn: base.fieldOn !== false,
    fieldMagnitude: clamp(finite(base.fieldMagnitude, PRESETS.inicial.fieldMagnitude), ...LIMITS.fieldMagnitude),
    dipoleAz: finite(base.dipoleAz, PRESETS.inicial.dipoleAz) % 360,
    dipoleElev: clamp(finite(base.dipoleElev, PRESETS.inicial.dipoleElev), ...LIMITS.dipoleElev),
    obsAz: finite(base.obsAz, 0) % 360,
    obsElev: clamp(finite(base.obsElev, 8), ...LIMITS.obsElev),
    obsDist: clamp(finite(base.obsDist, PRESETS.inicial.obsDist), ...LIMITS.obsDist),
    analyzer: ((finite(base.analyzer, PRESETS.inicial.analyzer) % 180) + 180) % 180,
  };
  let version = 1;
  let presetName = initial?.preset ?? 'inicial';
  let time = 0;

  const observer = V3();
  const dirU = V3();
  const st = { I: 1, Q: 0, U: 0, V: 0, delta: 0, beta: 0 };

  function touch() { version++; }

  function set(changes) {
    if (!changes || typeof changes !== 'object') return;
    if ('fieldOn' in changes && state.fieldOn !== !!changes.fieldOn) { state.fieldOn = !!changes.fieldOn; touch(); }
    if ('fieldMagnitude' in changes) {
      const v = clamp(finite(changes.fieldMagnitude, state.fieldMagnitude), ...LIMITS.fieldMagnitude);
      if (v !== state.fieldMagnitude) { state.fieldMagnitude = v; touch(); }
    }
    for (const key of ['dipoleAz', 'obsAz']) {
      if (key in changes) {
        const v = ((finite(changes[key], state[key]) % 360) + 360) % 360;
        if (Math.abs(v - state[key]) > 1e-9) { state[key] = v; touch(); }
      }
    }
    for (const key of ['dipoleElev', 'obsElev']) {
      if (key in changes) {
        const v = clamp(finite(changes[key], state[key]), ...LIMITS[key]);
        if (v !== state[key]) { state[key] = v; touch(); }
      }
    }
    if ('obsDist' in changes) {
      const v = clamp(finite(changes.obsDist, state.obsDist), ...LIMITS.obsDist);
      if (v !== state.obsDist) { state.obsDist = v; touch(); }
    }
    if ('analyzer' in changes) {
      const v = ((finite(changes.analyzer, state.analyzer) % 180) + 180) % 180;
      if (v !== state.analyzer) { state.analyzer = v; touch(); }
    }
  }

  function setPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return false;
    presetName = name;
    set({ ...preset });
    return true;
  }

  function serialize() { return { version: 1, preset: presetName, ...state }; }

  // Leituras do raio central (superfície → observador).
  function measure() {
    observerPosition(state, observer);
    normalize(dirU, observer);
    stokesFor(state, dirU, observer, pathSamples, st);
    const theta = state.analyzer * DEG;
    const imax = 0.5 * (st.I + Math.hypot(st.Q, st.U));
    const imin = 0.5 * (st.I - Math.hypot(st.Q, st.U));
    return {
      delta: st.delta,
      polarization: degreeOfPolarization(st),
      dominant: dominantAngleDeg(st),
      contrast: degreeOfPolarization(st),
      pathLength: Math.max(0, len(observer) - STAR_RADIUS),
      localB: fieldMagnitudeAt(state, dirU.x * STAR_RADIUS, dirU.y * STAR_RADIUS, dirU.z * STAR_RADIUS),
      intensity: analyzerIntensity(st, theta),
      imax, imin,
    };
  }

  // Curva I(θ) em n pontos (0–180°) + referência com campo desligado.
  function curve(n = 65, fieldOff = false) {
    observerPosition(state, observer);
    normalize(dirU, observer);
    const probe = fieldOff ? { ...state, fieldOn: false, fieldMagnitude: 0 } : state;
    const s = stokesFor(probe, dirU, observer, pathSamples, {});
    const points = new Array(n);
    for (let i = 0; i < n; i++) {
      const deg = (i * 180) / (n - 1);
      points[i] = { deg, value: analyzerIntensity(s, deg * DEG) };
    }
    return points;
  }

  // Amostragem de δ sobre a esfera para falsa cor analítica (grade equiretangular).
  function sampleDeltaMap(cols, rows) {
    observerPosition(state, observer);
    const data = new Float32Array(cols * rows);
    for (let row = 0; row < rows; row++) {
      const el = (0.5 - (row + 0.5) / rows) * Math.PI;
      for (let col = 0; col < cols; col++) {
        const az = ((col + 0.5) / cols) * TAU - Math.PI;
        set(dirU, Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
        const s = stokesFor(state, dirU, observer, mapSamples, {});
        data[row * cols + col] = clamp(s.delta / (2 * Math.PI), 0, 1);
      }
    }
    return data;
  }

  let pathSamples = 48, mapSamples = 32;

  return {
    state,
    set,
    setPreset,
    presets: PRESETS,
    presetName: () => presetName,
    serialize,
    measure,
    curve,
    sampleDeltaMap,
    pathSamples(n) { if (Number.isFinite(n) && n >= 12 && n <= 128) { pathSamples = n | 0; mapSamples = Math.max(12, (pathSamples / 2) | 0); touch(); } },
    step(dt) { time += finite(dt, 0); }, // sem dinâmica contínua: a simulação é orientada a eventos
    time: () => time,
    version: () => version,
    reset(keepAnalyzer = true) {
      const analyzer = keepAnalyzer ? state.analyzer : PRESETS.inicial.analyzer;
      presetName = 'inicial';
      set({ ...PRESETS.inicial, analyzer });
      time = 0;
    },
  };
}
