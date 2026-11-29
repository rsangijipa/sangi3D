// Sistema de crescimento botânico baseado em regras heurísticas
// Nota: Modelo educacional/artístico inspirado em fisiologia vegetal (dominância apical,
// modelo de tubos para engrossamento radial e ciclos climáticos). Não validado cientificamente.

import { SPECIES } from '../data/species.js';
import { SEASONS, SUBSTRATES } from '../data/potsAndSubstrates.js';
import { clamp, rng, TAU } from './rng.js';
import { SIM_CONFIG, createNode, graph } from './graph.js';
import { growRoots } from './roots.js';

export function computeSubstrateMetrics(mix = []) {
  let drainage = 0;
  let retention = 0;
  let total = 0;
  for (const item of mix) {
    const sub = SUBSTRATES.find(s => s.id === item.id);
    if (!sub) continue;
    drainage += sub.drainage * item.ratio;
    retention += sub.waterRetention * item.ratio;
    total += item.ratio;
  }
  if (total <= 0) return { drainage: 0.7, retention: 0.55 };
  return {
    drainage: clamp(drainage / total, 0.1, 1),
    retention: clamp(retention / total, 0.1, 1)
  };
}

export function determineStage(s) {
  const trunk = s.nodes.find(n => n.parent === -1);
  const r = trunk ? trunk.radius : 0.03;
  if (s.age <= 2 || r < 0.04) return 'Muda';
  if (s.age <= 4 || r < 0.062) return 'Pré-bonsai';
  if (s.age <= 7 || s.nodes.length < 36) return 'Formação';
  if (s.age <= 12) return 'Refinamento';
  return 'Maturidade';
}

export function grow(s, weather = { rain: false, sunIntensity: 1.0 }) {
  const sp = SPECIES[s.species] || SPECIES[0];
  s.season = (s.season + 1) % 4;
  if (s.season === 0) s.age = Math.min(999, s.age + 1);

  const seasonName = SEASONS[s.season];
  const isDormant = s.season === 3 && sp.growth.dormancyInWinter;
  const subMetrics = computeSubstrateMetrics(s.substrateMix);

  // Balanço hídrico e recuperação de transplante
  const evap = (s.season === 1 ? 0.24 : s.season === 3 ? 0.06 : 0.14) * (1 - subMetrics.retention * 0.45);
  const rainGain = weather.rain ? 0.25 : 0;
  s.water = clamp(s.water - evap + rainGain, 0.08, 1.0);
  s.nutrients = clamp(s.nutrients - (isDormant ? 0.02 : 0.06), 0.1, 1.0);
  s.repotRecovery = clamp((s.repotRecovery ?? 1.0) + 0.35, 0.2, 1.0);

  const vigorFactor = clamp(
    (0.45 + 0.35 * s.water + 0.20 * s.nutrients) * s.repotRecovery * (weather.sunIntensity ?? 1.0),
    0.15,
    1.25
  );

  // Avaliar exposição luminosa e hierarquia
  const gMap = graph(s);
  const childrenCount = new Map();
  for (const n of s.nodes) {
    childrenCount.set(n.parent, (childrenCount.get(n.parent) || 0) + 1);
  }

  const r = rng(s.next + s.age * 73 + s.season * 19);

  for (const n of s.nodes) {
    n.age = (n.age || 1) + 0.25;

    // Cicatrização progressiva de podas
    if (n.scar > 0) {
      n.scar = Math.max(0, n.scar - (isDormant ? 0.04 : 0.14));
    }

    // Reabertura de folhas na primavera e reset de pinçamento
    if (s.season === 0) {
      n.defoliated = false;
      n.pinched = false;
      n.budState = 'active';
    }

    // Consolidação da aramação ao longo das estações
    if (n.wire && Math.abs(n.elasticBend) > 0.001) {
      const rate = isDormant ? 0.12 : 0.38;
      const transfer = n.elasticBend * rate;
      n.consolidatedBend = (n.consolidatedBend || 0) + transfer;
      n.elasticBend -= transfer;
      n.bend = (n.naturalBend || 0) + n.elasticBend + n.consolidatedBend;
    }

    // Exposição luminosa aproximada pela altura Y no grafo
    const gNode = gMap.get(n.id);
    if (gNode) {
      n.light = clamp((gNode.end[1] - SIM_CONFIG.baseY) * 0.7 + 0.45, 0.2, 1.0);
    }

    // Reserva energética
    const isTip = !childrenCount.has(n.id);
    if (!isDormant) {
      const gain = (isTip && !n.defoliated ? 0.22 : 0.08) * n.light * vigorFactor;
      n.energy = clamp((n.energy ?? 0.8) + gain - 0.05, 0.1, 1.6);
    }
  }

  if (!isDormant) {
    // 1. Alongamento de entrenós terminais e fototropismo / gravitropismo
    const tips = s.nodes.filter(n => !childrenCount.has(n.id) && n.deadwood !== 'jin');
    for (const n of tips) {
      if (n.pinched) continue;
      const dom = n.order === 0 ? sp.growth.apicalDominance : (1 - sp.growth.apicalDominance * 0.35);
      const growAmt = (0.04 + 0.07 * dom) * vigorFactor * (s.season === 0 ? 1.15 : 0.85);
      n.len = clamp(n.len * (1 + growAmt), 0.04, 0.65);

      // Fototropismo suave em direção à luz superior
      if (n.elev < 1.25 && n.order > 0) {
        n.elev = clamp(n.elev + 0.03 * vigorFactor, -0.9, 1.45);
      }

      // 2. Brotação apical ou lateral se houver energia e espaço no grafo
      const canBranch = s.nodes.length < SIM_CONFIG.maxNodes && s.next < SIM_CONFIG.maxId - 10;
      const prob = (s.season === 0 ? 0.44 : s.season === 1 ? 0.30 : 0.14) * vigorFactor * (n.energy > 0.75 ? 1.25 : 0.6);
      if (canBranch && r() < prob) {
        const count = n.energy > 1.15 && s.nodes.length + 1 < SIM_CONFIG.maxNodes ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const azDelta = count === 2 ? (k === 0 ? -0.75 : 0.75) + (r() - 0.5) * 0.4 : (r() - 0.5) * 1.4;
          s.nodes.push(createNode({
            id: s.next++,
            parent: n.id,
            len: sp.growth.internodeLen * (0.75 + r() * 0.45),
            az: (n.az + azDelta + TAU * 4) % TAU,
            elev: clamp(n.elev + (r() - 0.35) * 0.55, -0.85, 1.45),
            radius: clamp(n.radius * 0.62, 0.0028, 0.03),
            naturalBend: (r() - 0.5) * 0.09,
            order: Math.min(3, (n.order || 1) + 1),
            age: 0.5,
            vigor: vigorFactor,
            energy: 0.65,
            seed: Math.floor(r() * 99999)
          }));
          n.energy = Math.max(0.2, n.energy - 0.32);
        }
      }
    }

    // 3. Brotação adventícia em nós internos com alta energia (ex: após poda)
    for (const n of s.nodes) {
      if (n.parent >= 0 && n.energy > 1.22 && s.nodes.length < SIM_CONFIG.maxNodes && r() < 0.25) {
        s.nodes.push(createNode({
          id: s.next++,
          parent: n.id,
          len: sp.growth.internodeLen * 0.8,
          az: (n.az + (r() > 0.5 ? 1.1 : -1.1)) % TAU,
          elev: clamp(0.32 + r() * 0.35, -0.4, 1.2),
          radius: clamp(n.radius * 0.4, 0.003, 0.015),
          naturalBend: (r() - 0.5) * 0.06,
          order: Math.min(3, (n.order || 1) + 1),
          age: 0.25,
          vigor: vigorFactor,
          energy: 0.6,
          seed: Math.floor(r() * 99999)
        }));
        n.energy -= 0.45;
      }
    }

    // 4. Engrossamento radial (Pipe Model aproximado de baixo para cima)
    const subtreeCount = new Map();
    const byParent = new Map();
    for (const n of s.nodes) {
      if (!byParent.has(n.parent)) byParent.set(n.parent, []);
      byParent.get(n.parent).push(n);
    }
    function countSub(id) {
      let c = 1;
      for (const ch of (byParent.get(id) || [])) c += countSub(ch.id);
      subtreeCount.set(id, c);
      return c;
    }
    for (const n of s.nodes) {
      if (n.parent === -1) countSub(n.id);
    }
    for (const n of s.nodes) {
      if (n.deadwood === 'jin') continue;
      const load = subtreeCount.get(n.id) || 1;
      const targetR = clamp(0.0032 * Math.pow(load, 0.42) + n.age * sp.growth.radialRate * 0.08, 0.003, 0.15);
      if (n.radius < targetR) {
        n.radius = clamp(n.radius + (targetR - n.radius) * 0.14 * vigorFactor, 0.003, 0.15);
      }
    }

    // Crescimento do sistema radicular independente
    growRoots(s, vigorFactor);
  }

  s.stage = determineStage(s);
  s.journal.push({
    date: `Ano ${s.age} · ${seasonName}`,
    action: isDormant ? 'Dormência sazonal' : 'Desenvolvimento sazonal',
    detail: `Estágio ${s.stage}. ${s.nodes.length} segmentos vivos, umidade ${Math.round(s.water * 100)}%.`
  });
  if (s.journal.length > 120) s.journal.shift();
  return true;
}
