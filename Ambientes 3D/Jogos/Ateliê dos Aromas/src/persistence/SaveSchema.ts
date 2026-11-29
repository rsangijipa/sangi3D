import recipes from '../../data/recipes.json';
import levels from '../../data/levels.json';
import { ensureTimeline } from '../core/SessionTime';
import { ensureReservations, INVENTORY_VERSION } from '../gameplay/Inventory';

export const SAVE_VERSION = 2;
type RecordValue = Record<string, any>;
const object = (value: any): value is RecordValue => value !== null && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const finite = (n: any, min = 0, max = 1e12) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const integer = (n: any, min: number, max: number) => Number.isInteger(n) && finite(n, min, max);
const recipe = (n: any) => integer(n, 0, recipes.length - 1);
const amounts = (v: any) => object(v) && Object.entries(v).every(([k, n]) => !['__proto__', 'constructor', 'prototype'].includes(k) && finite(n));
const optional = (v: any, key: string, check: (n: any) => boolean) => v[key] === undefined || check(v[key]);
const strings = (v: any) => Array.isArray(v) && v.every(n => typeof n === 'string');
const shapes = ['Cone', 'Vareta', 'Bolinha'];
function lotValid(v: any): boolean {
  return object(v) && optional(v, 'recipe', recipe) && optional(v, 'amount', amounts)
    && optional(v, 'step', n => integer(n, 0, 6)) && optional(v, 'shape', n => shapes.includes(n))
    && optional(v, 'mode', n => ['guided', 'free', 'lesson'].includes(n))
    && ['burn', 'oil'].every(k => optional(v, k, n => typeof n === 'boolean'))
    && ['work', 'water'].every(k => optional(v, k, n => finite(n, 0, k === 'work' ? 10 : 100)))
    && optional(v, 'scores', a => Array.isArray(a) && a.length <= 6 && a.every(n => finite(n, 0, 100)))
    && ['active', 'item', 'id', 'batchId', 'burnAt', 'cureAt', 'cureDuration'].every(k => optional(v, k, n => n === null || finite(n)))
    && optional(v, 'reservations', r => object(r) && [...new Set([...Object.keys(r), ...Object.keys(v.amount ?? {})])].every(name => {
      const x = r[name] ?? { paid: 0, free: 0 };
      return object(x) && finite(x.paid) && finite(x.free) && Math.abs(x.paid + x.free - (v.amount?.[name] ?? 0)) < 1e-7;
    }))
    && optional(v, 'moduleId', n => n === null || /^m\d{2}$/.test(n));
}
function parkedLotsValid(a: any, currentId?: number): boolean {
  return Array.isArray(a) && a.every(l => lotValid(l) && recipe(l.recipe) && amounts(l.amount) && integer(l.step, 0, 6) && shapes.includes(l.shape) && integer(l.id, 1, 1e12))
    && new Set([...(currentId === undefined ? [] : [currentId]), ...a.map(l => l.id)]).size === a.length + (currentId === undefined ? 0 : 1);
}
function ordersValid(a: any): boolean {
  return Array.isArray(a) && a.every(o => object(o) && finite(o.id) && recipe(o.recipe)
    && shapes.includes(o.shape) && finite(o.pay) && finite(o.minQ, 0, 100)
    && optional(o, 'expiresAt', n => n === null || finite(n))
    && optional(o, 'items', items => Array.isArray(items) && items.length > 0 && items.every(i => object(i) && recipe(i.recipe) && shapes.includes(i.shape) && typeof i.done === 'boolean')));
}
function gardenValid(v: any): boolean {
  return ['raw', 'dried'].every(k => optional(v, k, amounts))
    && optional(v, 'plots', a => Array.isArray(a) && a.every(p => p === null || object(p) && typeof p.h === 'string' && optional(p, 'p', n => finite(n, 0, 1)) && optional(p, 'm', n => finite(n, 0, 1.3))))
    && optional(v, 'rack', a => Array.isArray(a) && a.every(p => p === null || object(p) && typeof p.h === 'string' && finite(p.q) && optional(p, 'p', n => finite(n, 0, 1))))
    && optional(v, 'gardenJobs', a => Array.isArray(a) && a.every(j => object(j) && ['sow', 'water', 'harvest', 'hang', 'collect', 'macerate'].includes(j.kind)
      && finite(j.dur, .01, 3600) && finite(j.t) && ['garden', 'rack', 'mortar'].includes(j.station)
      && (j.kind === 'macerate' ? typeof j.herb === 'string' && finite(j.quantity, .0001) : integer(j.index, 0, 15))));
}
export interface ValidatedSave { state: RecordValue | null; issues: string[] }
function inspectSave(value: unknown): ValidatedSave {
  const issues: string[] = [];
  if (!object(value)) return { state: null, issues: ['Registro sem objeto de progresso.'] };
  const v = value;
  if (!recipe(v.recipe) || !amounts(v.stock) || !Array.isArray(v.collection)) issues.push('Receita, estoque ou coleção inválidos.');
  if (!lotValid(v) || !optional(v, 'batches', a => parkedLotsValid(a, v.batchId))) issues.push('Lote ou dosagem inválidos.');
  if (!gardenValid(v)) issues.push('Cultivo ou tarefas inválidos.');
  if (Array.isArray(v.collection) && !v.collection.every((c: any) => object(c) && recipe(c.recipe) && optional(c, 'ingredients', amounts))) issues.push('Item de coleção inválido.');
  if (!optional(v, 'schemaVersion', n => integer(n, 1, SAVE_VERSION))) issues.push('Versão de progresso não suportada.');
  if (!optional(v, '_savedAt', n => finite(n, 0, 1e15))) issues.push('Data de gravação inválida.');
  if (!optional(v, 'inventoryVersion', n => n === INVENTORY_VERSION)) issues.push('Versão de estoque não suportada.');
  for (const key of ['money', 'xp', 'day', 'completed', 'orderSeq', 'batchSeq', 'clock']) if (!optional(v, key, finite)) issues.push(`Campo ${key} inválido.`);
  if (!optional(v, 'rep', n => finite(n, 0, 100)) || !optional(v, 'notes', strings)) issues.push('Reputação ou notas inválidas.');
  if (!optional(v, 'orders', ordersValid) || !optional(v, 'ordersBackup', ordersValid)) issues.push('Pedidos inválidos.');
  if (!optional(v, 'play', n => ['loja', 'criativo', 'contemplativo', 'laboratorio'].includes(n))) issues.push('Modo inválido.');
  if (!optional(v, 'timeline', t => object(t) && t.version === 1 && finite(t.time) && typeof t.paused === 'boolean')) issues.push('Relógio inválido.');
  if (!optional(v, 'campaign', c => c === null || object(c) && levels.levels.some(l => l.id === c.level) && finite(c.endsAt) && finite(c.lastSpawn)
    && ['spawned', 'done', 'failed', 'coins', 'plots', 'trays', 'humidity'].every(k => finite(c[k])) && Array.isArray(c.qualities) && c.qualities.every((n: any) => finite(n, 0, 100))
    && (c.result === null || object(c.result) && integer(c.result.stars, 0, 3)))) issues.push('Campanha inválida.');
  if (!optional(v, 'freeBackup', b => object(b) && amounts(b.stock) && ordersValid(b.orders) && object(b.current) && lotValid(b.current)
    && parkedLotsValid(b.batches, b.current.batchId) && gardenValid(b))) issues.push('Reserva da oficina livre inválida.');
  for (const key of ['lessons', 'levelStars', 'equip', 'packagingStock']) if (!optional(v, key, object)) issues.push(`Campo ${key} inválido.`);
  if (!optional(v, 'levelStars', a => Object.values(a).every(n => integer(n, 0, 3)))) issues.push('Estrelas inválidas.');
  if (!optional(v, 'equip', a => Object.values(a).every(n => integer(n, 0, 2)))) issues.push('Equipamentos inválidos.');
  if (!optional(v, 'packagingStock', amounts)) issues.push('Embalagens inválidas.');
  if (!optional(v, 'holders', a => Array.isArray(a) && a.every(n => integer(n, 1, 10))) || !optional(v, 'holder', n => integer(n, 1, 10))) issues.push('Suporte inválido.');
  if (!optional(v, 'favs', a => Array.isArray(a) && a.every(recipe))) issues.push('Favoritos inválidos.');
  if (!optional(v, 'school', s => object(s) && object(s.done) && Object.values(s.done).every(n => finite(n, 0, 100))
    && Array.isArray(s.log) && s.log.every((e: any) => object(e) && typeof e.id === 'string' && finite(e.score, 0, 100) && finite(e.day))
    && optional(s, 'practices', a => Array.isArray(a) && a.every(p => object(p) && typeof p.id === 'string' && recipe(p.recipe) && finite(p.quality, 0, 100) && finite(p.day))))) issues.push('Escola inválida.');
  if (!optional(v, 'lastResult', r => r === null || object(r) && typeof r.title === 'string' && strings(r.reasons) && Array.isArray(r.weakest)
    && r.weakest.every((s: any) => object(s) && typeof s.label === 'string' && finite(s.score, 0, 100) && typeof s.tip === 'string'))) issues.push('Resultado inválido.');
  if (issues.length) return { state: null, issues };
  const state = structuredClone(v);
  state.amount ??= {}; state.batches ??= []; state.orders ??= []; state.lessons ??= {};
  state.batchSeq = Math.max(state.batchSeq ?? 1, (state.batchId ?? 0) + 1, ...state.batches.map((b: any) => b.id + 1));
  state.batchId ??= state.batchSeq++;
  state.schemaVersion = SAVE_VERSION; state.inventoryVersion = INVENTORY_VERSION;
  ensureTimeline(state);
  if (typeof state.burnAt !== 'number') state.burn = false;
  ensureReservations(state, state.play === 'criativo');
  for (const lot of state.batches) ensureReservations(lot, state.play === 'criativo');
  if (state.freeBackup) {
    ensureReservations(state.freeBackup.current, state.play === 'criativo');
    for (const lot of state.freeBackup.batches) ensureReservations(lot, state.play === 'criativo');
  }
  return { state, issues: [] };
}
export function validateSave(value: unknown): ValidatedSave {
  try { return inspectSave(value); }
  catch { return { state: null, issues: ['Estrutura de progresso inválida.'] }; }
}
