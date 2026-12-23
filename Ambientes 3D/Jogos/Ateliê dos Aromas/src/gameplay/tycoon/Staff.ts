// Hired people: artisans, vendor and buyer. The gardener reuses the classic assistant.
import { lotCost, masteryLevel } from './Economy';
import type { TycoonEvent } from './events';
import { serve } from './Market';
import { isMastered } from './Progress';
import { addLot } from './Shelf';
import { stationValue } from './Stations';
import { findItem, productInfo, shelfKey, TYCOON, unlockedRecipes, type Artisan, type ProductRef, type Shape, type StaffRole, type TycoonSave } from './State';
import { buySupply, missingItems, supplyPrice } from './Supplies';
import { DAY } from '../../data/catalog.js';

const RULES = TYCOON.staff;

export const artisanLimit = (s: TycoonSave) => RULES.artesao.max[s.tycoon.phase - 1];

export function hire(s: TycoonSave, role: StaffRole): 'ok' | 'max' | 'phase' | 'money' {
  const { staff, phase } = s.tycoon, rule = RULES[role];
  if (phase < rule.phase) return 'phase';
  if (role === 'artesao' ? staff.artisans.length >= artisanLimit(s) : staff[role]) return 'max';
  if (s.money < rule.hire) return 'money';
  s.money -= rule.hire;
  if (role === 'artesao') staff.artisans.push({ id: s.tycoon.seq++, ref: null, shape: 'Cone', progress: 0, busy: false, cost: 0, waiting: 'Sem receita' });
  else if (role === 'comprador') staff.comprador = { min: 20, budget: 100 };
  else staff[role] = true;
  return 'ok';
}

/** Gives the ingredients of an unfinished lot back to the pantry. */
function stopLot(s: TycoonSave, a: Artisan): void {
  if (a.busy && a.ref) for (const [name, qty] of Object.entries(productInfo(s, a.ref).items)) s.stock[name] = (s.stock[name] ?? 0) + qty;
  a.busy = false;
  a.progress = 0;
}

export function dismiss(s: TycoonSave, role: StaffRole, artisanId?: number): void {
  const { staff } = s.tycoon;
  if (role === 'comprador') staff.comprador = null;
  else if (role !== 'artesao') staff[role] = false;
  else staff.artisans = staff.artisans.filter(a => {
    if (a.id !== artisanId) return true;
    stopLot(s, a);
    return false;
  });
}

/** Products an artisan may repeat: mastered recipes and mastered own brand products. */
export const automatable = (s: TycoonSave): ProductRef[] => [...unlockedRecipes(s), ...s.tycoon.brand.map(b => b.id)].filter(ref => isMastered(s, ref));

export function assign(s: TycoonSave, artisanId: number, ref: ProductRef | null, shape: Shape): boolean {
  const a = s.tycoon.staff.artisans.find(x => x.id === artisanId);
  if (!a || shape === 'Frasco' || ref !== null && !automatable(s).includes(ref)) return false;
  if (a.ref !== ref || a.shape !== shape) stopLot(s, a);
  a.ref = ref;
  a.shape = shape;
  a.waiting = ref ? '' : 'Sem receita';
  return true;
}

function startLot(s: TycoonSave, a: Artisan): boolean {
  if ((findItem(s, shelfKey({ ref: a.ref!, shape: a.shape, oil: false }))?.units ?? 0) >= RULES.artesao.shelfMax) { a.waiting = 'Prateleira cheia deste produto'; return false; }
  const missing = missingItems(s, a.ref!);
  if (missing.length) { a.waiting = `Falta ${missing.map(([name]) => name).join(', ')}`; return false; }
  const { items } = productInfo(s, a.ref!);
  for (const [name, qty] of Object.entries(items)) s.stock[name] -= qty;
  a.cost = lotCost(items);
  a.busy = true;
  a.waiting = '';
  return true;
}

function work(s: TycoonSave, a: Artisan, dt: number): TycoonEvent[] {
  const events: TycoonEvent[] = [], perLot = DAY / stationValue(s, 'preparo', 'artisanLots');
  let time = dt;
  while (a.ref && (a.busy || startLot(s, a))) {
    const need = (1 - a.progress) * perLot;
    if (need > time + 1e-6) { a.progress += time / perLot; break; }
    time = Math.max(0, time - need);
    a.busy = false;
    a.progress = 0;
    const quality = Math.min(RULES.artesao.maxQuality, 65 + 5 * masteryLevel(s.tycoon.mastery[a.ref] ?? 0));
    addLot(s, { ref: a.ref, shape: a.shape, oil: false, quality, cost: a.cost });
    events.push({ type: 'produced', ref: a.ref, units: TYCOON.yield[a.shape] });
  }
  return events;
}

export function staffTick(s: TycoonSave, dt: number): TycoonEvent[] {
  const { staff } = s.tycoon;
  const events = staff.artisans.flatMap(a => work(s, a, dt));
  if (staff.vendedor) {
    staff.vendorWait -= dt;
    while (staff.vendorWait <= 0) {
      const next = s.tycoon.visitors.find(v => v.pick);
      if (!next) { staff.vendorWait = 0; break; }
      const event = serve(s, next.id, false);
      if (event) events.push(event);
      staff.vendorWait += RULES.vendedor.seconds;
    }
  }
  return events;
}

export function setBuyer(s: TycoonSave, min: number, budget: number): void {
  if (!s.tycoon.staff.comprador || !Number.isFinite(min) || !Number.isFinite(budget)) return;
  s.tycoon.staff.comprador = { min: Math.min(200, Math.max(0, Math.round(min))), budget: Math.min(5000, Math.max(0, Math.round(budget))) };
}

/** Morning purchases: what the artisans use comes first, inside the cap and the cash at hand. */
export function restock(s: TycoonSave): void {
  const { comprador, artisans } = s.tycoon.staff;
  if (!comprador) return;
  const used = [...artisans.flatMap(a => a.ref ? [a.ref] : []), ...unlockedRecipes(s)].flatMap(ref => Object.keys(productInfo(s, ref).items));
  let left = Math.min(comprador.budget, Math.max(0, s.money));
  for (const name of new Set(used)) {
    const qty = Math.min(comprador.min - (s.stock[name] ?? 0), Math.floor(left / supplyPrice(name)));
    if (qty <= 0) continue;
    const before = s.money;
    if (buySupply(s, name, qty)) left -= before - s.money;
  }
}
