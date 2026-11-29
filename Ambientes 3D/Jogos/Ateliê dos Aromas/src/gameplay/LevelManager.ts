// Campaign levels driven by data/levels.json: timed shifts with real-time
// customers, patience, simultaneous orders and star ratings. Free play
// ("Loja infinita") state is backed up on start and restored on exit.
import levelsData from '../../data/levels.json';
import { G as GState, now } from '../core/state.js';
import { bus } from '../core/EventBus';
import { CLIENTS, WANTS } from '../data/catalog.js';
import { RECIPES } from '../data/recipes.js';
import { dropLotsForOrder, ensureBatchState } from './Batches';
import { clearWorkshopAnimations, recoverGardenJobs } from './garden.js';
import { toast } from '../audio/feedback.js';

const G = GState as any;

export interface LevelConfig {
  id: number;
  chapter: number;
  title: string;
  goal: string;
  durationSec: number;
  recipes: string[];
  shapes: string[];
  orders: { count: number; maxSimultaneous: number; intervalSec: number; patienceSec: number; types: string[] };
  stock: Record<string, number>;
  stars: { ordersDone: number[]; minAvgQuality: number[] };
  tutorial?: string;
  /** Special rule: rush (less patience), perfect (min 85%), bulk (wholesale only), humid (slow drying). */
  challenge?: 'rush' | 'perfect' | 'bulk' | 'humid';
  drying?: { curingMultiplier: number; herbMultiplier: number };
  /** Greenhouse levels: planters/trays available and starting fresh or dried herbs. */
  garden?: { plots: number; trays: number; humidity?: number; raw?: Record<string, number>; dried?: Record<string, number> };
}

export interface CampaignRun {
  level: number;
  endsAt: number;
  lastSpawn: number;
  spawned: number;
  done: number;
  failed: number;
  qualities: number[];
  coins: number;
  plots: number;
  trays: number;
  humidity: number;
  cureMultiplier: number;
  herbMultiplier: number;
  result: null | { stars: number; done: number; failed: number; avgQ: number; coins: number; reason: string };
}

export const LEVELS = levelsData.levels as unknown as LevelConfig[];
export const CHAPTERS = levelsData.chapters;
export const CHALLENGES = (levelsData as any).challenges as Record<string, { name: string; text: string }>;

export function totalStars(): number {
  return LEVELS.reduce((a, l) => a + stars(l.id), 0);
}

const recipeIndex = (id: string) => RECIPES.findIndex((r: any) => r.id === id);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function run(): CampaignRun | null {
  return G.S.campaign ?? null;
}

export function level(id: number): LevelConfig | undefined {
  return LEVELS.find((l) => l.id === id);
}

export function stars(id: number): number {
  return G.S.levelStars?.[id] ?? 0;
}

export function unlocked(id: number): boolean {
  return id === 1 || stars(id - 1) > 0;
}

/** Start a level: back up free-play state, load the level stock, clear orders and lots. */
export function startLevel(id: number): void {
  const cfg = level(id);
  if (!cfg) return;
  ensureBatchState();
  const S = G.S;
  if (!S.campaign) {
    S.freeBackup = structuredClone({ stock: S.stock, orders: S.orders, batches: S.batches, current: pickLot(S), raw: S.raw, dried: S.dried, plots: S.plots, rack: S.rack, fan: S.fan, gardenJobs: S.gardenJobs ?? [], packagingStock: S.packagingStock });
  }
  clearWorkshopAnimations();
  S.gardenJobs = [];
  delete S.packagingStock;
  S.stock = Object.fromEntries(Object.keys(S.stock).map((n) => [n, cfg.stock[n] ?? 0]));
  S.orders = [];
  S.batches = [];
  S.raw = { ...(cfg.garden?.raw ?? {}) };
  S.dried = { ...(cfg.garden?.dried ?? {}) };
  S.plots = Array(cfg.garden?.plots ?? 0).fill(null);
  S.rack = Array(cfg.garden?.trays ?? 2).fill(null);
  S.fan = false;
  Object.assign(S, { batchId: S.batchSeq++, step: 0, amount: {}, reservations: {}, legacyFreeReservation: false, moduleId: null, blendName: '', cureDuration: undefined, work: 0, water: 0, oil: false, scores: [], burn: false, burnAt: null, packageStyle: null, active: null, item: null, cureAt: null, mode: 'guided', recipe: recipeIndex(cfg.recipes[0]) });
  const t = now();
  S.campaign = { level: id, endsAt: t + cfg.durationSec, lastSpawn: t - cfg.orders.intervalSec, spawned: 0, done: 0, failed: 0, qualities: [], coins: 0, result: null, plots: cfg.garden?.plots ?? 0, trays: cfg.garden?.trays ?? 2, humidity: cfg.garden?.humidity ?? 0, cureMultiplier: cfg.drying?.curingMultiplier ?? 1, herbMultiplier: cfg.drying?.herbMultiplier ?? 1 } satisfies CampaignRun;
}

function pickLot(S: any) {
  const { recipe, mode, step, amount, reservations, legacyFreeReservation, moduleId, blendName, cureDuration, work, water, oil, shape, scores, active, item, cureAt, batchId, packageStyle } = S;
  return { recipe, mode, step, amount, reservations, legacyFreeReservation, moduleId, blendName, cureDuration, work, water, oil, shape, scores, active, item, cureAt, batchId, packageStyle };
}

/** Leave the campaign and restore free play. Earned coins stay. */
export function exitLevel(): void {
  const S = G.S;
  const c = run();
  if (!c) return;
  clearWorkshopAnimations();
  S.gardenJobs = [];
  delete S.packagingStock;
  if (S.freeBackup) {
    const b = S.freeBackup;
    S.stock = b.stock;
    S.orders = b.orders;
    S.batches = b.batches;
    S.raw = b.raw ?? {};
    S.dried = b.dried ?? {};
    S.plots = b.plots ?? [];
    S.rack = b.rack ?? [];
    S.fan = b.fan ?? false;
    S.gardenJobs = b.gardenJobs ?? [];
    if (b.packagingStock) S.packagingStock = b.packagingStock;
    Object.assign(S, { item: null, packageStyle: null }, b.current, { burn: false, burnAt: null });
    recoverGardenJobs(S);
  }
  delete S.freeBackup;
  S.campaign = null;
}

/** Called every game second by the clock. Returns true when something visible changed. */
export function levelTick(): boolean {
  const c = run();
  if (!c || c.result) return false;
  const cfg = level(c.level)!;
  const t = now();
  let changed = false;
  // Customers run out of patience.
  const expired = G.S.orders.filter((o: any) => o.expiresAt && o.expiresAt < t);
  if (expired.length) {
    const kept = expired.map((o: any) => dropLotsForOrder(o.id)).some(Boolean);
    if (kept) toast('Pedido expirou; lote mantido para uso avulso.');
    G.S.orders = G.S.orders.filter((o: any) => !expired.includes(o));
    c.failed += expired.length;
    G.S.rep = Math.max(0, G.S.rep - 4 * expired.length);
    bus.emit('order:expired', { ids: expired.map((o: any) => o.id) });
    changed = true;
  }
  if (t >= c.endsAt || c.done + c.failed >= cfg.orders.count) {
    finishLevel(c.done + c.failed >= cfg.orders.count ? 'Todos os pedidos encerrados' : 'Tempo esgotado');
    return true;
  }
  // New customers.
  if (c.spawned < cfg.orders.count && G.S.orders.length < cfg.orders.maxSimultaneous && t - c.lastSpawn >= cfg.orders.intervalSec) {
    const rec = recipeIndex(pick(cfg.recipes));
    const type = pick(cfg.orders.types);
    const patience = cfg.orders.patienceSec * (type === 'expresso' ? 0.7 : type === 'atacado' ? 1.3 : type === 'composto' ? 1.6 : 1) * (0.85 + (G.S.rep ?? 50) / 333);
    const rush = cfg.challenge === 'rush' ? 0.6 : 1;
    const shape = pick(cfg.shapes);
    const items = type === 'composto' || type === 'atacado'
      ? [
        { recipe: rec, shape, done: false },
        type === 'atacado' ? { recipe: rec, shape, done: false } : { recipe: recipeIndex(pick(cfg.recipes)), shape: pick(cfg.shapes), done: false },
      ]
      : undefined;
    const o = {
      id: G.S.orderSeq++,
      client: pick(CLIENTS as string[]),
      want: pick(WANTS as string[]),
      recipe: rec,
      shape,
      type,
      ...(items ? { items } : {}),
      due: G.S.day,
      pay: Math.round((26 + Math.random() * 12) * (type === 'atacado' ? 1.6 : type === 'expresso' ? 1.2 : type === 'composto' ? 1.8 : type === 'presente' ? 1.4 : 1)),
      minQ: type === 'presente' || cfg.challenge === 'perfect' ? 85 : 50 + Math.floor(Math.random() * 4) * 5,
      patience: patience * rush,
      expiresAt: t + patience * rush,
    };
    G.S.orders.push(o);
    c.spawned++;
    c.lastSpawn = t;
    bus.emit('order:new', { id: o.id, client: o.client });
    changed = true;
  }
  return changed;
}

function finishLevel(reason: string): void {
  const c = run()!;
  const cfg = level(c.level)!;
  const avgQ = c.qualities.length ? Math.round(c.qualities.reduce((a, b) => a + b, 0) / c.qualities.length) : 0;
  let s = 0;
  for (let k = 0; k < 3; k++) if (c.done >= cfg.stars.ordersDone[k] && avgQ >= cfg.stars.minAvgQuality[k]) s = k + 1;
  G.S.levelStars ??= {};
  G.S.levelStars[c.level] = Math.max(stars(c.level), s);
  G.S.money += c.coins;
  clearWorkshopAnimations();
  c.result = { stars: s, done: c.done, failed: c.failed, avgQ, coins: c.coins, reason };
}

// Delivered lots count toward the level.
bus.on('batch:completed', ({ quality, pay, orderId, ok, final }) => {
  const c = run();
  if (!c || c.result || orderId == null) return;
  c.coins += pay;
  G.S.money -= pay; // campaign coins are paid out at the end of the level
  if (!final) return;
  if (ok) {
    c.done++;
    c.qualities.push(quality);
  } else c.failed++;
});

export function timeLeft(): number {
  const c = run();
  return c ? Math.max(0, c.endsAt - now()) : 0;
}

export function fmt(sec: number): string {
  const s = Math.ceil(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
