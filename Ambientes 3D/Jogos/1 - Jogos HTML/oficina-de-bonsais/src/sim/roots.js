// Sistema de raízes independente e fluxo interativo de transplante em 10 etapas
import { rng, clamp, TAU } from './rng.js';

export const REPOT_STEPS = [
  '1. Retirar a árvore do vaso',
  '2. Inspecionar o torrão radicular',
  '3. Desembaraçar raízes com rastelo',
  '4. Podar raízes selecionadas',
  '5. Preparar tela e camada de drenagem',
  '6. Adicionar mistura de substrato',
  '7. Posicionar e ancorar a árvore',
  '8. Acomodar substrato com palito',
  '9. Realizar irrigação inicial',
  '10. Acompanhar recuperação virtual'
];

export function createRootGraph(seed = 101, styleId = 'moyogi') {
  const r = rng(seed);
  const roots = [];
  let id = 0;
  const primaryCount = styleId === 'sekijoju' ? 7 : 6;

  for (let i = 0; i < primaryCount; i++) {
    const az = (i / primaryCount) * TAU + (r() - 0.5) * 0.35;
    const pId = id++;
    roots.push({
      id: pId,
      parent: -1,
      type: 'primary',
      az,
      len: styleId === 'sekijoju' ? 0.24 + r() * 0.08 : 0.16 + r() * 0.08,
      drop: styleId === 'sekijoju' ? 0.14 : 0.05 + r() * 0.04,
      radius: 0.016 + r() * 0.008,
      tangled: r() < 0.35,
      surface: true
    });

    for (let j = 0; j < 2; j++) {
      const sId = id++;
      roots.push({
        id: sId,
        parent: pId,
        type: 'secondary',
        az: az + (j === 0 ? -0.45 : 0.45) + (r() - 0.5) * 0.2,
        len: 0.10 + r() * 0.06,
        drop: 0.06 + r() * 0.05,
        radius: 0.007,
        tangled: r() < 0.45,
        surface: false
      });

      roots.push({
        id: id++,
        parent: sId,
        type: 'feeder',
        az: az + (r() - 0.5) * 0.8,
        len: 0.06 + r() * 0.04,
        drop: 0.04 + r() * 0.03,
        radius: 0.0028,
        tangled: r() < 0.3,
        surface: false
      });
    }
  }
  return roots;
}

export function growRoots(s, vigorFactor = 1.0) {
  if (!Array.isArray(s.roots)) return;
  const r = rng(s.age * 37 + s.season * 13);
  for (const rt of s.roots) {
    if (rt.type === 'primary') {
      rt.radius = clamp(rt.radius + 0.0005 * vigorFactor, 0.006, 0.034);
    }
    rt.len = clamp(rt.len + 0.006 * vigorFactor, 0.04, 0.32);
    if (r() < 0.18) rt.tangled = true;
  }
}

export function untangleRoots(s) {
  if (!Array.isArray(s.roots)) return 0;
  let fixed = 0;
  for (const rt of s.roots) {
    if (rt.tangled) {
      rt.tangled = false;
      fixed++;
    }
  }
  return fixed;
}

export function pruneRoot(s, rootId) {
  if (!Array.isArray(s.roots)) return false;
  const target = s.roots.find(r => r.id === rootId);
  if (!target || target.type === 'primary') return false;
  const toRemove = new Set([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const rt of s.roots) {
      if (toRemove.has(rt.parent) && !toRemove.has(rt.id)) {
        toRemove.add(rt.id);
        changed = true;
      }
    }
  }
  s.roots = s.roots.filter(rt => !toRemove.has(rt.id));
  return true;
}
