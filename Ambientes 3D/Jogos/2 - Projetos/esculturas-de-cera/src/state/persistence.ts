import { EXPERIENCE_ID, MOLD_CATALOG, SCHEMA_VERSION } from '../config/waxConfig';
import type { SerializedWaxState } from '../types/wax';

const SETTINGS_KEY = 'esculturas-cera:settings:v1';
const HUD_COLLAPSED_KEY = 'ambientes:controles-recolhidos';

export interface StoredPreferences {
  quality: SerializedWaxState['settings']['quality'];
  audio: SerializedWaxState['settings']['audio'];
  accessibility: SerializedWaxState['settings']['accessibility'];
  lightingPreset: SerializedWaxState['parameters']['lightingPreset'];
}

export function loadStoredPreferences(): StoredPreferences | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      quality: parsed.quality ?? 'auto',
      audio: parsed.audio ?? {
        muted: false,
        ambienceVolume: 0.45,
        effectsVolume: 0.65,
      },
      accessibility: parsed.accessibility ?? {
        reducedMotion: false,
        reducedParticles: false,
        noDragAssist: false,
      },
      lightingPreset: parsed.lightingPreset ?? 'dourada',
    };
  } catch {
    return null;
  }
}

export function saveStoredPreferences(prefs: StoredPreferences): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function loadHudCollapsed(): boolean {
  try {
    return localStorage.getItem(HUD_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHudCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(HUD_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore
  }
}

export function validateSerializedState(raw: unknown):
  | {
      ok: true;
      data: SerializedWaxState;
    }
  | {
      ok: false;
      error: string;
    } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Arquivo JSON inválido.' };
  }
  const obj = raw as Partial<SerializedWaxState>;
  if (obj.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, error: 'Versão de esquema incompatível.' };
  }
  if (obj.experienceId !== EXPERIENCE_ID) {
    return { ok: false, error: 'Este arquivo pertence a outra experiência.' };
  }
  if (
    !obj.parameters ||
    !obj.parameters.moldId ||
    !(obj.parameters.moldId in MOLD_CATALOG)
  ) {
    return { ok: false, error: 'Parâmetros do molde ausentes ou inválidos.' };
  }
  if (
    !obj.sculpture ||
    !Array.isArray(obj.sculpture.radialDisplacements) ||
    !Array.isArray(obj.sculpture.vertexColors)
  ) {
    return { ok: false, error: 'Dados da escultura corrompidos.' };
  }
  return { ok: true, data: obj as SerializedWaxState };
}

export function downloadStateJson(state: SerializedWaxState): void {
  const json = JSON.stringify(state, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `escultura-cera-${state.parameters.moldId}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
