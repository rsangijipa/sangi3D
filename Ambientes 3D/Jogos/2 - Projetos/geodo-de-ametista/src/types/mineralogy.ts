export type MineralLayerId =
  | 'basalt'
  | 'celadonite'
  | 'agate'
  | 'chalcedony'
  | 'milky_quartz'
  | 'amethyst'
  | 'accessories';

export type ExplorationMode =
  | 'specimen'
  | 'section'
  | 'loupe'
  | 'geologic_time'
  | 'lighting_lab';

export type QualityTier = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityTier;

export type LightPresetId =
  | 'studio_neutral'
  | 'gallery_warm'
  | 'lab_cool'
  | 'dramatic_rim'
  | 'uv_chamber';

export type CutAxis = 'z' | 'x' | 'y' | 'oblique';

export type CameraViewId =
  | 'hero'
  | 'cavity'
  | 'rim_bands'
  | 'macro_crystals'
  | 'profile';

export type ActivePanelId =
  | 'none'
  | 'instruments'
  | 'layers'
  | 'fiche'
  | 'settings';

export interface MineralLayerInfo {
  id: MineralLayerId;
  order: number;
  name: string;
  subtitle: string;
  formula: string;
  crystalSystem: string;
  mohsHardness: string;
  refractiveIndex: string;
  luster: string;
  specificGravity: string;
  swatchHex: string;
  uvResponse: string;
  uvFluorescent: boolean;
  geologicalRole: string;
  opticalNotes: string;
  formationStage: number; // 1..5
}

export interface GeologicalStage {
  index: number; // 1..5
  title: string;
  shortTitle: string;
  timeSpan: string;
  temperature: string;
  range: [number, number]; // 0..1
  description: string;
  mineralHighlight: MineralLayerId;
}

export interface SpecimenPreset {
  id: string;
  catalogCode: string;
  name: string;
  provenance: string;
  seed: number;
  heightCm: number;
  widthCm: number;
  depthCm: number;
  massKg: number;
  violetHueShift: number; // -0.06..+0.06
  crystalDensity: number; // 0.75..1.25
  agateContrast: number; // 0.6..1.3
  cavityAspect: number; // vertical stretch
  notes: string;
}

export interface LightPresetConfig {
  id: LightPresetId;
  name: string;
  kelvin: number;
  keyIntensity: number;
  keyAzimuthDeg: number;
  keyElevationDeg: number;
  fillIntensity: number;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;
  bgColor: string;
  uvMode: boolean;
}

export interface GeodeDimensions {
  widthCm: number;
  heightCm: number;
  depthCm: number;
  crystalCount: number;
  accessoryCount: number;
  massKg: number;
}

export interface ScaleBarState {
  label: string;
  pixels: number;
  realCm: number;
}

export interface SelectedMineralDetail {
  layerId: MineralLayerId;
  instanceIndex?: number;
  crystalArchetype?: string;
  localPointCm?: { x: number; y: number; z: number };
  estimatedSizeMm?: number;
  isAccessoryCalcite?: boolean;
}

export interface GeodeEngineState {
  mode: ExplorationMode;
  seed: number;
  specimenPresetId: string;
  compareSeed: number;
  compareEnabled: boolean;

  // Instruments
  loupeEnabled: boolean;
  loupeZoom: number; // 2, 4, 8, 12
  rakingLightEnabled: boolean;
  transilluminationEnabled: boolean;
  transilluminationStrength: number; // 0..1
  uvLightEnabled: boolean;
  tweezersEnabled: boolean;
  rulerEnabled: boolean;

  // Cut plane
  cutEnabled: boolean;
  cutAxis: CutAxis;
  cutPosition: number; // -1..1
  cutInvert: boolean;

  // Geologic time
  geologicTime: number; // 0..1
  geologicPlaying: boolean;

  // Lighting
  lightPreset: LightPresetId;
  colorTempKelvin: number; // 2700..8500
  keyAngleDeg: number; // -180..180

  // Layers
  layerVisibility: Record<MineralLayerId, boolean>;
  isolatedLayer: MineralLayerId | null;
  explodeFactor: number; // 0..1

  // Quality & audio
  qualitySetting: QualitySetting;
  detectedQuality: QualityTier;
  activeQuality: QualityTier;
  audioEnabled: boolean;
  audioVolume: number; // 0..1
}
