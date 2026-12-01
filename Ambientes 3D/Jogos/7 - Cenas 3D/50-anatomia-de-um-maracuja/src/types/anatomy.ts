export type ToolMode = 'abrir' | 'separar' | 'macro';

export type LightingPresetId = 'estudio' | 'transiluminacao' | 'rasante' | 'clinica';

export type CameraPresetId = 'editorial' | 'corte' | 'polpa' | 'semente' | 'casca';

export type QualityTier = 'cinema' | 'equilibrada' | 'leve';

export type QualityPreference = 'auto' | QualityTier;

export type PanelId = 'iluminacao' | 'anatomia' | 'ajustes' | null;

export type AnatomicalLayerId =
  | 'exocarpo'
  | 'mesocarpo'
  | 'endocarpo'
  | 'arilo'
  | 'semente'
  | 'pedunculo';

export interface AnatomicalLayerInfo {
  id: AnatomicalLayerId;
  name: string;
  botanicalTerm: string;
  thicknessOrSize: string;
  description: string;
  opticalNote: string;
  cameraPreset: CameraPresetId;
  requiresOpen: boolean;
}

export interface LightingPresetInfo {
  id: LightingPresetId;
  label: string;
  shortLabel: string;
  summary: string;
  purpose: string;
}

export interface CameraPresetInfo {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface SceneSnapshot {
  tool: ToolMode;
  openProgress: number; // 0 = fechado, 1 = aberto
  leftHalfSpin: number; // radianos
  rightHalfSpin: number; // radianos
  separatedCount: number;
  totalClusters: number;
  seedIsolated: boolean;
  seedMucilageVisible: boolean;
  lightingPreset: LightingPresetId;
  cameraPreset: CameraPresetId;
  activeLayer: AnatomicalLayerId | null;
  qualityPreference: QualityPreference;
  effectiveQuality: QualityTier;
  detectedQuality: QualityTier;
  isSoftwareGl: boolean;
  contemplativeMode: boolean;
  paused: boolean;
  reducedMotion: boolean;
  audioEnabled: boolean;
  audioVolume: number;
  statusMessage: string;
  contextLost: boolean;
  loadingProgress: number;
  loadingPhrase: string;
  ready: boolean;
}

export const ANATOMICAL_LAYERS: AnatomicalLayerInfo[] = [
  {
    id: 'exocarpo',
    name: 'Casca porosa',
    botanicalTerm: 'Exocarpo (epicarpo)',
    thicknessOrSize: '0,6 – 1,1 mm',
    description:
      'Camada externa amarela-dourada de textura cerosa e micro-porosa, marcada por lenticelas escuras e leves irregularidades naturais da maturação.',
    opticalNote: 'Rugosidade moderada com fina película cerosa natural; observe melhor em Luz Rasante.',
    cameraPreset: 'casca',
    requiresOpen: false,
  },
  {
    id: 'mesocarpo',
    name: 'Camada branca interna',
    botanicalTerm: 'Mesocarpo esponjoso (albedo)',
    thicknessOrSize: '4,5 – 6,5 mm',
    description:
      'Tecido parenquimático esbranquiçado, aerado e rico em pectina, com transição levemente creme-rosada próxima à casca externa.',
    opticalNote: 'Superfície difusa e fibrosa sem brilho plástico, absorvendo luz para contrastar com a polpa.',
    cameraPreset: 'corte',
    requiresOpen: true,
  },
  {
    id: 'endocarpo',
    name: 'Membrana e placentação',
    botanicalTerm: 'Endocarpo tricarpelar',
    thicknessOrSize: '0,2 – 0,4 mm',
    description:
      'Película interna acetinada que reveste a cavidade oca e sustenta três cordões placentários parietais aos quais os funículos se fixam.',
    opticalNote: 'Brilho úmido suave nas paredes internas onde o suco se acumula por capilaridade.',
    cameraPreset: 'corte',
    requiresOpen: true,
  },
  {
    id: 'arilo',
    name: 'Bolsas de polpa translúcida',
    botanicalTerm: 'Arilo mucilaginoso',
    thicknessOrSize: '8 – 11 mm por bolsa',
    description:
      'Envoltório gelatinoso rico em carotenoides e compostos aromáticos que recobre cada semente individualmente em cachos adensados.',
    opticalNote:
      'Refração aproximada e espalhamento subsuperficial âmbar; alterne para Transiluminação para evidenciar a translucidez.',
    cameraPreset: 'polpa',
    requiresOpen: true,
  },
  {
    id: 'semente',
    name: 'Semente escura e úmida',
    botanicalTerm: 'Testa foveolada esclerificada',
    thicknessOrSize: '5,2 × 3,8 mm',
    description:
      'Semente oval-achatada de coloração marrom-escura quase negra, com micro-cavidades reticuladas (fovéolas) visíveis sob inspeção macro.',
    opticalNote: 'Película de mucilagem sobre a testa cria reflexos especulares nítidos sobre a micro-textura.',
    cameraPreset: 'semente',
    requiresOpen: true,
  },
  {
    id: 'pedunculo',
    name: 'Pedúnculo e cálice',
    botanicalTerm: 'Haste floral e sépalas persistentes',
    thicknessOrSize: '12 – 18 mm',
    description:
      'Remanescente lenhoso do pedúnculo cercado por brácteas e sépalas desidratadas na região apical do fruto maduro.',
    opticalNote: 'Fibras vegetais secas de alta rugosidade em contraste com a turgidez da casca.',
    cameraPreset: 'casca',
    requiresOpen: false,
  },
];

export const LIGHTING_PRESETS: LightingPresetInfo[] = [
  {
    id: 'estudio',
    label: 'Estúdio natural',
    shortLabel: 'Estúdio',
    summary: 'Luz de janela lateral quente com preenchimento frio de bancada.',
    purpose: 'Enquadramento editorial equilibrado para leitura geral de cor e volume.',
  },
  {
    id: 'transiluminacao',
    label: 'Transiluminação',
    shortLabel: 'Contra-luz',
    summary: 'Contra-luz âmbar intensa atrás das metades abertas com frente suave.',
    purpose: 'Evidencia transparência, espalhamento interno da mucilagem e silhueta das sementes.',
  },
  {
    id: 'rasante',
    label: 'Luz rasante',
    shortLabel: 'Rasante',
    summary: 'Feixe lateral de baixa elevação para micro-relevo e relevo tátil.',
    purpose: 'Destaca poros da casca, fibras do albedo, fovéolas da semente e veios da tábua.',
  },
  {
    id: 'clinica',
    label: 'Bancada clínica',
    shortLabel: 'Clínica',
    summary: 'Iluminação neutra de laboratório alimentar (5800 K) de alto contraste.',
    purpose: 'Inspeção colorimétrica fiel das camadas do pericarpo e da polpa.',
  },
];

export const CAMERA_PRESETS: CameraPresetInfo[] = [
  {
    id: 'editorial',
    label: 'Vista editorial',
    shortLabel: 'Editorial',
    description: 'Enquadramento fotográfico principal sobre a tábua de carvalho claro.',
  },
  {
    id: 'corte',
    label: 'Corte transversal',
    shortLabel: 'Corte',
    description: 'Leitura direta das camadas: exocarpo, mesocarpo branco e cavidade.',
  },
  {
    id: 'polpa',
    label: 'Macro: polpa',
    shortLabel: 'Polpa',
    description: 'Aproximação das bolsas de mucilagem translúcida e sementes internas.',
  },
  {
    id: 'semente',
    label: 'Macro: semente',
    shortLabel: 'Semente',
    description: 'Foco de bancada sobre a semente isolada e a placa de vidro de relógio.',
  },
  {
    id: 'casca',
    label: 'Macro: casca',
    shortLabel: 'Casca',
    description: 'Detalhe da superfície porosa, manchas de maturação e pedúnculo.',
  },
];
