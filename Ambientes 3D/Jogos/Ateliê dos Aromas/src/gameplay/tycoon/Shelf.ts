// Finished goods: stock, prices, packaging and the single place where a sale is booked.
import { buyChance, clampPrice, interest, refPrice, stars } from './Economy';
import { findItem, phaseOf, shelfKey, TYCOON, type Pack, type ProductRef, type Shape, type ShelfItem, type TycoonSave } from './State';
import { trendOf } from './Trend';
import { DAY } from '../../data/catalog.js';

export function addLot(s: TycoonSave, lot: { ref: ProductRef; shape: Shape; oil: boolean; quality: number; cost: number }): ShelfItem {
  const units = TYCOON.yield[lot.shape];
  const unitCost = lot.cost / units;
  let item = findItem(s, shelfKey(lot));
  if (!item) {
    item = { ref: lot.ref, shape: lot.shape, oil: lot.oil, units: 0, quality: lot.quality, cost: unitCost, price: refPrice(s, lot), pack: 'none' };
    s.tycoon.shelf.push(item);
  }
  const total = item.units + units;
  item.quality = (item.quality * item.units + lot.quality * units) / total;
  item.cost = (item.cost * item.units + unitCost * units) / total;
  item.units = total;
  return item;
}

export const canPrice = (s: TycoonSave) => s.tycoon.phase >= 2;

export function setPrice(s: TycoonSave, key: string, price: number): boolean {
  const item = findItem(s, key);
  if (!item || !canPrice(s)) return false;
  item.price = clampPrice(price, refPrice(s, item));
  return true;
}

export function setPack(s: TycoonSave, key: string, pack: Pack): boolean {
  const item = findItem(s, key);
  if (!item || !canPrice(s) || !Object.hasOwn(TYCOON.packaging, pack)) return false;
  item.pack = pack;
  return true;
}

export function setHeld(s: TycoonSave, key: string, held: boolean): boolean {
  const item = findItem(s, key);
  if (!item) return false;
  item.held = held;
  return true;
}

export const finalPrice = (item: ShelfItem) => Math.max(1, Math.round(item.price * TYCOON.packaging[item.pack].price));

export function itemInterest(s: TycoonSave, item: ShelfItem): number {
  return interest({ price: item.price, ref: refPrice(s, item), quality: item.quality, rep: s.rep, trend: trendOf(s, item.ref), pack: TYCOON.packaging[item.pack].demand });
}

/** Units promised to accepted orders: counter customers cannot take them. */
export function reservedUnits(s: TycoonSave, item: ShelfItem): number {
  let reserved = 0;
  for (const order of s.tycoon.orders) {
    if (!order.accepted) continue;
    let need = order.units;
    for (const candidate of matching(s, order)) {
      const take = Math.min(need, candidate.units);
      if (candidate === item) reserved += take;
      need -= take;
    }
  }
  return Math.min(item.units, reserved);
}
export const freeUnits = (s: TycoonSave, item: ShelfItem) => item.held ? 0 : item.units - reservedUnits(s, item);

/** Items that satisfy an order, plainest first so the best stock stays on the shelf. */
export function matching(s: TycoonSave, order: { ref: ProductRef; shape: Shape; minQ: number }): ShelfItem[] {
  return s.tycoon.shelf.filter(i => i.ref === order.ref && i.shape === order.shape && i.quality >= order.minQ && i.units > 0)
    .sort((a, b) => a.price - b.price || a.quality - b.quality);
}

/** Expected counter sales per day; information only. */
export function forecast(s: TycoonSave, item: ShelfItem): number {
  const phase = phaseOf(s);
  const visitors = DAY * (0.5 + s.rep / 100) / phase.arrival;
  const others = s.tycoon.shelf.filter(i => i.units > 0 || i === item).map(i => itemInterest(s, i));
  const own = itemInterest(s, item);
  const share = own / Math.max(own, others.reduce((a, b) => a + b, 0));
  return Math.round(visitors * share * buyChance(own, 'any') * 2.5);
}

/** Takes the units off the shelf and books cost, quality and sales totals. */
export function bookSale(s: TycoonSave, item: ShelfItem, units: number, revenue: number, packed: boolean): void {
  const { today } = s.tycoon;
  item.units -= units;
  today.units += units;
  today.cogs += units * (item.cost + (packed ? TYCOON.packaging[item.pack].cost : 0));
  today.starSum += units * stars(item.quality);
  const line = today.top.find(t => t.ref === item.ref && t.shape === item.shape);
  if (line) { line.units += units; line.revenue += revenue; }
  else today.top.push({ ref: item.ref, shape: item.shape, units, revenue });
}
