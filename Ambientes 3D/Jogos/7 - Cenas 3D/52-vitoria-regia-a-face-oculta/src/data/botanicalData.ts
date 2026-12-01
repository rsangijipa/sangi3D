export type EpistemicMark = '●' | '◐' | '✦';

export type ViewId = 'lagoa' | 'linha_agua' | 'por_baixo' | 'macro' | 'anatomia';

export type LightPresetId = 'estudio' | 'manha' | 'contraluz' | 'entardecer';

export type QualityTier = 'baixa' | 'media' | 'alta';
export type QualitySetting = 'auto' | QualityTier;

export type StructureId =
  | 'lamina'
  | 'borda'
  | 'nervuras'
  | 'espinhos'
  | 'peciolo'
  | 'flor'
  | 'gotas'
  | 'carga';

export interface BotanicalStructureInfo {
  id: StructureId;
  name: string;
  latinTerm: string;
  epistemic: EpistemicMark;
  epistemicNote: string;
  summary: string;
  functionText: string;
  dimensionsNote: string;
  focusTarget: [number, number, number];
  focusCamera: [number, number, number];
}

export interface ViewPreset {
  id: ViewId;
  label: string;
  shortLabel: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface LightPresetConfig {
  id: LightPresetId;
  label: string;
  description: string;
  sunDirection: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  skyTop: string;
  skyHorizon: string;
  skyGlow: string;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  gradeContrast: number;
  gradeSaturation: number;
  gradeLift: [number, number, number];
  gradeGain: [number, number, number];
  waterSurfaceTint: string;
}

export interface FlowerStageInfo {
  id: string;
  t: number;
  hourLabel: string;
  title: string;
  phase: string;
  epistemic: EpistemicMark;
  description: string;
}

export interface ScientificSource {
  id: string;
  citation: string;
  scope: string;
}

export const SCENE_SEED = 20261130;
export const THREE_VERSION_PINNED = '0.187.0';

export const EPISTEMIC_LEGEND: Record<EpistemicMark, { title: string; meaning: string }> = {
  '●': {
    title: 'Base em fonte científica',
    meaning: 'Morfologia, escala geral e fenologia confirmadas na literatura botânica citada.',
  },
  '◐': {
    title: 'Aproximação ou escala adaptada',
    meaning: 'Geometria simplificada, fenômeno esquemático ou parâmetro ilustrativo sem medição direta única.',
  },
  '✦': {
    title: 'Recurso cênico ilustrativo',
    meaning: 'Elemento atmosférico ou visual adicionado apenas para leitura espacial e profundidade.',
  },
};

export const SCIENTIFIC_DISCLAIMER =
  'Modelo naturalista educativo e ilustrativo. Não serve para identificação taxonômica oficial de espécies nem para orientar decisões de consumo, cultivo ou manejo ambiental.';

export const SCIENTIFIC_SOURCES: ScientificSource[] = [
  {
    id: 'prance-arias-1975',
    citation:
      'Prance, G. T. & Arias, J. R. (1975). A study of the Floral Biology of Victoria amazonica (Poepp.) Sowerby (Nymphaeaceae). Acta Amazonica, 5(2), 109–139.',
    scope:
      'Ciclo floral protogínico em duas noites, mudança de cor branco → rosa-magenta, termogênese floral, odor frutado e polinização por besouros Cyclocephala.',
  },
  {
    id: 'kew-victoria',
    citation:
      'Royal Botanic Gardens, Kew — Plants of the World Online & Kew Gardens Specimen Notes (Victoria amazonica).',
    scope:
      'Diâmetro típico das folhas (1,5–3 m), borda erguida (10–15 cm), fendas opostas de drenagem pluvial e rede de nervuras abaxiais com aerênquima.',
  },
  {
    id: 'mobot-victoria',
    citation:
      'Missouri Botanical Garden — Plant Finder: Victoria amazonica.',
    scope:
      'Diâmetro floral (30–40 cm), acúleos defensivos na face inferior, pecíolo e cálice, e submersão pós-polinização.',
  },
  {
    id: 'lamprecht-2002',
    citation:
      'Lamprecht, I., Schmolz, E., Blanco, L. & Romero, C. M. (2002). Flower ovens: thermal investigations on heat producing plants. Thermochimica Acta, 391(1–2), 107–118.',
    scope:
      'Elevação térmica na câmara floral durante a fase feminina noturna para volatilização de compostos aromáticos.',
  },
];

export const BOTANICAL_STRUCTURES: BotanicalStructureInfo[] = [
  {
    id: 'lamina',
    name: 'Lâmina Superior (Face Adaxial)',
    latinTerm: 'Lamina peltata',
    epistemic: '●',
    epistemicNote: 'Forma orbicular peltada (Ø 1,80 m no modelo; ref. 1,5–3,0 m) e cutícula hidrofóbica.',
    summary: 'Disco foliar orbicular flutuante com inserção peltada central e micro-relevo ceroso.',
    functionText:
      'Maximiza a captação de luz solar na superfície aberta da várzea enquanto a cutícula repele lâminas d’água contínuas que bloqueariam as trocas gasosas.',
    dimensionsNote: 'Ø 1,80 m no modelo (referência: 1,5 a 3,0 m)',
    focusTarget: [0.0, 0.02, 0.0],
    focusCamera: [1.35, 1.05, 1.45],
  },
  {
    id: 'borda',
    name: 'Borda Erguida e Fendas de Drenagem',
    latinTerm: 'Margem ereta com fissuras',
    epistemic: '●',
    epistemicNote: 'Altura de 12 cm (ref. 10–15 cm) e duas fendas opostas de escoamento confirmadas em fonte.',
    summary: 'Parede periférica curvada a ~90° interrompida por duas fendas opostas rebaixadas.',
    functionText:
      'A parede vertical afasta folhas vizinhas na disputa por espaço e luz; as duas fendas opostas drenam o excesso de água das chuvas amazônicas, evitando o alagamento da bandeja.',
    dimensionsNote: 'Altura da borda: ~12 cm (ref. 10–15 cm)',
    focusTarget: [0.88, 0.07, 0.31],
    focusCamera: [1.45, 0.34, 0.72],
  },
  {
    id: 'nervuras',
    name: 'Rede de Nervuras Abaxiais',
    latinTerm: 'Nervatio radiata e transversa',
    epistemic: '●',
    epistemicNote: 'Arquitetura radial bifurcada + anéis transversais de aerênquima; densidade de malha simplificada (◐ na espessura exata das câmaras internas).',
    summary: 'Treliça volumétrica de nervuras radiais ramificadas e travessas concêntricas na face oculta.',
    functionText:
      'Abriga grandes câmaras de ar (aerênquima) que conferem flutuabilidade e rigidez estrutural semelhante a uma ponte treliçada radial.',
    dimensionsNote: 'Espessura das nervuras primárias: ~2,4 cm junto ao cubo central',
    focusTarget: [0.15, -0.05, 0.12],
    focusCamera: [0.68, -0.58, 0.72],
  },
  {
    id: 'espinhos',
    name: 'Espinhos Defensivos (Acúleos)',
    latinTerm: 'Aculei abaxiais e calicinais',
    epistemic: '●',
    epistemicNote: 'Presença densa em nervuras inferiores, borda externa, pecíolo e receptáculo floral (~1–1,5 cm).',
    summary: 'Acúleos pontiagudos distribuídos sobre toda a face submersa, borda externa e cálice.',
    functionText:
      'Protegem os tecidos tenros e ricos em ar contra herbívoros aquáticos da várzea, como peixes, quelônios e peixes-boi.',
    dimensionsNote: 'Comprimento ilustrado: 1,0 a 1,5 cm',
    focusTarget: [0.46, -0.04, 0.25],
    focusCamera: [0.76, -0.24, 0.56],
  },
  {
    id: 'peciolo',
    name: 'Pecíolo Submerso',
    latinTerm: 'Petiolus aerenchymatosus',
    epistemic: '●',
    epistemicNote: 'Inserção central peltada, flexível e espinhosa; profundidade da lagoa encurtada para enquadramento (◐).',
    summary: 'Haste longa, flexível e armada de espinhos que ancora o centro inferior da folha ao rizoma.',
    functionText:
      'Transmite tração flexível quando o nível da água varia e conduz oxigênio da lâmina aérea até as raízes submersas por canais longitudinais de aerênquima.',
    dimensionsNote: 'Diâmetro proximal: ~4,4 cm · comprimento no corte: ~1,5 m',
    focusTarget: [0.0, -0.45, 0.0],
    focusCamera: [0.85, -0.35, 0.95],
  },
  {
    id: 'flor',
    name: 'Flor Protogínica',
    latinTerm: 'Flos protogynus (Nymphaeaceae)',
    epistemic: '●',
    epistemicNote: 'Ø ~34 cm (ref. 30–40 cm), antese em 2 noites: branca/termogênica (Noite 1) → fechada (Dia 2) → rosa-magenta (Noite 2) → submersão.',
    summary: 'Flor noturna de múltiplas camadas de pétalas que muda de cor e temperatura ao longo de 48–72 h.',
    functionText:
      'Na Noite 1 (fase feminina), aquece a câmara e exala aroma frutado para atrair besouros Cyclocephala; aprisiona-os durante o dia e os libera na Noite 2 (fase masculina, rosa-magenta) cobertos de pólen.',
    dimensionsNote: 'Ø floral aberto: ~34 cm (ref. 30–40 cm)',
    focusTarget: [-0.88, 0.14, 0.62],
    focusCamera: [-0.36, 0.42, 1.18],
  },
  {
    id: 'gotas',
    name: 'Gotas Hidrofóbicas e Menisco',
    latinTerm: 'Guttae super cuticulam',
    epistemic: '◐',
    epistemicNote: 'Comportamento hidrofóbico da cutícula confirmado (●); disposição, tamanho e curvatura do menisco modelados visualmente (◐).',
    summary: 'Gotículas arredondadas sobre a face superior e película de menisco aderida à parede externa.',
    functionText:
      'Evidenciam a tensão superficial da água sobre a cera epicuticular e o contato físico entre a lâmina d’água escura e a parede vegetal.',
    dimensionsNote: 'Gotículas de 4 a 14 mm (escala visual ampliada para leitura)',
    focusTarget: [0.42, 0.02, 0.35],
    focusCamera: [0.66, 0.19, 0.60],
  },
  {
    id: 'carga',
    name: 'Carga Ilustrativa sobre a Lâmina',
    latinTerm: 'Ensaio mecânico ilustrativo',
    epistemic: '◐',
    epistemicNote: 'Deformação elástica ilustrativa da distribuição radial de esforço; sem atribuição de capacidade numérica de carga sem ensaio específico.',
    summary: 'Peso esférico de calibração que deprime suavemente o centro da folha e tensiona as nervuras.',
    functionText:
      'Demonstra visualmente como a malha de nervuras radiais e transversais distribui uma carga central pelo volume de ar subjacente sem colapsar.',
    dimensionsNote: 'Esfera de ensaio ilustrativa (sem valor em kg)',
    focusTarget: [0.08, 0.05, -0.06],
    focusCamera: [0.95, 0.52, 1.02],
  },
];

export const VIEW_PRESETS: ViewPreset[] = [
  {
    id: 'lagoa',
    label: 'Lagoa',
    shortLabel: 'Lagoa',
    description: 'Enquadramento geral na várzea: lâmina flutuante, borda erguida, fenda e flor.',
    position: [2.05, 1.38, 2.35],
    target: [-0.14, 0.03, 0.12],
    fov: 38,
  },
  {
    id: 'linha_agua',
    label: "Linha d'água",
    shortLabel: "Linha d'água",
    description: 'Corte óptico na altura do menisco: metade aérea acima e face oculta submersa abaixo.',
    position: [1.62, 0.035, 1.56],
    target: [-0.10, -0.05, 0.08],
    fov: 40,
  },
  {
    id: 'por_baixo',
    label: 'Por baixo',
    shortLabel: 'Por baixo',
    description: 'Perspectiva submersa revelando a arquitetura de nervuras radiais, travessas e espinhos.',
    position: [0.96, -0.68, 1.12],
    target: [0.02, -0.10, 0.0],
    fov: 44,
  },
  {
    id: 'macro',
    label: 'Macro',
    shortLabel: 'Macro',
    description: 'Aproximação de bancada na fenda de drenagem, acúleos da borda e gotas hidrofóbicas.',
    position: [1.34, 0.30, 0.72],
    target: [0.76, 0.05, 0.30],
    fov: 32,
  },
  {
    id: 'anatomia',
    label: 'Anatomia',
    shortLabel: 'Anatomia',
    description: 'Vista elevada para selecionar, nomear e isolar cada estrutura anatômica.',
    position: [0.22, 2.58, 1.72],
    target: [-0.12, 0.0, 0.10],
    fov: 38,
  },
];

export const LIGHT_PRESETS: Record<LightPresetId, LightPresetConfig> = {
  estudio: {
    id: 'estudio',
    label: 'Estúdio Neutro',
    description: 'Luz equilibrada de bancada botânica para leitura fiel de albedo e relevo.',
    sunDirection: [3.2, 4.8, 2.6],
    sunColor: '#fff6e8',
    sunIntensity: 3.1,
    hemiSky: '#c7d8dd',
    hemiGround: '#1a2721',
    hemiIntensity: 0.72,
    rimColor: '#dcecf5',
    rimIntensity: 0.95,
    skyTop: '#24352f',
    skyHorizon: '#42554c',
    skyGlow: '#78897e',
    fogColor: '#24312b',
    fogDensity: 0.045,
    exposure: 1.02,
    gradeContrast: 1.04,
    gradeSaturation: 1.02,
    gradeLift: [0.0, 0.002, 0.001],
    gradeGain: [1.0, 1.0, 0.99],
    waterSurfaceTint: '#111d17',
  },
  manha: {
    id: 'manha',
    label: 'Manhã de Várzea',
    description: 'Sol matinal oblíquo atravessando a bruma úmida do igapó amazônico.',
    sunDirection: [4.6, 2.9, 1.8],
    sunColor: '#ffe7be',
    sunIntensity: 3.4,
    hemiSky: '#a8cbe0',
    hemiGround: '#19241b',
    hemiIntensity: 0.65,
    rimColor: '#bfe3ee',
    rimIntensity: 0.85,
    skyTop: '#26424a',
    skyHorizon: '#6f877b',
    skyGlow: '#c9b78f',
    fogColor: '#3f5149',
    fogDensity: 0.058,
    exposure: 1.0,
    gradeContrast: 1.03,
    gradeSaturation: 1.05,
    gradeLift: [0.004, 0.006, 0.003],
    gradeGain: [1.02, 1.01, 0.97],
    waterSurfaceTint: '#12211a',
  },
  contraluz: {
    id: 'contraluz',
    label: 'Contraluz',
    description: 'Iluminação rasante traseira que recorta pétalas, espinhos e menisco d’água.',
    sunDirection: [-2.9, 1.75, -3.4],
    sunColor: '#ffd99e',
    sunIntensity: 4.1,
    hemiSky: '#7d98a6',
    hemiGround: '#111915',
    hemiIntensity: 0.52,
    rimColor: '#ffe1b5',
    rimIntensity: 1.35,
    skyTop: '#162426',
    skyHorizon: '#56645a',
    skyGlow: '#c99c62',
    fogColor: '#252f2a',
    fogDensity: 0.052,
    exposure: 1.06,
    gradeContrast: 1.09,
    gradeSaturation: 1.06,
    gradeLift: [-0.004, -0.002, 0.002],
    gradeGain: [1.04, 1.0, 0.95],
    waterSurfaceTint: '#0d1713',
  },
  entardecer: {
    id: 'entardecer',
    label: 'Crepúsculo',
    description: 'Luz dourada baixa do entardecer amazônico, momento da abertura noturna da flor.',
    sunDirection: [-4.2, 1.25, 2.2],
    sunColor: '#ffb573',
    sunIntensity: 3.6,
    hemiSky: '#586685',
    hemiGround: '#151215',
    hemiIntensity: 0.55,
    rimColor: '#ffbf85',
    rimIntensity: 1.15,
    skyTop: '#141d2e',
    skyHorizon: '#634d4d',
    skyGlow: '#d9834b',
    fogColor: '#232028',
    fogDensity: 0.055,
    exposure: 1.08,
    gradeContrast: 1.08,
    gradeSaturation: 1.08,
    gradeLift: [0.004, -0.002, 0.008],
    gradeGain: [1.05, 0.98, 0.94],
    waterSurfaceTint: '#0e1419',
  },
};

export const FLOWER_STAGES: FlowerStageInfo[] = [
  {
    id: 'botao',
    t: 0.05,
    hourLabel: '00 h · Botão',
    title: 'Botão Emergente',
    phase: 'Pré-antese',
    epistemic: '●',
    description:
      'O botão floral espinhoso emerge à tona junto à borda da folha, com sépalas fechadas protegendo as pétalas ainda brancas.',
  },
  {
    id: 'noite1',
    t: 0.26,
    hourLabel: '06 h · Noite 1',
    title: 'Abertura Branca — Fase Feminina',
    phase: 'Termogênese e atração',
    epistemic: '●',
    description:
      'Ao entardecer da 1ª noite, a flor abre pétalas branco-creme, eleva sua temperatura interna (até ~10 °C acima do ar) e libera aroma frutado que atrai besouros Cyclocephala ao estigma receptivo.',
  },
  {
    id: 'dia2',
    t: 0.48,
    hourLabel: '18 h · Dia 2',
    title: 'Fechamento Diurno',
    phase: 'Aprisionamento dos besouros',
    epistemic: '●',
    description:
      'Na manhã seguinte, as pétalas se fecham formando uma câmara quente onde os besouros permanecem abrigados, alimentam-se de apêndices carpelares ricos em amido e depositam pólen alheio.',
  },
  {
    id: 'noite2',
    t: 0.70,
    hourLabel: '30 h · Noite 2',
    title: 'Reabertura Rosa-Magenta — Fase Masculina',
    phase: 'Liberação de pólen',
    epistemic: '●',
    description:
      'No 2º crepúsculo, antocianinas tingem as pétalas de rosa a púrpura-magenta. As anteras maduras liberam pólen sobre os besouros antes que partam para outra flor branca.',
  },
  {
    id: 'submersao',
    t: 0.94,
    hourLabel: '54 h · Pós-antese',
    title: 'Fechamento e Submersão',
    phase: 'Maturação subaquática',
    epistemic: '●',
    description:
      'Após a segunda noite, a flor escurecida fecha-se e curva o pedúnculo para baixo da linha d’água, onde o fruto espinhoso amadurece suas sementes protegido.',
  },
];

export function getFlowerStageInfo(t: number): FlowerStageInfo {
  if (t < 0.14) return FLOWER_STAGES[0];
  if (t < 0.38) return FLOWER_STAGES[1];
  if (t < 0.58) return FLOWER_STAGES[2];
  if (t < 0.82) return FLOWER_STAGES[3];
  return FLOWER_STAGES[4];
}
