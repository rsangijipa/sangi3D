export type CloudTool = 'juntar' | 'esticar' | 'modelar' | 'separar';

export type CloudShapeId =
  | 'cumulus'
  | 'coracao'
  | 'baleia'
  | 'castelo'
  | 'estrela'
  | 'coelho'
  | 'arco';

export type WeatherPresetId = 'manha' | 'pordosol' | 'noite' | 'brisa';

export type CameraViewId = 'geral' | 'plataforma' | 'rente' | 'alto';

export type QualityTier = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityTier;

export type ParticleDensity = 'normal' | 'reduzidas' | 'minimas';

export interface SensorySettings {
  ambienceVolume: number; // 0..1
  sfxVolume: number; // 0..1
  voiceEnabled: boolean;
  brightness: number; // 0.55..1.20
  particles: ParticleDensity;
  reducedMotion: boolean;
  contemplative: boolean;
  quality: QualitySetting;
}

export interface CloudTintOption {
  id: string;
  label: string;
  hex: string;
  swatch: string;
}

export const CLOUD_TINTS: CloudTintOption[] = [
  { id: 'branco', label: 'Branco Nuvem', hex: '#ffffff', swatch: '#f8fafc' },
  { id: 'aurora', label: 'Rosa Aurora', hex: '#ffe3ec', swatch: '#fbcfe8' },
  { id: 'sol', label: 'Dourado Sol', hex: '#fff0d1', swatch: '#fde68a' },
  { id: 'lavanda', label: 'Lavanda Brisa', hex: '#ebe4ff', swatch: '#ddd6fe' },
  { id: 'sereno', label: 'Azul Sereno', hex: '#dff2ff', swatch: '#bae6fd' },
];

export interface CloudShapeInfo {
  id: CloudShapeId;
  label: string;
  hint: string;
}

export const CLOUD_SHAPES: CloudShapeInfo[] = [
  { id: 'cumulus', label: 'Fofa', hint: 'Nuvem macia e arredondada' },
  { id: 'coracao', label: 'Coração', hint: 'Nuvem em forma de coração' },
  { id: 'baleia', label: 'Baleia', hint: 'Baleia gentil nadando no céu' },
  { id: 'castelo', label: 'Castelo', hint: 'Castelo macio com três torres' },
  { id: 'estrela', label: 'Estrela', hint: 'Estrela gordinha nas alturas' },
  { id: 'coelho', label: 'Coelho', hint: 'Coelhinho com orelhas fofas' },
  { id: 'arco', label: 'Arco', hint: 'Ponte de nuvem em arco' },
];

export interface WeatherPresetInfo {
  id: WeatherPresetId;
  label: string;
  description: string;
}

export const WEATHER_PRESETS: WeatherPresetInfo[] = [
  { id: 'manha', label: 'Manhã Clara', description: 'Sol suave e céu aberto' },
  { id: 'pordosol', label: 'Pôr do Sol', description: 'Luz dourada e lanternas acesas' },
  { id: 'noite', label: 'Noite Serena', description: 'Luar calmo, estrelas e vagalumes' },
  { id: 'brisa', label: 'Brisa Suave', description: 'Névoa pastel bem delicada' },
];

export interface CameraViewInfo {
  id: CameraViewId;
  label: string;
}

export const CAMERA_VIEWS: CameraViewInfo[] = [
  { id: 'geral', label: 'Vista Geral' },
  { id: 'plataforma', label: 'Plataforma' },
  { id: 'rente', label: 'Rente às Nuvens' },
  { id: 'alto', label: 'Do Alto' },
];

export interface SelectedCloudSummary {
  id: string;
  shapeId: CloudShapeId;
  tintHex: string;
  scale: number;
}

export interface EngineCallbacks {
  onStatus: (message: string, speak?: boolean) => void;
  onSelectionChange: (selected: SelectedCloudSummary | null) => void;
  onCloudCountChange: (count: number) => void;
  onUndoAvailableChange: (canUndo: boolean) => void;
  onDetectedQuality: (tier: QualityTier) => void;
  onLoadProgress: (progress: number, phrase: string) => void;
  onReady: () => void;
  onContextLost: () => void;
  onCloudPovChange: (active: boolean) => void;
}
