import type { QualitySetting } from '../engine/quality';

export type LightingPresetId = 'dourado' | 'manha' | 'crepusculo';
export type ScenarioId = 'primeira-rota' | 'obstaculos' | 'livre';

export interface StoredPreferences {
  version: number;
  quality: QualitySetting;
  lighting: LightingPresetId;
  volume: number;
  muted: boolean;
  reducedMotion: boolean;
  showRoute: boolean;
  showFocusPoints: boolean;
  completedScenarios: ScenarioId[];
  bestObservationCount: number;
}

const STORAGE_KEY = 'voo-que-quase-para:v1';
const COLLAPSED_KEY = 'ambientes:controles-recolhidos';
const CURRENT_VERSION = 1;

export function getDefaultPreferences(): StoredPreferences {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    version: CURRENT_VERSION,
    quality: 'auto',
    lighting: 'dourado',
    volume: 0.62,
    muted: false,
    reducedMotion: Boolean(prefersReduced),
    showRoute: false,
    showFocusPoints: true,
    completedScenarios: [],
    bestObservationCount: 0,
  };
}

export function loadPreferences(): StoredPreferences {
  const defaults = getDefaultPreferences();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    if (parsed.version !== CURRENT_VERSION) return defaults;
    return {
      ...defaults,
      quality:
        parsed.quality === 'auto' ||
        parsed.quality === 'cinema' ||
        parsed.quality === 'equilibrada' ||
        parsed.quality === 'leve'
          ? parsed.quality
          : defaults.quality,
      lighting:
        parsed.lighting === 'dourado' ||
        parsed.lighting === 'manha' ||
        parsed.lighting === 'crepusculo'
          ? parsed.lighting
          : defaults.lighting,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : defaults.volume,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean'
          ? parsed.reducedMotion
          : defaults.reducedMotion,
      showRoute: typeof parsed.showRoute === 'boolean' ? parsed.showRoute : defaults.showRoute,
      showFocusPoints:
        typeof parsed.showFocusPoints === 'boolean'
          ? parsed.showFocusPoints
          : defaults.showFocusPoints,
      completedScenarios: Array.isArray(parsed.completedScenarios)
        ? parsed.completedScenarios.filter(
            (s): s is ScenarioId =>
              s === 'primeira-rota' || s === 'obstaculos' || s === 'livre',
          )
        : [],
      bestObservationCount:
        typeof parsed.bestObservationCount === 'number' && parsed.bestObservationCount >= 0
          ? Math.floor(parsed.bestObservationCount)
          : 0,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs: StoredPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prefs, version: CURRENT_VERSION }));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadControlsCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveControlsCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function clearLocalData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(COLLAPSED_KEY);
  } catch {
    // Ignore
  }
}
