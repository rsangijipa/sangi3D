/**
 * Persistência local do Prédio das Janelas-Palco.
 *
 * Regras de privacidade:
 * - Somente preferências e registros de tentativa (id, alvo, tipo, ajuda, resultado, ts).
 * - Sem conta, sem analytics, sem dados pessoais, sem câmera/ microfone.
 * - Tudo guardado em localStorage com try/catch (modo privado / quota cheia não quebram o app).
 */

import type { RegistroTentativa } from './game/types.ts';

const CHAVE_PREF = 'sangi3d:predio-janelas-palco:prefs:v1';
const CHAVE_REG = 'sangi3d:predio-janelas-palco:registros:v1';

export interface Preferencias {
  volume: number;
  ambiente: number;
  efeitos: number;
  mudo: boolean;
  movimentoReduzido: boolean;
  brilho: number;
  particulas: number;
  qualidade: 'auto' | 'baixa' | 'media' | 'alta';
  nivel: number;
  delayDica: number;
  repeticoes: number;
  tipoAjuda: 'visual' | 'verbal' | 'modelo' | 'nenhum';
}

export const PREFERENCIAS_PADRAO: Preferencias = {
  volume: 0.8,
  ambiente: 0.45,
  efeitos: 0.6,
  mudo: false,
  movimentoReduzido: false,
  brilho: 1,
  particulas: 0.6,
  qualidade: 'auto',
  nivel: 4,
  delayDica: 6,
  repeticoes: 2,
  tipoAjuda: 'visual',
};

function ler<T>(chave: string, padrao: T): T {
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return padrao;
    const valor = JSON.parse(bruto) as unknown;
    if (valor && typeof valor === 'object') return { ...padrao, ...(valor as object) } as T;
    return padrao;
  } catch {
    return padrao;
  }
}

function gravar(chave: string, valor: unknown): boolean {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

export function carregarPreferencias(): Preferencias {
  const base = { ...PREFERENCIAS_PADRAO };
  const reduzir = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduzir) base.movimentoReduzido = true;
  return ler<Preferencias>(CHAVE_PREF, base);
}

export function salvarPreferencias(prefs: Preferencias): boolean {
  return gravar(CHAVE_PREF, prefs);
}

export function carregarRegistros(): RegistroTentativa[] {
  return ler<RegistroTentativa[]>(CHAVE_REG, []);
}

export function salvarRegistros(registros: RegistroTentativa[]): boolean {
  return gravar(CHAVE_REG, registros.slice(-200));
}

export function apagarTudo(): void {
  try {
    localStorage.removeItem(CHAVE_PREF);
    localStorage.removeItem(CHAVE_REG);
  } catch {
    /* armazenamento indisponível */
  }
}

/** CSV sem identificador pessoal (apenas id de tentativa, alvo, tipo, ajuda, resultado, ts). */
export function csvDe(registros: RegistroTentativa[]): string {
  const linhas = ['tentativa;alvo;tipo;ajuda;resultado;ts'];
  for (const r of registros) {
    linhas.push(
      [r.tentativa, r.alvo, r.tipo, r.ajuda, r.resultado, String(r.ts)].join(';'),
    );
  }
  return linhas.join('\n');
}

/** Dispara o download do CSV no navegador. */
export function baixarCsv(conteudo: string, nomeArquivo = 'prédio-janelas-palco-registros.csv'): void {
  try {
    const blob = new Blob([`\uFEFF${conteudo}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch {
    /* download indisponível */
  }
}
