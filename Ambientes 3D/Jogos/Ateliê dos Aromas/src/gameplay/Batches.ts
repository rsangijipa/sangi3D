// Parallel production lots. The lot being worked on lives in the flat fields of
// G.S (step, amount, work...) that the stations already use; other lots are
// parked in G.S.batches and keep curing in real time while parked.
import { G as GState, now } from '../core/state.js';
import { RECIPES } from '../data/recipes.js';
import { ensureReservations, type Reservation } from './Inventory';

const G = GState as any;

/** Fields that describe one lot. */
const FIELDS = ['recipe', 'mode', 'step', 'amount', 'work', 'water', 'oil', 'shape', 'scores', 'burn', 'burnAt', 'active', 'cureAt', 'cureDuration', 'item', 'packageStyle', 'reservations', 'moduleId', 'blendName', 'legacyFreeReservation', 'product'] as const;

export interface Batch {
  id: number;
  recipe: number;
  mode: string;
  step: number;
  amount: Record<string, number>;
  work: number;
  water: number;
  oil: boolean;
  shape: string;
  scores: number[];
  burn: boolean;
  burnAt?: number | null;
  active: number | null;
  cureAt: number | null;
  /** Index of the composed-order item this lot fulfils. */
  item: number | null;
  packageStyle?: 'kraft' | 'box' | null;
  reservations?: Record<string, Reservation>;
  moduleId?: string | null;
  blendName?: string;
  cureDuration?: number;
  legacyFreeReservation?: boolean;
  /** Império only: own brand product this lot makes. */
  product?: string | null;
}

export const CURE_STEP = 5;

/** Real-time final drying, per GDD balancing table (30–90 s). */
export function cureSeconds(recipe: number, multiplier = 1): number {
  return (RECIPES[recipe].unit === 'g' ? 45 : 30) * multiplier;
}

export function ensureBatchState(): void {
  const S = G.S;
  S.batches ??= [];
  S.batchSeq ??= 1;
  S.batchId ??= S.batchSeq++;
  if (S.cureAt === undefined) S.cureAt = null;
  if (S.item === undefined) S.item = null;
  ensureReservations(S, S.play === 'criativo');
  S.batches.forEach((lot: Batch) => ensureReservations(lot, S.play === 'criativo'));
}

/** True when the current lot holds work that would be lost on reset. */
export function currentInProgress(): boolean {
  const S = G.S;
  return S.step > 0 || Object.values(S.amount as Record<string, number>).some(Boolean);
}

function snapshot(): Batch {
  const S = G.S;
  const b: any = { id: S.batchId };
  for (const f of FIELDS) b[f] = structuredClone(S[f]);
  return b as Batch;
}

function load(b: Batch): void {
  const S = G.S;
  for (const f of FIELDS) S[f] = structuredClone((b as any)[f]);
  if (typeof S.burnAt !== 'number') S.burn = false;
  S.batchId = b.id;
}

function blank(recipe: number, mode: string, orderId: number | null, shape: string, item: number | null = null): Batch {
  return { id: G.S.batchSeq++, recipe, mode, step: 0, amount: {}, work: 0, water: 0, oil: false, shape, scores: [], burn: false, burnAt: null, active: orderId, cureAt: null, item, packageStyle: null, reservations: {}, moduleId: null, blendName: '', legacyFreeReservation: false };
}

/** Park the current lot (if it has progress) and start a fresh one. */
export function startLot(recipe: number, mode: string, orderId: number | null, shape: string, item: number | null = null): void {
  ensureBatchState();
  if (currentInProgress()) G.S.batches.push(snapshot());
  load(blank(recipe, mode, orderId, shape, item));
}

/** Swap the current lot with a parked one. */
export function switchTo(id: number): void {
  ensureBatchState();
  if (id === G.S.batchId) return;
  const i = G.S.batches.findIndex((b: Batch) => b.id === id);
  if (i < 0) return;
  const target = G.S.batches.splice(i, 1)[0];
  if (currentInProgress()) G.S.batches.push(snapshot());
  load(target);
}

/** After a lot is delivered: resume the next parked lot, if any. */
export function resumeNext(): boolean {
  ensureBatchState();
  if (!G.S.batches.length) return false;
  const ready = G.S.batches.find((b: Batch) => b.step === CURE_STEP && cureProgress(b) >= 1) ?? G.S.batches[0];
  G.S.batches = G.S.batches.filter((b: Batch) => b !== ready);
  load(ready);
  return true;
}

export function cureProgress(b: { recipe: number; step: number; cureAt: number | null; cureDuration?: number }): number {
  if (b.step !== CURE_STEP || b.cureAt == null) return 0;
  return Math.max(0, Math.min(1, (now() - b.cureAt) / (b.cureDuration ?? cureSeconds(b.recipe))));
}

/** All lots, current first, for the lot chips UI. */
export function allLots(): Batch[] {
  ensureBatchState();
  return [snapshot(), ...G.S.batches];
}

/** Lots tied to an order (current or parked). */
export function lotForOrder(orderId: number): Batch | undefined {
  return allLots().find((b) => b.active === orderId && (b.id !== G.S.batchId || currentInProgress() || b.step === 0));
}

export function dropLotsForOrder(orderId: number): boolean {
  ensureBatchState();
  let changed = false;
  for (const lot of [G.S, ...G.S.batches]) {
    if (lot.active !== orderId) continue;
    lot.active = null; lot.item = null; lot.packageStyle = null; changed = true;
  }
  return changed;
}
