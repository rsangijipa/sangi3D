// Grafo botânico estrutural, validação integral, migração v1->v2 e poda localizada
import { SPECIES } from '../data/species.js';
import { STYLES } from '../data/styles.js';
import { POTS, SEASONS, SUBSTRATES } from '../data/potsAndSubstrates.js';
import { rng, clone, clamp, sanitizeText, addV, mulV, TAU } from './rng.js';
import { createRootGraph } from './roots.js';

export const SIM_CONFIG = {
  schemaVersion: 2,
  maxNodes: 340,
  maxId: 999999,
  history: 45,
  baseY: 1.37,
  step: 1 / 60
};

export function createNode({
  id,
  parent,
  len,
  az,
  elev,
  radius,
  naturalBend = 0.08,
  elasticBend = 0,
  consolidatedBend = 0,
  wire = false,
  wireGauge = 1,
  wireTurns = 4.5,
  order = 0,
  age = 1,
  vigor = 0.85,
  energy = 0.8,
  light = 0.85,
  scar = 0,
  deadwood = null,
  budState = 'active',
  defoliated = false,
  pinched = false,
  rootOffset = null,
  seed = 1
}) {
  return {
    id,
    parent,
    len,
    az,
    elev,
    radius,
    naturalBend,
    elasticBend,
    consolidatedBend,
    bend: naturalBend + elasticBend + consolidatedBend,
    wire,
    wireGauge,
    wireTurns,
    order,
    age,
    vigor,
    energy,
    light,
    scar,
    deadwood, // null | 'jin' | 'shari'
    budState, // 'active' | 'dormant' | 'flower'
    defoliated,
    pinched,
    rootOffset, // [x, y, z] opcional para múltiplos troncos (Yose-ue / Sokan / Ikadabuki)
    seed
  };
}

export function makeTree(speciesIdx = 0, styleIdx = null, stage = 'mature') {
  const sp = SPECIES[speciesIdx] || SPECIES[0];
  const resolvedStyleIdx = styleIdx !== null
    ? clamp(styleIdx, 0, STYLES.length - 1)
    : Math.max(0, STYLES.findIndex(st => st.id === sp.defaultStyle));
  const st = STYLES[resolvedStyleIdx];
  const r = rng(sp.seed + resolvedStyleIdx * 131);
  const nodes = [];
  let nextId = 0;

  function add(opts) {
    const id = nextId++;
    nodes.push(createNode({ id, seed: Math.floor(r() * 99999), ...opts }));
    return id;
  }

  const isSeedling = stage === 'seedling';
  const empty = isSeedling;

  // Arquitetura inicial baseada no estilo escolhido
  if (st.id === 'yose-ue') {
    const trunks = [
      { offset: [-0.08, 0, 0.02], hScale: 1.0, rScale: 1.0 },
      { offset: [0.16, 0, -0.05], hScale: 0.78, rScale: 0.74 },
      { offset: [-0.24, 0, -0.08], hScale: 0.65, rScale: 0.62 },
      { offset: [0.27, 0, 0.09], hScale: 0.52, rScale: 0.50 },
      { offset: [-0.05, 0, -0.17], hScale: 0.60, rScale: 0.55 }
    ];
    for (let ti = 0; ti < (isSeedling ? 3 : trunks.length); ti++) {
      const tr = trunks[ti];
      let p = add({
        parent: -1,
        len: 0.34 * tr.hScale,
        az: (r() - 0.5) * 0.4,
        elev: 1.46 + (r() - 0.5) * 0.1,
        radius: 0.062 * tr.rScale,
        naturalBend: (r() - 0.5) * 0.08,
        order: 0,
        age: 6,
        rootOffset: tr.offset
      });
      p = add({
        parent: p,
        len: 0.30 * tr.hScale,
        az: r() * TAU,
        elev: 1.38,
        radius: 0.042 * tr.rScale,
        naturalBend: (r() - 0.5) * 0.09,
        order: 0,
        age: 5
      });
      const top = add({
        parent: p,
        len: 0.25 * tr.hScale,
        az: r() * TAU,
        elev: 1.42,
        radius: 0.024 * tr.rScale,
        naturalBend: 0.05,
        order: 0,
        age: 4
      });
      if (!empty) {
        for (let b = 0; b < 4; b++) {
          const bp = b < 2 ? p : top;
          const a = b * 2.3 + ti * 1.1;
          const br = add({
            parent: bp,
            len: 0.22 * tr.hScale,
            az: a,
            elev: 0.25 + r() * 0.25,
            radius: 0.014 * tr.rScale,
            naturalBend: 0.08,
            order: 1,
            age: 3
          });
          add({
            parent: br,
            len: 0.12 * tr.hScale,
            az: a + 0.5,
            elev: 0.32,
            radius: 0.005 * tr.rScale,
            naturalBend: 0.04,
            order: 2,
            age: 1
          });
        }
      }
    }
  } else if (st.id === 'sokan') {
    const t0 = add({ parent: -1, len: 0.22, az: 0.2, elev: 1.44, radius: 0.092, naturalBend: 0.06, order: 0, age: 8 });
    const main = [t0];
    let cur = t0;
    for (let i = 0; i < 3; i++) {
      cur = add({
        parent: cur,
        len: 0.30 - i * 0.03,
        az: i % 2 === 0 ? 0.3 : 2.9,
        elev: 1.24 + i * 0.05,
        radius: 0.064 - i * 0.017,
        naturalBend: i % 2 === 0 ? 0.11 : -0.10,
        order: 0,
        age: 7 - i
      });
      main.push(cur);
    }
    let twin = add({ parent: t0, len: 0.24, az: 3.3, elev: 0.92, radius: 0.048, naturalBend: -0.12, order: 0, age: 5 });
    twin = add({ parent: twin, len: 0.22, az: 3.1, elev: 1.20, radius: 0.028, naturalBend: 0.10, order: 0, age: 4 });
    if (!empty) {
      for (let i = 0; i < 6; i++) {
        const p = main[Math.min(main.length - 1, 1 + Math.floor(i / 2))];
        const a = i * 2.2 + 0.4;
        const b = add({ parent: p, len: 0.36 - i * 0.03, az: a, elev: 0.22 + r() * 0.2, radius: 0.020 - i * 0.0015, naturalBend: 0.1, order: 1, age: 3 });
        for (let k = 0; k < 2; k++) {
          add({ parent: b, len: 0.14 + r() * 0.06, az: a + (k - 0.5) * 1.0, elev: 0.32 + r() * 0.3, radius: 0.007, naturalBend: 0.04, order: 2, age: 1 });
        }
      }
      for (let k = 0; k < 3; k++) {
        add({ parent: twin, len: 0.16, az: 2.5 + k * 0.9, elev: 0.28 + k * 0.1, radius: 0.009, naturalBend: 0.05, order: 1, age: 2 });
      }
    }
  } else if (st.id === 'ikadabuki') {
    // Tronco prostrado horizontalmente com brotos verticais
    let raft = add({ parent: -1, len: 0.24, az: 0.0, elev: 0.14, radius: 0.072, naturalBend: 0.05, order: 0, age: 9, rootOffset: [-0.26, 0, 0] });
    const raftNodes = [raft];
    for (let i = 0; i < 3; i++) {
      raft = add({ parent: raft, len: 0.20, az: 0.08 * (i % 2 ? 1 : -1), elev: 0.06, radius: 0.058 - i * 0.01, naturalBend: 0.04, order: 0, age: 8 - i });
      raftNodes.push(raft);
    }
    for (let i = 0; i < raftNodes.length; i++) {
      const h = 0.28 + (i === 1 ? 0.14 : i === 2 ? 0.08 : 0);
      const up = add({ parent: raftNodes[i], len: h, az: 0.1, elev: 1.45, radius: 0.026 - i * 0.003, naturalBend: 0.06, order: 1, age: 4 });
      if (!empty) {
        for (let k = 0; k < 3; k++) {
          add({ parent: up, len: 0.15 + r() * 0.06, az: k * 2.1 + r() * 0.4, elev: 0.35 + r() * 0.3, radius: 0.008, naturalBend: 0.04, order: 2, age: 2 });
        }
      }
    }
  } else {
    // Estilos de tronco único (Chokkan, Moyogi, Shakan, Kengai, Han-kengai, Fukinagashi, Hokidachi, Sekijoju, Bunjingi)
    const isCascade = st.id === 'kengai';
    const isSemiCascade = st.id === 'han-kengai';
    const isSlant = st.id === 'shakan';
    const isWindswept = st.id === 'fukinagashi';
    const isFormal = st.id === 'chokkan';
    const isBroom = st.id === 'hokidachi';
    const isLiterati = st.id === 'bunjingi';

    const t0Elev = isSlant ? 1.02 : isWindswept ? 1.08 : isFormal ? 1.54 : isCascade ? 1.18 : 1.32;
    const t0 = add({
      parent: -1,
      len: isLiterati ? 0.46 : isSeedling ? 0.28 : 0.38,
      az: isWindswept ? 0.0 : 0.2,
      elev: t0Elev,
      radius: isSeedling ? 0.032 : isLiterati ? 0.056 : 0.094,
      naturalBend: isFormal ? 0.01 : isCascade ? 0.14 : 0.10,
      order: 0,
      age: isSeedling ? 1 : 8,
      rootOffset: st.id === 'sekijoju' ? [0, 0.10, 0] : null
    });

    let t1, t2, t3;
    if (isSeedling) {
      t1 = add({ parent: t0, len: 0.22, az: 1.2, elev: 1.26, radius: 0.018, naturalBend: 0.06, order: 0, age: 1 });
      add({ parent: t1, len: 0.14, az: 0.4, elev: 0.65, radius: 0.007, naturalBend: 0.04, order: 1, age: 1 });
      add({ parent: t1, len: 0.13, az: 3.4, elev: 0.72, radius: 0.006, naturalBend: -0.03, order: 1, age: 1 });
    } else {
      t1 = add({
        parent: t0,
        len: isLiterati ? 0.44 : 0.36,
        az: isCascade || isSemiCascade ? 0.15 : isWindswept ? 0.05 : isFormal ? 0.2 : 2.75,
        elev: isCascade ? -0.15 : isSemiCascade ? 0.12 : isSlant ? 0.92 : isWindswept ? 0.78 : isFormal ? 1.55 : 1.22,
        radius: isLiterati ? 0.040 : 0.068,
        naturalBend: isFormal ? -0.01 : isCascade ? 0.18 : 0.12,
        order: 0,
        age: 7
      });
      t2 = add({
        parent: t1,
        len: isLiterati ? 0.40 : 0.32,
        az: isCascade ? 0.12 : isSemiCascade ? 0.2 : isWindswept ? 0.0 : isFormal ? 0.2 : 0.2,
        elev: isCascade ? -0.68 : isSemiCascade ? -0.18 : isSlant ? 0.98 : isWindswept ? 0.68 : isFormal ? 1.55 : 1.12,
        radius: isLiterati ? 0.028 : 0.046,
        naturalBend: isFormal ? 0.01 : -0.11,
        order: 0,
        age: 5
      });
      t3 = add({
        parent: t2,
        len: isLiterati ? 0.34 : 0.28,
        az: isCascade ? 0.25 : isWindswept ? 0.08 : 2.1,
        elev: isCascade ? -0.82 : isSemiCascade ? -0.25 : isWindswept ? 0.55 : isFormal ? 1.55 : 1.32,
        radius: isLiterati ? 0.018 : 0.026,
        naturalBend: isFormal ? 0.0 : 0.09,
        order: 0,
        age: 4
      });

      const trunkList = isBroom ? [t1, t2, t3] : isLiterati ? [t2, t3] : [t0, t1, t2, t3];
      const branchCount = isBroom ? 9 : isLiterati ? 5 : 8;
      for (let i = 0; i < branchCount; i++) {
        const p = trunkList[Math.min(trunkList.length - 1, Math.floor((i / branchCount) * trunkList.length))];
        const a = isWindswept
          ? (r() - 0.5) * 0.75
          : isCascade
            ? (i % 2 === 0 ? 1.2 : -1.2) + (r() - 0.5) * 0.6
            : i * 2.399 + speciesIdx * 0.45;
        const l = (isLiterati ? 0.32 : 0.50 - i * 0.03) * (isBroom ? 0.85 : 1);
        const elev = isBroom ? 0.68 + r() * 0.25 : isCascade ? -0.1 + r() * 0.35 : 0.16 + r() * 0.24;
        const b = add({
          parent: p,
          len: l,
          az: a,
          elev,
          radius: Math.max(0.010, 0.026 - i * 0.0016),
          naturalBend: 0.10 * (i % 2 ? 1 : -1),
          order: 1,
          age: 3
        });

        const subCount = isLiterati ? 2 : 3;
        for (let j = 0; j < subCount; j++) {
          const subAz = isWindswept ? a + (r() - 0.5) * 0.4 : a + (j - 1) * 0.85;
          const c = add({
            parent: b,
            len: 0.16 + r() * 0.11,
            az: subAz,
            elev: (isCascade ? 0.05 : 0.28) + r() * 0.45,
            radius: 0.0095,
            naturalBend: 0.07,
            order: 2,
            age: 2
          });
          for (let k = 0; k < 2; k++) {
            add({
              parent: c,
              len: 0.09 + r() * 0.08,
              az: isWindswept ? subAz + (r() - 0.5) * 0.3 : subAz + (k - 0.5) * 1.1,
              elev: 0.30 + r() * 0.5,
              radius: 0.0038,
              naturalBend: 0.03,
              order: 3,
              age: 1
            });
          }
        }
      }

      // Madeira morta inicial para Junípero e Oliveira maduros
      if ((sp.id === 'juniperus-chinensis' || sp.id === 'olea-europaea') && nodes[4]) {
        nodes[4].deadwood = 'jin';
        nodes[1].deadwood = 'shari';
      }
    }
  }

  const defaultPot = Math.max(0, POTS.findIndex(p => p.shape === st.recommendedPot));
  const stageLabel = isSeedling ? 'Muda' : 'Maturidade';

  return {
    schemaVersion: SIM_CONFIG.schemaVersion,
    id: `bonsai-${Date.now()}-${Math.floor(r() * 9999)}`,
    title: `${sp.name} (${st.name})`,
    species: speciesIdx,
    style: resolvedStyleIdx,
    pot: defaultPot,
    season: 0,
    day: 1,
    age: isSeedling ? 1 : 8,
    stage: stageLabel,
    water: 0.72,
    nutrients: 0.76,
    humidity: 0.58,
    substrateMix: [
      { id: 'akadama', ratio: 0.5 },
      { id: 'pumice', ratio: 0.3 },
      { id: 'lava', ratio: 0.2 }
    ],
    repotRecovery: 1.0,
    pruneCount: 0,
    wireCount: 0,
    next: nextId,
    nodes,
    roots: createRootGraph(sp.seed + resolvedStyleIdx * 17, st.id),
    journal: [
      {
        date: `Ano ${isSeedling ? 1 : 8} · Primavera`,
        action: 'Início do cultivo',
        detail: `${sp.name} no estilo ${st.name} acomodado em ${POTS[defaultPot].name}.`
      }
    ],
    snapshots: []
  };
}

// Migração segura de projetos v1 para v2
export function migrateProject(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Arquivo JSON inválido ou vazio.');
  }
  const s = clone(raw);
  if (s.schemaVersion === 1) {
    s.schemaVersion = 2;
    s.id = s.id || `migrated-${Date.now()}`;
    const sp = SPECIES[s.species] || SPECIES[0];
    s.style = Number.isInteger(s.style) ? s.style : Math.max(0, STYLES.findIndex(st => st.id === sp.defaultStyle));
    s.title = sanitizeText(s.title || `${sp.name} (Migrado v1)`);
    s.day = Number.isFinite(s.day) ? s.day : 1;
    s.stage = s.stage || (s.age <= 2 ? 'Muda' : s.age <= 5 ? 'Pré-bonsai' : 'Formação');
    s.water = Number.isFinite(s.water) ? clamp(s.water, 0, 1) : 0.7;
    s.nutrients = Number.isFinite(s.nutrients) ? clamp(s.nutrients, 0, 1) : 0.7;
    s.humidity = Number.isFinite(s.humidity) ? clamp(s.humidity, 0, 1) : 0.55;
    s.substrateMix = Array.isArray(s.substrateMix) ? s.substrateMix : [
      { id: 'akadama', ratio: 0.5 },
      { id: 'pumice', ratio: 0.3 },
      { id: 'lava', ratio: 0.2 }
    ];
    s.repotRecovery = 1.0;
    s.nodes = (s.nodes || []).map(n => createNode({
      id: n.id,
      parent: n.parent,
      len: n.len,
      az: n.az,
      elev: n.elev,
      radius: n.radius,
      naturalBend: n.bend ?? 0.08,
      elasticBend: 0,
      consolidatedBend: 0,
      wire: Boolean(n.wire),
      wireGauge: 1,
      order: n.parent < 0 ? 0 : 1,
      age: s.age || 4,
      seed: (n.id + 1) * 97
    }));
    s.roots = createRootGraph(sp.seed, STYLES[s.style]?.id || 'moyogi');
    s.journal = [
      {
        date: `Ano ${s.age || 1} · ${SEASONS[s.season || 0]}`,
        action: 'Migração v1 → v2',
        detail: 'Projeto clássico migrado com sistema radicular e fisiologia v2.'
      }
    ];
    s.snapshots = [];
  }
  return s;
}

// Ordenação topológica segura (independente da ordem original do array)
export function topoOrder(nodes) {
  const byId = new Map();
  const children = new Map();
  const roots = [];

  for (const n of nodes) {
    byId.set(n.id, n);
    if (!children.has(n.id)) children.set(n.id, []);
  }
  for (const n of nodes) {
    if (n.parent === -1) {
      roots.push(n);
    } else if (children.has(n.parent)) {
      children.get(n.parent).push(n);
    }
  }

  const ordered = [];
  const visited = new Set();
  const stack = [...roots];
  while (stack.length) {
    const cur = stack.shift();
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    ordered.push(cur);
    const ch = children.get(cur.id) || [];
    for (const c of ch) stack.push(c);
  }
  return ordered;
}

// Validação integral do grafo botânico
export function validate(rawState) {
  const s = migrateProject(rawState);

  if (s.schemaVersion !== SIM_CONFIG.schemaVersion) {
    throw new Error('Versão de esquema incompatível.');
  }
  if (!Number.isInteger(s.species) || !SPECIES[s.species]) {
    throw new Error('Índice de espécie inválido.');
  }
  if (!Number.isInteger(s.style) || !STYLES[s.style]) {
    throw new Error('Índice de estilo inválido.');
  }
  if (!Number.isInteger(s.pot) || !POTS[s.pot]) {
    throw new Error('Índice de vaso inválido.');
  }
  if (!Number.isInteger(s.season) || !SEASONS[s.season]) {
    throw new Error('Índice de estação inválido.');
  }
  if (!Array.isArray(s.nodes) || s.nodes.length < 1 || s.nodes.length > SIM_CONFIG.maxNodes) {
    throw new Error('Número de segmentos fora do limite seguro.');
  }

  const byId = new Map();
  let rootCount = 0;
  let maxSeenId = -1;

  for (const n of s.nodes) {
    if (!n || typeof n !== 'object') throw new Error('Nó malformado.');
    if (!Number.isInteger(n.id) || n.id < 0 || n.id > SIM_CONFIG.maxId) {
      throw new Error('ID de segmento inválido.');
    }
    if (byId.has(n.id)) {
      throw new Error(`ID duplicado detectado: ${n.id}`);
    }
    if (!Number.isInteger(n.parent) || n.parent < -1 || n.parent === n.id) {
      throw new Error(`Referência de pai inválida ou autorreferência no nó ${n.id}`);
    }
    if (!Number.isFinite(n.len) || n.len <= 0 || n.len > 2.5) {
      throw new Error(`Comprimento inválido no nó ${n.id}`);
    }
    if (!Number.isFinite(n.radius) || n.radius <= 0 || n.radius > 0.5) {
      throw new Error(`Raio inválido no nó ${n.id}`);
    }
    if (!['az', 'elev', 'bend'].every(k => Number.isFinite(n[k]) && Math.abs(n[k]) <= 100)) {
      throw new Error(`Ângulo ou curvatura fora dos limites no nó ${n.id}`);
    }
    if (n.parent === -1) rootCount++;
    if (n.id > maxSeenId) maxSeenId = n.id;
    byId.set(n.id, n);
  }

  if (rootCount < 1) {
    throw new Error('Árvore sem raiz válida (parent === -1).');
  }

  // Verificar existência de todos os pais e ausência de ciclos via DFS 3-cores
  const color = new Map(); // 0=unvisited, 1=visiting, 2=done
  const adj = new Map();
  for (const n of s.nodes) adj.set(n.id, []);
  for (const n of s.nodes) {
    if (n.parent !== -1) {
      if (!byId.has(n.parent)) {
        throw new Error(`Nó órfão ${n.id}: pai ${n.parent} inexistente.`);
      }
      adj.get(n.parent).push(n.id);
    }
  }

  function dfs(id) {
    color.set(id, 1);
    for (const childId of adj.get(id)) {
      const c = color.get(childId) || 0;
      if (c === 1) throw new Error(`Ciclo detectado envolvendo o nó ${childId}.`);
      if (c === 0) dfs(childId);
    }
    color.set(id, 2);
  }

  for (const n of s.nodes) {
    if (n.parent === -1) dfs(n.id);
  }
  const reachableCount = color.size;
  for (const n of s.nodes) {
    if (!color.has(n.id)) dfs(n.id);
  }
  if (reachableCount !== s.nodes.length) {
    throw new Error('Grafo desconexo: existem nós inalcançáveis a partir da raiz.');
  }

  // Coerência de contadores e sanitização
  if (!Number.isInteger(s.next) || s.next <= maxSeenId) {
    s.next = maxSeenId + 1;
  }
  s.title = sanitizeText(s.title || SPECIES[s.species].name);
  s.pruneCount = Math.max(0, Math.floor(s.pruneCount || 0));
  s.wireCount = s.nodes.filter(n => n.wire).length;
  s.water = clamp(Number.isFinite(s.water) ? s.water : 0.7, 0, 1);
  s.nutrients = clamp(Number.isFinite(s.nutrients) ? s.nutrients : 0.7, 0, 1);
  s.humidity = clamp(Number.isFinite(s.humidity) ? s.humidity : 0.55, 0, 1);

  if (Array.isArray(s.journal)) {
    s.journal = s.journal.slice(-120).map(e => ({
      date: sanitizeText(e.date || '', 60),
      action: sanitizeText(e.action || '', 80),
      detail: sanitizeText(e.detail || '', 220)
    }));
  } else {
    s.journal = [];
  }

  return clone(s);
}

// Identificação de descendentes independente da ordem do array
export function descendants(nodes, id) {
  const children = new Map();
  for (const n of nodes) {
    if (!children.has(n.parent)) children.set(n.parent, []);
    children.get(n.parent).push(n.id);
  }
  const result = new Set([id]);
  const queue = [id];
  while (queue.length) {
    const cur = queue.shift();
    const list = children.get(cur);
    if (!list) continue;
    for (const cid of list) {
      if (!result.has(cid)) {
        result.add(cid);
        queue.push(cid);
      }
    }
  }
  return result;
}

// Avaliação espacial topológica do grafo
export function graph(s) {
  const out = new Map();
  const ordered = topoOrder(s.nodes);
  for (const n of ordered) {
    const parent = out.get(n.parent);
    const offset = n.rootOffset || [0, 0, 0];
    const a = parent ? parent.end : [offset[0], SIM_CONFIG.baseY + offset[1], offset[2]];
    const inherited = parent ? parent.turn * 0.52 : 0;
    const totalBend = (n.naturalBend ?? 0) + (n.elasticBend ?? 0) + (n.consolidatedBend ?? 0);
    const az = n.az + inherited;
    const elev = n.elev;
    const dir = [Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)];
    const side = [-Math.sin(az), 0, Math.cos(az)];
    const end = addV(a, addV(mulV(dir, n.len), mulV(side, totalBend * n.len)));
    const mid = addV(a, addV(mulV(dir, n.len * 0.5), mulV(side, totalBend * n.len * 0.14)));
    out.set(n.id, {
      n,
      a,
      mid,
      end,
      dir,
      side,
      totalBend,
      turn: inherited + totalBend * 1.15
    });
  }
  return out;
}

// Poda com consequências distintas por tipo
export function prune(s, id, pruneType = 'structural') {
  const target = s.nodes.find(n => n.id === id);
  if (!target) return false;

  if (pruneType === 'defoliation') {
    const ids = descendants(s.nodes, id);
    for (const n of s.nodes) {
      if (ids.has(n.id)) n.defoliated = true;
    }
    s.pruneCount = (s.pruneCount || 0) + 1;
    return true;
  }

  if (pruneType === 'pinch') {
    target.pinched = true;
    target.budState = 'dormant';
    target.len = Math.max(0.05, target.len * 0.84);
    s.pruneCount = (s.pruneCount || 0) + 1;
    return true;
  }

  if (pruneType === 'bud_removal') {
    target.budState = 'dormant';
    s.pruneCount = (s.pruneCount || 0) + 1;
    return true;
  }

  // Poda estrutural ou de manutenção: exige que não seja o tronco raiz (parent < 0)
  if (target.parent < 0) return false;
  const parentNode = s.nodes.find(n => n.id === target.parent);
  if (parentNode) {
    parentNode.scar = Math.min(1.0, (parentNode.scar || 0) + 0.75);
    // Redistribuição de energia local para o nó pai estimular brotação lateral
    parentNode.energy = Math.min(1.5, (parentNode.energy || 0.8) + 0.35);
    parentNode.budState = 'active';
  }

  const ids = descendants(s.nodes, id);
  s.nodes = s.nodes.filter(n => !ids.has(n.id));
  s.pruneCount = (s.pruneCount || 0) + 1;
  s.wireCount = s.nodes.filter(n => n.wire).length;
  return true;
}
