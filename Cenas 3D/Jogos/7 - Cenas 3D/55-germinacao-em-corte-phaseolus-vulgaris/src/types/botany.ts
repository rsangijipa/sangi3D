export type EpistemicLevel = 'fonte' | 'aproximacao' | 'ficcao';

export type CameraViewId = 'bancada' | 'corte' | 'macro_raiz' | 'brotacao';

export type LightingPresetId = 'estudio' | 'manha' | 'contraluz' | 'rasante';

export type QualitySetting = 'auto' | 'baixa' | 'media' | 'alta';
export type ResolvedQuality = 'baixa' | 'media' | 'alta' | 'ultra';

export type StructureId =
  | 'tegumento'
  | 'hilo_micropila'
  | 'radicula'
  | 'pelos_radiculares'
  | 'raizes_laterais'
  | 'hipocotilo'
  | 'cotiledones'
  | 'folhas_primarias';

export interface StructureInfo {
  id: StructureId;
  nome: string;
  nomeCientifico: string;
  funcao: string;
  detalheMecanismo: string;
  nivelEpistemico: EpistemicLevel;
  notaEpistemica: string;
  shortcut: string;
}

export interface TimelineMilestone {
  id: string;
  dia: number;
  titulo: string;
  resumo: string;
  ciatStage?: string;
}

export interface SimulationParams {
  day: number;
  playing: boolean;
  speedMultiplier: number; // 0.25, 1, 4, 12
  vesselTiltDeg: number; // -135 to 135
  moisture: number; // 0..1 illustrative
  lightIntensity: number; // 0..1 illustrative
  lightingPreset: LightingPresetId;
  quality: QualitySetting;
  reducedMotion: boolean;
  selectedStructure: StructureId | null;
  isolateSelected: boolean;
}

export interface EngineDiagnostics {
  threeVersion: string;
  rendererName: string;
  isSoftwareGl: boolean;
  resolvedQuality: ResolvedQuality;
  pixelRatio: number;
  drawCalls: number;
  triangles: number;
  fps: number;
  frameTimeMs: number;
}

export interface ScientificSource {
  id: string;
  titulo: string;
  organizacao: string;
  url: string;
  cobre: string;
}

export const THREE_PINNED_VERSION = '0.175.0';
export const SCENE_SEED = 20260417;

export const TIMELINE_MILESTONES: TimelineMilestone[] = [
  {
    id: 'embebicao',
    dia: 0.5,
    titulo: 'Embebição',
    resumo: 'A semente absorve água pela micrópila e pelo tegumento, intumesce e reativa o metabolismo embrionário.',
    ciatStage: 'V0',
  },
  {
    id: 'radicula',
    dia: 2.2,
    titulo: 'Emergência da radícula',
    resumo: 'O tegumento rompe próximo ao hilo; a radícula emerge e curva-se para baixo por gravitropismo positivo.',
    ciatStage: 'V0–V1',
  },
  {
    id: 'alca',
    dia: 4.0,
    titulo: 'Alça do hipocótilo e pelos',
    resumo: 'O hipocótilo forma um gancho protetor para atravessar o solo; pelos radiculares surgem atrás do ápice da raiz.',
    ciatStage: 'V1',
  },
  {
    id: 'emergencia',
    dia: 6.2,
    titulo: 'Emergência epígea',
    resumo: 'A alça rompe a superfície, endireita-se ao receber luz e ergue os dois cotilédones acima do solo.',
    ciatStage: 'V1 (Emergência)',
  },
  {
    id: 'folhas',
    dia: 10.5,
    titulo: 'Folhas primárias',
    resumo: 'O epicótilo expande o primeiro par de folhas verdadeiras simples (cordiformes e opostas) enquanto os cotilédones esvaziam reservas.',
    ciatStage: 'V2',
  },
];

export const STRUCTURES: Record<StructureId, StructureInfo> = {
  tegumento: {
    id: 'tegumento',
    nome: 'Tegumento (casca)',
    nomeCientifico: 'Testa',
    funcao: 'Revestimento protetor que resguarda o embrião contra dessecação e danos mecânicos.',
    detalheMecanismo: 'Hidrata-se e amolece na embebição; rompe-se próximo ao hilo quando a radícula pressiona por turgor.',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Morfologia e deiscência na germinação confirmadas para Phaseolus vulgaris.',
    shortcut: '1',
  },
  hilo_micropila: {
    id: 'hilo_micropila',
    nome: 'Hilo e micrópila',
    nomeCientifico: 'Hilum · Micropyle',
    funcao: 'O hilo é a cicatriz de inserção na vagem; a micrópila é o poro adjacente por onde entra água inicial.',
    detalheMecanismo: 'Em sementes secas de feijão, o hilo mede ~2,1–2,6 mm; a micrópila atua como porta principal de embebição.',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Dimensões médias de hilo (2,1–2,6 mm) e função da micrópila documentadas.',
    shortcut: '2',
  },
  radicula: {
    id: 'radicula',
    nome: 'Radícula (raiz primária)',
    nomeCientifico: 'Radicula / Coifa',
    funcao: 'Primeira estrutura a emergir; fixa a plântula no solo e absorve água e íons minerais.',
    detalheMecanismo: 'Na coifa (ápice), estatolitos de amido sedimentam pela gravidade na columela, redistribuindo auxina (modelo Cholodny-Went) para curvar a raiz para baixo.',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Gravitropismo positivo por sedimentação de estatolitos e redistribuição de auxina confirmado.',
    shortcut: '3',
  },
  pelos_radiculares: {
    id: 'pelos_radiculares',
    nome: 'Pelos radiculares',
    nomeCientifico: 'Zona pilífera',
    funcao: 'Projeções tubulares da epiderme que ampliam fortemente a superfície de absorção de água e nutrientes.',
    detalheMecanismo: 'Diferenciam-se na zona de maturação (~20–30 mm atrás da ponta da raiz); a zona meristemática apical permanece lisa.',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Posição na zona pilífera confirmada; densidade e espessura ampliadas para leitura macro 3D (◐).',
    shortcut: '4',
  },
  raizes_laterais: {
    id: 'raizes_laterais',
    nome: 'Raízes laterais',
    nomeCientifico: 'Radices laterales',
    funcao: 'Ramificações secundárias que exploram o substrato lateralmente e ampliam ancoragem.',
    detalheMecanismo: 'Originam-se no periciclo na região mais madura da raiz primária e crescem em ângulos inclinados (plagiogravitropismo).',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Ramificação lateral precoce confirmada; ângulos e número exato em corte simplificados (◐).',
    shortcut: '5',
  },
  hipocotilo: {
    id: 'hipocotilo',
    nome: 'Hipocótilo (alça)',
    nomeCientifico: 'Hypocotylus',
    funcao: 'Eixo caulinar abaixo dos cotilédones; forma a alça protetora que rompe o solo e eleva os cotilédones.',
    detalheMecanismo: 'Ao liderar com a curvatura do gancho, evita atrito direto nos cotilédones e no ápice caulinar; ao detectar luz, o gancho se abre e cresce para o alto e em direção à luz (fototropismo).',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Formação e abertura da alça do hipocótilo na germinação epígea confirmadas.',
    shortcut: '6',
  },
  cotiledones: {
    id: 'cotiledones',
    nome: 'Cotilédones',
    nomeCientifico: 'Cotyledones',
    funcao: 'Folhas embrionárias carnosas que armazenam amido e proteínas para nutrir a plântula antes das folhas verdadeiras.',
    detalheMecanismo: 'Na germinação epígea do feijão, são erguidos acima do solo, esverdeiam temporariamente e murcham após transferir reservas às folhas primárias.',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Elevação epígea, fotossíntese temporária e senescência confirmadas.',
    shortcut: '7',
  },
  folhas_primarias: {
    id: 'folhas_primarias',
    nome: 'Folhas primárias',
    nomeCientifico: 'Eófilos (estágio V2)',
    funcao: 'Primeiro par de folhas verdadeiras, simples e opostas, responsáveis pela fotossíntese autônoma da plântula.',
    detalheMecanismo: 'Desenvolvem-se a partir do epicótilo/plúmula entre os cotilédones (estágio CIAT V2, ~8–12 dias) e orientam o limbo para a fonte luminosa.',
    nivelEpistemico: 'fonte',
    notaEpistemica: 'Folhas simples opostas e sequência V1→V2 confirmadas (folhas trifolioladas surgem apenas depois, em V3).',
    shortcut: '8',
  },
};

export const CAMERA_VIEWS: {
  id: CameraViewId;
  label: string;
  atalho: string;
  descricao: string;
}[] = [
  { id: 'bancada', label: 'Bancada', atalho: 'Q', descricao: 'Enquadramento geral junto à janela' },
  { id: 'corte', label: 'Corte', atalho: 'W', descricao: 'Vista frontal do perfil de solo e eixos' },
  { id: 'macro_raiz', label: 'Macro da raiz', atalho: 'E', descricao: 'Detalhe de coifa, zona pilífera e grãos' },
  { id: 'brotacao', label: 'Brotação', atalho: 'R', descricao: 'Alça, cotilédones e folhas primárias' },
];

export const LIGHTING_PRESETS: {
  id: LightingPresetId;
  label: string;
}[] = [
  { id: 'estudio', label: 'Estúdio neutro' },
  { id: 'manha', label: 'Manhã na janela' },
  { id: 'contraluz', label: 'Contraluz' },
  { id: 'rasante', label: 'Luz rasante' },
];

export const SCIENTIFIC_SOURCES: ScientificSource[] = [
  {
    id: 'britannica',
    titulo: 'Germination — Epigeal and hypogeal development',
    organizacao: 'Encyclopaedia Britannica',
    url: 'https://www.britannica.com/science/germination',
    cobre: 'Definição de germinação epígea em Phaseolus vulgaris, radícula e elevação dos cotilédones.',
  },
  {
    id: 'libretexts',
    titulo: 'Seed Germination and Seedling Development (Phaseolus vulgaris)',
    organizacao: 'Biology LibreTexts',
    url: 'https://bio.libretexts.org/',
    cobre: 'Papel da alça do hipocótilo contra abrasão do solo, abertura ao sol e folhas primárias opostas.',
  },
  {
    id: 'ciat',
    titulo: 'Stages of Development of the Common Bean Plant (V0–V2)',
    organizacao: 'CIAT — International Center for Tropical Agriculture',
    url: 'https://cgspace.cgiar.org/',
    cobre: 'Ordem e prazos das etapas V0 (embebição/radícula), V1 (emergência) e V2 (folhas primárias simples).',
  },
  {
    id: 'nih_gravitropism',
    titulo: 'Root Gravitropism: Statolith Sedimentation and Auxin Redistribution',
    organizacao: 'NIH / PubMed Central & LibreTexts Plant Physiology',
    url: 'https://pmc.ncbi.nlm.nih.gov/',
    cobre: 'Células da columela na coifa, estatolitos de amido e teoria Cholodny-Went para curvatura radicular.',
  },
  {
    id: 'morphometry',
    titulo: 'Seed Morphometry and Hilum Measurements in Phaseolus vulgaris Landraces',
    organizacao: 'ResearchGate / USV Botanical Studies',
    url: 'https://www.researchgate.net/',
    cobre: 'Comprimento típico da semente (8–20 mm; média ~14 mm), hilo (~2,1–2,6 mm) e zona pilífera (~20–30 mm do ápice).',
  },
];
