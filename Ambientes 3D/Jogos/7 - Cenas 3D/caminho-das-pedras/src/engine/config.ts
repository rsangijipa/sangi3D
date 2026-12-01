import type {
  AudioSettings,
  CameraStationId,
  LightingPresetId,
  QualityProfileId,
  SimulationParams,
  StoneArchetype,
  StoneArchetypeId,
} from './types.ts';

export const EXPERIENCE_ID = 'sangi-123' as const;
export const SCHEMA_VERSION = 1 as const;
export const STORAGE_KEY = 'sangi-123:caminho-das-pedras:v1';
export const CONTROLS_COLLAPSED_KEY = 'ambientes:controles-recolhidos';

/** Raycast interaction layer for stones */
export const LAYER_INTERACTIVE = 1;

/** World-space bounds for valid stone placement */
export const WORKSPACE_BOUNDS = {
  minX: -4.2,
  maxX: 3.6,
  minZ: -2.4,
  maxZ: 2.4,
  minY: -0.25,
  maxY: 3.4,
  plinthCenter: [0, 0.16, 0] as const,
  plinthRadius: 1.08,
  shoreCenter: [-2.55, 0.08, 0.25] as const,
  shoreSize: [1.5, 0.2, 2.2] as const,
  waterLevelY: -0.18,
};

export const DEFAULT_SIMULATION_PARAMS: SimulationParams = {
  friction: 0.68,
  assistEnabled: true,
  precision: 'normal',
  gravity: 9.81,
  restitution: 0.04,
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  ambientEnabled: true,
  effectsEnabled: true,
  ambientVolume: 0.45,
  effectsVolume: 0.65,
};

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  description: string;
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  fogDensity: number;
  sunColorHex: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  rimColorHex: string;
  rimIntensity: number;
  exposure: number;
  lanternEmissive: number;
  waterTintHex: string;
  gradeWarmth: number;
  gradeContrast: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  manha: {
    id: 'manha',
    label: 'Manhã Clara',
    description: 'Luz fresca e oblíqua sobre o ribeirão',
    skyTopHex: '#8fb4c9',
    skyHorizonHex: '#e6dfd1',
    fogHex: '#dfd9cc',
    fogDensity: 0.026,
    sunColorHex: '#fff0d6',
    sunIntensity: 3.2,
    sunPosition: [7.5, 6.2, 4.8],
    hemiSkyHex: '#bdd4e3',
    hemiGroundHex: '#6b6457',
    hemiIntensity: 0.55,
    rimColorHex: '#dceaf2',
    rimIntensity: 0.65,
    exposure: 1.0,
    lanternEmissive: 0.35,
    waterTintHex: '#4f6d73',
    gradeWarmth: 0.03,
    gradeContrast: 1.03,
  },
  meio_dia: {
    id: 'meio_dia',
    label: 'Meio-Dia Sereno',
    description: 'Sol alto com sombras definidas nos seixos',
    skyTopHex: '#6e9ec2',
    skyHorizonHex: '#d9dfe0',
    fogHex: '#d3dbdc',
    fogDensity: 0.02,
    sunColorHex: '#fff8ec',
    sunIntensity: 3.6,
    sunPosition: [4.2, 10.5, 3.8],
    hemiSkyHex: '#b4d0e6',
    hemiGroundHex: '#736c5e',
    hemiIntensity: 0.62,
    rimColorHex: '#e8f1f5',
    rimIntensity: 0.5,
    exposure: 0.96,
    lanternEmissive: 0.15,
    waterTintHex: '#3f6770',
    gradeWarmth: 0.0,
    gradeContrast: 1.04,
  },
  entardecer: {
    id: 'entardecer',
    label: 'Entardecer',
    description: 'Raio dourado rasante e reflexos longos na água',
    skyTopHex: '#5a6e8a',
    skyHorizonHex: '#e6b180',
    fogHex: '#d7aa84',
    fogDensity: 0.03,
    sunColorHex: '#ffbe7d',
    sunIntensity: 3.5,
    sunPosition: [-8.5, 3.2, -3.6],
    hemiSkyHex: '#8ea2bc',
    hemiGroundHex: '#5c4b3c',
    hemiIntensity: 0.48,
    rimColorHex: '#ffd7a8',
    rimIntensity: 0.85,
    exposure: 1.04,
    lanternEmissive: 1.15,
    waterTintHex: '#4d5d63',
    gradeWarmth: 0.08,
    gradeContrast: 1.06,
  },
  crepusculo: {
    id: 'crepusculo',
    label: 'Crepúsculo',
    description: 'Luz azulada suave com lanterna de pedra acesa',
    skyTopHex: '#253247',
    skyHorizonHex: '#6d6b7a',
    fogHex: '#535666',
    fogDensity: 0.034,
    sunColorHex: '#a8bada',
    sunIntensity: 1.65,
    sunPosition: [-6.0, 4.5, -5.0],
    hemiSkyHex: '#51668a',
    hemiGroundHex: '#2d2b28',
    hemiIntensity: 0.5,
    rimColorHex: '#8ba4cc',
    rimIntensity: 0.6,
    exposure: 1.08,
    lanternEmissive: 2.2,
    waterTintHex: '#2a3b47',
    gradeWarmth: -0.02,
    gradeContrast: 1.07,
  },
};

export interface CameraStationConfig {
  id: CameraStationId;
  label: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_STATIONS: Record<CameraStationId, CameraStationConfig> = {
  geral: {
    id: 'geral',
    label: 'Visão Geral',
    description: 'Percurso completo: margem, plataforma e galeria',
    position: [-0.4, 2.35, 4.35],
    target: [-0.25, 0.35, 0.0],
  },
  margem: {
    id: 'margem',
    label: 'Margem',
    description: 'Banco de areia e seixos disponíveis para coleta',
    position: [-2.6, 1.55, 2.35],
    target: [-2.45, 0.14, 0.2],
  },
  plataforma: {
    id: 'plataforma',
    label: 'Plataforma',
    description: 'Enquadramento próximo da base de equilíbrio',
    position: [0.15, 1.18, 2.25],
    target: [0.0, 0.45, 0.0],
  },
  agua: {
    id: 'agua',
    label: 'Rente à Água',
    description: 'Observação contemplativa próxima ao espelho d’água',
    position: [1.7, 0.58, 2.1],
    target: [-0.15, 0.38, -0.1],
  },
  galeria: {
    id: 'galeria',
    label: 'Galeria',
    description: 'Pedestais de exposição e composições guardadas',
    position: [3.2, 1.7, 3.25],
    target: [3.35, 0.45, -0.25],
  },
};

export const STONE_ARCHETYPES: Record<StoneArchetypeId, StoneArchetype> = {
  base_arenito: {
    id: 'base_arenito',
    name: 'Base de Arenito',
    materialLabel: 'Arenito sedimentar',
    baseColorHex: '#9c8b76',
    veinColorHex: '#736452',
    roughness: 0.86,
    radii: [0.32, 0.11, 0.27],
    density: 2.35,
    flatness: 0.72,
    facetStrength: 0.12,
    asymmetry: 0.14,
  },
  laje_rio: {
    id: 'laje_rio',
    name: 'Laje de Rio',
    materialLabel: 'Ardósia fluvial',
    baseColorHex: '#596166',
    veinColorHex: '#3c4347',
    roughness: 0.72,
    radii: [0.25, 0.085, 0.21],
    density: 2.65,
    flatness: 0.78,
    facetStrength: 0.14,
    asymmetry: 0.16,
  },
  seixo_basalto: {
    id: 'seixo_basalto',
    name: 'Seixo de Basalto',
    materialLabel: 'Basalto escuro rolado',
    baseColorHex: '#3b4043',
    veinColorHex: '#25292b',
    roughness: 0.58,
    radii: [0.19, 0.115, 0.165],
    density: 2.85,
    flatness: 0.42,
    facetStrength: 0.06,
    asymmetry: 0.12,
  },
  cunha_granito: {
    id: 'cunha_granito',
    name: 'Cunha de Granito',
    materialLabel: 'Granito claro pontilhado',
    baseColorHex: '#8d8b84',
    veinColorHex: '#5b5954',
    roughness: 0.79,
    radii: [0.175, 0.125, 0.14],
    density: 2.7,
    flatness: 0.32,
    facetStrength: 0.24,
    asymmetry: 0.22,
  },
  disco_xisto: {
    id: 'disco_xisto',
    name: 'Disco de Xisto',
    materialLabel: 'Xisto acinzentado',
    baseColorHex: '#6c685e',
    veinColorHex: '#4b473f',
    roughness: 0.76,
    radii: [0.21, 0.072, 0.18],
    density: 2.58,
    flatness: 0.82,
    facetStrength: 0.1,
    asymmetry: 0.11,
  },
  pedra_quartzo: {
    id: 'pedra_quartzo',
    name: 'Seixo de Quartzo',
    materialLabel: 'Quartzo leitoso rolado',
    baseColorHex: '#cfc7b9',
    veinColorHex: '#a39988',
    roughness: 0.48,
    radii: [0.135, 0.095, 0.118],
    density: 2.62,
    flatness: 0.26,
    facetStrength: 0.07,
    asymmetry: 0.14,
  },
};

export const QUALITY_PROFILE_SPECS: Record<
  QualityProfileId,
  {
    label: string;
    pixelRatioCap: number;
    maxPixelBudget: number;
    msaaSamples: number;
    shadowsEnabled: boolean;
    shadowMapSize: number;
    postProcessing: boolean;
    bloomEnabled: boolean;
    waterReflections: boolean;
    particleMultiplier: number;
  }
> = {
  economico: {
    label: 'Econômico',
    pixelRatioCap: 1.0,
    maxPixelBudget: 550_000,
    msaaSamples: 0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    postProcessing: false,
    bloomEnabled: false,
    waterReflections: false,
    particleMultiplier: 0.35,
  },
  equilibrado: {
    label: 'Equilibrado',
    pixelRatioCap: 1.35,
    maxPixelBudget: 1_150_000,
    msaaSamples: 2,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    postProcessing: true,
    bloomEnabled: false,
    waterReflections: true,
    particleMultiplier: 0.65,
  },
  alto: {
    label: 'Alto',
    pixelRatioCap: 1.75,
    maxPixelBudget: 2_200_000,
    msaaSamples: 2,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    postProcessing: true,
    bloomEnabled: true,
    waterReflections: true,
    particleMultiplier: 1.0,
  },
  cinematografico: {
    label: 'Cinematográfico',
    pixelRatioCap: 2.0,
    maxPixelBudget: 3_600_000,
    msaaSamples: 4,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    postProcessing: true,
    bloomEnabled: true,
    waterReflections: true,
    particleMultiplier: 1.2,
  },
};
