export type MaterialId = 'madeira' | 'metal' | 'pedra' | 'vidro' | 'tecido';

export type ToolId = 'strike' | 'scrape' | 'touch' | 'compare';

export type AppLifecycleState =
  | 'loading'
  | 'ready'
  | 'exploring'
  | 'paused'
  | 'resumed'
  | 'reset';

export type ActionState =
  | 'idle'
  | 'selected'
  | 'manipulating'
  | 'committed'
  | 'cancelled';

export type QualityTier =
  | 'economico'
  | 'equilibrado'
  | 'alto'
  | 'cinematografico';

export type QualitySelection = 'auto' | QualityTier;

export type LightingMood = 'manha' | 'tarde' | 'noite';

export type CameraPresetId = 'geral' | 'bancada' | 'comparacao' | 'macro';

export type PanelId =
  | 'amostras'
  | 'parametros'
  | 'registro'
  | 'ajustes'
  | null;

export interface SimulationParams {
  /** Força / velocidade do gesto em N·s (valor ilustrativo) */
  force: number;
  /** Fator multiplicador de tensão / afinação (0.5x – 1.5x) */
  tension: number;
  /** Tempo base de amortecimento em segundos (s) */
  damping: number;
  /** Rugosidade de atrito para raspagem (fator ilustrativo 0.1 – 1.0) */
  roughness: number;
  /** Intervalo mínimo entre disparos em milissegundos (ms) */
  cooldownMs: number;
}

export interface AudioSettings {
  muted: boolean;
  ambientVolume: number;
  effectsVolume: number;
}

export interface AccessibilitySettings {
  reducedMotion: boolean;
  reducedParticles: boolean;
}

export interface ComparisonSlots {
  slotA: MaterialId;
  slotB: MaterialId;
}

export interface MaterialLocalState {
  id: MaterialId;
  activationCount: number;
  lastEnergy: number;
  mountedSlot: 'A' | 'B' | null;
}

export interface InteractionRecord {
  id: string;
  timestamp: string;
  material: MaterialId;
  tool: ToolId;
  force: number;
  peakHz: number;
  note: string;
}

export interface SerializableExperienceState {
  schemaVersion: number;
  experienceId: 'sangi-072';
  seed: number;
  selectedMaterial: MaterialId;
  activeTool: ToolId;
  lightingMood: LightingMood;
  cameraPreset: CameraPresetId;
  qualitySelection: QualitySelection;
  params: SimulationParams;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
  comparison: ComparisonSlots;
  history: InteractionRecord[];
}

export interface PerformanceStats {
  fps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  drawCalls: number;
  resolutionScale: number;
  effectiveTier: QualityTier;
  isSoftwareGl: boolean;
}

export interface AssetManifestEntry {
  id: string;
  nome: string;
  categoria: 'funcional' | 'estrutural' | 'ambiental' | 'decorativo';
  dimensoesMetros: [number, number, number];
  materialPrincipal: string;
  origemLicenca: string;
  colisor: string;
  lod: string;
  estadoInicial: string;
}
