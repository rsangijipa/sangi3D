import type { ScientificClaim, StructureId, StructureInfo } from '../types/botany';

export const STRUCTURES: Record<StructureId, StructureInfo> = {
  baculo: {
    id: 'baculo',
    name: 'Báculo (Ápice circinado)',
    subtitle: 'Vernação circinada',
    role: 'Protege o meristema apical delicado no centro da espiral enquanto a fronde cresce em direção à luz.',
    observation:
      'Desenrola-se da base para a ponta (sequência acrópeta) por elongação celular diferencial maior no lado adaxial (interno) da curvatura.',
    basis: '●',
    focusView: 'macro',
  },
  raque: {
    id: 'raque',
    name: 'Raque',
    subtitle: 'Eixo central da lâmina',
    role: 'Sustenta as pinas laterais e conduz água, sais minerais e fotoassimilados ao longo da fronde.',
    observation:
      'Afina-se progressivamente até o ápice e apresenta um sulco longitudinal na face adaxial (superior).',
    basis: '●',
    focusView: 'fronde',
  },
  estipe: {
    id: 'estipe',
    name: 'Estipe (Pecíolo)',
    subtitle: 'Haste basal da fronde',
    role: 'Eleva a lâmina foliar acima do rizoma e do estrato de serapilheira, resistindo à flexão e ao vento.',
    observation:
      'Mais espesso e escuro próximo ao solo, densamente revestido por escamas protetoras na fase jovem.',
    basis: '●',
    focusView: 'barranco',
  },
  pina: {
    id: 'pina',
    name: 'Pina',
    subtitle: 'Divisão primária da lâmina',
    role: 'Realiza a fotossíntese e abriga, quando fértil e madura, as estruturas reprodutivas na face inferior.',
    observation:
      'Nasce dobrada contra a raque e também enrolada na própria ponta; desdobra-se em sequência sem atravessar o eixo.',
    basis: '●',
    focusView: 'fronde',
  },
  escamas: {
    id: 'escamas',
    name: 'Escamas (Ramenta)',
    subtitle: 'Indumento escarioso',
    role: 'Revestem o rizoma, o estipe e o báculo jovem contra dessecação, radiação excessiva e herbivoria.',
    observation:
      'Lâminas finas e alongadas de aspecto papiráceo, mais densas na base e na face externa do enrolamento.',
    basis: '●',
    focusView: 'macro',
  },
  pelos: {
    id: 'pelos',
    name: 'Pelos (Tricomas)',
    subtitle: 'Indumento filamentoso',
    role: 'Auxiliam na retenção de uma camada limite úmida e na proteção dos tecidos jovens em expansão.',
    observation:
      'Filamentos translúcidos visíveis no modo Macro e sob contraluz ao longo da raque superior e margens jovens.',
    basis: '●',
    focusView: 'macro',
  },
  soros: {
    id: 'soros',
    name: 'Soros',
    subtitle: 'Agrupamentos de esporângios (face abaxial)',
    role: 'Produzem e liberam esporos por meiose na face inferior (verso) das pinas maduras.',
    observation:
      'Ausentes no báculo ainda imaturo; surgem em fileiras ao longo das nervuras secundárias nas pinas basais já abertas.',
    basis: '●',
    focusView: 'verso',
  },
  rizoma: {
    id: 'rizoma',
    name: 'Rizoma e raízes',
    subtitle: 'Caule rastejante basal',
    role: 'Fixa a planta ao barranco, armazena reservas e origina novas frondes em espiral.',
    observation:
      'Ancorado na camada orgânica úmida do talude, coberto por escamas escuras e raízes fibrosas.',
    basis: '●',
    focusView: 'barranco',
  },
  barranco: {
    id: 'barranco',
    name: 'Barranco úmido',
    subtitle: 'Substrato e micro-habitat',
    role: 'Retém umidade capilar e sombra parcial que favorecem a germinação de esporos e a turgescência do báculo.',
    observation:
      'Solo argilo-orgânico com musgos, fragmentos rochosos e serapilheira que amortecem variações de umidade.',
    basis: '◐',
    focusView: 'barranco',
  },
};

export const STRUCTURE_ORDER: StructureId[] = [
  'baculo',
  'raque',
  'pina',
  'escamas',
  'pelos',
  'soros',
  'estipe',
  'rizoma',
  'barranco',
];

export const SCIENTIFIC_CLAIMS: ScientificClaim[] = [
  {
    symbol: '●',
    title: 'Vernação circinada e desenrolamento acrópeto',
    detail:
      'Frondes jovens de samambaias leptosporangiadas mantêm o ápice meristemático protegido no interior de uma espiral plana (báculo) e desenrolam-se sequencialmente da base para o ápice.',
    source: 'Encyclopaedia Britannica — Fern (Morphology & Circinate vernation); Vasco, Moran & Ambrose (2013), Frontiers in Plant Science.',
  },
  {
    symbol: '●',
    title: 'Elongação adaxial regulada por auxina',
    detail:
      'O desenrolamento ocorre porque as células da face adaxial (interna) da raque se alongam mais rapidamente que as da face abaxial (externa), em resposta ao transporte basípeto de auxina vinda das pinas jovens.',
    source: 'Briggs, Steeves, Voeller & White — estudos experimentais de fisiologia do desenvolvimento de frondes (acervo NIH/PMC).',
  },
  {
    symbol: '●',
    title: 'Irreversibilidade biológica do crescimento',
    detail:
      'Na planta viva, a distensão celular e a lignificação dos tecidos tornam o desenrolamento irreversível. O controle deslizante desta cena é reversível apenas como recurso visual para comparar estágios.',
    source: 'Fisiologia vegetal do alongamento celular irreversível em pteridófitas.',
  },
  {
    symbol: '●',
    title: 'Indumento (escamas e tricomas) e soros abaxiais',
    detail:
      'Escamas (ramenta) e tricomas protegem estipe, raque e ápice jovem. Os soros (agrupamentos de esporângios) formam-se na face abaxial (verso) de pinas maduras de frondes férteis.',
    source: 'USDA / Flora glossaries & Encyclopaedia Britannica — Pteridophyta morphology.',
  },
  {
    symbol: '◐',
    title: 'Morfologia genérica composta e escala ilustrativa',
    detail:
      'Sem atribuir espécie específica: a curvatura paramétrica, o número reduzido de pares de pinas, a densidade de escamas/pelos e o micro-relevo do barranco são aproximações proporcionais para legibilidade em 3D.',
  },
  {
    symbol: '◐',
    title: 'Estados de umidade e gotículas',
    detail:
      'A resposta óptica entre Seco, Úmido e Após chuva (escurecimento, redução de rugosidade superficial e gotas por tensão superficial) é modelada visualmente sem simular física de fluidos completa.',
  },
  {
    symbol: '✦',
    title: 'Áudio ambiental sintetizado',
    detail:
      'Quando ativado manualmente pelo usuário, o som de brisa úmida e gotejamento é gerado em tempo real por síntese procedural (Web Audio), com finalidade exclusivamente sensorial.',
  },
];

export const BOTANICAL_DISCLAIMER =
  'Modelo educativo de samambaia genérica (Polypodiopsida). Não serve para identificar espécies, avaliar toxicidade ou orientar decisões de consumo, uso medicinal ou manejo.';

export const SCALE_NOTE = 'Escala ilustrativa (dimensões variam amplamente entre gêneros).';
