import {
  CONTROLS_COLLAPSED_KEY,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SIMULATION_PARAMS,
  EXPERIENCE_ID,
  SCHEMA_VERSION,
  STORAGE_KEY,
} from './config.ts';
import type {
  ExperienceSaveData,
  LightingPresetId,
  QualitySetting,
  SerializedStone,
  StoneArchetypeId,
} from './types.ts';

const VALID_ARCHETYPES: StoneArchetypeId[] = [
  'base_arenito',
  'laje_rio',
  'seixo_basalto',
  'cunha_granito',
  'disco_xisto',
  'pedra_quartzo',
];

const VALID_PRESETS: LightingPresetId[] = [
  'manha',
  'meio_dia',
  'entardecer',
  'crepusculo',
];

const VALID_QUALITIES: QualitySetting[] = [
  'auto',
  'economico',
  'equilibrado',
  'alto',
  'cinematografico',
];

export function createDefaultSaveData(): ExperienceSaveData {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let controlsCollapsed = false;
  try {
    controlsCollapsed = localStorage.getItem(CONTROLS_COLLAPSED_KEY) === '1';
  } catch {
    controlsCollapsed = false;
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    experienceId: EXPERIENCE_ID,
    seed: 123042,
    lightingPreset: 'manha',
    simulation: { ...DEFAULT_SIMULATION_PARAMS },
    stones: [
      // Initial stones arranged neatly on the Margem (Shore Supply Tray)
      {
        id: 'stone-1',
        archetypeId: 'base_arenito',
        seed: 101,
        position: [-2.55, 0.24, -0.58],
        quaternion: [0, 0.12, 0, 0.9928],
        zone: 'margem',
        localState: 'repouso',
      },
      {
        id: 'stone-2',
        archetypeId: 'laje_rio',
        seed: 202,
        position: [-2.35, 0.22, -0.04],
        quaternion: [0, -0.25, 0, 0.968],
        zone: 'margem',
        localState: 'repouso',
      },
      {
        id: 'stone-3',
        archetypeId: 'seixo_basalto',
        seed: 303,
        position: [-2.76, 0.24, 0.28],
        quaternion: [0, 0.42, 0, 0.9075],
        zone: 'margem',
        localState: 'repouso',
      },
      {
        id: 'stone-4',
        archetypeId: 'cunha_granito',
        seed: 404,
        position: [-2.38, 0.25, 0.56],
        quaternion: [0, -0.1, 0, 0.995],
        zone: 'margem',
        localState: 'repouso',
      },
      {
        id: 'stone-5',
        archetypeId: 'disco_xisto',
        seed: 505,
        position: [-2.78, 0.21, -0.24],
        quaternion: [0, 0.18, 0, 0.9836],
        zone: 'margem',
        localState: 'repouso',
      },
      {
        id: 'stone-6',
        archetypeId: 'pedra_quartzo',
        seed: 606,
        position: [-2.58, 0.23, 0.88],
        quaternion: [0, 0.55, 0, 0.835],
        zone: 'margem',
        localState: 'repouso',
      },
      // A starter base stone already resting on the Balancing Plinth as an invitation
      {
        id: 'stone-7',
        archetypeId: 'base_arenito',
        seed: 707,
        position: [0.0, 0.26, 0.0],
        quaternion: [0, 0.05, 0, 0.9987],
        zone: 'plataforma',
        localState: 'equilibrada',
      },
    ],
    gallery: [],
    settings: {
      quality: 'auto',
      audio: { ...DEFAULT_AUDIO_SETTINGS },
      accessibility: {
        reducedMotion: Boolean(reducedMotion),
        reducedParticles: Boolean(reducedMotion),
      },
      controlsCollapsed,
    },
  };
}

export function validateSaveData(raw: unknown): ExperienceSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (data.schemaVersion !== SCHEMA_VERSION) return null;
  if (data.experienceId !== EXPERIENCE_ID) return null;
  if (!Array.isArray(data.stones)) return null;

  const fallback = createDefaultSaveData();
  const stones = data.stones
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => {
      const archetypeId = VALID_ARCHETYPES.includes(s.archetypeId as StoneArchetypeId)
        ? (s.archetypeId as StoneArchetypeId)
        : 'seixo_basalto';
      const pos = Array.isArray(s.position) && s.position.length === 3
        ? s.position.map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0))
        : [-2.5, 0.25, 0];
      const quat = Array.isArray(s.quaternion) && s.quaternion.length === 4
        ? s.quaternion.map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0))
        : [0, 0, 0, 1];
      return {
        id: typeof s.id === 'string' && s.id.length > 0 ? s.id : `stone-${idx + 1}`,
        archetypeId,
        seed: typeof s.seed === 'number' && Number.isFinite(s.seed) ? s.seed : 100 + idx,
        position: [pos[0], pos[1], pos[2]] as [number, number, number],
        quaternion: [quat[0], quat[1], quat[2], quat[3]] as [number, number, number, number],
        zone: (
          s.zone === 'margem' || s.zone === 'plataforma' || s.zone === 'galeria'
            ? s.zone
            : 'plataforma'
        ) as SerializedStone['zone'],
        localState: (
          s.localState === 'repouso' ||
          s.localState === 'equilibrada' ||
          s.localState === 'tombada'
            ? s.localState
            : 'repouso'
        ) as SerializedStone['localState'],
      };
    });

  const simRaw = (data.simulation ?? {}) as Record<string, unknown>;
  const settingsRaw = (data.settings ?? {}) as Record<string, unknown>;
  const audioRaw = (settingsRaw.audio ?? {}) as Record<string, unknown>;
  const accRaw = (settingsRaw.accessibility ?? {}) as Record<string, unknown>;

  return {
    schemaVersion: SCHEMA_VERSION,
    experienceId: EXPERIENCE_ID,
    seed: typeof data.seed === 'number' ? data.seed : fallback.seed,
    lightingPreset: VALID_PRESETS.includes(data.lightingPreset as LightingPresetId)
      ? (data.lightingPreset as LightingPresetId)
      : fallback.lightingPreset,
    simulation: {
      friction:
        typeof simRaw.friction === 'number'
          ? Math.max(0.25, Math.min(0.95, simRaw.friction))
          : fallback.simulation.friction,
      assistEnabled:
        typeof simRaw.assistEnabled === 'boolean'
          ? simRaw.assistEnabled
          : fallback.simulation.assistEnabled,
      precision:
        simRaw.precision === 'normal' || simRaw.precision === 'fina'
          ? simRaw.precision
          : fallback.simulation.precision,
      gravity: fallback.simulation.gravity,
      restitution: fallback.simulation.restitution,
    },
    stones: stones.length > 0 ? stones : fallback.stones,
    gallery: Array.isArray(data.gallery) ? data.gallery.slice(0, 6) : [],
    settings: {
      quality: VALID_QUALITIES.includes(settingsRaw.quality as QualitySetting)
        ? (settingsRaw.quality as QualitySetting)
        : fallback.settings.quality,
      audio: {
        ambientEnabled:
          typeof audioRaw.ambientEnabled === 'boolean'
            ? audioRaw.ambientEnabled
            : fallback.settings.audio.ambientEnabled,
        effectsEnabled:
          typeof audioRaw.effectsEnabled === 'boolean'
            ? audioRaw.effectsEnabled
            : fallback.settings.audio.effectsEnabled,
        ambientVolume:
          typeof audioRaw.ambientVolume === 'number'
            ? Math.max(0, Math.min(1, audioRaw.ambientVolume))
            : fallback.settings.audio.ambientVolume,
        effectsVolume:
          typeof audioRaw.effectsVolume === 'number'
            ? Math.max(0, Math.min(1, audioRaw.effectsVolume))
            : fallback.settings.audio.effectsVolume,
      },
      accessibility: {
        reducedMotion:
          typeof accRaw.reducedMotion === 'boolean'
            ? accRaw.reducedMotion
            : fallback.settings.accessibility.reducedMotion,
        reducedParticles:
          typeof accRaw.reducedParticles === 'boolean'
            ? accRaw.reducedParticles
            : fallback.settings.accessibility.reducedParticles,
      },
      controlsCollapsed:
        typeof settingsRaw.controlsCollapsed === 'boolean'
          ? settingsRaw.controlsCollapsed
          : fallback.settings.controlsCollapsed,
    },
  };
}

export function loadLocalSave(): ExperienceSaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    const parsed = JSON.parse(raw);
    return validateSaveData(parsed) ?? createDefaultSaveData();
  } catch {
    return createDefaultSaveData();
  }
}

export function writeLocalSave(data: ExperienceSaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorage.setItem(
      CONTROLS_COLLAPSED_KEY,
      data.settings.controlsCollapsed ? '1' : '0',
    );
  } catch {
    // Storage quota or privacy mode; ignore gracefully
  }
}

export function clearLocalSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
