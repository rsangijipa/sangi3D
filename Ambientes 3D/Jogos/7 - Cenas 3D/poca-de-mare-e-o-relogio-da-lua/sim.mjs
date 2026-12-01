/**
 * sim.mjs — Simulação pura e determinística da maré (sem dependências, sem DOM).
 * Modelo ◐ ilustrativo: soma de dois termos semidiurnos (lunar + solar).
 *   h(t) = h0 + Am*cos(2π t/Tm + φm) + As*cos(2π t/Ts + φs)
 * Ondulação solar relativa à lunar definida pela fase da lua:
 *   Δφ = π·(1 − cos(2π·fase))  → alinhada em nova/cheia (sizígia), oposta nos quartos (quadratura).
 * Unidades: horas (t), metros (h). Nunca usar como previsão local real.
 */

export const SIM = {
  h0: -0.25,        // nível médio relativo ao zero da poça (m)
  Am: 0.8,          // amplitude lunar semidiurna (m)
  As: 0.3,          // amplitude solar semidiurna (m)
  Tm: 12.42,        // período lunar semidiurno (h)
  Ts: 12.0,         // período solar semidiurno (h)
  sillZ: 0.25,      // soleira rochosa: acima dela a poça conecta ao mar (m)
  hyst: 0.06,       // histerese de conexão (m)
  drainFloor: -0.45, // nível mínimo da poça retida (m)
  drainRate: 0.06,  // drenagem+evaporação ilustrativa (m/h) quando desconectada
  connectLag: 0.9,  // constante de tempo do acompanhamento quando conectada (h)
  dryTime: 6,       // tempo de secagem da rocha molhada (h)
  wetWindow: 6,     // janela retroativa para "máx. recente" (h)
  windowStep: 1 / 6, // passo de amostragem da janela (h = 10 min)
};

export const MOON_PHASES = [
  { id: 'nova', label: 'Nova', p: 0 },
  { id: 'crescente', label: 'Crescente', p: 0.25 },
  { id: 'cheia', label: 'Cheia', p: 0.5 },
  { id: 'minguante', label: 'Minguante', p: 0.75 },
];

/** Fase solar relativa à lunar (rad). Nova/cheia → 0 (alinhada); quartos → π (oposta). */
export function solarPhaseOffset(p) {
  const f = ((p % 1) + 1) % 1;
  return Math.PI * (1 - Math.cos(2 * Math.PI * f));
}

/** Altura do mar (m) no tempo t (h), dada fase lunar p∈[0,1) e offset de hora lunar (h). */
export function seaLevel(t, phaseP = 0, moonHour0 = 0) {
  const φm = 2 * Math.PI * ((t - moonHour0) / SIM.Tm);
  const φs = 2 * Math.PI * (t / SIM.Ts) + solarPhaseOffset(phaseP);
  return SIM.h0 + SIM.Am * Math.cos(φm) + SIM.As * Math.cos(φs);
}

/** Amplitude pico-a-pico teórica da maré para uma fase lunar. */
export function tideRange(phaseP) {
  const Δ = solarPhaseOffset(phaseP);
  // soma de dois cossenos com defasagem Δ → amplitude 2·√(Am²+As²+2·Am·As·cosΔ)
  const A = Math.sqrt(SIM.Am * SIM.Am + SIM.As * SIM.As + 2 * SIM.Am * SIM.As * Math.cos(Δ));
  return 2 * A;
}

/** Máximo e mínimo do mar na janela [t-w, t] — função pura (determinismo no scrub). */
export function recentExtremes(t, phaseP, moonHour0 = 0, windowH = SIM.wetWindow, stepH = SIM.windowStep) {
  let max = -Infinity, min = Infinity;
  for (let s = Math.max(0, t - windowH); s <= t; s += stepH) {
    const h = seaLevel(s, phaseP, moonHour0);
    if (h > max) max = h;
    if (h < min) min = h;
  }
  return { max, min };
}

/**
 * Estado da poça por integração reversa determinística: em vez de carregar histórico,
 * integra de trás para frente a partir de um estado "longe no passado" (poça retida no piso).
 * Suficientemente preciso para uso ilustrativo e estável sob scrub.
 */
export function poolLevel(t, phaseP, moonHour0 = 0) {
  const Δt = 1 / 60; // passo de integração (h) — reverso
  // "trava": no passado remoto assumimos poça no piso de drenagem (pior caso determinístico)
  let level = SIM.drainFloor;
  let connected = false;
  const t0 = Math.max(0, t - 96); // janela de integração: 96 h é suficiente para assentar
  // amostragem direta do mar na janela (decrescente em custo se t grande)
  const steps = Math.ceil((t - t0) / Δt);
  const stepH = (t - t0) / Math.max(1, Math.min(steps, 5760)); // limita ~5760 amostras
  for (let s = t0; s < t; s += stepH) {
    const sea = seaLevel(s, phaseP, moonHour0);
    if (sea > SIM.sillZ + SIM.hyst) connected = true;
    else if (sea < SIM.sillZ - SIM.hyst) connected = false;
    if (connected) {
      level += (sea - level) * Math.min(1, (stepH / SIM.connectLag));
    } else {
      level = Math.max(SIM.drainFloor, level - SIM.drainRate * stepH);
    }
  }
  return level;
}

/** Exposição com histerese: retorna 1 (exposto), 0 (submerso) ou o valor intermediário estável. */
export function exposedState(t, phaseP, moonHour0 = 0, elev, hyst = 0.03) {
  // usa o nível atual e o "recente" para decidir por janela: exposto se o máx. da
  // janela curta (1,5 h) ficou abaixo da elevação − histerese
  let max = -Infinity, min = Infinity;
  for (let s = Math.max(0, t - 1.5); s <= t; s += SIM.windowStep) {
    const h = seaLevel(s, phaseP, moonHour0);
    if (h > max) max = h;
    if (h < min) min = h;
  }
  if (max < elev - hyst) return 1;   // totalmente exposto
  if (min > elev + hyst) return 0;   // totalmente submerso
  return (elev + hyst - min) / Math.max(1e-6, (max - min) + 2 * hyst); // transição
}

/** Abertura (0..1) de anêmona: alvo por exposição com transições de tempo ilustrativas. */
export function anemoneOpen(t, phaseP, moonHour0, elev) {
  const e = exposedState(t, phaseP, moonHour0, elev, 0.03);
  // fecha ~25 min após exposto; abre ~12 min após submerso (aproximação por grupo)
  const submerged = 1 - e;
  const openTarget = smoothstep01((submerged - 0.15) / 0.5);
  return openTarget;
}

/** Caranguejo: 0 = visível, 1 = escondido no refúgio (por exposição do seu ponto). */
export function crabHidden(t, phaseP, moonHour0 = 0, elev) {
  return exposedState(t, phaseP, moonHour0, elev, 0.04);
}

/**
 * Série de maré e poça em um passe direto O(n): mesma regra de conexão/drenagem de
 * poolLevel, mas para desenhar gráficos e amostrar estados a custo constante por quadro.
 * Retorna { sea(t), pool(t) } como funções de interpolação linear sobre a série.
 */
export function tideSeries(phaseP, tFrom, tTo, moonHour0 = 0, dtH = 1 / 120) {
  const n = Math.max(2, Math.ceil((tTo - tFrom) / dtH) + 1);
  const step = (tTo - tFrom) / (n - 1);
  const sea = new Float32Array(n), pool = new Float32Array(n);
  let level = SIM.drainFloor, connected = false;
  for (let i = 0; i < n; i++) {
    const t = tFrom + i * step;
    const s = seaLevel(t, phaseP, moonHour0);
    if (s > SIM.sillZ + SIM.hyst) connected = true;
    else if (s < SIM.sillZ - SIM.hyst) connected = false;
    if (connected) level += (s - level) * Math.min(1, step / SIM.connectLag);
    else level = Math.max(SIM.drainFloor, level - SIM.drainRate * step);
    sea[i] = s; pool[i] = level;
  }
  return {
    tFrom, step, n,
    at(t) {
      const f = clamp01((t - tFrom) / (step * (n - 1))) * (n - 1);
      const i = Math.min(n - 2, Math.floor(f)), k = f - i;
      return { sea: sea[i] + (sea[i + 1] - sea[i]) * k, pool: pool[i] + (pool[i + 1] - pool[i]) * k };
    },
    seaAt(t) { return this.at(t).sea; },
    poolAt(t) { return this.at(t).pool; },
  };
}

/** Umidificação visual da rocha: 0..1 dado nível recente (máx. da janela) e altura local. */
export function rockWetness(recentMax, y) {
  return clamp01((recentMax - y) / 0.35);
}

export function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
export function smoothstep01(x) { const c = clamp01(x); return c * c * (3 - 2 * c); }
