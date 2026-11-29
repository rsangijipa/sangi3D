import type {
  AudioSettings,
  CameraPresetId,
  LightingMood,
  MaterialId,
  SimulationParams,
  ToolId,
} from '../types/experience';

export interface MaterialSpec {
  id: MaterialId;
  nome: string;
  subtitulo: string;
  descricaoTatil: string;
  familiaPBR: string;
  /** Base modal frequencies in Hz (illustrative physical approximation) */
  modalFrequenciesHz: number[];
  /** Relative amplitude weights for each mode */
  modalAmplitudes: number[];
  /** Intrinsic decay multiplier (higher = longer ring) */
  sustainMultiplier: number;
  /** Brightness / high-frequency scrape character (0..1) */
  brightness: number;
  /** Surface friction resistance for scrape sound (0..1) */
  frictionGrain: number;
  /** Visual primary hex color */
  accentHex: string;
  /** Station world X/Z placement along the workbench arc */
  stationPos: [number, number, number];
  /** Station yaw orientation facing the user */
  stationYaw: number;
}

export const MATERIAL_ORDER: MaterialId[] = [
  'madeira',
  'metal',
  'pedra',
  'vidro',
  'tecido',
];

export const MATERIAL_SPECS: Record<MaterialId, MaterialSpec> = {
  madeira: {
    id: 'madeira',
    nome: 'Madeira',
    subtitulo: 'Nogueira maciça entalhada',
    descricaoTatil:
      'Fibra orgânica quente com cavidade ressonante; impacto seco de marimba e atrito fibroso.',
    familiaPBR: 'Madeira oleada com veios, nós e verniz acetinado',
    modalFrequenciesHz: [196, 541, 1058, 1680],
    modalAmplitudes: [1.0, 0.58, 0.24, 0.08],
    sustainMultiplier: 0.55,
    brightness: 0.38,
    frictionGrain: 0.62,
    accentHex: '#b87a46',
    stationPos: [-1.45, 0.92, -0.58],
    stationYaw: 0.34,
  },
  metal: {
    id: 'metal',
    nome: 'Metal',
    subtitulo: 'Placa de bronze martelado',
    descricaoTatil:
      'Liga metálica densa com batimento inarmônico prolongado e raspagem metálica brilhante.',
    familiaPBR: 'Bronze martelado anisotrópico com leve pátina nas bordas',
    modalFrequenciesHz: [292, 461, 704, 912, 1270, 1790],
    modalAmplitudes: [0.95, 0.72, 0.64, 0.45, 0.32, 0.18],
    sustainMultiplier: 1.55,
    brightness: 0.88,
    frictionGrain: 0.45,
    accentHex: '#d49b54',
    stationPos: [-0.74, 0.92, -0.82],
    stationYaw: 0.17,
  },
  pedra: {
    id: 'pedra',
    nome: 'Pedra',
    subtitulo: 'Basalto cinzelado',
    descricaoTatil:
      'Massa mineral rígida com transiente seco, corpo grave curto e grão áspero ao raspar.',
    familiaPBR: 'Pedra vulcânica com microfissuras e veios minerais',
    modalFrequenciesHz: [142, 398, 864, 1520, 2240],
    modalAmplitudes: [0.85, 0.48, 0.34, 0.22, 0.12],
    sustainMultiplier: 0.35,
    brightness: 0.52,
    frictionGrain: 0.92,
    accentHex: '#8d9196',
    stationPos: [0.0, 0.92, -0.92],
    stationYaw: 0.0,
  },
  vidro: {
    id: 'vidro',
    nome: 'Vidro',
    subtitulo: 'Domo e prisma de borossilicato',
    descricaoTatil:
      'Superfície vítrea pura de parciais cristalinos limpos, brilho agudo e fricção harmônica.',
    familiaPBR: 'Cristal óptico transparente com borda jateada e iridescência',
    modalFrequenciesHz: [660, 1322, 1986, 2758, 3640],
    modalAmplitudes: [1.0, 0.68, 0.42, 0.25, 0.12],
    sustainMultiplier: 1.35,
    brightness: 0.96,
    frictionGrain: 0.24,
    accentHex: '#9ac7d4',
    stationPos: [0.74, 0.92, -0.82],
    stationYaw: -0.17,
  },
  tecido: {
    id: 'tecido',
    nome: 'Tecido',
    subtitulo: 'Linho tensionado em bastidor',
    descricaoTatil:
      'Trama flexível com amortecimento rápido, som abafado de membrana e sussurro têxtil contínuo.',
    familiaPBR: 'Linho trançado com sheen direcional e aro de carvalho',
    modalFrequenciesHz: [112, 224, 348, 510],
    modalAmplitudes: [1.0, 0.42, 0.16, 0.06],
    sustainMultiplier: 0.28,
    brightness: 0.2,
    frictionGrain: 0.78,
    accentHex: '#c8bfb0',
    stationPos: [1.45, 0.92, -0.58],
    stationYaw: -0.34,
  },
};

export interface ToolSpec {
  id: ToolId;
  nome: string;
  atalho: string;
  descricao: string;
}

export const TOOL_SPECS: Record<ToolId, ToolSpec> = {
  strike: {
    id: 'strike',
    nome: 'Bater',
    atalho: '1',
    descricao: 'Impacto percussivo com baqueta de feltro e madeira.',
  },
  scrape: {
    id: 'scrape',
    nome: 'Raspar',
    atalho: '2',
    descricao: 'Atrito contínuo ao arrastar pela superfície ou acionar varredura.',
  },
  touch: {
    id: 'touch',
    nome: 'Tocar',
    atalho: '3',
    descricao: 'Pressão suave que excita ressonância sustentada e amortecida.',
  },
  compare: {
    id: 'compare',
    nome: 'Comparar',
    atalho: '4',
    descricao: 'Compara duas amostras com a mesma força nos apoios A e B.',
  },
};

export interface LightingMoodSpec {
  id: LightingMood;
  nome: string;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fillColor: string;
  fillIntensity: number;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  windowGlow: string;
  windowGlowIntensity: number;
  shaftOpacity: number;
  gradeLift: [number, number, number];
  gradeGain: [number, number, number];
  gradeSaturation: number;
  gradeContrast: number;
}

export const LIGHTING_MOODS: Record<LightingMood, LightingMoodSpec> = {
  manha: {
    id: 'manha',
    nome: 'Manhã clara',
    sunColor: '#fff1db',
    sunIntensity: 5.2,
    sunPosition: [-7.5, 6.8, 3.2],
    hemiSky: '#c9dcf0',
    hemiGround: '#594b3e',
    hemiIntensity: 0.42,
    fillColor: '#b7cde8',
    fillIntensity: 0.75,
    fogColor: '#25211d',
    fogDensity: 0.032,
    exposure: 0.96,
    windowGlow: '#fff4e3',
    windowGlowIntensity: 2.2,
    shaftOpacity: 0.16,
    gradeLift: [0.005, 0.006, 0.008],
    gradeGain: [1.0, 0.99, 0.97],
    gradeSaturation: 1.02,
    gradeContrast: 1.04,
  },
  tarde: {
    id: 'tarde',
    nome: 'Tarde dourada',
    sunColor: '#ffbe78',
    sunIntensity: 6.4,
    sunPosition: [-8.5, 4.4, 3.8],
    hemiSky: '#a8b8d0',
    hemiGround: '#634730',
    hemiIntensity: 0.32,
    fillColor: '#8ba4c7',
    fillIntensity: 0.58,
    fogColor: '#1e1915',
    fogDensity: 0.038,
    exposure: 1.04,
    windowGlow: '#ffd39c',
    windowGlowIntensity: 2.8,
    shaftOpacity: 0.22,
    gradeLift: [0.008, 0.004, 0.0],
    gradeGain: [1.04, 0.98, 0.92],
    gradeSaturation: 1.08,
    gradeContrast: 1.07,
  },
  noite: {
    id: 'noite',
    nome: 'Noite de estúdio',
    sunColor: '#9ab9e6',
    sunIntensity: 2.6,
    sunPosition: [-6.5, 6.2, 2.5],
    hemiSky: '#465878',
    hemiGround: '#2e261f',
    hemiIntensity: 0.26,
    fillColor: '#ffc88a',
    fillIntensity: 0.95,
    fogColor: '#111012',
    fogDensity: 0.044,
    exposure: 1.08,
    windowGlow: '#7091c7',
    windowGlowIntensity: 1.25,
    shaftOpacity: 0.09,
    gradeLift: [0.003, 0.004, 0.01],
    gradeGain: [0.97, 0.98, 1.05],
    gradeSaturation: 1.04,
    gradeContrast: 1.09,
  },
};

export interface CameraPresetSpec {
  id: CameraPresetId;
  nome: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetSpec> = {
  geral: {
    id: 'geral',
    nome: 'Geral',
    position: [0.0, 2.55, 2.75],
    target: [0.0, 0.96, -0.35],
  },
  bancada: {
    id: 'bancada',
    nome: 'Estações',
    position: [0.0, 2.18, 1.48],
    target: [0.0, 0.96, -0.78],
  },
  comparacao: {
    id: 'comparacao',
    nome: 'Mesa A/B',
    position: [0.0, 1.92, 1.38],
    target: [0.0, 0.94, 0.16],
  },
  macro: {
    id: 'macro',
    nome: 'Macro',
    position: [0.42, 1.38, 0.95],
    target: [0.0, 0.96, -0.25],
  },
};

export const DEFAULT_PARAMS: SimulationParams = {
  force: 0.72,
  tension: 1.0,
  damping: 0.45,
  roughness: 0.55,
  cooldownMs: 120,
};

export const DEFAULT_AUDIO: AudioSettings = {
  muted: false,
  ambientVolume: 0.32,
  effectsVolume: 0.78,
};

export const STUDIO_BOUNDS = {
  minCameraY: 1.08,
  maxCameraY: 3.4,
  minDistance: 0.72,
  maxDistance: 4.1,
  minPolarAngle: 0.18,
  maxPolarAngle: Math.PI * 0.44,
  maxAzimuthAngle: Math.PI * 0.48,
  minAzimuthAngle: -Math.PI * 0.48,
};
