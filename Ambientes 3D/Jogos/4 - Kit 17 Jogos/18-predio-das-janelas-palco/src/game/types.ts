/**
 * Contratos de dados do Prédio das Janelas-Palco.
 *
 * Este arquivo é a fonte única de verdade para posições, ações, objetos,
 * relações espaciais e atributos visuais. Cena 3D, gerador de perguntas e HUD
 * consomem apenas estes tipos — não há índices fixos de janela em outro lugar.
 */

export type Nivel = 0 | 1 | 2; // 0 = andar de baixo, 2 = andar de cima
export type Coluna = 0 | 1; // 0 = esquerda na tela (câmera padrão), 1 = direita
export type PalcoId = 'p1' | 'p2' | 'p3' | 'p4' | 'p5' | 'p6';
export type AlvoId = PalcoId | 'gato';
export type TipoPergunta = 'quem' | 'objeto' | 'onde' | 'preposicao' | 'relacao';

export type PoseBoneco =
  | 'regar'
  | 'cozinhar'
  | 'ler'
  | 'tambor'
  | 'dormir'
  | 'escovar';

export type FormaObjeto =
  | 'regador'
  | 'panela'
  | 'livro'
  | 'tambor'
  | 'cama'
  | 'escova'
  | 'cadeira'
  | 'fogao'
  | 'vaso'
  | 'tapete';

/** Relação espacial explícita, usada pelas perguntas de preposição. */
export interface RelacaoEspacial {
  /** Coisa que ocupa a posição (ex.: 'o regador'). */
  sujeito: string;
  /** Coisa usada como referência (ex.: 'o vaso de plantas'). */
  referencia: string;
  /** Preposição canônica (ex.: 'ao lado do vaso de plantas'). */
  preposicao: string;
  /** A relação é visível na câmera padrão? */
  visivelDaCameraPadrao: boolean;
}

export interface AcaoDef {
  id: PoseBoneco;
  /** Forma verbal para a ação em movimento ("regando as plantas"). */
  gerundio: string;
  /** Pergunta usada no tipo 'quem' ("Quem está regando as plantas?"). */
  quem: string;
  /** Rótulo curto para UI e leitura do aplicador. */
  rotulo: string;
}

export interface ObjetoDef {
  id: FormaObjeto;
  rotulo: string;
  /** Artigo + nome para frases ("o regador"). */
  artigo: string;
  forma: FormaObjeto;
}

export interface PalcoDef {
  id: PalcoId;
  nivel: Nivel;
  coluna: Coluna;
  acao: AcaoDef;
  objeto: ObjetoDef;
  /** Nome do boneco (sem feições; identidade apenas verbal). */
  ator: string;
  /** Cor de roupa do boneco (atributo visual, não pista de resposta). */
  camisa: string;
  /** Cor da cortina (atributo visual, não pista de resposta). */
  cortina: string;
  /** Cor da parede interna. */
  parede: string;
  /** Tom do piso interno (madeira). */
  piso: string;
  /** Intensidade da luz interna (0.6 a 1.4). */
  luzInterna: number;
  /** Duração do ciclo de animação da ação, em segundos. */
  ciclo: number;
  relacao: RelacaoEspacial;
  /** Objetos extras de cena (móveis). */
  moveis: FormaObjeto[];
}

export interface Opcao {
  id: string;
  texto: string;
  alvo: AlvoId;
}

export interface Pergunta {
  id: string;
  tipo: TipoPergunta;
  enunciado: string;
  opcoes: Opcao[];
  /** Índice da opção correta. */
  correta: number;
  /** Alvo (janela ou gato) que satisfaz a pergunta. */
  alvo: AlvoId;
  /** Dica curta, sem revelar o alvo diretamente. */
  dica: string;
  /** Atributos visuais usados nesta questão — apenas registro para auditoria. */
  atributos: {
    cortina: string;
    luzInterna: number;
    camisa: string;
  };
}

/** Atributos visuais sorteados por sessão, independentes do gabarito. */
export interface AtributosVisuais {
  cortina: string;
  luzInterna: number;
  camisa: string;
}

export type MapaAtributos = Record<PalcoId, AtributosVisuais>;

export interface RegistroTentativa {
  tentativa: string;
  alvo: AlvoId;
  tipo: TipoPergunta;
  ajuda: 'nenhuma' | 'dica' | 'repeticao';
  resultado: 'acertou' | 'errou';
  /** Epoch ms apenas para ordenar registros locais; nunca exportado como dado pessoal. */
  ts: number;
}

export type Modo = 'livre' | 'guiado' | 'aplicador';

export interface EstadoSessao {
  modo: Modo;
  semente: number;
  tentativas: number;
  acertos: number;
  historico: RegistroTentativa[];
}
