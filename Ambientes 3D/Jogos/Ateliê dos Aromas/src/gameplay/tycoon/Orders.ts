// Orders and wholesale contracts, delivered from ready units on the shelf.
import { refPrice } from './Economy';
import type { TycoonEvent } from './events';
import { bookSale, matching } from './Shelf';
import { between, isOil, phaseOf, pickOne, roll, TYCOON, unlockedRecipes, type Order, type ProductRef, type Shape, type TycoonSave } from './State';

const SHAPES: Shape[] = ['Cone', 'Vareta', 'Bolinha'];

/** Draws when today's proposals show up; called when the day opens. */
export function scheduleOffers(s: TycoonSave): void {
  const phase = phaseOf(s);
  const at = (kind: Order['kind']) => ({ at: between(s, [5, 220]), kind });
  s.tycoon.offerTimes = [
    ...Array.from({ length: phase.offers }, () => at('encomenda')),
    ...Array.from({ length: phase.wholesale }, () => at('atacado')),
  ].sort((a, b) => a.at - b.at);
}

function propose(s: TycoonSave, kind: Order['kind']): TycoonEvent {
  const t = s.tycoon, phase = phaseOf(s), rules = TYCOON.orders;
  const stocked = t.shelf.filter(i => i.units > 0 && !isOil(i.ref));
  const known = roll(s) < rules.fromShelf && stocked.length ? pickOne(s, stocked) : null;
  const ref: ProductRef = known?.ref ?? pickOne(s, unlockedRecipes(s));
  const shape = known?.shape ?? pickOne(s, SHAPES);
  const units = between(s, kind === 'atacado' ? phase.wholesaleUnits! : phase.units);
  const minQ = 5 * between(s, rules.minQ.map(q => q / 5));
  const order: Order = {
    id: t.seq++, client: pickOne(s, TYCOON.clients), kind, ref, shape, units, minQ, due: s.day + between(s, rules.days),
    pay: Math.round(units * refPrice(s, { ref, shape, oil: false }) * phase.orderPay), accepted: false,
  };
  t.orders.push(order);
  return { type: 'offer', id: order.id };
}

export function offerOrders(s: TycoonSave): TycoonEvent[] {
  const events: TycoonEvent[] = [];
  while (s.tycoon.offerTimes.length && s.tycoon.offerTimes[0].at <= s.clock) events.push(propose(s, s.tycoon.offerTimes.shift()!.kind));
  return events;
}

const find = (s: TycoonSave, id: number) => s.tycoon.orders.find(o => o.id === id);

export function acceptOrder(s: TycoonSave, id: number): boolean {
  const order = find(s, id);
  if (!order || order.accepted || s.tycoon.report) return false;
  return order.accepted = true;
}

/** Turns down a proposal. An accepted order stays: only delivery or its deadline ends it. */
export function refuseOrder(s: TycoonSave, id: number): void {
  s.tycoon.orders = s.tycoon.orders.filter(o => o.id !== id || o.accepted);
}

export const available = (s: TycoonSave, order: Order) => matching(s, order).reduce((sum, i) => sum + i.units, 0);

export function deliver(s: TycoonSave, id: number): TycoonEvent | null {
  const t = s.tycoon, order = find(s, id);
  if (!order?.accepted || t.report || available(s, order) < order.units) return null;
  t.orders = t.orders.filter(o => o !== order);
  let need = order.units;
  for (const item of matching(s, order)) {
    const units = Math.min(need, item.units);
    if (!units) break;
    bookSale(s, item, units, order.pay * units / order.units, false);
    need -= units;
  }
  t.today.orders += order.pay;
  t.today.delivered++;
  t.phaseDelivered++;
  t.phaseSales++;
  t.lifetimeSales++;
  if (order.kind === 'atacado') t.phaseWholesale++;
  s.money += order.pay;
  return { type: 'delivered', id, pay: order.pay };
}

export const dueToday = (s: TycoonSave) => s.tycoon.orders.filter(o => o.accepted && o.due <= s.day);
