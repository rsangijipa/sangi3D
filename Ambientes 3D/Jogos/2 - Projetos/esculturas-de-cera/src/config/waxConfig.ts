import type {
  AssetManifestEntry,
  LightingPresetId,
  MoldId,
  MoldSpec,
  PigmentSpec,
  QualityTier,
  StationId,
} from '../types/wax';

export const EXPERIENCE_ID = 'sangi-079' as const;
export const SCHEMA_VERSION = 1 as const;

export const SIM_PARAMS = {
  ambientTempC: 22,
  minTempC: 14,
  maxTempC: 120,
  meltThresholdC: 52,
  softenThresholdC: 40,
  coolerTargetC: 16,
  initialCrucibleVolumeMl: 160,
  maxCrucibleVolumeMl: 200,
  pourRateMlPerSec: 28,
  heatRateCPerSec: 18,
  coolRateCPerSec: 20,
  ambientCoolRateCPerSec: 2.2,
  sculptSlumpRateHot: 1.8,
  fixedStepSec: 1 / 60,
} as const;

export const MOLD_CATALOG: Record<MoldId, MoldSpec> = {
  cilindro: {
    id: 'cilindro',
    name: 'Pilar Canelado',
    subtitle: 'Vela arquitetônica clássica',
    capacityMl: 100,
    heightM: 0.34,
    baseRadiusM: 0.115,
  },
  anfora: {
    id: 'anfora',
    name: 'Ânfora Torneada',
    subtitle: 'Perfil sinuoso de ateliê',
    capacityMl: 120,
    heightM: 0.36,
    baseRadiusM: 0.125,
  },
  busto: {
    id: 'busto',
    name: 'Forma Orgânica',
    subtitle: 'Silhueta escultórica fluida',
    capacityMl: 110,
    heightM: 0.35,
    baseRadiusM: 0.12,
  },
  pedra: {
    id: 'pedra',
    name: 'Totem de Seixos',
    subtitle: 'Camadas suaves empilhadas',
    capacityMl: 90,
    heightM: 0.32,
    baseRadiusM: 0.115,
  },
};

export const PIGMENT_CATALOG: PigmentSpec[] = [
  {
    id: 'mel',
    name: 'Mel Âmbar',
    hex: '#d99a3e',
    roughnessOffset: 0.0,
    description: 'Cera de abelha natural dourada com brilho acetinado.',
  },
  {
    id: 'marfim',
    name: 'Marfim Cru',
    hex: '#e8dec8',
    roughnessOffset: 0.06,
    description: 'Parafina fosca neutra para realçar sulcos e luz.',
  },
  {
    id: 'terracota',
    name: 'Terracota Fosca',
    hex: '#b95c41',
    roughnessOffset: 0.08,
    description: 'Pigmento mineral argiloso com acabamento aveludado.',
  },
  {
    id: 'salvia',
    name: 'Sálvia Silvestre',
    hex: '#6d826c',
    roughnessOffset: 0.05,
    description: 'Verde botânico suave inspirado em ervas secas.',
  },
  {
    id: 'cobalto',
    name: 'Índigo Profundo',
    hex: '#3b536b',
    roughnessOffset: 0.04,
    description: 'Azul mineral denso para contrastes de pátina.',
  },
  {
    id: 'carvao',
    name: 'Carvão Mineral',
    hex: '#35312e',
    roughnessOffset: 0.1,
    description: 'Grafite fosco para sombreado e detalhes gravados.',
  },
];

export interface CameraPreset {
  id: StationId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  minDistance: number;
  maxDistance: number;
}

export const CAMERA_PRESETS: Record<StationId, CameraPreset> = {
  geral: {
    id: 'geral',
    label: 'Vista Geral',
    position: [0.05, 1.38, 2.35],
    target: [0, 0.24, 0.05],
    minDistance: 0.7,
    maxDistance: 3.8,
  },
  bancada: {
    id: 'bancada',
    label: 'Aquecedor',
    position: [-1.05, 0.92, 1.25],
    target: [-1.05, 0.22, 0.05],
    minDistance: 0.55,
    maxDistance: 2.6,
  },
  molde: {
    id: 'molde',
    label: 'Molde',
    position: [0.0, 0.88, 1.18],
    target: [0.0, 0.24, 0.05],
    minDistance: 0.5,
    maxDistance: 2.5,
  },
  resfriador: {
    id: 'resfriador',
    label: 'Resfriador',
    position: [1.05, 0.92, 1.25],
    target: [1.05, 0.22, 0.05],
    minDistance: 0.55,
    maxDistance: 2.6,
  },
  macro: {
    id: 'macro',
    label: 'Detalhe Macro',
    position: [0.18, 0.56, 0.72],
    target: [0.0, 0.23, 0.05],
    minDistance: 0.42,
    maxDistance: 1.6,
  },
};

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  bgHex: string;
  fogHex: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  lampColor: string;
  lampIntensity: number;
  beamOpacity: number;
  exposure: number;
  gradeGain: [number, number, number];
  gradeSaturation: number;
  gradeContrast: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  dourada: {
    id: 'dourada',
    label: 'Luz Quente do Ateliê',
    bgHex: '#1f1813',
    fogHex: '#231b15',
    fogDensity: 0.07,
    keyColor: '#ffd49e',
    keyIntensity: 4.4,
    keyPos: [-3.2, 3.6, 2.1],
    hemiSky: '#8ba4b8',
    hemiGround: '#3d2a1d',
    hemiIntensity: 0.52,
    lampColor: '#ffbe73',
    lampIntensity: 2.6,
    beamOpacity: 0.14,
    exposure: 1.05,
    gradeGain: [1.03, 1.0, 0.96],
    gradeSaturation: 1.06,
    gradeContrast: 1.05,
  },
  manha: {
    id: 'manha',
    label: 'Manhã Clara',
    bgHex: '#252627',
    fogHex: '#28292b',
    fogDensity: 0.055,
    keyColor: '#fff3e0',
    keyIntensity: 3.8,
    keyPos: [-2.8, 4.2, 2.4],
    hemiSky: '#c7d8e8',
    hemiGround: '#4a3d33',
    hemiIntensity: 0.72,
    lampColor: '#ffd8a8',
    lampIntensity: 1.4,
    beamOpacity: 0.09,
    exposure: 1.0,
    gradeGain: [1.0, 1.01, 1.02],
    gradeSaturation: 1.0,
    gradeContrast: 1.02,
  },
  noturno: {
    id: 'noturno',
    label: 'Vigília Noturna',
    bgHex: '#100e0d',
    fogHex: '#12100f',
    fogDensity: 0.085,
    keyColor: '#7a95b8',
    keyIntensity: 1.35,
    keyPos: [-3.0, 3.4, 1.8],
    hemiSky: '#3b4a62',
    hemiGround: '#241a13',
    hemiIntensity: 0.36,
    lampColor: '#ffb35c',
    lampIntensity: 4.2,
    beamOpacity: 0.04,
    exposure: 1.08,
    gradeGain: [1.02, 0.98, 0.95],
    gradeSaturation: 1.04,
    gradeContrast: 1.08,
  },
};

export interface QualityProfileConfig {
  tier: QualityTier;
  label: string;
  pixelBudgetMp: number;
  maxPixelRatio: number;
  msaaSamples: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  useComposer: boolean;
  useAO: boolean;
  useChromaticAberration: boolean;
  useRectLight: boolean;
  particleMultiplier: number;
  textureSize: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfileConfig> = {
  economico: {
    tier: 'economico',
    label: 'Econômico',
    pixelBudgetMp: 0.55,
    maxPixelRatio: 1.0,
    msaaSamples: 0,
    shadowMapSize: 512,
    shadowsEnabled: false,
    useComposer: false,
    useAO: false,
    useChromaticAberration: false,
    useRectLight: false,
    particleMultiplier: 0.35,
    textureSize: 256,
  },
  equilibrado: {
    tier: 'equilibrado',
    label: 'Equilibrado',
    pixelBudgetMp: 1.15,
    maxPixelRatio: 1.5,
    msaaSamples: 2,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    useComposer: true,
    useAO: false,
    useChromaticAberration: false,
    useRectLight: false,
    particleMultiplier: 0.65,
    textureSize: 512,
  },
  alto: {
    tier: 'alto',
    label: 'Alto',
    pixelBudgetMp: 2.2,
    maxPixelRatio: 1.75,
    msaaSamples: 4,
    shadowMapSize: 1536,
    shadowsEnabled: true,
    useComposer: true,
    useAO: false,
    useChromaticAberration: false,
    useRectLight: true,
    particleMultiplier: 0.85,
    textureSize: 512,
  },
  cinematografico: {
    tier: 'cinematografico',
    label: 'Cinematográfico',
    pixelBudgetMp: 3.6,
    maxPixelRatio: 2.0,
    msaaSamples: 4,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    useComposer: true,
    useAO: true,
    useChromaticAberration: true,
    useRectLight: true,
    particleMultiplier: 1.0,
    textureSize: 1024,
  },
};

export const GUIDED_STEPS = [
  {
    id: 'heat',
    title: '1. Derreter a cera no cadinho',
    description:
      'Aumente o calor virtual acima de 52 °C até a cera perder o aspecto fosco e ficar líquida.',
  },
  {
    id: 'pour',
    title: '2. Despejar no molde selecionado',
    description:
      'Com a cera fluida, despeje no molde até atingir a capacidade desejada. O molde bloqueia excesso.',
  },
  {
    id: 'cool',
    title: '3. Resfriar e desenformar',
    description:
      'Ative o resfriador virtual abaixo de 52 °C para solidificar a forma e abra o molde.',
  },
  {
    id: 'sculpt',
    title: '4. Moldar e pintar a superfície',
    description:
      'Entalhe sulcos, acrescente relevo ou aplique pigmentos diretamente sobre a cera sólida.',
  },
] as const;

export const ASSET_MANIFEST: AssetManifestEntry[] = [
  {
    id: 'env-studio-shell',
    name: 'Sala do Ateliê e Janela em Arco',
    category: 'estrutural',
    dimensionsM: '6.4 × 3.2 × 5.2 m',
    material: 'Gesso fosco + madeira de demolição PBR',
    origin: 'Procedural TypeScript (Three.js r187)',
    collider: 'Limites de órbita da câmera',
    lod: 'Estático único',
    initialState: 'Fixo',
  },
  {
    id: 'prop-workbench',
    name: 'Bancada de Carvalho Maciço',
    category: 'estrutural',
    dimensionsM: '3.8 × 0.85 × 1.35 m',
    material: 'Carvalho oleado fosco (roughness 0.78)',
    origin: 'Procedural RoundedBox + normal procedural',
    collider: 'Plano de apoio Y = 0.0 m',
    lod: 'Estático único',
    initialState: 'Fixo',
  },
  {
    id: 'station-burner-crucible',
    name: 'Estação 1 — Aquecedor e Cadinho de Cobre',
    category: 'funcional',
    dimensionsM: '0.46 × 0.44 × 0.46 m',
    material: 'Cobre martelado, latão e cera dinâmica',
    origin: 'Procedural LatheGeometry + TubeGeometry',
    collider: 'Layer 1 proxy cilíndrico',
    lod: 'Único (malha de cera dinâmica 32×12)',
    initialState: '24 °C (cera sólida, 160 ml)',
  },
  {
    id: 'station-mold-turntable',
    name: 'Estação 2 — Prato Giratório e Molde Bipartido',
    category: 'funcional',
    dimensionsM: '0.52 × 0.48 × 0.52 m',
    material: 'Carvalho escuro, latão e silicone fosco',
    origin: 'Procedural Lathe + 4 perfis paramétricos',
    collider: 'Layer 1 malha escultórica + proxy',
    lod: 'Malha deformável 48×36 vértices',
    initialState: 'Molde fechado, 0 ml',
  },
  {
    id: 'wax-sculpture-mesh',
    name: 'Escultura de Cera Deformável',
    category: 'funcional',
    dimensionsM: '0.24 × 0.35 × 0.24 m',
    material: 'MeshPhysicalMaterial (cera fosca/fundida + cores por vértice)',
    origin: 'BufferGeometry paramétrica indexada',
    collider: 'Raycast direto na superfície (Layer 1)',
    lod: '48×36 segmentos com normais diferenciais locais',
    initialState: 'Aguardando preenchimento',
  },
  {
    id: 'station-cooler-chamber',
    name: 'Estação 3 — Resfriador Virtual',
    category: 'funcional',
    dimensionsM: '0.48 × 0.52 × 0.48 m',
    material: 'Alabastro fosco, cobre escovado e névoa fria',
    origin: 'Procedural Lathe + partículas GPU',
    collider: 'Layer 1 proxy cilíndrico',
    lod: 'Único',
    initialState: 'Desligado (potência 70%)',
  },
  {
    id: 'props-atelier-tools',
    name: 'Goivas, Espátula, Pincéis e Tigelas de Pigmento',
    category: 'decorativo',
    dimensionsM: '0.06 – 0.24 m',
    material: 'Cerâmica fosca, madeira e latão',
    origin: 'Procedural taperedTube + Lathe',
    collider: 'Decorativo / Seleção de cor na bancada',
    lod: 'Baixa contagem poligonal',
    initialState: 'Dispostos em primeiro plano',
  },
  {
    id: 'fx-light-and-particles',
    name: 'Facho Solar, Poeira, Vapor e Névoa Fria',
    category: 'ambiental',
    dimensionsM: 'Volume do ateliê',
    material: 'Shader aditivo com fade de câmera (noAO)',
    origin: 'GPU Points + prisma customizado',
    collider: 'Sem colisão',
    lod: 'Escala de partículas por perfil de qualidade',
    initialState: 'Ativo conforme temperatura e luz',
  },
];
