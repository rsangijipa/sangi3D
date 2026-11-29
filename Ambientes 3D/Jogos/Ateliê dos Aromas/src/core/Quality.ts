// Graphics quality profiles (GDD §17) plus adaptive resolution.
// Settings are per device (localStorage), not part of the game save.
// The renderer registers an `apply` hook; the frame loop feeds FPS samples.

export type QualityId = 'economico' | 'medio' | 'alto' | 'ultra';

export interface QualityProfile {
  id: QualityId;
  name: string;
  pixelRatio: number;
  shadows: boolean;
  shadowSize: number;
  bloom: boolean;
  particles: number;
  fps: number;
}

export const PROFILES: Record<QualityId, QualityProfile> = {
  economico: { id: 'economico', name: 'Econômico', pixelRatio: 0.8, shadows: false, shadowSize: 512, bloom: false, particles: 150, fps: 30 },
  medio: { id: 'medio', name: 'Médio', pixelRatio: 1, shadows: true, shadowSize: 1024, bloom: false, particles: 260, fps: 60 },
  alto: { id: 'alto', name: 'Alto', pixelRatio: 1.5, shadows: true, shadowSize: 2048, bloom: true, particles: 360, fps: 60 },
  ultra: { id: 'ultra', name: 'Ultra', pixelRatio: 2, shadows: true, shadowSize: 4096, bloom: true, particles: 360, fps: 60 },
};

export interface Settings {
  quality: QualityId | 'auto';
  adaptive: boolean;
  showFps: boolean;
  bigText: boolean;
  contrast: boolean;
  volume: number;
  ambienceVolume: number;
  toolsVolume: number;
  uiVolume: number;
}

const KEY = 'atelie-settings';
const DEFAULTS: Settings = { quality: 'auto', adaptive: true, showFps: false, bigText: false, contrast: false, volume: 0.6, ambienceVolume: .7, toolsVolume: 1, uiVolume: .7 };

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const result = { ...DEFAULTS };
    if (raw && typeof raw === 'object') {
      if (raw.quality === 'auto' || Object.hasOwn(PROFILES, raw.quality)) result.quality = raw.quality;
      for (const key of ['adaptive', 'showFps', 'bigText', 'contrast'] as const) if (typeof raw[key] === 'boolean') result[key] = raw[key];
      for (const key of ['volume', 'ambienceVolume', 'toolsVolume', 'uiVolume'] as const) if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) result[key] = Math.max(0, Math.min(1, raw[key]));
    }
    return result;
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings: Settings = load();
const hooks: Array<() => void> = [];

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage blocked */
  }
  applySettings();
}

/** Device guess for the automatic profile. */
export function detectQuality(): QualityId {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as any).deviceMemory || 4;
  const small = Math.min(innerWidth, innerHeight) < 600;
  if (cores <= 2 || mem <= 2) return 'economico';
  if (small || cores <= 4 || mem <= 4) return 'medio';
  return 'alto';
}

export function profile(): QualityProfile {
  return PROFILES[settings.quality === 'auto' ? detectQuality() : settings.quality];
}

export function onQualityChange(fn: () => void): void {
  hooks.push(fn);
}

/** Resolution scale chosen by the adaptive controller (0.6..1). */
export let dynamicScale = 1;
let fps = 60;
let low = 0;
let high = 0;
let lastT = 0;

/** Minimum milliseconds between rendered frames. */
export function frameInterval(): number {
  return 1000 / profile().fps;
}

/** Feed once per rendered frame; adjusts resolution when FPS stays low or recovers. */
export function sampleFrame(t: number): number {
  if (lastT) {
    const inst = 1000 / Math.max(1, t - lastT);
    fps += (inst - fps) * 0.1;
  }
  lastT = t;
  if (!settings.adaptive) return fps;
  const target = profile().fps;
  if (fps < target * 0.7) low++;
  else low = 0;
  if (fps > target * 0.92) high++;
  else high = 0;
  if (low > 60 && dynamicScale > 0.6) {
    dynamicScale = Math.max(0.6, dynamicScale - 0.1);
    low = 0;
    hooks.forEach((h) => h());
  } else if (high > 240 && dynamicScale < 1) {
    dynamicScale = Math.min(1, dynamicScale + 0.1);
    high = 0;
    hooks.forEach((h) => h());
  }
  return fps;
}

export function currentFps(): number {
  return Math.round(fps);
}

export function applySettings(): void {
  document.body.classList.toggle('big-text', settings.bigText);
  document.body.classList.toggle('contrast', settings.contrast);
  hooks.forEach((h) => h());
}
