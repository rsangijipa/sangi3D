export type ToolMode = 'squeeze' | 'stack' | 'slice' | 'mix' | 'shake';

export type JellyConsistency = 'soft' | 'elastic' | 'firm';

export type JellyShape = 'cube' | 'cushion' | 'dome';

export type JellySize = 'sm' | 'md' | 'lg';

export type LightPresetId = 'morning' | 'golden' | 'twilight';

export type QualitySetting = 'auto' | 'cinema' | 'equilibrada' | 'leve';

export type ResolvedQuality = 'cinema' | 'equilibrada' | 'leve';

export type CameraViewId = 'table' | 'closeup' | 'top';

export interface JellyFlavor {
  id: string;
  name: string;
  hex: string;
  glowHex: string;
}

export const JELLY_FLAVORS: JellyFlavor[] = [
  { id: 'morango', name: 'Morango Rubi', hex: '#E84A63', glowHex: '#FF8599' },
  { id: 'tangerina', name: 'Tangerina Solar', hex: '#F38B2A', glowHex: '#FFC266' },
  { id: 'limao', name: 'Limão Menta', hex: '#48C27E', glowHex: '#9AF0BA' },
  { id: 'mirtilo', name: 'Mirtilo Celeste', hex: '#4A8FE7', glowHex: '#8EC5FF' },
  { id: 'pessego', name: 'Pêssego Mel', hex: '#F4A261', glowHex: '#FFD5A5' },
  { id: 'uva', name: 'Lavanda Uva', hex: '#9A63D9', glowHex: '#CCA5FF' },
];

export const CONSISTENCY_META: Record<
  JellyConsistency,
  {
    label: string;
    description: string;
    stiffness: number;
    damping: number;
    shearStiffness: number;
    shearDamping: number;
    squishFactor: number;
    bounciness: number;
    roughness: number;
  }
> = {
  soft: {
    label: 'Macia',
    description: 'Balanço longo e toque suave',
    stiffness: 78,
    damping: 3.1,
    shearStiffness: 52,
    shearDamping: 2.3,
    squishFactor: 1.25,
    bounciness: 0.38,
    roughness: 0.08,
  },
  elastic: {
    label: 'Elástica',
    description: 'Salta e vibra com energia',
    stiffness: 138,
    damping: 2.5,
    shearStiffness: 94,
    shearDamping: 2.1,
    squishFactor: 1.0,
    bounciness: 0.62,
    roughness: 0.05,
  },
  firm: {
    label: 'Firme',
    description: 'Corte preciso e tremor rápido',
    stiffness: 225,
    damping: 4.8,
    shearStiffness: 165,
    shearDamping: 3.9,
    squishFactor: 0.72,
    bounciness: 0.28,
    roughness: 0.11,
  },
};

export interface JellyBlockData {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotationY: number;
  shape: JellyShape;
  consistency: JellyConsistency;
  colorA: string;
  colorB: string;
  mixRatio: number;
  swirlSeed: number;
  cutGeneration: number;
}

export interface SensorySettings {
  volume: number;
  muted: boolean;
  voiceHints: boolean;
  lightPreset: LightPresetId;
  lightIntensity: number; // 0.55 to 1.25
  reducedParticles: boolean;
  reducedMotion: boolean;
  contemplativeMode: boolean;
  qualitySetting: QualitySetting;
}

export interface SpawnConfig {
  flavorId: string;
  consistency: JellyConsistency;
  shape: JellyShape;
  size: JellySize;
}

export interface SceneStatusUpdate {
  message: string;
  canUndo: boolean;
  jellyCount: number;
}
