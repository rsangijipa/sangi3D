export type QualityTier = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityTier;

export type InteractionMode = 'pluck' | 'rupture';

export type LightingPresetId = 'amanhecer' | 'nevoa' | 'manha';

export type CameraPresetId = 'editorial' | 'nucleo' | 'ancoragem' | 'contraluz';

export type ActivePanel = 'cameras' | 'ajustes' | 'notas' | null;

export interface WebMetrics {
  intactStrands: number;
  totalStrands: number;
  rupturedStrands: number;
  peakTension: number; // normalized 0..2+
  avgVibration: number; // 0..1
}

export interface ExperienceStateSnapshot {
  windStrength: number; // 0..1
  mode: InteractionMode;
  showTension: boolean;
  showDew: boolean;
  lightingPreset: LightingPresetId;
  cameraPreset: CameraPresetId;
  paused: boolean;
  reducedMotion: boolean;
  contemplative: boolean;
  qualitySetting: QualitySetting;
  activeQuality: QualityTier;
  detectedQuality: QualityTier;
  isSoftwareGl: boolean;
  audioEnabled: boolean;
  audioVolume: number;
  metrics: WebMetrics;
  statusMessage: string;
}

export interface CameraViewSpec {
  id: CameraPresetId;
  label: string;
  shortcut: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const CAMERA_PRESETS: CameraViewSpec[] = [
  {
    id: 'editorial',
    label: 'Enquadramento Editorial',
    shortcut: '1',
    description: 'Plano geral ao amanhecer com contraluz suave entre os dois ramos.',
    position: [0.34, 0.14, 2.75],
    target: [0.02, 0.04, 0.0],
    fov: 38,
  },
  {
    id: 'nucleo',
    label: 'Núcleo e Espiral',
    shortcut: '2',
    description: 'Aproximação macro das junções entre raios estruturais e espiral pegajosa.',
    position: [-0.22, 0.24, 1.08],
    target: [0.0, 0.11, 0.02],
    fov: 34,
  },
  {
    id: 'ancoragem',
    label: 'Ancoragem no Ramo',
    shortcut: '3',
    description: 'Detalhe dos pontos de fixação da seda na casca úmida do ramo esquerdo.',
    position: [-0.72, 0.62, 1.05],
    target: [-1.06, 0.56, -0.02],
    fov: 35,
  },
  {
    id: 'contraluz',
    label: 'Contraluz Rasante',
    shortcut: '4',
    description: 'Ângulo lateral baixo que revela o reflexo anisotrópico da seda e o orvalho.',
    position: [1.58, -0.18, 1.52],
    target: [-0.04, 0.08, 0.0],
    fov: 36,
  },
];

export interface LightingPresetMeta {
  id: LightingPresetId;
  label: string;
  description: string;
}

export const LIGHTING_PRESETS: LightingPresetMeta[] = [
  {
    id: 'amanhecer',
    label: 'Amanhecer',
    description: 'Sol rasante dourado em contraluz e sombras frias de orvalho.',
  },
  {
    id: 'nevoa',
    label: 'Névoa Azul',
    description: 'Luz difusa antes do sol subir, com brilhos prateados sutis.',
  },
  {
    id: 'manha',
    label: 'Manhã Clara',
    description: 'Sol mais alto atravessando a folhagem com contraste nítido.',
  },
];
