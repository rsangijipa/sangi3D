/**
 * Estado da sessão do jogo 18 — Prédio das Janelas-Palco.
 *
 * Regras (CONTRATO.md "API pública obrigatória" + GDD):
 * - **Imutabilidade**: `registrarTentativa` devolve um NOVO `EstadoSessao` e
 *   nunca muta o estado nem o registro recebidos. Contadores crescem sempre;
 *   `historico` guarda apenas as últimas `LIMITE_HISTORICO` entradas.
 * - **Estado limpo**: `estadoInicial(semente)` devolve modo `'livre'`, zero
 *   tentativas/acertos e histórico vazio, preservando a semente (retomada).
 * - **CSV sem dados pessoais**: cabeçalho fixo
 *   `tentativa;alvo;tipo;ajuda;resultado;ts`, separador `;`. O "id de
 *   tentativa" é um contador local (`t-0001`), não um identificador de pessoa.
 * - **Casos extremos**:
 *   - reinício = chamar `estadoInicial` de novo (estado idêntico);
 *   - duplicação de um mesmo registro conta duas tentativas — a decisão de
 *     duplicar é do chamador, o estado apenas soma;
 *   - registro com `tentativa` vazia recebe id sequencial do próprio estado;
 *   - `ts` é epoch ms para ordenação local; nunca sai como dado de pessoa.
 */
import type { EstadoSessao, RegistroTentativa } from './types.ts';

/** Máximo de entradas mantidas no histórico (as mais recentes). */
export const LIMITE_HISTORICO = 200;

/** Colunas do CSV — nenhuma coluna de identificador pessoal. */
const CAMPOS_CSV = ['tentativa', 'alvo', 'tipo', 'ajuda', 'resultado', 'ts'] as const;
const CABECALHO_CSV = CAMPOS_CSV.join(';');

/** Estado limpo: modo 'livre', zero tentativas, histórico vazio. */
export function estadoInicial(semente: number): EstadoSessao {
  return {
    modo: 'livre',
    semente,
    tentativas: 0,
    acertos: 0,
    historico: [],
  };
}

/** Próximo id de tentativa: contador local estável, sem dados pessoais. */
export function novaTentativaId(estado: EstadoSessao): string {
  return `t-${String(estado.tentativas + 1).padStart(4, '0')}`;
}

/** Registra uma tentativa e devolve um novo estado (imutável). */
export function registrarTentativa(
  estado: EstadoSessao,
  registro: RegistroTentativa,
): EstadoSessao {
  const temId =
    typeof registro.tentativa === 'string' && registro.tentativa.trim().length > 0;
  const normalizado: RegistroTentativa = {
    ...registro,
    tentativa: temId ? registro.tentativa : novaTentativaId(estado),
  };
  const historico = [...estado.historico, normalizado];
  const limitado =
    historico.length > LIMITE_HISTORICO
      ? historico.slice(historico.length - LIMITE_HISTORICO)
      : historico;
  return {
    ...estado,
    tentativas: estado.tentativas + 1,
    acertos: estado.acertos + (registro.resultado === 'acertou' ? 1 : 0),
    historico: limitado,
  };
}

/** Uma linha CSV de um registro isolado (sem cabeçalho, sem dados pessoais). */
export function serializarRegistro(r: RegistroTentativa): string {
  return `${r.tentativa};${r.alvo};${r.tipo};${r.ajuda};${r.resultado};${r.ts}`;
}

/** CSV completo: cabeçalho + uma linha por registro, nesta ordem. */
export function csvTentativas(registros: readonly RegistroTentativa[]): string {
  return [CABECALHO_CSV, ...registros.map(serializarRegistro)].join('\n');
}

/** Total de tentativas já registradas na sessão (contador não truncado). */
export function totalTentativas(estado: EstadoSessao): number {
  return estado.tentativas;
}