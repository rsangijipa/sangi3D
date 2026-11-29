/**
 * Therapeutic State & Local Persistence Manager
 * Non-competitive, non-diagnostic, voluntary local storage with privacy controls.
 */
export const STORAGE_KEY = 'escada_da_coragem_3d_v3';
const LEGACY_KEY = 'escada_da_coragem_3d_v2';

export const STATUS_OPTIONS = [
  { id: 'plan', label: 'Quero apenas planejar' },
  { id: 'support', label: 'Tentei com apoio' },
  { id: 'tried', label: 'Experimentei um pouco' },
  { id: 'review', label: 'Quero revisar este passo' }
];

export const CYCLE_PRESETS = [
  { id: 'dawn', label: 'Amanhecer', sunElevation: 0.34 },
  { id: 'noon', label: 'Meio-dia', sunElevation: 0.85 },
  { id: 'sunset', label: 'Entardecer', sunElevation: 0.16 },
  { id: 'twilight', label: 'Crepúsculo', sunElevation: -0.06 }
];

export function createDefaultState() {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  return {
    version: 3,
    stage: 3,
    activeTab: 'steps', // 'steps' | 'journal' | 'therapist'
    activeStep: 2, // 0..6 (Step 3)
    goal: 'Aproximar-me gradualmente de uma situação importante com calma e acolhimento.',
    quality: isMobile ? 'balanced' : 'auto', // 'auto' | 'high' | 'balanced' | 'eco'
    reducedMotion: Boolean(prefersReduced),
    navMode: 'orbital', // 'orbital' | 'firstPerson' | 'guided'
    envCycle: 'dawn', // 'dawn' | 'noon' | 'sunset' | 'twilight'
    autoCycle: false,
    therapistMode: false,
    privacyAcknowledged: false,
    audio: {
      enabled: false,
      master: 0.7,
      breeze: 0.65,
      stream: 0.6,
      birds: 0.55,
      chimes: 0.75
    },
    steps: [
      {
        id: 'step-1',
        title: 'Respirar fundo e observar o ambiente com calma',
        difficulty: 2,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      },
      {
        id: 'step-2',
        title: 'Anotar o que pode me ajudar a sentir segurança',
        difficulty: 3,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      },
      {
        id: 'step-3',
        title: 'Imaginar uma tentativa breve',
        difficulty: 4,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      },
      {
        id: 'step-4',
        title: 'Dar um pequeno passo acompanhado de alguém confiável',
        difficulty: 5,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      },
      {
        id: 'step-5',
        title: 'Experimentar por alguns minutos no meu ritmo',
        difficulty: 6,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      },
      {
        id: 'step-6',
        title: 'Repetir a experiência em um contexto um pouco novo',
        difficulty: 7,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      },
      {
        id: 'step-7',
        title: 'Celebrar o caminho percorrido com autonomia',
        difficulty: 8,
        actualDifficulty: null,
        status: 'plan',
        reflection: '',
        outcomeNote: '',
        whatHelped: ''
      }
    ],
    journal: [],
    therapistNotes: ''
  };
}

export function loadState() {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.steps) || parsed.steps.length !== 7) return def;
    return {
      ...def,
      ...parsed,
      audio: { ...def.audio, ...(parsed.audio || {}) },
      steps: parsed.steps.map((s, i) => ({ ...def.steps[i], ...s })),
      journal: Array.isArray(parsed.journal) ? parsed.journal : []
    };
  } catch {
    return def;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearAllSavedData() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // Ignore storage restrictions
  }
  return createDefaultState();
}

export function swapSteps(state, idxA, idxB) {
  if (idxA < 0 || idxB < 0 || idxA >= state.steps.length || idxB >= state.steps.length || idxA === idxB) {
    return false;
  }
  const tmp = state.steps[idxA];
  state.steps[idxA] = state.steps[idxB];
  state.steps[idxB] = tmp;

  if (state.activeStep === idxA) state.activeStep = idxB;
  else if (state.activeStep === idxB) state.activeStep = idxA;
  return true;
}

export function addJournalEntry(state, entry) {
  const item = {
    id: `j-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    stepIndex: entry.stepIndex ?? state.activeStep,
    stepTitle: state.steps[entry.stepIndex ?? state.activeStep]?.title || '',
    expectedDifficulty: entry.expectedDifficulty ?? null,
    actualDifficulty: entry.actualDifficulty ?? null,
    note: String(entry.note || '').trim(),
    whatHelped: String(entry.whatHelped || '').trim()
  };
  state.journal.unshift(item);
  if (state.journal.length > 100) state.journal.length = 100;
  return item;
}
