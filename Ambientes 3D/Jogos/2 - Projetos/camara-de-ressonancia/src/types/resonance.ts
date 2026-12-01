export type InstrumentMode = 'chladni' | 'membrane' | 'strings' | 'natural' | 'sculpture';

export type MaterialId = 'brass' | 'steel' | 'copper' | 'parchment' | 'spruce' | 'crystal';

export type QualityTier = 'cinema' | 'balanced' | 'light';
export type QualitySetting = 'auto' | QualityTier;

export type CameraPreset = 'overview' | 'grazing' | 'zenith' | 'detail';

export type StudioLightingMood = 'warm-amber' | 'neutral-day' | 'nocturne';

export type SculptureNodeKind = 'plate' | 'bowl' | 'chime' | 'string' | 'crystal';

export interface SculptureNodeConfig {
  id: string;
  kind: SculptureNodeKind;
  material: MaterialId;
  x: number;
  z: number;
  rotationY: number;
  frequency: number;
  tension: number;
  scale: number;
}

export interface MaterialSpec {
  id: MaterialId;
  label: string;
  shortDesc: string;
  /** Relative wave speed factor c = sqrt(E / rho) affecting modal density */
  waveSpeed: number;
  /** Internal structural damping factor (lower = longer sustain, sharper resonance) */
  baseDamping: number;
  /** Timbre brightness multiplier for Web Audio synthesis */
  brightness: number;
  /** Base hex color for UI swatches */
  swatchHex: string;
}

export interface LabSnapshot {
  mode: InstrumentMode;
  material: MaterialId;
  frequency: number;
  tension: number;
  damping: number;
  amplitude: number;
  modeN: number;
  modeM: number;
  chladniShape: 'square' | 'circle';
  bridgePosition: number;
  sculptureNodes: SculptureNodeConfig[];
}

export interface AcousticReadout {
  resonantMatch: number; // 0..1 proximity to nearest eigenmode
  nearestModeLabel: string; // e.g. "(3, 4)" or "Harmônico 2"
  rmsEnergy: number; // 0..1 instantaneous audio/vibration energy
  activeParticles: number;
  fpsEstimate: number;
  frameMs: number;
  resolvedQuality: QualityTier;
  isSoftwareWebGL: boolean;
  dynamicScale: number;
}

export const MATERIAL_SPECS: Record<MaterialId, MaterialSpec> = {
  brass: {
    id: 'brass',
    label: 'Latão Naval',
    shortDesc: 'Alta densidade e ressonância quente prolongada',
    waveSpeed: 0.94,
    baseDamping: 0.18,
    brightness: 0.72,
    swatchHex: '#c89d4e',
  },
  steel: {
    id: 'steel',
    label: 'Aço Escovado',
    shortDesc: 'Elevada rigidez, modos agudos e resposta nítida',
    waveSpeed: 1.24,
    baseDamping: 0.14,
    brightness: 0.95,
    swatchHex: '#a9b3bd',
  },
  copper: {
    id: 'copper',
    label: 'Cobre Martelado',
    shortDesc: 'Condutividade térmica e harmônicos médios aveludados',
    waveSpeed: 0.88,
    baseDamping: 0.24,
    brightness: 0.64,
    swatchHex: '#b86843',
  },
  parchment: {
    id: 'parchment',
    label: 'Pergaminho Tenso',
    shortDesc: 'Membrana orgânica com amortecimento natural rápido',
    waveSpeed: 0.68,
    baseDamping: 0.42,
    brightness: 0.45,
    swatchHex: '#d9cbb3',
  },
  spruce: {
    id: 'spruce',
    label: 'Abeto Ressonante',
    shortDesc: 'Madeira de luthieria leve com fibras direcionais',
    waveSpeed: 1.05,
    baseDamping: 0.34,
    brightness: 0.56,
    swatchHex: '#b58453',
  },
  crystal: {
    id: 'crystal',
    label: 'Quartzo Hialino',
    shortDesc: 'Fator Q extremo com parciais cristalinos puros',
    waveSpeed: 1.38,
    baseDamping: 0.08,
    brightness: 1.0,
    swatchHex: '#b8d4e3',
  },
};

export const INITIAL_SCULPTURE_NODES: SculptureNodeConfig[] = [
  {
    id: 'node-1',
    kind: 'bowl',
    material: 'brass',
    x: -0.58,
    z: 0.18,
    rotationY: 0.2,
    frequency: 220,
    tension: 0.65,
    scale: 1.0,
  },
  {
    id: 'node-2',
    kind: 'plate',
    material: 'steel',
    x: 0.0,
    z: -0.22,
    rotationY: 0.0,
    frequency: 330,
    tension: 0.72,
    scale: 1.0,
  },
  {
    id: 'node-3',
    kind: 'chime',
    material: 'spruce',
    x: 0.62,
    z: 0.14,
    rotationY: -0.35,
    frequency: 440,
    tension: 0.55,
    scale: 1.0,
  },
  {
    id: 'node-4',
    kind: 'crystal',
    material: 'crystal',
    x: 0.18,
    z: 0.48,
    rotationY: 0.4,
    frequency: 660,
    tension: 0.85,
    scale: 1.0,
  },
];
