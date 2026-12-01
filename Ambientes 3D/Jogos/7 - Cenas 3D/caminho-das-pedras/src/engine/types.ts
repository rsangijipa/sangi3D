export type AppPhase =
  | 'loading'
  | 'opening'
  | 'ready'
  | 'exploring'
  | 'paused'
  | 'error';

export type ActionState =
  | 'idle'
  | 'selected'
  | 'manipulating'
  | 'committed'
  | 'cancelled';

export type QualityProfileId =
  | 'economico'
  | 'equilibrado'
  | 'alto'
  | 'cinematografico';

export type QualitySetting = 'auto' | QualityProfileId;

export type LightingPresetId =
  | 'manha'
  | 'meio_dia'
  | 'entardecer'
  | 'crepusculo';

export type CameraStationId =
  | 'geral'
  | 'margem'
  | 'plataforma'
  | 'agua'
  | 'galeria';

export type PrecisionMode = 'normal' | 'fina';

export type StoneArchetypeId =
  | 'laje_rio'
  | 'seixo_basalto'
  | 'cunha_granito'
  | 'disco_xisto'
  | 'pedra_quartzo'
  | 'base_arenito';

export interface StoneArchetype {
  id: StoneArchetypeId;
  name: string;
  materialLabel: string;
  baseColorHex: string;
  veinColorHex: string;
  roughness: number;
  /** Dimensions in meters (approximate bounding radii) */
  radii: [number, number, number];
  /** Density in kg/dm³ (illustrative) */
  density: number;
  flatness: number;
  facetStrength: number;
  asymmetry: number;
}

export interface SimulationParams {
  /** Coeficiente de atrito estático/dinâmico ilustrativo (0.25 a 0.95) */
  friction: number;
  /** Assistente de encaixe (prumo de centro de massa + alinhamento suave) */
  assistEnabled: boolean;
  /** Precisão de manipulação */
  precision: PrecisionMode;
  /** Gravidade em m/s² (ilustrativa para escala de bancada) */
  gravity: number;
  /** Amortecimento de contato para evitar vibração infinita */
  restitution: number;
}

export interface AudioSettings {
  ambientEnabled: boolean;
  effectsEnabled: boolean;
  ambientVolume: number; // 0..1
  effectsVolume: number; // 0..1
}

export interface AccessibilitySettings {
  reducedMotion: boolean;
  reducedParticles: boolean;
}

export interface SerializedStone {
  id: string;
  archetypeId: StoneArchetypeId;
  seed: number;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  zone: 'margem' | 'plataforma' | 'galeria';
  localState: 'repouso' | 'equilibrada' | 'tombada';
}

export interface GallerySnapshot {
  id: string;
  title: string;
  createdAt: string;
  stones: SerializedStone[];
}

export interface ExperienceSaveData {
  schemaVersion: 1;
  experienceId: 'sangi-123';
  seed: number;
  lightingPreset: LightingPresetId;
  simulation: SimulationParams;
  stones: SerializedStone[];
  gallery: GallerySnapshot[];
  settings: {
    quality: QualitySetting;
    audio: AudioSettings;
    accessibility: AccessibilitySettings;
    controlsCollapsed: boolean;
  };
}

export interface StabilityFeedback {
  /** Whether a stone is currently held or selected */
  active: boolean;
  /** Center of mass offset relative to support center in meters */
  comOffsetMeters: number;
  /** Whether COM projection lies within estimated support polygon */
  withinSupport: boolean;
  /** Current tilt angle from vertical in degrees */
  tiltDegrees: number;
  /** Stone mass in kg (illustrative) */
  massKg: number;
  /** Support surface label */
  supportLabel: string;
}

export interface PerformanceStats {
  fps: number;
  p95FrameMs: number;
  drawCalls: number;
  triangles: number;
  activeProfile: QualityProfileId;
  detectedProfile: QualityProfileId;
  isSoftwareGl: boolean;
  resolutionScale: number;
}

export interface StoneSelectionInfo {
  id: string;
  name: string;
  materialLabel: string;
  massKg: number;
  zone: 'margem' | 'plataforma' | 'galeria';
  localState: 'repouso' | 'equilibrada' | 'tombada';
  rotationDeg: [number, number, number];
}

export interface AssetManifestEntry {
  id: string;
  name: string;
  category: 'funcional' | 'estrutural' | 'ambiental' | 'decorativo';
  zone: 'margem' | 'plataforma' | 'galeria' | 'entorno';
  dimensionsMeters: string;
  material: string;
  originLicense: string;
  collider: string;
  lod: string;
  initialState: string;
}
