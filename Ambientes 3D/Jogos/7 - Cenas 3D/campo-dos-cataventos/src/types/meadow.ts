export type PinwheelStyle =
  | 'classic'
  | 'tulip'
  | 'sunburst'
  | 'windmill'
  | 'origami'
  | 'double';

export type PinwheelSize = 'pequeno' | 'medio' | 'grande';

export type PaletteId =
  | 'primavera'
  | 'girassol'
  | 'lavanda'
  | 'oceano'
  | 'cerejeira'
  | 'arcoiris';

export type LightingPreset = 'manha' | 'tarde' | 'pordosol' | 'brisa_azul';

export type QualityTier = 'auto' | 'cinema' | 'equilibrada' | 'leve';
export type ResolvedQuality = 'cinema' | 'equilibrada' | 'leve';

export type CameraViewId = 'geral' | 'campo' | 'perto' | 'alto';

export type InteractionTool = 'explorar' | 'plantar' | 'soprar' | 'vento';

export interface PinwheelPalette {
  id: PaletteId;
  label: string;
  colors: string[];
  accent: string;
  swatch: string;
}

export interface PinwheelStyleInfo {
  id: PinwheelStyle;
  label: string;
  blades: number;
  aeroEfficiency: number;
  inertiaFactor: number;
  chimePitchOffset: number;
}

export interface PinwheelSizeSpec {
  id: PinwheelSize;
  label: string;
  shortLabel: string;
  stemHeight: number;
  rotorRadius: number;
  inertia: number;
  yawStiffness: number;
  bendFlexibility: number;
  pitchSemitones: number;
}

export interface PinwheelConfig {
  style: PinwheelStyle;
  size: PinwheelSize;
  palette: PaletteId;
}

export interface PinwheelSnapshot {
  id: string;
  x: number;
  z: number;
  style: PinwheelStyle;
  size: PinwheelSize;
  palette: PaletteId;
  heading: number;
  rpm: number;
  createdByUser: boolean;
}

export interface WindState {
  /** Wind speed in m/s (0 .. 18) */
  speed: number;
  /** Wind direction in radians (0 = blowing toward +X / East, PI/2 = +Z / South) */
  direction: number;
  /** Natural gustiness intensity 0..1 */
  gustiness: number;
}

export interface SensorySettings {
  masterVolume: number;
  windVolume: number;
  chimeVolume: number;
  muted: boolean;
  brightness: number; // 0.72 .. 1.18
  reduceMotion: boolean;
  reduceParticles: boolean;
  contemplativeMode: boolean;
  voiceHints: boolean;
  quality: QualityTier;
}

export const PINWHEEL_STYLES: PinwheelStyleInfo[] = [
  {
    id: 'classic',
    label: 'Clássico',
    blades: 4,
    aeroEfficiency: 1.0,
    inertiaFactor: 1.0,
    chimePitchOffset: 0,
  },
  {
    id: 'tulip',
    label: 'Tulipa',
    blades: 6,
    aeroEfficiency: 1.15,
    inertiaFactor: 1.12,
    chimePitchOffset: 2,
  },
  {
    id: 'sunburst',
    label: 'Girassol',
    blades: 8,
    aeroEfficiency: 1.28,
    inertiaFactor: 0.92,
    chimePitchOffset: 4,
  },
  {
    id: 'windmill',
    label: 'Moinho',
    blades: 4,
    aeroEfficiency: 0.88,
    inertiaFactor: 1.45,
    chimePitchOffset: -3,
  },
  {
    id: 'origami',
    label: 'Origami',
    blades: 5,
    aeroEfficiency: 1.18,
    inertiaFactor: 0.82,
    chimePitchOffset: 5,
  },
  {
    id: 'double',
    label: 'Duplo',
    blades: 6,
    aeroEfficiency: 1.08,
    inertiaFactor: 1.32,
    chimePitchOffset: 7,
  },
];

export const PINWHEEL_SIZES: Record<PinwheelSize, PinwheelSizeSpec> = {
  pequeno: {
    id: 'pequeno',
    label: 'Pequeno',
    shortLabel: 'P',
    stemHeight: 0.92,
    rotorRadius: 0.24,
    inertia: 0.38,
    yawStiffness: 6.2,
    bendFlexibility: 0.14,
    pitchSemitones: 7,
  },
  medio: {
    id: 'medio',
    label: 'Médio',
    shortLabel: 'M',
    stemHeight: 1.38,
    rotorRadius: 0.36,
    inertia: 0.85,
    yawStiffness: 4.1,
    bendFlexibility: 0.11,
    pitchSemitones: 0,
  },
  grande: {
    id: 'grande',
    label: 'Grande',
    shortLabel: 'G',
    stemHeight: 1.98,
    rotorRadius: 0.54,
    inertia: 1.95,
    yawStiffness: 2.5,
    bendFlexibility: 0.085,
    pitchSemitones: -5,
  },
};

export const PINWHEEL_PALETTES: PinwheelPalette[] = [
  {
    id: 'primavera',
    label: 'Primavera',
    colors: ['#e86f5c', '#f4b958', '#68b08a', '#f7ede2'],
    accent: '#d95d4a',
    swatch: '#e86f5c',
  },
  {
    id: 'girassol',
    label: 'Girassol',
    colors: ['#f2b840', '#f6d57a', '#de7a3a', '#fbf2d5'],
    accent: '#c96829',
    swatch: '#f2b840',
  },
  {
    id: 'lavanda',
    label: 'Lavanda',
    colors: ['#9b88c9', '#c8b8e8', '#e598b3', '#f5f0fa'],
    accent: '#7c68b0',
    swatch: '#9b88c9',
  },
  {
    id: 'oceano',
    label: 'Brisa Mar',
    colors: ['#4fa3b8', '#8fd0d9', '#4a7fa3', '#edf6f7'],
    accent: '#3b7f94',
    swatch: '#4fa3b8',
  },
  {
    id: 'cerejeira',
    label: 'Cerejeira',
    colors: ['#e890a4', '#f4c2cc', '#d46a7e', '#fdf4f5'],
    accent: '#c2576b',
    swatch: '#e890a4',
  },
  {
    id: 'arcoiris',
    label: 'Alegria',
    colors: ['#e86a58', '#f2b849', '#6ab583', '#5ca4c4', '#9e82c9', '#ec8ea8'],
    accent: '#e86a58',
    swatch: '#6ab583',
  },
];

export const LIGHTING_PRESETS: {
  id: LightingPreset;
  label: string;
  hint: string;
}[] = [
  { id: 'manha', label: 'Manhã', hint: 'Luz fresca com orvalho dourado' },
  { id: 'tarde', label: 'Tarde', hint: 'Sol acolhedor de primavera' },
  { id: 'pordosol', label: 'Pôr do Sol', hint: 'Brilho quente de fim de tarde' },
  { id: 'brisa_azul', label: 'Entardecer', hint: 'Luz azul serena e vaga-lumes' },
];

export const CAMERA_VIEWS: {
  id: CameraViewId;
  label: string;
}[] = [
  { id: 'geral', label: 'Vista Geral' },
  { id: 'campo', label: 'Entre Flores' },
  { id: 'perto', label: 'De Perto' },
  { id: 'alto', label: 'Do Alto' },
];

export function getPaletteById(id: PaletteId): PinwheelPalette {
  return PINWHEEL_PALETTES.find((p) => p.id === id) ?? PINWHEEL_PALETTES[0];
}

export function getStyleInfo(id: PinwheelStyle): PinwheelStyleInfo {
  return PINWHEEL_STYLES.find((s) => s.id === id) ?? PINWHEEL_STYLES[0];
}
