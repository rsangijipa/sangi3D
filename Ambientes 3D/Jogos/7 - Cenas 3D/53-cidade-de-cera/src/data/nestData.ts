export type ViewId = 'tronco' | 'entrada' | 'corte' | 'favos' | 'macro';

export type LightPresetId = 'estudio' | 'manha' | 'contraluz' | 'rasante';

export type QualityMode = 'auto' | 'baixa' | 'media' | 'alta';
export type ResolvedQuality = 'baixa' | 'media' | 'alta';

export type LayerKey =
  | 'tronco'
  | 'batume'
  | 'involucro'
  | 'favos'
  | 'potes'
  | 'tubo'
  | 'abelhas';

export type StructureId =
  | 'tubo'
  | 'favos'
  | 'involucro'
  | 'potes_mel'
  | 'potes_polen'
  | 'batume'
  | 'tronco'
  | 'abelhas';

export type ScientificStatus = 'fonte' | 'aprox' | 'ficcao';

export interface StructureSpec {
  id: StructureId;
  name: string;
  latinOrTechnical: string;
  layerKey: LayerKey;
  status: ScientificStatus;
  statusLabel: string;
  dimensions: string;
  summary: string;
  functionText: string;
  focusPos: [number, number, number];
  focusTarget: [number, number, number];
}

export interface ViewSpec {
  id: ViewId;
  label: string;
  shortcut: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface LightPresetSpec {
  id: LightPresetId;
  label: string;
  subtitle: string;
  bgTop: string;
  bgBottom: string;
  fogColor: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillSky: string;
  fillGround: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  rimPos: [number, number, number];
  exposure: number;
  beamOpacity: number;
  gradeLift: [number, number, number];
  gradeGain: [number, number, number];
  saturation: number;
  contrast: number;
}

export interface ReferenceSource {
  citation: string;
  focus: string;
}

export interface RealityItem {
  label: string;
  status: ScientificStatus;
  detail: string;
}

export const THREE_PINNED_VERSION = '0.187.0';
export const SCENE_SEED = 181104;

export const LAYER_LABELS: { key: LayerKey; label: string }[] = [
  { key: 'tronco', label: 'Tronco em corte' },
  { key: 'batume', label: 'Batume (vedação)' },
  { key: 'involucro', label: 'Invólucro em lâminas' },
  { key: 'favos', label: 'Favos horizontais' },
  { key: 'potes', label: 'Potes de mel e pólen' },
  { key: 'tubo', label: 'Tubo de entrada' },
  { key: 'abelhas', label: 'Operárias e guardas' },
];

export const VIEWS: ViewSpec[] = [
  {
    id: 'tronco',
    label: 'Tronco',
    shortcut: '1',
    description: 'Silhueta geral do tronco hospedeiro em corte sobre bancada e tubo de entrada.',
    position: [20.5, 16.5, 29.0],
    target: [0.0, 12.6, 0.0],
    fov: 38,
  },
  {
    id: 'entrada',
    label: 'Entrada',
    shortcut: '2',
    description: 'Tubo de cerume perfurado (~5,7 mm internos) com guardas pousadas e em voo.',
    position: [-15.2, 13.8, 10.6],
    target: [-8.4, 12.3, 4.2],
    fov: 32,
  },
  {
    id: 'corte',
    label: 'Corte',
    shortcut: '3',
    description: 'Corte arquitetônico da cavidade: batume, potes periféricos, invólucro e cria.',
    position: [14.5, 14.2, 15.8],
    target: [0.2, 12.5, 0.2],
    fov: 36,
  },
  {
    id: 'favos',
    label: 'Favos',
    shortcut: '4',
    description: 'Discos horizontais empilhados com células verticais (distinto de Apis mellifera).',
    position: [8.4, 14.0, 8.6],
    target: [0.3, 12.1, 0.3],
    fov: 32,
  },
  {
    id: 'macro',
    label: 'Macro',
    shortcut: '5',
    description: 'Close-up tátil dos poros do cerume, opérculos de cria e grãos de pólen.',
    position: [4.2, 13.8, 5.2],
    target: [0.4, 12.4, 0.6],
    fov: 28,
  },
];

export const LIGHT_PRESETS: LightPresetSpec[] = [
  {
    id: 'estudio',
    label: 'Estúdio Neutro',
    subtitle: 'Bancada de museu equilibrada',
    bgTop: '#1d221c',
    bgBottom: '#10130f',
    fogColor: '#151914',
    fogDensity: 0.011,
    keyColor: '#fff4df',
    keyIntensity: 3.1,
    keyPos: [18, 28, 22],
    fillSky: '#9eb6c4',
    fillGround: '#3e3325',
    fillIntensity: 0.62,
    rimColor: '#e7d2a8',
    rimIntensity: 1.15,
    rimPos: [-18, 20, -16],
    exposure: 1.05,
    beamOpacity: 0.0,
    gradeLift: [0.0, 0.0, 0.0],
    gradeGain: [1.02, 1.0, 0.98],
    saturation: 1.04,
    contrast: 1.05,
  },
  {
    id: 'manha',
    label: 'Manhã na Mata',
    subtitle: 'Facho dourado filtrado pelo dossel',
    bgTop: '#243025',
    bgBottom: '#121912',
    fogColor: '#1b241b',
    fogDensity: 0.014,
    keyColor: '#ffcf86',
    keyIntensity: 3.8,
    keyPos: [20, 25, 10],
    fillSky: '#7fb3a8',
    fillGround: '#2f291c',
    fillIntensity: 0.58,
    rimColor: '#a6c99a',
    rimIntensity: 0.95,
    rimPos: [-16, 18, -18],
    exposure: 1.0,
    beamOpacity: 0.24,
    gradeLift: [0.005, 0.004, 0.0],
    gradeGain: [1.04, 1.0, 0.93],
    saturation: 1.08,
    contrast: 1.06,
  },
  {
    id: 'contraluz',
    label: 'Contraluz',
    subtitle: 'Realça cera translúcida e mel',
    bgTop: '#151614',
    bgBottom: '#0b0c0a',
    fogColor: '#10110f',
    fogDensity: 0.012,
    keyColor: '#ffbe66',
    keyIntensity: 4.3,
    keyPos: [-15, 19, -20],
    fillSky: '#697e8c',
    fillGround: '#2d2318',
    fillIntensity: 0.44,
    rimColor: '#ffe0a6',
    rimIntensity: 1.65,
    rimPos: [16, 16, 18],
    exposure: 1.08,
    beamOpacity: 0.14,
    gradeLift: [0.004, 0.001, -0.002],
    gradeGain: [1.05, 1.0, 0.94],
    saturation: 1.09,
    contrast: 1.08,
  },
  {
    id: 'rasante',
    label: 'Luz Rasante',
    subtitle: 'Realce de micro-relevo e fibras',
    bgTop: '#1a1c19',
    bgBottom: '#0e100d',
    fogColor: '#131512',
    fogDensity: 0.011,
    keyColor: '#ffe5bd',
    keyIntensity: 4.1,
    keyPos: [24, 9.5, 4.0],
    fillSky: '#7c8fa1',
    fillGround: '#262018',
    fillIntensity: 0.36,
    rimColor: '#b9cad9',
    rimIntensity: 0.85,
    rimPos: [-19, 14, 14],
    exposure: 1.04,
    beamOpacity: 0.0,
    gradeLift: [0.0, 0.0, 0.0],
    gradeGain: [1.02, 1.01, 0.99],
    saturation: 1.0,
    contrast: 1.11,
  },
];

export const STRUCTURES: StructureSpec[] = [
  {
    id: 'tubo',
    name: 'Tubo de entrada em cerume',
    latinOrTechnical: 'Cerume perfurado (cera + resinas vegetais)',
    layerKey: 'tubo',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Abertura interna ~5,5–6 mm; projeção externa ~3,2 cm',
    summary:
      'Conduto maleável e poroso construído na entrada da cavidade, frequentemente com borda alargada e pequenas fenestrações.',
    functionText:
      'Restringe fisicamente o acesso de predadores e abelhas-limão (Lestrimelitta), serve de plataforma às guardas pousadas e é fechado à noite por operárias.',
    focusPos: [-14.2, 13.6, 9.6],
    focusTarget: [-8.3, 12.3, 4.1],
  },
  {
    id: 'favos',
    name: 'Favos de cria horizontais',
    latinOrTechnical: 'Células verticais em discos sobrepostos',
    layerKey: 'favos',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Células ~2,4–2,5 mm de diâmetro; pilares ~2,5 mm entre andares',
    summary:
      'Discos horizontais superpostos como andares de um edifício, ligados por pequenos pilares de cerume. Cada célula fica de pé, voltada para cima.',
    functionText:
      'Acolhem ovos e larvas aprovisionados de uma só vez (aprovisionamento massal). Ao contrário de Apis mellifera, as células são usadas apenas uma vez e nunca guardam mel.',
    focusPos: [7.8, 13.7, 7.8],
    focusTarget: [0.3, 12.1, 0.3],
  },
  {
    id: 'involucro',
    name: 'Invólucro em lâminas',
    latinOrTechnical: 'Lâminas concêntricas de cerume fino',
    layerKey: 'involucro',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Múltiplas folhas finas e enrugadas (~1 mm de espessura)',
    summary:
      'Camadas folheadas e translúcidas de cerume que envolvem a coluna de favos de cria, deixando passagens labirínticas entre si.',
    functionText:
      'Atua como manto isolante térmico, conservando o calor metabólico necessário às pupas e larvas durante noites frias.',
    focusPos: [10.4, 14.0, 10.6],
    focusTarget: [0.3, 12.3, 0.2],
  },
  {
    id: 'potes_mel',
    name: 'Potes de mel',
    latinOrTechnical: 'Reservatórios ovoides periféricos de cerume',
    layerKey: 'potes',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Altura ~10–15 mm; paredes semitranslúcidas',
    summary:
      'Recipientes arredondados e agrupados fora do invólucro, sobretudo nas regiões superior e posterior da cavidade.',
    functionText:
      'Armazenam o néctar desidratado e fermentado (mel de jataí, mais fluido que o de Apis), separado fisicamente da zona de cria.',
    focusPos: [9.8, 17.5, 9.4],
    focusTarget: [-1.4, 16.5, -1.6],
  },
  {
    id: 'potes_polen',
    name: 'Potes de pólen',
    latinOrTechnical: 'Reservatórios proteicos de cerume',
    layerKey: 'potes',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Altura ~10–14 mm; agrupados junto à base ou laterais',
    summary:
      'Potes ovoides de cerume geralmente mais opacos e próximos ao setor inferior e lateral do invólucro.',
    functionText:
      'Guardam o pólen floral compactado (samburá), fonte proteica essencial para alimentar novas larvas e operárias nutrizes.',
    focusPos: [9.4, 9.5, 9.6],
    focusTarget: [1.6, 8.2, -1.4],
  },
  {
    id: 'batume',
    name: 'Batume',
    latinOrTechnical: 'Revestimento e placas de resina endurecida',
    layerKey: 'batume',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Espessura variável vedando frestas e limites da cavidade',
    summary:
      'Camada rígida e escura formada por resinas vegetais e cerume (na jataí, sem mistura de esterco) que forra a madeira e fecha o oco acima e abaixo.',
    functionText:
      'Impermeabiliza a câmara contra infiltração de água, veda correntes de ar e bloqueia frestas contra formigas e forídeos.',
    focusPos: [12.5, 19.2, 12.5],
    focusTarget: [0.0, 18.6, 0.0],
  },
  {
    id: 'tronco',
    name: 'Tronco hospedeiro (corte didático)',
    latinOrTechnical: 'Cavidade natural pré-existente em madeira',
    layerKey: 'tronco',
    status: 'aprox',
    statusLabel: '◐ Escala e corte didático',
    dimensions: 'Seção representativa ~20 cm de diâmetro × 26 cm de altura',
    summary:
      'Árvores ocas oferecem abrigo estrutural prévio: T. angustula não escava madeira sólida, apenas ocupa e adapta cavidades existentes.',
    functionText:
      'O corte em cunha é uma abstração expositiva para revelar a estratigrafia interna do ninho preservando o tubo de entrada na casca.',
    focusPos: [20.5, 16.5, 29.0],
    focusTarget: [0.0, 12.6, 0.0],
  },
  {
    id: 'abelhas',
    name: 'Operárias e guardas de jataí',
    latinOrTechnical: 'Tetragonisca angustula (Meliponini)',
    layerKey: 'abelhas',
    status: 'fonte',
    statusLabel: '● Com base em fonte',
    dimensions: 'Comprimento corporal ~4–5 mm; guardas ligeiramente maiores',
    summary:
      'Abelhas pequenas de abdômen dourado-âmbar com faixas escuras, sem ferrão funcional. Na entrada há divisão entre guardas pousadas e guardas que pairam no ar.',
    functionText:
      'As guardas em voo estacionário diante do tubo interceptam invasores no ar; operárias internas cuidam dos favos, potes e termorregulação.',
    focusPos: [-12.6, 13.4, 8.6],
    focusTarget: [-9.2, 12.5, 4.6],
  },
];

export const REALITY_ITEMS: RealityItem[] = [
  {
    label: 'Favos de cria horizontais (~2,4–2,5 mm por célula)',
    status: 'fonte',
    detail:
      'Dispostos em discos horizontais empilhados com pilares de cerume, com células verticais voltadas para cima e uso único.',
  },
  {
    label: 'Tubo de entrada em cerume perfurado (~5,5–6 mm internos)',
    status: 'fonte',
    detail:
      'Tubo externo maleável de cera e resinas vegetais com poros/fenestrações na borda e abertura estreita adaptada ao porte da espécie.',
  },
  {
    label: 'Invólucro lamelar, potes ovoides (~10–15 mm) e batume',
    status: 'fonte',
    detail:
      'Separação nítida entre zona de cria isolada por lâminas de cerume, potes periféricos de mel/pólen e placas rígidas de batume selando a cavidade.',
  },
  {
    label: 'Operárias (~4–5 mm) e guardas pairando na entrada',
    status: 'fonte',
    detail:
      'Divisão defensiva descrita por Grüter et al. (2012): guardas maiores posicionadas na boca do tubo e em voo estacionário lateral.',
  },
  {
    label: 'Corte em cunha no tronco e transparência parcial do invólucro',
    status: 'aprox',
    detail:
      'A cavidade (~2 L) e a abertura frontal do invólucro foram modeladas em corte expositivo para permitir leitura simultânea das camadas internas.',
  },
  {
    label: 'Densidade reduzida de indivíduos',
    status: 'aprox',
    detail:
      'Colônias reais abrigam de 1.000 a 5.000 abelhas; aqui exibimos dezenas de instâncias representativas para evitar poluição visual e desconforto.',
  },
  {
    label: 'Destaque de seleção, isolamento de camadas e feixe de luz',
    status: 'ficcao',
    detail:
      'Recursos gráficos didáticos para inspeção interativa e leitura espacial da cena.',
  },
];

export const REFERENCE_SOURCES: ReferenceSource[] = [
  {
    citation:
      'Nogueira-Neto, P. (1997). Vida e Criação de Abelhas Indígenas Sem Ferrão. São Paulo: Editora Nogueirapis.',
    focus: 'Arquitetura geral do ninho de jataí: favos horizontais, invólucro, batume e potes.',
  },
  {
    citation:
      'Grüter, C., Menezes, C., Imperatriz-Fonseca, V. L., & Ratnieks, F. W. L. (2012). A morphologically specialized soldier caste improves colony defense in a neotropical eusocial bee. PNAS, 109(4), 1182–1186.',
    focus: 'Morfologia e comportamento das guardas pousadas e pairando (~4–5 mm).',
  },
  {
    citation:
      'Couvillon, M. J., Wenseleers, T., Imperatriz-Fonseca, V. L., Nogueira-Neto, P., & Ratnieks, F. W. L. (2008). Comparative study in stingless bees (Meliponini) demonstrates that nest entrance size predicts traffic and defensivity. Journal of Evolutionary Biology, 21(1), 194–201.',
    focus: 'Diâmetro médio do tubo de entrada de Tetragonisca angustula (~5,7 mm).',
  },
  {
    citation:
      'Wille, A. (1983). Biology of the stingless bees. Annual Review of Entomology, 28, 41–64.',
    focus: 'Organização estratificada de Meliponini e função térmica do invólucro.',
  },
  {
    citation:
      'Embrapa (Cartilhas técnicas de Meliponicultura / SciELO). Biologia e manejo racional de Tetragonisca angustula.',
    focus: 'Separação entre cria e potes ovoides de mel/pólen; composição limpa do batume.',
  },
];
