export type QualityLevel = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityLevel;

export type ClimatePresetId =
  | 'amanhecer'
  | 'nevoeiro'
  | 'brisa'
  | 'chuva'
  | 'crepusculo';

export type ToolMode = 'explorar' | 'brisa' | 'construir';

export type CameraMode = 'caminhar' | 'orbita';

export type CraftType =
  | 'torii'
  | 'lanterna'
  | 'banco'
  | 'sino'
  | 'fonte'
  | 'passarela';

export type ViewpointId =
  | 'geral'
  | 'ponte'
  | 'trilha'
  | 'fonte'
  | 'copa';

export type PanelId = 'clima' | 'vistas' | 'ajustes' | null;

export interface ClimatePresetMeta {
  id: ClimatePresetId;
  label: string;
  subtitle: string;
  windBase: number;
  mistBase: number;
  sunElevation: number;
  rain: number;
}

export interface CraftCatalogItem {
  id: CraftType;
  label: string;
  hint: string;
  footprintRadius: number;
}

export interface ViewpointMeta {
  id: ViewpointId;
  label: string;
  subtitle: string;
}

export interface PlacedStructureInfo {
  id: string;
  type: CraftType;
  label: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  active: boolean;
}

export interface SceneSnapshot {
  loading: boolean;
  loadingProgress: number;
  loadingPhrase: string;
  contextLost: boolean;
  qualitySetting: QualitySetting;
  detectedQuality: QualityLevel;
  activeQuality: QualityLevel;
  climate: ClimatePresetId;
  windStrength: number;
  mistDensity: number;
  sunElevation: number;
  toolMode: ToolMode;
  cameraMode: CameraMode;
  activeCraft: CraftType;
  selectedStructure: PlacedStructureInfo | null;
  viewingFromStructure: boolean;
  placedCount: number;
  audioEnabled: boolean;
  audioVolume: number;
  reducedMotion: boolean;
  statusMessage: string;
  isOnBridge: boolean;
}

export const CLIMATE_PRESETS: ClimatePresetMeta[] = [
  {
    id: 'amanhecer',
    label: 'Amanhecer Dourado',
    subtitle: 'Raios rasantes sobre o orvalho',
    windBase: 0.38,
    mistBase: 0.55,
    sunElevation: 16,
    rain: 0,
  },
  {
    id: 'nevoeiro',
    label: 'Nevoeiro Matinal',
    subtitle: 'Névoa espessa sobre o córrego',
    windBase: 0.22,
    mistBase: 0.92,
    sunElevation: 12,
    rain: 0,
  },
  {
    id: 'brisa',
    label: 'Brisa Forte',
    subtitle: 'Rajadas ondulando os bambus',
    windBase: 0.85,
    mistBase: 0.28,
    sunElevation: 26,
    rain: 0,
  },
  {
    id: 'chuva',
    label: 'Chuva na Mata',
    subtitle: 'Garoa suave e folhas molhadas',
    windBase: 0.52,
    mistBase: 0.72,
    sunElevation: 20,
    rain: 1,
  },
  {
    id: 'crepusculo',
    label: 'Crepúsculo Sereno',
    subtitle: 'Lanternas acesas e vaga-lumes',
    windBase: 0.28,
    mistBase: 0.62,
    sunElevation: 5,
    rain: 0,
  },
];

export const CRAFT_CATALOG: CraftCatalogItem[] = [
  {
    id: 'torii',
    label: 'Portal de Bambu',
    hint: 'Arco amarrado com fibra natural',
    footprintRadius: 1.5,
  },
  {
    id: 'lanterna',
    label: 'Lanterna Artesanal',
    hint: 'Bambu vazado com chama morna',
    footprintRadius: 0.55,
  },
  {
    id: 'banco',
    label: 'Banco de Ripas',
    hint: 'Assento trançado à beira da trilha',
    footprintRadius: 0.95,
  },
  {
    id: 'sino',
    label: 'Sino de Vento',
    hint: 'Tubos ocos que ressoam na brisa',
    footprintRadius: 0.65,
  },
  {
    id: 'fonte',
    label: 'Shishi-Odoshi',
    hint: 'Bambu basculante com toque d’água',
    footprintRadius: 0.75,
  },
  {
    id: 'passarela',
    label: 'Passarela Curta',
    hint: 'Tablado amarrado para margens',
    footprintRadius: 1.35,
  },
];

export const VIEWPOINTS: ViewpointMeta[] = [
  { id: 'geral', label: 'Clareira do Amanhecer', subtitle: 'Vista ampla da floresta e ponte' },
  { id: 'ponte', label: 'Ponte do Córrego', subtitle: 'Travessia arqueada sobre as águas' },
  { id: 'trilha', label: 'Trilha de Pedras', subtitle: 'Caminho rente aos bambus altos' },
  { id: 'fonte', label: 'Recanto da Fonte', subtitle: 'Shishi-odoshi e lanterna de pedra' },
  { id: 'copa', label: 'Fachos na Copa', subtitle: 'Olhar para o céu entre os colmos' },
];
