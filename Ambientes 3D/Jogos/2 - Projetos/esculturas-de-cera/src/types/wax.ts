export type ExperienceLifecycle =
  | 'loading'
  | 'ready'
  | 'experimenting'
  | 'paused'
  | 'reset';

export type ActionLifecycle =
  | 'idle'
  | 'selected'
  | 'manipulating'
  | 'committed'
  | 'cancelled';

export type StationId = 'geral' | 'bancada' | 'molde' | 'resfriador' | 'macro';

export type ToolId = 'derreter' | 'despejar' | 'moldar' | 'pintar' | 'navegar';

export type SculptBrushMode = 'entalhar' | 'acrescentar' | 'alisar' | 'pressionar';

export type MoldId = 'cilindro' | 'anfora' | 'busto' | 'pedra';

export type QualityTier = 'economico' | 'equilibrado' | 'alto' | 'cinematografico';
export type QualitySetting = 'auto' | QualityTier;

export type LightingPresetId = 'manha' | 'dourada' | 'noturno';

export interface MoldSpec {
  id: MoldId;
  name: string;
  subtitle: string;
  capacityMl: number;
  heightM: number;
  baseRadiusM: number;
}

export interface PigmentSpec {
  id: string;
  name: string;
  hex: string;
  roughnessOffset: number;
  description: string;
}

export interface AudioSettings {
  muted: boolean;
  ambienceVolume: number;
  effectsVolume: number;
}

export interface AccessibilitySettings {
  reducedMotion: boolean;
  reducedParticles: boolean;
  noDragAssist: boolean;
}

export interface TelemetrySnapshot {
  fps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  drawCalls: number;
  activeQuality: QualityTier;
  resolutionScale: number;
  isSoftwareGl: boolean;
}

export interface FeedbackMessage {
  id: number;
  text: string;
  tone: 'info' | 'warning' | 'success';
}

export interface WaxSimulationSnapshot {
  crucibleTempC: number;
  targetHeatC: number;
  crucibleVolumeMl: number;
  crucibleColorHex: string;
  crucibleState: 'solida' | 'amolecendo' | 'liquida';
  moldId: MoldId;
  moldClosed: boolean;
  moldVolumeMl: number;
  moldCapacityMl: number;
  sculptureTempC: number;
  sculptureState: 'solida' | 'amolecendo' | 'liquida';
  turntableAngleDeg: number;
  coolerActive: boolean;
  coolerPower: number;
  isPouring: boolean;
  canUndo: boolean;
  undoCount: number;
}

export interface AssetManifestEntry {
  id: string;
  name: string;
  category: 'funcional' | 'estrutural' | 'ambiental' | 'decorativo';
  dimensionsM: string;
  material: string;
  origin: string;
  collider: string;
  lod: string;
  initialState: string;
}

export interface SerializedWaxState {
  schemaVersion: 1;
  experienceId: 'sangi-079';
  seed: number;
  savedAt: string;
  parameters: {
    moldId: MoldId;
    moldClosed: boolean;
    targetHeatC: number;
    crucibleTempC: number;
    crucibleVolumeMl: number;
    crucibleColorHex: string;
    moldVolumeMl: number;
    sculptureTempC: number;
    turntableAngleDeg: number;
    coolerActive: boolean;
    coolerPower: number;
    lightingPreset: LightingPresetId;
  };
  sculpture: {
    radialDisplacements: number[];
    vertexColors: number[];
  };
  settings: {
    quality: QualitySetting;
    audio: AudioSettings;
    accessibility: AccessibilitySettings;
  };
}
