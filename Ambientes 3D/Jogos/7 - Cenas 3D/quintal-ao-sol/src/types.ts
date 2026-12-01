export type QualityLevel = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityLevel;

export type LightPreset = 'manha' | 'sol_pleno' | 'fim_de_tarde';
export type WindLevel = 'brisa' | 'vento_suave' | 'rajada';
export type ToolMode = 'pendurar' | 'pregador' | 'recolher' | 'observar';
export type CameraPreset = 'geral' | 'varal' | 'cestos' | 'detalhe';
export type PanelId = 'clima' | 'cesto' | 'ajustes' | null;

export type GarmentKind =
  | 'camiseta'
  | 'vestido'
  | 'calca'
  | 'toalha'
  | 'lencol'
  | 'meias'
  | 'avental'
  | 'camisa';

export type GarmentPattern =
  | 'stripes'
  | 'floral'
  | 'denim'
  | 'terry'
  | 'linen'
  | 'polka'
  | 'gingham'
  | 'soft_plaid';

export type GarmentLocation = 'wet_basket' | 'line' | 'clean_basket';

export interface ClothespinColorOption {
  id: string;
  name: string;
  hex: string;
}

export const CLOTHESPIN_COLORS: ClothespinColorOption[] = [
  { id: 'coral', name: 'Coral', hex: '#e26c52' },
  { id: 'sol', name: 'Amarelo Sol', hex: '#e6b843' },
  { id: 'ceu', name: 'Azul Céu', hex: '#4f90b8' },
  { id: 'menta', name: 'Verde Menta', hex: '#5da67c' },
  { id: 'lavanda', name: 'Lavanda', hex: '#9c7eb8' },
  { id: 'madeira', name: 'Madeira Natural', hex: '#c89b6e' },
];

export interface GarmentBlueprint {
  id: string;
  name: string;
  kind: GarmentKind;
  pattern: GarmentPattern;
  primaryColor: string;
  secondaryColor: string;
  width: number;
  height: number;
  dryRate: number; // relative drying speed
  defaultPins: number; // max 2
}

export const GARMENT_BLUEPRINTS: GarmentBlueprint[] = [
  {
    id: 'camiseta-listrada',
    name: 'Camiseta Listrada',
    kind: 'camiseta',
    pattern: 'stripes',
    primaryColor: '#4a7fa3',
    secondaryColor: '#f5efe4',
    width: 0.72,
    height: 0.78,
    dryRate: 1.05,
    defaultPins: 2,
  },
  {
    id: 'vestido-floral',
    name: 'Vestido de Verão',
    kind: 'vestido',
    pattern: 'floral',
    primaryColor: '#e59a7b',
    secondaryColor: '#fff5dc',
    width: 0.76,
    height: 0.96,
    dryRate: 1.0,
    defaultPins: 2,
  },
  {
    id: 'toalha-felpuda',
    name: 'Toalha Felpuda',
    kind: 'toalha',
    pattern: 'terry',
    primaryColor: '#6ca384',
    secondaryColor: '#e9f2ea',
    width: 0.68,
    height: 0.92,
    dryRate: 0.78,
    defaultPins: 2,
  },
  {
    id: 'lencol-linho',
    name: 'Lençol de Linho',
    kind: 'lencol',
    pattern: 'linen',
    primaryColor: '#f2eadc',
    secondaryColor: '#d7c8b2',
    width: 1.06,
    height: 1.05,
    dryRate: 0.92,
    defaultPins: 2,
  },
  {
    id: 'calca-sarja',
    name: 'Calça Jeans Clara',
    kind: 'calca',
    pattern: 'denim',
    primaryColor: '#5c7896',
    secondaryColor: '#8ba4bd',
    width: 0.64,
    height: 0.98,
    dryRate: 0.72,
    defaultPins: 2,
  },
  {
    id: 'avental-xadrez',
    name: 'Avental Xadrez',
    kind: 'avental',
    pattern: 'gingham',
    primaryColor: '#d9705b',
    secondaryColor: '#faf3e6',
    width: 0.66,
    height: 0.84,
    dryRate: 1.1,
    defaultPins: 2,
  },
  {
    id: 'meias-bolinhas',
    name: 'Par de Meias',
    kind: 'meias',
    pattern: 'polka',
    primaryColor: '#e4b34c',
    secondaryColor: '#fff8ea',
    width: 0.44,
    height: 0.56,
    dryRate: 1.35,
    defaultPins: 1,
  },
  {
    id: 'camisa-algodao',
    name: 'Camisa de Algodão',
    kind: 'camisa',
    pattern: 'soft_plaid',
    primaryColor: '#8d9ec6',
    secondaryColor: '#f4efe6',
    width: 0.78,
    height: 0.86,
    dryRate: 0.95,
    defaultPins: 2,
  },
];

export interface PinAttachment {
  slot: 0 | 1; // 0 = left corner, 1 = right corner
  colorId: string;
}

export interface GarmentState {
  id: string;
  name: string;
  kind: GarmentKind;
  primaryColor: string;
  secondaryColor: string;
  location: GarmentLocation;
  lineIndex: number | null; // 0 = front line, 1 = back line
  slotIndex: number | null; // 0..3 along line
  wetness: number; // 1 = wet, 0 = dry
  pins: PinAttachment[];
}

export interface SensorySettings {
  masterVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  voiceGuidance: boolean;
  lightIntensity: number; // 0.65..1.25
  reducedParticles: boolean;
  reducedMotion: boolean;
  contemplativeMode: boolean;
}

export interface EngineSnapshot {
  garments: GarmentState[];
  selectedGarmentId: string | null;
  activeTool: ToolMode;
  selectedPinColorId: string;
  lightPreset: LightPreset;
  windLevel: WindLevel;
  cameraPreset: CameraPreset;
  canUndo: boolean;
  qualitySetting: QualitySetting;
  activeQuality: QualityLevel;
  detectedQuality: QualityLevel;
  statusMessage: string;
  isPaused: boolean;
  contextLost: boolean;
}
