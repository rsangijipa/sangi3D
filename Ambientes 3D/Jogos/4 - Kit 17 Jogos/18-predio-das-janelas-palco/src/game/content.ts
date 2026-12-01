import type {
  AlvoId,
  MapaAtributos,
  PalcoDef,
  PalcoId,
  FormaObjeto,
} from './types.ts';
import { criarRng, rngFloat, rngPick } from './rng.ts';

/**
 * Banco de conteúdo dos seis palcos do Prédio das Janelas-Palco.
 *
 * Nível 0 = andar de baixo, 1 = andar do meio, 2 = andar de cima.
 * Coluna 0 = janela da esquerda na câmera padrão, 1 = janela da direita.
 */
export const PALCOS: readonly PalcoDef[] = [
  {
    id: 'p1',
    nivel: 0,
    coluna: 0,
    acao: {
      id: 'dormir',
      gerundio: 'dormindo na cama',
      quem: 'Quem está dormindo na cama?',
      rotulo: 'dormir',
    },
    objeto: { id: 'cama', rotulo: 'cama', artigo: 'a', forma: 'cama' },
    ator: 'o boneco que dorme',
    camisa: '#c96f4a',
    cortina: '#e8dcc2',
    parede: '#f0e2c4',
    piso: '#9a6a44',
    luzInterna: 0.85,
    ciclo: 6,
    relacao: {
      sujeito: 'o boneco',
      referencia: 'a cama',
      preposicao: 'em cima da cama',
      visivelDaCameraPadrao: true,
    },
    moveis: ['cama', 'tapete'],
  },
  {
    id: 'p2',
    nivel: 0,
    coluna: 1,
    acao: {
      id: 'escovar',
      gerundio: 'escovando o cachorro',
      quem: 'Quem está escovando o cachorro?',
      rotulo: 'escovar o cachorro',
    },
    objeto: { id: 'escova', rotulo: 'escova', artigo: 'a', forma: 'escova' },
    ator: 'o boneco que escova',
    camisa: '#4f8f8a',
    cortina: '#d9c7a1',
    parede: '#e8dcc2',
    piso: '#8d6440',
    luzInterna: 1.05,
    ciclo: 4.5,
    relacao: {
      sujeito: 'a escova',
      referencia: 'o pelo do cachorro',
      preposicao: 'em cima do pelo do cachorro',
      visivelDaCameraPadrao: true,
    },
    moveis: ['tapete'],
  },
  {
    id: 'p3',
    nivel: 1,
    coluna: 0,
    acao: {
      id: 'ler',
      gerundio: 'lendo um livro',
      quem: 'Quem está lendo o livro?',
      rotulo: 'ler',
    },
    objeto: { id: 'livro', rotulo: 'livro', artigo: 'o', forma: 'livro' },
    ator: 'o boneco que lê',
    camisa: '#7a6bb0',
    cortina: '#cfd8d0',
    parede: '#ecdfc0',
    piso: '#94673f',
    luzInterna: 0.95,
    ciclo: 5.5,
    relacao: {
      sujeito: 'o livro',
      referencia: 'as mãos do boneco',
      preposicao: 'em cima das mãos do boneco',
      visivelDaCameraPadrao: true,
    },
    moveis: ['cadeira', 'tapete'],
  },
  {
    id: 'p4',
    nivel: 1,
    coluna: 1,
    acao: {
      id: 'tambor',
      gerundio: 'tocando o tambor',
      quem: 'Quem está tocando o tambor?',
      rotulo: 'tocar o tambor',
    },
    objeto: { id: 'tambor', rotulo: 'tambor', artigo: 'o', forma: 'tambor' },
    ator: 'o boneco que toca o tambor',
    camisa: '#d9a33c',
    cortina: '#e3cfa7',
    parede: '#eadcb9',
    piso: '#8f6242',
    luzInterna: 1.2,
    ciclo: 3,
    relacao: {
      sujeito: 'a baqueta',
      referencia: 'o tambor',
      preposicao: 'em cima do tambor',
      visivelDaCameraPadrao: true,
    },
    moveis: ['tapete'],
  },
  {
    id: 'p5',
    nivel: 2,
    coluna: 0,
    acao: {
      id: 'regar',
      gerundio: 'regando as plantas',
      quem: 'Quem está regando as plantas?',
      rotulo: 'regar as plantas',
    },
    objeto: { id: 'regador', rotulo: 'regador', artigo: 'o', forma: 'regador' },
    ator: 'o boneco que rega',
    camisa: '#5f9e4a',
    cortina: '#d6c6a4',
    parede: '#f2e6cb',
    piso: '#a0714a',
    luzInterna: 1.1,
    ciclo: 5,
    relacao: {
      sujeito: 'o regador',
      referencia: 'o vaso de plantas',
      preposicao: 'ao lado do vaso de plantas',
      visivelDaCameraPadrao: true,
    },
    moveis: ['vaso'],
  },
  {
    id: 'p6',
    nivel: 2,
    coluna: 1,
    acao: {
      id: 'cozinhar',
      gerundio: 'cozinhando na panela',
      quem: 'Quem está cozinhando na panela?',
      rotulo: 'cozinhar',
    },
    objeto: { id: 'panela', rotulo: 'panela', artigo: 'a', forma: 'panela' },
    ator: 'o boneco que cozinha',
    camisa: '#b3543f',
    cortina: '#cbb9a0',
    parede: '#efe0bf',
    piso: '#996a41',
    luzInterna: 1.25,
    ciclo: 4,
    relacao: {
      sujeito: 'a panela',
      referencia: 'o fogão',
      preposicao: 'em cima do fogão',
      visivelDaCameraPadrao: true,
    },
    moveis: ['fogao'],
  },
];

export const PALCO_BY_ID: Record<PalcoId, PalcoDef> = Object.fromEntries(
  PALCOS.map((p) => [p.id, p]),
) as Record<PalcoId, PalcoDef>;

export const PALCO_IDS: readonly PalcoId[] = PALCOS.map((p) => p.id);

/** Alvo espacial fora das janelas: o gato de brinquedo na base do prédio. */
export const ALVO_GATO = {
  alvo: 'gato' as const,
  nome: 'o gato de brinquedo',
  rotuloPosicao: 'na base do prédio, à esquerda',
  /** Frase usada nas perguntas sobre o gato. */
  quem: 'Onde está o gato de brinquedo?',
  objeto: 'o gato de brinquedo',
};

export const ROTULO_NIVEL: Record<0 | 1 | 2, string> = {
  0: 'no andar de baixo',
  1: 'no andar do meio',
  2: 'no andar de cima',
};

export const ROTULO_COLUNA: Record<0 | 1, string> = {
  0: 'à esquerda',
  1: 'à direita',
};

/** Descrição posicional completa de um palco (usada nas opções de resposta). */
export function rotuloPosicao(palco: PalcoDef): string {
  return `${ROTULO_NIVEL[palco.nivel]} ${ROTULO_COLUNA[palco.coluna]}`;
}

/** Texto curto para o HUD ("2º andar · direita"). */
export function rotuloCurto(palco: PalcoDef): string {
  const andar = ['1º', '2º', '3º'][palco.nivel];
  const lado = ['esquerda', 'direita'][palco.coluna];
  return `${andar} andar · ${lado}`;
}

export const PALETA_CORTINAS = [
  '#e8dcc2',
  '#d9c7a1',
  '#cfd8d0',
  '#e3cfa7',
  '#d6c6a4',
  '#cbb9a0',
  '#d8cfc0',
  '#c6cfc0',
] as const;

export const PALETA_CAMISAS = [
  '#c96f4a',
  '#4f8f8a',
  '#7a6bb0',
  '#d9a33c',
  '#5f9e4a',
  '#b3543f',
  '#3f7d9c',
  '#9c5f8f',
] as const;

/**
 * Sorteia os atributos visuais por sessão.
 * Usa um fluxo de RNG próprio, independente do gerador de perguntas, para que
 * cor de cortina, luz interna e cor de camisa não correlacionem com o gabarito.
 */
export function sortearAtributos(seed: number): MapaAtributos {
  const rng = criarRng((seed ^ 0x9e3779b9) >>> 0);
  const mapa = {} as MapaAtributos;
  for (const palco of PALCOS) {
    mapa[palco.id] = {
      cortina: rngPick(rng, PALETA_CORTINAS),
      luzInterna: Math.round(rngFloat(rng, 0.7, 1.35) * 100) / 100,
      camisa: rngPick(rng, PALETA_CAMISAS),
    };
  }
  return mapa;
}

/** Móveis disponíveis para a cena (consulta rápida). */
export const MOVEIS_DISPONIVEIS: readonly FormaObjeto[] = [
  'cama',
  'cadeira',
  'fogao',
  'tambor',
  'panela',
  'regador',
  'livro',
  'escova',
  'vaso',
  'tapete',
];

export function ehAlvoJanela(alvo: AlvoId): alvo is PalcoId {
  return alvo !== 'gato';
}
