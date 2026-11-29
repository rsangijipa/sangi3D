// Física avançada da aramação e deformação de galhos
import { SPECIES } from '../data/species.js';
import { clamp } from './rng.js';

export const WIRE_GAUGES = [
  { id: 0, label: 'Fino', thickness: 0.0022, holdStrength: 0.60, maxRadius: 0.015 },
  { id: 1, label: 'Médio', thickness: 0.0036, holdStrength: 1.00, maxRadius: 0.036 },
  { id: 2, label: 'Grosso', thickness: 0.0054, holdStrength: 1.55, maxRadius: 0.095 }
];

export function evaluateWiringMetrics(node, speciesIdx, pendingDelta = 0) {
  const sp = SPECIES[speciesIdx] || SPECIES[0];
  const gauge = WIRE_GAUGES[node.wireGauge ?? 1] || WIRE_GAUGES[1];
  const radiusFactor = clamp(node.radius / 0.04, 0.25, 2.2);
  const stiffness = sp.growth.stiffness * radiusFactor;
  const flexibility = sp.growth.flexibility / Math.sqrt(radiusFactor);

  const nextElastic = clamp((node.elasticBend || 0) + pendingDelta, -0.85, 0.85);
  const absElastic = Math.abs(nextElastic);
  const limit = sp.growth.maxBend * flexibility * (node.wire ? gauge.holdStrength : 0.75);
  const relativeTension = Math.round(clamp((absElastic / Math.max(0.15, limit)) * 100, 0, 140));

  let risk = 'Baixo';
  if (relativeTension >= 92) risk = 'Alto (risco de ruptura)';
  else if (relativeTension >= 62) risk = 'Moderado';

  const deg = Math.round(((node.naturalBend || 0) + nextElastic + (node.consolidatedBend || 0)) * 90);
  return {
    deg,
    stiffness: Number(stiffness.toFixed(2)),
    flexibility: Number(flexibility.toFixed(2)),
    relativeTension,
    risk,
    gauge
  };
}

export function applyWire(s, nodeId, gaugeIdx = 1) {
  const n = s.nodes.find(x => x.id === nodeId && x.parent >= 0);
  if (!n) return false;
  n.wireGauge = clamp(gaugeIdx, 0, WIRE_GAUGES.length - 1);
  if (!n.wire) {
    n.wire = true;
    s.wireCount = s.nodes.filter(x => x.wire).length;
  }
  return true;
}

export function bendBranch(s, nodeId, deltaBend, gaugeIdx = null) {
  const n = s.nodes.find(x => x.id === nodeId && x.parent >= 0);
  if (!n) return false;
  if (gaugeIdx !== null) n.wireGauge = clamp(gaugeIdx, 0, WIRE_GAUGES.length - 1);
  if (!n.wire) {
    n.wire = true;
    s.wireCount = s.nodes.filter(x => x.wire).length;
  }
  const sp = SPECIES[s.species] || SPECIES[0];
  const maxAllowed = clamp(sp.growth.maxBend * 1.15, 0.35, 0.85);
  n.elasticBend = clamp((n.elasticBend || 0) + deltaBend, -maxAllowed, maxAllowed);
  n.bend = (n.naturalBend || 0) + n.elasticBend + (n.consolidatedBend || 0);
  return true;
}

export function unwireBranch(s, nodeId) {
  const n = s.nodes.find(x => x.id === nodeId);
  if (!n || !n.wire) return false;
  n.wire = false;
  // Retorno elástico parcial: parte da deformação não consolidada retorna
  const springBack = (n.elasticBend || 0) * 0.42;
  n.consolidatedBend = (n.consolidatedBend || 0) + ((n.elasticBend || 0) - springBack);
  n.elasticBend = 0;
  n.bend = (n.naturalBend || 0) + n.consolidatedBend;
  s.wireCount = s.nodes.filter(x => x.wire).length;
  return true;
}
