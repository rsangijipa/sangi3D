// Counter customers: they arrive, choose one product and wait to be served.
import { buyChance, refPrice } from './Economy';
import type { TycoonEvent } from './events';
import { bookSale, finalPrice, freeUnits, itemInterest } from './Shelf';
import { between, findItem, phaseOf, pickOne, productInfo, roll, shelfKey, TYCOON, unlockedRecipes, type TycoonSave } from './State';

export { newDayMarket, trendOf } from './Trend';

const LEAVING = 4;

function arrive(s: TycoonSave): TycoonEvent {
  const t = s.tycoon, rules = TYCOON.visitor;
  const waiting = new Set(t.visitors.map(v => v.client));
  const client = pickOne(s, TYCOON.clients.filter(name => !waiting.has(name)));
  const wanted = roll(s) < rules.wantRecipe ? pickOne(s, unlockedRecipes(s)) : null;
  let best = null, bestValue = 0;
  for (const item of t.shelf) {
    if (freeUnits(s, item) <= 0) continue;
    const value = itemInterest(s, item) * (0.7 + 0.6 * roll(s)) * (item.ref === wanted ? rules.wantMatch : 1);
    if (value > bestValue) { best = item; bestValue = value; }
  }
  const visitor = { id: t.seq++, client, pick: null as string | null, qty: 0, price: 0, left: LEAVING, patience: LEAVING, said: '' };
  if (!best) visitor.said = wanted ? `Queria ${productInfo(s, wanted).name}` : 'Prateleira vazia';
  else if (roll(s) < buyChance(itemInterest(s, best), wanted === null ? 'any' : wanted === best.ref ? 'hit' : 'miss')) {
    Object.assign(visitor, { pick: shelfKey(best), qty: between(s, [1, 4]), price: finalPrice(best), left: rules.patience, patience: rules.patience });
  } else visitor.said = best.price > 1.2 * refPrice(s, best) ? 'Achei caro' : wanted && wanted !== best.ref ? `Queria ${productInfo(s, wanted).name}` : 'Só olhando';
  t.visitors.push(visitor);
  return { type: 'visitor', id: visitor.id, client };
}

export function visitorTick(s: TycoonSave, dt: number): TycoonEvent[] {
  const t = s.tycoon, phase = phaseOf(s), events: TycoonEvent[] = [];
  t.visitors = t.visitors.filter(v => {
    v.left = Math.max(0, v.left - dt);
    if (v.left > 0) return true;
    if (v.pick) t.today.missed++;
    events.push({ type: 'left', id: v.id, reason: v.pick ? 'patience' : 'nothing' });
    return false;
  });
  t.nextVisitor -= dt;
  while (t.nextVisitor <= 0) {
    // A full counter turns people away without a penalty.
    if (t.visitors.length < phase.queue) events.push(arrive(s));
    t.nextVisitor += phase.arrival / (0.5 + s.rep / 100) * (0.6 + 0.8 * roll(s));
  }
  t.nextVisitor = Math.max(0, t.nextVisitor);
  return events;
}

/** Sells to one customer. The visitor leaves the list first, so a second tap finds nobody. */
export function serve(s: TycoonSave, visitorId: number, tips = true): TycoonEvent | null {
  const t = s.tycoon, visitor = t.visitors.find(v => v.id === visitorId);
  if (!visitor?.pick || t.report) return null;
  t.visitors = t.visitors.filter(v => v !== visitor);
  const item = findItem(s, visitor.pick);
  const units = item ? Math.min(visitor.qty, freeUnits(s, item)) : 0;
  if (!item || units <= 0) return { type: 'left', id: visitor.id, reason: 'nothing' };
  const revenue = units * visitor.price;
  const quick = visitor.left > visitor.patience * TYCOON.visitor.tipWindow;
  const tip = tips && quick ? Math.round(revenue * TYCOON.visitor.tipShare) : 0;
  bookSale(s, item, units, revenue, true);
  t.today.ratioSum += units * visitor.price / (refPrice(s, item) * TYCOON.packaging[item.pack].price);
  t.today.ratioUnits += units;
  t.today.sales += revenue;
  t.today.tips += tip;
  t.phaseSales++;
  t.lifetimeSales++;
  s.money += revenue + tip;
  return { type: 'sold', id: visitor.id, units, revenue, tip };
}
