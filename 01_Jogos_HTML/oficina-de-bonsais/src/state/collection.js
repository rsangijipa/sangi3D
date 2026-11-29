// Persistência de coleção multi-bonsai, modos de experiência e comparação antes/depois
import { clone } from '../sim/rng.js';
import { validate, makeTree } from '../sim/graph.js';

const STORAGE_KEY_V2 = 'bonsai.collection.v2';
const STORAGE_KEY_V1 = 'bonsai.v1';

export const EXPERIENCE_MODES = [
  { id: 'free', name: 'Cultivo livre', desc: 'Crie e experimente sem restrições de progressão.' },
  { id: 'journey', name: 'Jornada do cultivador', desc: 'Acompanhe uma muda ao longo dos anos até a maturidade.' },
  { id: 'apprentice', name: 'Aprendiz de bonsai', desc: 'Atividades guiadas passo a passo de poda, arame e vaso.' },
  { id: 'restoration', name: 'Restauração', desc: 'Recupere uma árvore desidratada e com copa desequilibrada.' },
  { id: 'sculpture', name: 'Escultura vegetal', desc: 'Explore estilos tradicionais, Jin e Shari em madeira.' },
  { id: 'lab', name: 'Laboratório botânico', desc: 'Inspecione raízes em corte transparente, substrato e crescimento.' },
  { id: 'collector', name: 'Colecionador', desc: 'Gerencie múltiplos bonsais independentes na coleção.' },
  { id: 'photo', name: 'Fotografia macro', desc: 'Ajuste distância focal, exposição e proporção para capturas HD.' },
  { id: 'contemplation', name: 'Contemplação', desc: 'Observe a árvore, o jardim e o clima sem elementos distrativos.' },
  { id: 'exhibition', name: 'Exposição Tokonoma', desc: 'Enquadramento artístico na galeria Tokonoma.' }
];

export function loadCollection() {
  try {
    const raw2 = localStorage.getItem(STORAGE_KEY_V2);
    if (raw2) {
      const parsed = JSON.parse(raw2);
      if (Array.isArray(parsed.trees) && parsed.trees.length > 0) {
        return {
          activeIndex: Math.min(parsed.activeIndex || 0, parsed.trees.length - 1),
          trees: parsed.trees.map(t => validate(t))
        };
      }
    }
    const raw1 = localStorage.getItem(STORAGE_KEY_V1);
    if (raw1) {
      const migrated = validate(JSON.parse(raw1));
      return { activeIndex: 0, trees: [migrated] };
    }
  } catch {
    // Fallback seguro
  }
  return { activeIndex: 0, trees: [makeTree(0, 1, 'mature')] };
}

export function saveCollection(collection) {
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify({
      schemaVersion: 2,
      activeIndex: collection.activeIndex,
      trees: collection.trees
    }));
    return true;
  } catch {
    return false;
  }
}

export function createRestorationTree() {
  const t = makeTree(2, 2, 'mature'); // Junípero inclinado
  t.title = 'Junípero em Restauração';
  t.water = 0.22;
  t.nutrients = 0.28;
  t.repotRecovery = 0.55;
  for (const n of t.nodes) {
    if (n.order >= 2) n.defoliated = Math.random() < 0.35;
  }
  t.journal.push({
    date: `Ano ${t.age} · Restauro`,
    action: 'Árvore recebida para restauração',
    detail: 'Substrato seco e galhos desequilibrados aguardando cuidados.'
  });
  return t;
}

export function captureSnapshot(state, label = 'Registro') {
  if (!Array.isArray(state.snapshots)) state.snapshots = [];
  state.snapshots.push({
    label,
    date: `Ano ${state.age}`,
    nodesCount: state.nodes.length,
    wireCount: state.nodes.filter(n => n.wire).length,
    stage: state.stage,
    water: Math.round(state.water * 100)
  });
  if (state.snapshots.length > 20) state.snapshots.shift();
}

export function cloneStateSafe(s) {
  return clone(s);
}
