/**
 * Gerador de perguntas do jogo 18 — Prédio das Janelas-Palco.
 *
 * Design (CONTRATO.md "API pública obrigatória" + GDD):
 * - **Respostas por predicado**: o gabarito vem sempre do banco de entidades
 *   (`content.ts`) — ação (`quem`), objeto (`onde está`), andar (`em que
 *   andar`), relação espacial declarada em `PalcoDef.relacao`
 *   (`preposicao`) e o alvo especial `gato` (`relacao`, fora das janelas).
 *   Nenhum índice fixo de janela em lugar algum.
 * - **Contrabalanço por posição**: `gerarSequencia` emite blocos de 6
 *   perguntas; cada um dos 6 palcos é alvo exatamente uma vez por bloco, em
 *   ordem embaralhada pelo RNG da semente. Blocos incompletos (fim de
 *   sequência) usam o prefixo de uma nova ordem embaralhada, sem repetir
 *   palco dentro do próprio bloco. A sequência NUNCA elege o gato — o gato
 *   fica para `gerarPergunta` (pergunta isolada), preservando o
 *   contrabalanço por posição.
 * - **Preposição**: usa `PalcoDef.relacao` e só é gerada quando
 *   `relacao.visivelDaCameraPadrao === true` (a câmera padrão precisa
 *   discriminar a relação — nada de "atrás/na frente" ambíguo).
 * - **Independência de atributos**: `atributos` (cortina, luz interna,
 *   camisa) é apenas auditoria copiada para `Pergunta.atributos`. Nenhuma
 *   decisão de tipo/alvo/sabor/dica lê valores de `atributos`, então a
 *   pergunta (menos o registro de auditoria) é idêntica para qualquer mapa.
 * - **Unicidade**: toda pergunta passa por `perguntaValida` — exatamente
 *   UMA opção satisfaz o predicado, apontada por `correta`. Geração com 0 ou
 *   mais de 1 satisfatória é descartada e refeita (limite de 64 tentativas;
 *   esgotado, cai no fallback determinístico `quem`, sempre único no banco).
 * - **IDs**: hash estável do conteúdo (tipo|alvo|enunciado) — determinístico
 *   por semente, sem dados pessoais.
 *
 * Casos extremos: `quantidade <= 0` devolve `[]`; `quantidade` fracionária é
 * truncada; semente qualquer (inclusive 0) é aceita por `criarRng`.
 */
import type {
  AlvoId,
  AtributosVisuais,
  MapaAtributos,
  Opcao,
  PalcoDef,
  PalcoId,
  Pergunta,
  TipoPergunta,
} from './types.ts';
import {
  ALVO_GATO,
  PALCOS,
  PALCO_BY_ID,
  PALCO_IDS,
  ROTULO_NIVEL,
  rotuloPosicao,
} from './content.ts';
import { criarRng, embaralhar, rngPick } from './rng.ts';

/** Tipos cuja resposta é uma janela (palco) — o gato é o tipo `relacao`. */
type TipoPerguntaPalco = Exclude<TipoPergunta, 'relacao'>;

/** Todos os tipos possíveis numa pergunta isolada (inclui o gato). */
const TIPOS_PERGUNTA: readonly TipoPergunta[] = [
  'quem',
  'objeto',
  'onde',
  'preposicao',
  'relacao',
];

/** Tentativas de regeração antes do fallback determinístico. */
const LIMITE_REGERACAO = 64;

/** Pergunta sem id/correta — completa por `finalizar`. */
type BasePergunta = Omit<Pergunta, 'id' | 'correta'>;

/**
 * Janela da coluna esquerda por andar — referência das opções de andar
 * erradas (o alvo da opção correta de andar é sempre o palco da pergunta).
 */
const PALCO_ESQUERDA_POR_NIVEL = new Map<number, PalcoId>(
  PALCOS.filter((p) => p.coluna === 0).map((p) => [p.nivel, p.id]),
);

// ---------------------------------------------------------------------------
// Textos canônicos (os testes e a UI dependem destes moldes).
// ---------------------------------------------------------------------------

function textoDeObjeto(p: PalcoDef): string {
  return `Onde está ${p.objeto.artigo} ${p.objeto.rotulo}?`;
}

function textoDeOndeObjeto(p: PalcoDef): string {
  return `Em que andar está ${p.objeto.artigo} ${p.objeto.rotulo}?`;
}

function textoDeOndeAtor(p: PalcoDef): string {
  return `Em que andar está o boneco que está ${p.acao.gerundio}?`;
}

function textoDePreposicao(p: PalcoDef): string {
  return `Em que janela ${p.relacao.sujeito} está ${p.relacao.preposicao}?`;
}

// ---------------------------------------------------------------------------
// Atributos de auditoria (cópia defensiva; nunca participam do gabarito).
// ---------------------------------------------------------------------------

function copiarAtributos(a: AtributosVisuais): AtributosVisuais {
  return { cortina: a.cortina, luzInterna: a.luzInterna, camisa: a.camisa };
}

// ---------------------------------------------------------------------------
// Opções.
// ---------------------------------------------------------------------------

/**
 * Opções de posição para uma pergunta cujo alvo é `alvo`.
 *
 * - Alvo de janela: as 6 posições de janela, na ordem canônica de `PALCOS`
 *   ("no andar de cima à esquerda" etc.), sem a posição do gato.
 * - Alvo `gato`: as 6 posições de janela + a posição do gato
 *   ("na base do prédio, à esquerda") por último.
 *
 * `textoBase`, quando dado, prefixa o rótulo posicional (ex.:
 * `opcoesPara('p3', 'A resposta é:')` → "A resposta é: no andar do meio à
 * esquerda"). As opções descrevem POSIÇÕES, nunca cores.
 */
export function opcoesPara(alvo: AlvoId, textoBase?: string): Opcao[] {
  const prefixo =
    typeof textoBase === 'string' && textoBase.trim().length > 0
      ? `${textoBase.trim()} `
      : '';
  const opcoes: Opcao[] = PALCOS.map((palco) => ({
    id: `op-${palco.id}`,
    texto: `${prefixo}${rotuloPosicao(palco)}`,
    alvo: palco.id,
  }));
  if (alvo === 'gato') {
    opcoes.push({
      id: 'op-gato',
      texto: `${prefixo}${ALVO_GATO.rotuloPosicao}`,
      alvo: 'gato',
    });
  }
  return opcoes;
}

/** Opções de uma pergunta de andar: os três níveis do prédio. */
function opcoesDeAndar(palco: PalcoDef): Opcao[] {
  return ([0, 1, 2] as const).map((nivel) => ({
    id: `op-andar-${nivel}`,
    texto: ROTULO_NIVEL[nivel],
    alvo:
      (nivel === palco.nivel
        ? palco.id
        : PALCO_ESQUERDA_POR_NIVEL.get(nivel)) ?? palco.id,
  }));
}

// ---------------------------------------------------------------------------
// Construtores de pergunta por tipo.
// ---------------------------------------------------------------------------

function montarQuem(palco: PalcoDef, atributos: MapaAtributos): BasePergunta {
  return {
    tipo: 'quem',
    enunciado: palco.acao.quem,
    opcoes: opcoesPara(palco.id),
    alvo: palco.id,
    dica: `Procure a janela com ${palco.objeto.artigo} ${palco.objeto.rotulo}.`,
    atributos: copiarAtributos(atributos[palco.id]),
  };
}

function montarObjeto(palco: PalcoDef, atributos: MapaAtributos): BasePergunta {
  return {
    tipo: 'objeto',
    enunciado: textoDeObjeto(palco),
    opcoes: opcoesPara(palco.id),
    alvo: palco.id,
    dica: `Procure a janela onde o boneco está ${palco.acao.gerundio}.`,
    atributos: copiarAtributos(atributos[palco.id]),
  };
}

function montarOnde(
  rng: () => number,
  palco: PalcoDef,
  atributos: MapaAtributos,
): BasePergunta {
  const peloAtor = rng() < 0.5;
  const enunciado = peloAtor ? textoDeOndeAtor(palco) : textoDeOndeObjeto(palco);
  const dica = peloAtor
    ? `Procure a janela com ${palco.objeto.artigo} ${palco.objeto.rotulo}.`
    : `Procure a janela onde o boneco está ${palco.acao.gerundio}.`;
  return {
    tipo: 'onde',
    enunciado,
    opcoes: opcoesDeAndar(palco),
    alvo: palco.id,
    dica,
    atributos: copiarAtributos(atributos[palco.id]),
  };
}

function montarPreposicao(palco: PalcoDef, atributos: MapaAtributos): BasePergunta {
  return {
    tipo: 'preposicao',
    enunciado: textoDePreposicao(palco),
    opcoes: opcoesPara(palco.id),
    alvo: palco.id,
    dica: `Procure a janela onde o boneco está ${palco.acao.gerundio}.`,
    atributos: copiarAtributos(atributos[palco.id]),
  };
}

/**
 * Pergunta `relacao`: onde está o gato de brinquedo (alvo espacial fora das
 * janelas). A auditoria de atributos usa um palco sorteado como marcador —
 * o gato não tem cortina/luz/camisa — e o valor sorteado NUNCA interfere no
 * gabarito (que é sempre o gato).
 */
function montarRelacaoGato(rng: () => number, atributos: MapaAtributos): BasePergunta {
  const marcador = rngPick(rng, PALCOS);
  return {
    tipo: 'relacao',
    enunciado: ALVO_GATO.quem,
    opcoes: opcoesPara('gato'),
    alvo: 'gato',
    dica: 'O gatinho não está em nenhuma janela.',
    atributos: copiarAtributos(atributos[marcador.id]),
  };
}

function montarDePalco(
  rng: () => number,
  atributos: MapaAtributos,
  palco: PalcoDef,
  tipo: TipoPerguntaPalco,
): BasePergunta {
  switch (tipo) {
    case 'quem':
      return montarQuem(palco, atributos);
    case 'objeto':
      return montarObjeto(palco, atributos);
    case 'onde':
      return montarOnde(rng, palco, atributos);
    case 'preposicao':
      // Só com relação visível da câmera padrão (senão cai em "quem").
      return palco.relacao.visivelDaCameraPadrao
        ? montarPreposicao(palco, atributos)
        : montarQuem(palco, atributos);
  }
}

/** Tipos elegíveis para um palco (preposição exige relação visível). */
function tiposElegiveis(palco: PalcoDef): readonly TipoPerguntaPalco[] {
  const tipos: TipoPerguntaPalco[] = ['quem', 'objeto', 'onde'];
  if (palco.relacao.visivelDaCameraPadrao) {
    tipos.push('preposicao');
  }
  return tipos;
}

// ---------------------------------------------------------------------------
// Validação por predicado (unicidade) e finalização.
// ---------------------------------------------------------------------------

/** Palcos do banco que satisfazem o predicato do enunciado. */
function palcosQueSatisfazem(p: BasePergunta): readonly PalcoDef[] {
  switch (p.tipo) {
    case 'quem':
      return PALCOS.filter((x) => x.acao.quem === p.enunciado);
    case 'objeto':
      return PALCOS.filter((x) => textoDeObjeto(x) === p.enunciado);
    case 'onde':
      return PALCOS.filter(
        (x) => textoDeOndeObjeto(x) === p.enunciado || textoDeOndeAtor(x) === p.enunciado,
      );
    case 'preposicao':
      return PALCOS.filter(
        (x) => x.relacao.visivelDaCameraPadrao && textoDePreposicao(x) === p.enunciado,
      );
    case 'relacao':
      return [];
  }
}

/**
 * Quantas opções satisfazem o predicato da pergunta, re-derivado do banco:
 * 1 = pergunta unívoca; 0 ou >1 = ambígua (rejeitada e regerada).
 */
function contarSatisfatorias(p: BasePergunta): number {
  if (p.tipo === 'relacao') {
    return p.enunciado === ALVO_GATO.quem
      ? p.opcoes.filter((o) => o.alvo === 'gato').length
      : 0;
  }
  const candidatas = palcosQueSatisfazem(p);
  if (p.tipo === 'onde') {
    const andares = new Set(candidatas.map((c) => ROTULO_NIVEL[c.nivel]));
    return p.opcoes.filter((o) => andares.has(o.texto)).length;
  }
  const ids = new Set<string>(candidatas.map((c) => c.id));
  return p.opcoes.filter((o) => ids.has(o.alvo)).length;
}

/** Id estável do conteúdo (FNV-1a de tipo|alvo|enunciado). */
function idDePergunta(p: BasePergunta): string {
  const chave = `${p.tipo}|${p.alvo}|${p.enunciado}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < chave.length; i += 1) {
    h ^= chave.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `q-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

/** Completa `correta` e `id` a partir da base montada. */
function finalizar(base: BasePergunta): Pergunta {
  const correta = base.opcoes.findIndex((o) => o.alvo === base.alvo);
  return { ...base, correta, id: idDePergunta(base) };
}

/** Válida = índice da correta existe, aponta para o alvo e há um único satisfatório. */
function perguntaValida(p: Pergunta): boolean {
  if (p.correta < 0 || p.correta >= p.opcoes.length) {
    return false;
  }
  const correta = p.opcoes[p.correta];
  return correta !== undefined && correta.alvo === p.alvo && contarSatisfatorias(p) === 1;
}

// ---------------------------------------------------------------------------
// API pública.
// ---------------------------------------------------------------------------

/**
 * Uma pergunta isolada por RNG (qualquer tipo, inclusive `relacao`/gato).
 * Rejeita e refaz enquanto a pergunta não for unívoca; o fallback
 * determinístico ("quem" do primeiro palco) é sempre único no banco atual.
 */
export function gerarPergunta(rng: () => number, atributos: MapaAtributos): Pergunta {
  for (let tentativa = 0; tentativa < LIMITE_REGERACAO; tentativa += 1) {
    const tipo = rngPick(rng, TIPOS_PERGUNTA);
    const base =
      tipo === 'relacao'
        ? montarRelacaoGato(rng, atributos)
        : montarDePalco(rng, atributos, rngPick(rng, PALCOS), tipo);
    const pergunta = finalizar(base);
    if (perguntaValida(pergunta)) {
      return pergunta;
    }
  }
  return finalizar(montarQuem(PALCOS[0], atributos));
}

/** Um bloco de 6 perguntas: cada palco é alvo exatamente uma vez. */
function gerarSlot(
  rng: () => number,
  atributos: MapaAtributos,
  palco: PalcoDef,
): Pergunta {
  for (let tentativa = 0; tentativa < LIMITE_REGERACAO; tentativa += 1) {
    const base = montarDePalco(rng, atributos, palco, rngPick(rng, tiposElegiveis(palco)));
    const pergunta = finalizar(base);
    if (perguntaValida(pergunta)) {
      return pergunta;
    }
  }
  return finalizar(montarQuem(palco, atributos));
}

/**
 * Sequência contrabalançada por semente: a cada bloco completo de 6 perguntas,
 * cada um dos 6 palcos é alvo exatamente uma vez, em ordem embaralhada pelo
 * RNG dentro do bloco. Nunca elege o gato. Reproduzível: mesma semente + mesmo
 * mapa de atributos ⇒ sequência idêntica (inclusive ids).
 */
export function gerarSequencia(
  seed: number,
  quantidade: number,
  atributos: MapaAtributos,
): Pergunta[] {
  const rng = criarRng(seed);
  const total = Math.max(0, Math.floor(quantidade));
  const perguntas: Pergunta[] = [];
  while (perguntas.length < total) {
    const ordem = embaralhar(rng, PALCO_IDS);
    for (const palcoId of ordem) {
      if (perguntas.length >= total) {
        break;
      }
      perguntas.push(gerarSlot(rng, atributos, PALCO_BY_ID[palcoId]));
    }
  }
  return perguntas;
}