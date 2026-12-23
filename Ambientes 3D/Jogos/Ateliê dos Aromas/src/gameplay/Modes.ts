// Game modes (GDD §16). Campaign and School have their own tabs; these are the
// open-ended modes layered on the free-play save:
//  - loja:          endless shop, difficulty grows with reputation (default)
//  - criativo:      unlimited ingredients, no customers, author your own blends
//  - contemplativo: no customers, no clock pressure; tend plants and watch smoke
//  - laboratorio:   free blends with an analysis of proportions after the test burn
import { G as GState } from '../core/state.js';

const G = GState as any;

export type PlayMode = 'loja' | 'criativo' | 'contemplativo' | 'laboratorio';

export const MODES: Array<{ id: PlayMode; title: string; text: string }> = [
  { id: 'loja', title: 'Loja infinita', text: 'Clientes contínuos; quanto maior a reputação, mais pedidos e melhores pagamentos.' },
  { id: 'criativo', title: 'Modo criativo', text: 'Ingredientes ilimitados, sem clientes: crie e batize suas próprias misturas.' },
  { id: 'contemplativo', title: 'Modo contemplativo', text: 'Sem pontuação nem relógio: cuide das plantas, ouça a oficina e observe a fumaça.' },
  { id: 'laboratorio', title: 'Laboratório experimental', text: 'Teste proporções livremente e veja a análise do lote depois da queima.' },
];

export function play(): PlayMode {
  return (G.S.play as PlayMode) ?? 'loja';
}

export function setPlay(mode: PlayMode): void {
  const S = G.S;
  if (play() === 'loja' && mode !== 'loja') {
    S.ordersBackup = S.orders;
    S.orders = [];
  } else if (play() !== 'loja' && mode === 'loja') {
    S.orders = S.ordersBackup ?? S.orders;
    delete S.ordersBackup;
  }
  S.play = mode;
}

/** Customers arrive only in the endless shop (campaign has its own spawner). */
export const customersEnabled = () => !G.S.campaign && !G.S.tycoon && play() === 'loja';
/** Ingredients are free in creative mode. */
export const unlimitedStock = () => !G.S.campaign && play() === 'criativo';
/** Days, rent and wages only advance in the shop. */
export const clockRuns = () => !G.S.campaign && !G.S.tycoon && play() === 'loja';
export const labMode = () => !G.S.campaign && play() === 'laboratorio';

export interface LabReport {
  base: number;
  binder: number;
  aroma: number;
  water: number;
  lights: number;
  even: number;
  scent: number;
  notes: string[];
}

/** Simplified model of how a blend behaves (game rules, not chemistry). */
export function analyse(amount: Record<string, number>, water: number): LabReport {
  const total = Object.values(amount).reduce((a, b) => a + b, 0) || 1;
  const sum = (ns: string[]) => ns.reduce((a, n) => a + (amount[n] || 0), 0) / total;
  const base = sum(['Carvão vegetal', 'Madeira neutra']);
  const binder = sum(['Goma arábica', 'Makko']);
  const aroma = 1 - base - binder;
  const band = (v: number, lo: number, hi: number) => (v < lo ? 1 - (lo - v) / lo : v > hi ? 1 - (v - hi) / (1 - hi) : 1);
  const lights = Math.round(100 * Math.max(0, band(base, 0.25, 0.45)));
  const even = Math.round(100 * Math.max(0, (band(binder, 0.08, 0.3) + band(water / 100, 0.45, 0.65)) / 2));
  const scent = Math.round(100 * Math.max(0, band(aroma, 0.35, 0.65)));
  const notes: string[] = [];
  if (base < 0.25) notes.push('Pouca base combustível: o incenso tende a apagar.');
  if (base > 0.45) notes.push('Base demais: queima fácil, mas o aroma fica fraco e com cheiro de carvão.');
  if (binder < 0.08) notes.push('Pouco aglutinante: a massa esfarela ao modelar.');
  if (binder > 0.3) notes.push('Aglutinante demais: a massa fica dura e a queima irregular.');
  if (water < 45) notes.push('Massa seca: racha ao secar.');
  if (water > 65) notes.push('Massa úmida: deforma e demora a curar.');
  if (aroma > 0.65) notes.push('Muito aromático e pouca base: perfume intenso, mas a brasa não se sustenta.');
  if (!notes.length) notes.push('Proporções equilibradas: acende bem, queima por igual e perfuma.');
  return { base: Math.round(base * 100), binder: Math.round(binder * 100), aroma: Math.round(aroma * 100), water, lights, even, scent, notes };
}
