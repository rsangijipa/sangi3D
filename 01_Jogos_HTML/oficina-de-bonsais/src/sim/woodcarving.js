// Escultura localizada de madeira morta (Jin e Shari)
import { descendants } from './graph.js';

export function carveJin(s, nodeId) {
  const n = s.nodes.find(x => x.id === nodeId && x.parent >= 0);
  if (!n) return false;
  const subIds = descendants(s.nodes, nodeId);
  for (const seg of s.nodes) {
    if (subIds.has(seg.id)) {
      seg.deadwood = 'jin';
      seg.defoliated = true;
      seg.wire = false;
    }
  }
  s.wireCount = s.nodes.filter(x => x.wire).length;
  return true;
}

export function carveShari(s, nodeId) {
  const n = s.nodes.find(x => x.id === nodeId);
  if (!n) return false;
  // Shari remove apenas uma faixa localizada da casca neste segmento
  n.deadwood = n.deadwood === 'shari' ? null : 'shari';
  return true;
}
