export type LampId =
  | 'pendant'
  | 'tableLamp'
  | 'floorLamp'
  | 'lantern'
  | 'sconce'
  | 'fairyLights';

export type AtmosphereId = 'sunset' | 'cozyNight' | 'softMorning' | 'calmRain';

export type ViewpointId = 'overview' | 'reading' | 'window' | 'switches';

export type QualityTier = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityTier;

export interface LightColorOption {
  id: string;
  label: string;
  hex: string;
}

export const LIGHT_COLORS: LightColorOption[] = [
  { id: 'warmAmber', label: 'Âmbar quente', hex: '#ffb563' },
  { id: 'goldenHoney', label: 'Mel dourado', hex: '#ffd584' },
  { id: 'softPeach', label: 'Pêssego suave', hex: '#ff9d7a' },
  { id: 'calmLavender', label: 'Lavanda calma', hex: '#c8a8ff' },
  { id: 'moonBlue', label: 'Azul luar', hex: '#8ac4ff' },
  { id: 'forestMint', label: 'Verde floresta', hex: '#8ce0b8' },
  { id: 'softWhite', label: 'Branco suave', hex: '#fff4e4' },
];

export interface LampState {
  id: LampId;
  name: string;
  shortName: string;
  description: string;
  on: boolean;
  intensity: number; // 0.15 .. 1.0
  color: string; // hex
  supportsColor: boolean;
}

export interface RoomSnapshot {
  atmosphere: AtmosphereId;
  lamps: Record<LampId, { on: boolean; intensity: number; color: string }>;
}

export interface SensorySettings {
  ambientVolume: number; // 0 .. 1
  sfxVolume: number; // 0 .. 1
  muted: boolean;
  brightnessCap: number; // 0.45 .. 1.0
  reduceParticles: boolean;
  reduceMotion: boolean;
  voiceGuidance: boolean;
  contemplativeMode: boolean;
  quality: QualitySetting;
}

export interface AtmospherePreset {
  id: AtmosphereId;
  label: string;
  shortLabel: string;
  voiceIntro: string;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  windowGlowColor: string;
  windowGlowIntensity: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunDiscColor: string;
  starStrength: number;
  shaftOpacity: number;
  shaftColor: string;
  rainStrength: number;
  exposure: number;
  gradeLift: [number, number, number];
  gradeGain: [number, number, number];
  gradeSaturation: number;
  gradeContrast: number;
  fogColor: string;
  fogDensity: number;
}

export const ATMOSPHERE_PRESETS: Record<AtmosphereId, AtmospherePreset> = {
  sunset: {
    id: 'sunset',
    label: 'Entardecer Dourado',
    shortLabel: 'Entardecer',
    voiceIntro: 'Entardecer dourado. A luz do sol entra suave pela janela.',
    sunColor: '#ffaa5e',
    sunIntensity: 4.8,
    sunPosition: [-9.5, 4.2, -1.8],
    hemiSky: '#c7a4c4',
    hemiGround: '#543b2a',
    hemiIntensity: 0.34,
    ambientColor: '#7a5c54',
    ambientIntensity: 0.16,
    windowGlowColor: '#ffbe7a',
    windowGlowIntensity: 1.6,
    skyTop: '#2b325c',
    skyMid: '#9a5d73',
    skyHorizon: '#ffad69',
    sunDiscColor: '#ffe0a8',
    starStrength: 0.15,
    shaftOpacity: 0.24,
    shaftColor: '#ffc27e',
    rainStrength: 0,
    exposure: 1.04,
    gradeLift: [0.008, 0.004, 0.002],
    gradeGain: [1.03, 1.0, 0.96],
    gradeSaturation: 1.04,
    gradeContrast: 1.03,
    fogColor: '#3a2c2b',
    fogDensity: 0.014,
  },
  cozyNight: {
    id: 'cozyNight',
    label: 'Noite Aconchegante',
    shortLabel: 'Noite',
    voiceIntro: 'Noite aconchegante. Cada luminária desenha sombras macias na sala.',
    sunColor: '#7fa8e8',
    sunIntensity: 1.15,
    sunPosition: [-8.5, 6.2, -2.5],
    hemiSky: '#2e3e66',
    hemiGround: '#241a15',
    hemiIntensity: 0.22,
    ambientColor: '#2c334a',
    ambientIntensity: 0.14,
    windowGlowColor: '#6988c4',
    windowGlowIntensity: 0.75,
    skyTop: '#0b1024',
    skyMid: '#182442',
    skyHorizon: '#2e3f63',
    sunDiscColor: '#d9e7ff',
    starStrength: 0.95,
    shaftOpacity: 0.1,
    shaftColor: '#9ab9f0',
    rainStrength: 0,
    exposure: 1.06,
    gradeLift: [0.004, 0.005, 0.01],
    gradeGain: [1.02, 0.99, 1.01],
    gradeSaturation: 1.02,
    gradeContrast: 1.04,
    fogColor: '#171924',
    fogDensity: 0.018,
  },
  softMorning: {
    id: 'softMorning',
    label: 'Manhã Suave',
    shortLabel: 'Manhã',
    voiceIntro: 'Manhã suave. Uma claridade serena ilumina toda a sala.',
    sunColor: '#fff1d9',
    sunIntensity: 5.4,
    sunPosition: [-8.0, 7.2, 2.2],
    hemiSky: '#cce0f5',
    hemiGround: '#826b55',
    hemiIntensity: 0.56,
    ambientColor: '#b8c4d0',
    ambientIntensity: 0.24,
    windowGlowColor: '#fff8ec',
    windowGlowIntensity: 1.9,
    skyTop: '#6b9ed1',
    skyMid: '#b5d4eb',
    skyHorizon: '#fff1dc',
    sunDiscColor: '#fffaf0',
    starStrength: 0,
    shaftOpacity: 0.19,
    shaftColor: '#fff4df',
    rainStrength: 0,
    exposure: 0.94,
    gradeLift: [0.004, 0.005, 0.006],
    gradeGain: [1.0, 1.0, 0.99],
    gradeSaturation: 0.98,
    gradeContrast: 1.01,
    fogColor: '#a6a4a0',
    fogDensity: 0.009,
  },
  calmRain: {
    id: 'calmRain',
    label: 'Chuva Calma',
    shortLabel: 'Chuva',
    voiceIntro: 'Chuva calma lá fora. Lá dentro, as luzes aquecem o ambiente.',
    sunColor: '#90abc2',
    sunIntensity: 1.5,
    sunPosition: [-8.5, 6.5, -1.0],
    hemiSky: '#586d80',
    hemiGround: '#322823',
    hemiIntensity: 0.34,
    ambientColor: '#4c5c6b',
    ambientIntensity: 0.18,
    windowGlowColor: '#8ba4ba',
    windowGlowIntensity: 1.0,
    skyTop: '#222d38',
    skyMid: '#405161',
    skyHorizon: '#677a8a',
    sunDiscColor: '#c3d3e0',
    starStrength: 0,
    shaftOpacity: 0.08,
    shaftColor: '#a9bfd1',
    rainStrength: 1.0,
    exposure: 1.02,
    gradeLift: [0.003, 0.006, 0.01],
    gradeGain: [0.99, 1.0, 1.02],
    gradeSaturation: 0.96,
    gradeContrast: 1.03,
    fogColor: '#2c343d',
    fogDensity: 0.016,
  },
};

export const INITIAL_LAMPS: Record<LampId, LampState> = {
  pendant: {
    id: 'pendant',
    name: 'Pendente de Papel',
    shortName: 'Pendente',
    description: 'Lanterna suspensa de papel artesanal com balanço suave',
    on: true,
    intensity: 0.78,
    color: '#ffd584',
    supportsColor: true,
  },
  tableLamp: {
    id: 'tableLamp',
    name: 'Abajur de Cerâmica',
    shortName: 'Abajur',
    description: 'Abajur com cúpula plissada e cordinha puxável',
    on: true,
    intensity: 0.85,
    color: '#ffb563',
    supportsColor: true,
  },
  floorLamp: {
    id: 'floorLamp',
    name: 'Luminária de Arco',
    shortName: 'Arco',
    description: 'Luminária de piso em latão curvado sobre a poltrona',
    on: false,
    intensity: 0.82,
    color: '#fff4e4',
    supportsColor: true,
  },
  lantern: {
    id: 'lantern',
    name: 'Lanterna de Madeira',
    shortName: 'Lanterna',
    description: 'Lanterna portátil com brasa calma e vidro fosco',
    on: true,
    intensity: 0.8,
    color: '#ff9d7a',
    supportsColor: true,
  },
  sconce: {
    id: 'sconce',
    name: 'Arandela de Parede',
    shortName: 'Arandela',
    description: 'Globo fosco em madeira que banha a parede de luz',
    on: true,
    intensity: 0.72,
    color: '#c8a8ff',
    supportsColor: true,
  },
  fairyLights: {
    id: 'fairyLights',
    name: 'Cordão de Luzes',
    shortName: 'Cordão',
    description: 'Pequenos globos luminosos contornando a janela',
    on: true,
    intensity: 0.76,
    color: '#ffd584',
    supportsColor: true,
  },
};

export interface CameraViewpoint {
  id: ViewpointId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_VIEWPOINTS: Record<ViewpointId, CameraViewpoint> = {
  overview: {
    id: 'overview',
    label: 'Sala',
    position: [2.75, 2.05, 3.35],
    target: [-0.35, 1.05, -0.35],
  },
  reading: {
    id: 'reading',
    label: 'Leitura',
    position: [0.6, 1.55, 1.85],
    target: [1.45, 0.95, -1.05],
  },
  window: {
    id: 'window',
    label: 'Janela',
    position: [0.55, 1.45, 1.6],
    target: [-2.15, 1.15, -0.55],
  },
  switches: {
    id: 'switches',
    label: 'Painel',
    position: [-0.95, 1.48, 0.75],
    target: [-1.15, 1.38, -2.55],
  },
};

export interface EnginePublicState {
  atmosphere: AtmosphereId;
  lamps: Record<LampId, LampState>;
  selectedLampId: LampId | null;
  hoveredLabel: string | null;
  activeViewpoint: ViewpointId | null;
  canUndo: boolean;
  detectedQuality: QualityTier;
  effectiveQuality: QualityTier;
  contextLost: boolean;
  statusMessage: string;
}
