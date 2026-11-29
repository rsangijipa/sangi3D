import { DEFAULT_AUDIO, DEFAULT_PARAMS } from '../config/materialsConfig';
import type { SerializableExperienceState } from '../types/experience';

const STORAGE_KEY = 'ambientes:sangi-072:state:v1';
const CONTROLS_COLLAPSED_KEY = 'ambientes:controles-recolhidos';

export function createInitialState(seed = 72042): SerializableExperienceState {
  return {
    schemaVersion: 1,
    experienceId: 'sangi-072',
    seed,
    selectedMaterial: 'madeira',
    activeTool: 'strike',
    lightingMood: 'tarde',
    cameraPreset: 'geral',
    qualitySelection: 'auto',
    params: { ...DEFAULT_PARAMS },
    audio: { ...DEFAULT_AUDIO },
    accessibility: {
      reducedMotion:
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      reducedParticles: false,
    },
    comparison: {
      slotA: 'madeira',
      slotB: 'metal',
    },
    history: [],
  };
}

export function validateExperienceState(
  raw: unknown
): SerializableExperienceState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.experienceId !== 'sangi-072') return null;
  if (typeof obj.schemaVersion !== 'number') return null;

  const base = createInitialState(
    typeof obj.seed === 'number' ? obj.seed : 72042
  );

  const validMaterials = new Set([
    'madeira',
    'metal',
    'pedra',
    'vidro',
    'tecido',
  ]);
  const validTools = new Set(['strike', 'scrape', 'touch', 'compare']);
  const validMoods = new Set(['manha', 'tarde', 'noite']);
  const validPresets = new Set(['geral', 'bancada', 'comparacao', 'macro']);
  const validQualities = new Set([
    'auto',
    'economico',
    'equilibrado',
    'alto',
    'cinematografico',
  ]);

  if (
    typeof obj.selectedMaterial === 'string' &&
    validMaterials.has(obj.selectedMaterial)
  ) {
    base.selectedMaterial = obj.selectedMaterial as SerializableExperienceState['selectedMaterial'];
  }
  if (typeof obj.activeTool === 'string' && validTools.has(obj.activeTool)) {
    base.activeTool = obj.activeTool as SerializableExperienceState['activeTool'];
  }
  if (
    typeof obj.lightingMood === 'string' &&
    validMoods.has(obj.lightingMood)
  ) {
    base.lightingMood = obj.lightingMood as SerializableExperienceState['lightingMood'];
  }
  if (
    typeof obj.cameraPreset === 'string' &&
    validPresets.has(obj.cameraPreset)
  ) {
    base.cameraPreset = obj.cameraPreset as SerializableExperienceState['cameraPreset'];
  }
  if (
    typeof obj.qualitySelection === 'string' &&
    validQualities.has(obj.qualitySelection)
  ) {
    base.qualitySelection = obj.qualitySelection as SerializableExperienceState['qualitySelection'];
  }

  if (obj.params && typeof obj.params === 'object') {
    const p = obj.params as Record<string, unknown>;
    const clamp = (val: unknown, min: number, max: number, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.min(max, Math.max(min, val))
        : fallback;

    base.params = {
      force: clamp(p.force, 0.15, 1.0, base.params.force),
      tension: clamp(p.tension, 0.5, 1.5, base.params.tension),
      damping: clamp(p.damping, 0.1, 1.0, base.params.damping),
      roughness: clamp(p.roughness, 0.1, 1.0, base.params.roughness),
      cooldownMs: clamp(p.cooldownMs, 60, 400, base.params.cooldownMs),
    };
  }

  if (obj.audio && typeof obj.audio === 'object') {
    const a = obj.audio as Record<string, unknown>;
    base.audio = {
      muted: typeof a.muted === 'boolean' ? a.muted : base.audio.muted,
      ambientVolume:
        typeof a.ambientVolume === 'number'
          ? Math.min(1, Math.max(0, a.ambientVolume))
          : base.audio.ambientVolume,
      effectsVolume:
        typeof a.effectsVolume === 'number'
          ? Math.min(1, Math.max(0, a.effectsVolume))
          : base.audio.effectsVolume,
    };
  }

  if (obj.accessibility && typeof obj.accessibility === 'object') {
    const acc = obj.accessibility as Record<string, unknown>;
    base.accessibility = {
      reducedMotion:
        typeof acc.reducedMotion === 'boolean'
          ? acc.reducedMotion
          : base.accessibility.reducedMotion,
      reducedParticles:
        typeof acc.reducedParticles === 'boolean'
          ? acc.reducedParticles
          : base.accessibility.reducedParticles,
    };
  }

  if (obj.comparison && typeof obj.comparison === 'object') {
    const c = obj.comparison as Record<string, unknown>;
    if (typeof c.slotA === 'string' && validMaterials.has(c.slotA)) {
      base.comparison.slotA = c.slotA as SerializableExperienceState['selectedMaterial'];
    }
    if (typeof c.slotB === 'string' && validMaterials.has(c.slotB)) {
      base.comparison.slotB = c.slotB as SerializableExperienceState['selectedMaterial'];
    }
  }

  if (Array.isArray(obj.history)) {
    base.history = obj.history
      .filter((item): item is SerializableExperienceState['history'][number] => {
        if (!item || typeof item !== 'object') return false;
        const r = item as Record<string, unknown>;
        return (
          typeof r.id === 'string' &&
          typeof r.material === 'string' &&
          validMaterials.has(r.material) &&
          typeof r.tool === 'string' &&
          validTools.has(r.tool) &&
          typeof r.force === 'number' &&
          typeof r.peakHz === 'number'
        );
      })
      .slice(0, 40);
  }

  return base;
}

export function loadSavedState(): SerializableExperienceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    return validateExperienceState(parsed) ?? createInitialState();
  } catch {
    return createInitialState();
  }
}

export function saveExperienceState(state: SerializableExperienceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadCollapsedPreference(): boolean {
  try {
    return localStorage.getItem(CONTROLS_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveCollapsedPreference(collapsed: boolean): void {
  try {
    localStorage.setItem(CONTROLS_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Ignore
  }
}
