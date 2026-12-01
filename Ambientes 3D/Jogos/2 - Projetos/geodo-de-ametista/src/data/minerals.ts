import type {
  CameraViewId,
  GeologicalStage,
  LightPresetConfig,
  LightPresetId,
  MineralLayerId,
  MineralLayerInfo,
  SpecimenPreset,
} from '../types/mineralogy';

export const MINERAL_LAYERS: MineralLayerInfo[] = [
  {
    id: 'basalt',
    order: 1,
    name: 'Crosta Basáltica',
    subtitle: 'Rocha vulcânica hospedeira (vesicular)',
    formula: 'Plagioclásio + Piroxênio + Magnetita (SiO₂ ~49%)',
    crystalSystem: 'Rocha ígnea afanítica',
    mohsHardness: '5,5 – 6,0',
    refractiveIndex: 'Opaco (rocha policristalina)',
    luster: 'Fosco a sub-terroso',
    specificGravity: '2,85 – 3,05 g/cm³',
    swatchHex: '#25282e',
    uvResponse: 'Inerte sob UV 365 nm',
    uvFluorescent: false,
    geologicalRole:
      'Matriz basáltica dos derrames da Bacia do Paraná. As bolhas de gases aprisionados durante o resfriamento da lava geram a cavidade primordial (vesícula) que abrigará todo o geodo.',
    opticalNotes:
      'Superfície altamente difusa (rugosidade ~0,92) com poros e microcavidades que criam contraste dramático frente ao brilho vítreo dos cristais internos.',
    formationStage: 1,
  },
  {
    id: 'celadonite',
    order: 2,
    name: 'Camada de Celadonita',
    subtitle: 'Filossilicato hidrotermal verde-mineral',
    formula: 'K(Mg,Fe²⁺)(Fe³⁺,Al)[Si₄O₁₀](OH)₂',
    crystalSystem: 'Monoclínico (agregado terroso)',
    mohsHardness: '2,0',
    refractiveIndex: '1,61 – 1,66',
    luster: 'Terroso a ligeiramente sedoso',
    specificGravity: '2,95 – 3,05 g/cm³',
    swatchHex: '#436757',
    uvResponse: 'Inerte sob UV 365 nm',
    uvFluorescent: false,
    geologicalRole:
      'Primeira película mineral depositada nas paredes da vesícula basáltica pela alteração hidrotermal de baixa temperatura, formando a característica borda verde-acinzentada.',
    opticalNotes:
      'Acabamento acetinado-fosco de grão muito fino, visível em corte transversal como um filete mineral verde-musgo entre o basalto e a sílica.',
    formationStage: 2,
  },
  {
    id: 'agate',
    order: 3,
    name: 'Bandas de Ágata',
    subtitle: 'Sílica microcristalina em deposição rítmica',
    formula: 'SiO₂ (variedade bandada de calcedônia)',
    crystalSystem: 'Trigonal (fibras criptocristalinas)',
    mohsHardness: '6,5 – 7,0',
    refractiveIndex: '1,530 – 1,540',
    luster: 'Ceroso a subvítreo',
    specificGravity: '2,58 – 2,64 g/cm³',
    swatchHex: '#8d96a6',
    uvResponse: 'Resposta muito fraca e irregular em faixas específicas',
    uvFluorescent: false,
    geologicalRole:
      'Formada por pulsos sucessivos de fluidos ricos em sílica coloidal. Cada anel concêntrico registra variações na concentração de traços de ferro, manganês e velocidade de precipitação.',
    opticalNotes:
      'Anéis concêntricos de alto contraste tonal (grafite, cinza-azulado, creme e âmbar) que acompanham o contorno exato da cavidade.',
    formationStage: 3,
  },
  {
    id: 'chalcedony',
    order: 4,
    name: 'Calcedônia Translúcida',
    subtitle: 'Zona botrioidal com traços de sílica opalina',
    formula: 'SiO₂ · nH₂O (traços microestruturais)',
    crystalSystem: 'Trigonal (fibroso radial)',
    mohsHardness: '6,5 – 7,0',
    refractiveIndex: '1,532 – 1,539',
    luster: 'Ceroso translúcido',
    specificGravity: '2,60 g/cm³',
    swatchHex: '#b4bfd0',
    uvResponse:
      'Fluorescência verde-limão localizada em microveias de hialita/opala (traços de íon uranila UO₂²⁺)',
    uvFluorescent: true,
    geologicalRole:
      'Transição entre a sílica bandada e o crescimento cristalino livre. Reveste a cavidade com textura suavemente mamilada (botrioidal) e alta translucidez à retroiluminação.',
    opticalNotes:
      'Dispersa luz de transiluminação com espalhamento interno leitoso-azulado; sob UV 365 nm revela bolsões pontuais de emissão esverdeada.',
    formationStage: 3,
  },
  {
    id: 'milky_quartz',
    order: 5,
    name: 'Quartzo Leitoso',
    subtitle: 'Zona de nucleação e crescimento em paliçada',
    formula: 'SiO₂ (com microinclusões fluidas)',
    crystalSystem: 'Trigonal (classe 32)',
    mohsHardness: '7,0',
    refractiveIndex: '1,544 – 1,553',
    luster: 'Vítreo a subvítreo',
    specificGravity: '2,65 g/cm³',
    swatchHex: '#dde2ec',
    uvResponse: 'Inerte sob UV 365 nm',
    uvFluorescent: false,
    geologicalRole:
      'Base branca densa onde milhares de núcleos cristalinos competem por espaço radial. Apenas os cristais com eixo c orientado para o centro da cavidade prosperam.',
    opticalNotes:
      'A aparência leitosa resulta do espalhamento de luz em milhões de microinclusões fluidas aprisionadas durante a nucleação rápida.',
    formationStage: 4,
  },
  {
    id: 'amethyst',
    order: 6,
    name: 'Cristais de Ametista',
    subtitle: 'Quartzo violeta em crescimento radial livre',
    formula: 'SiO₂ + traços de Fe³⁺ / centro de cor [FeO₄]⁴⁻',
    crystalSystem: 'Trigonal — prismas {101̄0} + romboedros r{101̄1} e z{011̄1}',
    mohsHardness: '7,0',
    refractiveIndex: 'ω = 1,544 · ε = 1,553 (birrefringência 0,009)',
    luster: 'Vítreo brilhante',
    specificGravity: '2,65 g/cm³',
    swatchHex: '#7c3aed',
    uvResponse: 'Tipicamente inerte sob UV 365 nm (sem fluorescência uniforme)',
    uvFluorescent: false,
    geologicalRole:
      'Fase principal de cristalização lenta em espaço aberto. A irradiação natural converte traços de Fe³⁺ substitucionais em centros de cor, criando zoneamento violeta mais intenso nas terminações.',
    opticalNotes:
      'Apresenta estrias horizontais de crescimento nas faces prismáticas, zoneamento cromático em chevron, microfraturas com iridescência e absorção óptica dependente da espessura.',
    formationStage: 5,
  },
  {
    id: 'accessories',
    order: 7,
    name: 'Minerais Acessórios',
    subtitle: 'Calcita romboédrica âmbar e inclusões de Goethita',
    formula: 'CaCO₃ (Calcita) · α-FeO(OH) (Goethita)',
    crystalSystem: 'Trigonal (Calcita) · Ortorrômbico (Goethita)',
    mohsHardness: '3,0 (Calcita) · 5,0–5,5 (Goethita)',
    refractiveIndex: '1,486 – 1,658 (Calcita)',
    luster: 'Vítreo a nacarado (Calcita) · Submetálico (Goethita)',
    specificGravity: '2,71 g/cm³ (Calcita)',
    swatchHex: '#d89b3c',
    uvResponse:
      'Calcita exibe forte fluorescência âmbar-rosada/alaranjada sob UV 365 nm (ativação por traços de Mn²⁺)',
    uvFluorescent: true,
    geologicalRole:
      'Cristalização tardia pós-ametista: romboedros de calcita mel crescem sobre as pontas de ametista enquanto feixes aciculares de goethita formam inclusões pontuais.',
    opticalNotes:
      'A calcita contrasta calorosamente com o violeta profundo da ametista e serve como marcador diagnóstico imediato sob a lanterna UV virtual.',
    formationStage: 5,
  },
];

export const MINERAL_LAYER_MAP: Record<MineralLayerId, MineralLayerInfo> =
  MINERAL_LAYERS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<MineralLayerId, MineralLayerInfo>
  );

export const GEOLOGICAL_STAGES: GeologicalStage[] = [
  {
    index: 1,
    title: 'Formação da Cavidade Vulcânica',
    shortTitle: '1. Cavidade',
    timeSpan: '~133 Ma (Cretáceo Inferior)',
    temperature: '1050 °C → 250 °C',
    range: [0.0, 0.2],
    description:
      'Gases voláteis aprisionados em derrames de lava basáltica expandem-se formando uma cavidade vesicular oca que se solidifica em crosta basáltica porosa.',
    mineralHighlight: 'basalt',
  },
  {
    index: 2,
    title: 'Deposição da Camada de Celadonita',
    shortTitle: '2. Celadonita',
    timeSpan: 'Fase hidrotermal inicial',
    temperature: '120 °C – 90 °C',
    range: [0.2, 0.38],
    description:
      'Águas subterrâneas aquecidas reagem com o vidro vulcânico e revestem a parede interna da vesícula com uma película verde-mineral de celadonita.',
    mineralHighlight: 'celadonite',
  },
  {
    index: 3,
    title: 'Formação das Bandas de Sílica',
    shortTitle: '3. Bandas de Sílica',
    timeSpan: 'Pulsos de fluido silicoso',
    temperature: '90 °C – 70 °C',
    range: [0.38, 0.6],
    description:
      'Soluções coloidais ricas em SiO₂ precipitam camadas concêntricas de ágata bandada seguidas por calcedônia translúcida botrioidal.',
    mineralHighlight: 'agate',
  },
  {
    index: 4,
    title: 'Nucleação dos Cristais',
    shortTitle: '4. Nucleação',
    timeSpan: 'Transição para crescimento livre',
    temperature: '70 °C – 55 °C',
    range: [0.6, 0.78],
    description:
      'Sobre a calcedônia nucleiam-se milhares de microcristais de quartzo leitoso em paliçada; por competição geométrica, os eixos voltados ao centro dominam.',
    mineralHighlight: 'milky_quartz',
  },
  {
    index: 5,
    title: 'Crescimento das Pontas de Ametista',
    shortTitle: '5. Ametista',
    timeSpan: 'Cristalização lenta e irradiação',
    temperature: '55 °C – 40 °C',
    range: [0.78, 1.0],
    description:
      'Fluidos com traços de ferro alimentam o crescimento dos prismas e romboedros de ametista; por fim, cristais acessórios de calcita depositam-se sobre a drusa.',
    mineralHighlight: 'amethyst',
  },
];

export const SPECIMEN_PRESETS: SpecimenPreset[] = [
  {
    id: 'cathedral_rs',
    catalogCode: 'ESP-740 · RS',
    name: 'Catedral de Ametista do Sul',
    provenance: 'Ametista do Sul, Rio Grande do Sul, Brasil',
    seed: 40271,
    heightCm: 28.4,
    widthCm: 21.6,
    depthCm: 17.8,
    massKg: 7.4,
    violetHueShift: 0.0,
    crystalDensity: 1.0,
    agateContrast: 1.0,
    cavityAspect: 1.18,
    notes:
      'Espécime catedral clássico de cavidade profunda, borda fina de celadonita verde-musgo e drusa densa de ametista violeta real com terminações variadas.',
  },
  {
    id: 'artigas_uy',
    catalogCode: 'ART-118 · UY',
    name: 'Geodo Imperial de Artigas',
    provenance: 'Artigas, Norte do Uruguai',
    seed: 88314,
    heightCm: 25.2,
    widthCm: 22.8,
    depthCm: 19.4,
    massKg: 8.1,
    violetHueShift: -0.032,
    crystalDensity: 1.18,
    agateContrast: 1.15,
    cavityAspect: 1.04,
    notes:
      'Tonalidade violeta-uva profundamente saturada típica de Artigas, com bandas pronunciadas de ágata cinza-azulada e cristais compactos de alto brilho.',
  },
  {
    id: 'irai_drusa',
    catalogCode: 'IRA-509 · RS',
    name: 'Cavidade de Bandas de Iraí',
    provenance: 'Iraí, Alto Uruguai, Brasil',
    seed: 19453,
    heightCm: 26.8,
    widthCm: 20.1,
    depthCm: 16.5,
    massKg: 6.2,
    violetHueShift: 0.038,
    crystalDensity: 0.88,
    agateContrast: 1.28,
    cavityAspect: 1.12,
    notes:
      'Destaca-se pela faixa espessa de ágata e calcedônia azulada translúcida e pontas alongadas de ametista lavanda com forte zoneamento interno.',
  },
  {
    id: 'calcite_paragenesis',
    catalogCode: 'PAR-923 · BR',
    name: 'Paragênese Ametista & Calcita',
    provenance: 'Planalto Médio, Bacia do Paraná',
    seed: 63907,
    heightCm: 29.6,
    widthCm: 22.2,
    depthCm: 18.6,
    massKg: 7.9,
    violetHueShift: 0.015,
    crystalDensity: 0.96,
    agateContrast: 0.92,
    cavityAspect: 1.24,
    notes:
      'Exemplar didático com geração tardia abundante de romboedros de calcita âmbar-mel sobre drusa violeta e microveias de hialita reativas sob UV.',
  },
];

export const LIGHT_PRESETS: Record<LightPresetId, LightPresetConfig> = {
  studio_neutral: {
    id: 'studio_neutral',
    name: 'Estúdio Neutro',
    kelvin: 5500,
    keyIntensity: 4.2,
    keyAzimuthDeg: 34,
    keyElevationDeg: 46,
    fillIntensity: 0.38,
    rimIntensity: 1.85,
    envIntensity: 1.15,
    exposure: 1.08,
    bgColor: '#0e1014',
    uvMode: false,
  },
  gallery_warm: {
    id: 'gallery_warm',
    name: 'Galeria Quente',
    kelvin: 3400,
    keyIntensity: 4.5,
    keyAzimuthDeg: -38,
    keyElevationDeg: 38,
    fillIntensity: 0.34,
    rimIntensity: 1.65,
    envIntensity: 1.0,
    exposure: 1.05,
    bgColor: '#110f0d',
    uvMode: false,
  },
  lab_cool: {
    id: 'lab_cool',
    name: 'Laboratório 7000K',
    kelvin: 7000,
    keyIntensity: 4.0,
    keyAzimuthDeg: 22,
    keyElevationDeg: 58,
    fillIntensity: 0.48,
    rimIntensity: 1.95,
    envIntensity: 1.25,
    exposure: 1.06,
    bgColor: '#0d1116',
    uvMode: false,
  },
  dramatic_rim: {
    id: 'dramatic_rim',
    name: 'Contraste Gemológico',
    kelvin: 4800,
    keyIntensity: 5.1,
    keyAzimuthDeg: 64,
    keyElevationDeg: 26,
    fillIntensity: 0.16,
    rimIntensity: 2.6,
    envIntensity: 0.85,
    exposure: 1.1,
    bgColor: '#090a0d',
    uvMode: false,
  },
  uv_chamber: {
    id: 'uv_chamber',
    name: 'Câmara UV 365 nm',
    kelvin: 8500,
    keyIntensity: 0.25,
    keyAzimuthDeg: 20,
    keyElevationDeg: 40,
    fillIntensity: 0.08,
    rimIntensity: 0.42,
    envIntensity: 0.18,
    exposure: 1.04,
    bgColor: '#07070c',
    uvMode: true,
  },
};

export interface CameraViewPreset {
  id: CameraViewId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const CAMERA_VIEWS: CameraViewPreset[] = [
  {
    id: 'hero',
    label: 'Geral',
    position: [0.32, 0.36, 3.35],
    target: [0, 0.12, 0],
    fov: 38,
  },
  {
    id: 'cavity',
    label: 'Cavidade',
    position: [0.08, 0.22, 1.92],
    target: [0, 0.16, -0.15],
    fov: 36,
  },
  {
    id: 'rim_bands',
    label: 'Bandas',
    position: [1.05, 0.54, 1.48],
    target: [0.46, 0.34, 0.16],
    fov: 34,
  },
  {
    id: 'macro_crystals',
    label: 'Macro Cristais',
    position: [-0.24, 0.18, 1.18],
    target: [0.06, 0.05, -0.22],
    fov: 30,
  },
  {
    id: 'profile',
    label: 'Crosta Lateral',
    position: [2.95, 0.55, 1.45],
    target: [0, 0.1, 0],
    fov: 38,
  },
];

export const LOADING_PHRASES = [
  'Resfriando a vesícula basáltica...',
  'Depositando película de celadonita...',
  'Precipitando bandas concêntricas de ágata...',
  'Nucleando prismas e terminações de ametista...',
  'Calibrando óptica do gabinete mineralógico...',
];
