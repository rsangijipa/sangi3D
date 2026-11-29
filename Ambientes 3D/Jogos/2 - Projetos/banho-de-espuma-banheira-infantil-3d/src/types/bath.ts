export type InteractionTool = 'play' | 'waves' | 'foam';

export type QualityTier = 'cinema' | 'equilibrada' | 'leve';
export type QualitySelection = 'auto' | QualityTier;

export type LightingMood = 'manha' | 'tarde' | 'noite';

export type CameraPresetId = 'geral' | 'agua' | 'patinhos' | 'cima';

export type ToyKind =
  | 'duck-mama'
  | 'duck-baby-yellow'
  | 'duck-baby-mint'
  | 'sailboat'
  | 'whale'
  | 'starfish'
  | 'bath-cup';

export interface ToySnapshot {
  id: string;
  kind: ToyKind;
  x: number;
  z: number;
  yaw: number;
}

export interface BathUndoSnapshot {
  waterLevel: number;
  faucetOn: boolean;
  foamDensity: number;
  toys: ToySnapshot[];
}

export interface SensorySettings {
  masterVolume: number; // 0..1
  waterVolume: number; // 0..1
  toysVolume: number; // 0..1
  muted: boolean;
  lightIntensity: number; // 0.55..1.25
  reducedMotion: boolean;
  reducedParticles: boolean;
  contemplativeMode: boolean;
  voiceGuidance: boolean;
  lightingMood: LightingMood;
  qualitySelection: QualitySelection;
}

export interface BathEngineState {
  tool: InteractionTool;
  faucetOn: boolean;
  waterLevel: number; // 0.12..0.94
  foamCount: number;
  toyCount: number;
  cameraPreset: CameraPresetId;
  detectedQuality: QualityTier;
  activeQuality: QualityTier;
  canUndo: boolean;
  statusMessage: string;
  isPaused: boolean;
  contextLost: boolean;
}

export interface ToyCatalogItem {
  kind: ToyKind;
  label: string;
  accent: string;
  maxCount: number;
}

export const TOY_CATALOG: ToyCatalogItem[] = [
  { kind: 'duck-mama', label: 'Patinho Grande', accent: '#f5b800', maxCount: 2 },
  { kind: 'duck-baby-yellow', label: 'Patinho Bebê', accent: '#fbbf24', maxCount: 4 },
  { kind: 'duck-baby-mint', label: 'Patinho Menta', accent: '#6ee7b7', maxCount: 3 },
  { kind: 'sailboat', label: 'Barquinho', accent: '#ea580c', maxCount: 2 },
  { kind: 'whale', label: 'Baleia Azul', accent: '#38bdf8', maxCount: 2 },
  { kind: 'starfish', label: 'Estrela-do-Mar', accent: '#fb7185', maxCount: 3 },
  { kind: 'bath-cup', label: 'Copinho Colorido', accent: '#a78bfa', maxCount: 3 },
];

export const DEFAULT_SENSORY_SETTINGS: SensorySettings = {
  masterVolume: 0.72,
  waterVolume: 0.75,
  toysVolume: 0.85,
  muted: false,
  lightIntensity: 1.0,
  reducedMotion:
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  reducedParticles: false,
  contemplativeMode: false,
  voiceGuidance: false,
  lightingMood: 'manha',
  qualitySelection: 'auto',
};
