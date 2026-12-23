// Own brand products, branches and the Grande Feira.
import type { TycoonEvent } from './events';
import { bookSale, freeUnits } from './Shelf';
import { TYCOON, type BrandProduct, type TycoonSave } from './State';

const MAX_PRODUCTS = 12;

export function registerBrand(s: TycoonSave, p: { name: string; amount: Record<string, number>; base: number; quality: number }): BrandProduct | null {
  const t = s.tycoon, name = p.name.trim();
  const amount = Object.fromEntries(Object.entries(p.amount).filter(([, qty]) => qty > 0));
  if (t.phase < 3 || p.quality < TYCOON.mastery.good || !name || name.length > 24 || t.brand.length >= MAX_PRODUCTS || !Object.keys(amount).length) return null;
  const product = { id: `m${1 + Math.max(0, ...t.brand.map(b => Number(b.id.slice(1))))}`, name, amount, base: p.base };
  t.brand.push(product);
  return product;
}

export function setSignature(s: TycoonSave, id: string): boolean {
  if (!s.tycoon.brand.some(b => b.id === id)) return false;
  s.tycoon.signature = id;
  return true;
}

export function openBranch(s: TycoonSave): 'ok' | 'max' | 'phase' | 'money' {
  const t = s.tycoon, rule = TYCOON.branch;
  if (t.phase < 6) return 'phase';
  if (t.branches >= rule.max) return 'max';
  if (s.money < rule.cost) return 'money';
  s.money -= rule.cost;
  t.branches++;
  return 'ok';
}

/** Each branch takes its units from the fullest item; without stock it earns nothing that day. */
export function branchDay(s: TycoonSave): void {
  const t = s.tycoon, rule = TYCOON.branch;
  for (let i = 0; i < t.branches; i++) {
    const item = [...t.shelf].sort((a, b) => freeUnits(s, b) - freeUnits(s, a))[0];
    if (!item || freeUnits(s, item) < rule.units) return;
    bookSale(s, item, rule.units, rule.profitPerDay, false);
    t.today.branches += rule.profitPerDay;
  }
}

const signatureItems = (s: TycoonSave) => s.tycoon.shelf.filter(i => i.ref === s.tycoon.signature && i.units > 0);

/** What still keeps the business out of the fair, in player words. */
export function fairMissing(s: TycoonSave): string[] {
  const t = s.tycoon, missing: string[] = [];
  if (t.branches < TYCOON.branch.max) missing.push(`${TYCOON.branch.max - t.branches} filiais`);
  if (!t.signature) missing.push('escolher o produto assinatura');
  else if (!signatureItems(s).length) missing.push('produto assinatura na prateleira');
  if (t.fair.state === 'cooldown') missing.push(`esperar ${t.fair.days} dias`);
  return missing;
}

export function enterFair(s: TycoonSave): boolean {
  const { fair, phase, won } = s.tycoon;
  if (phase < 6 || won || fair.state !== 'closed' || fairMissing(s).length) return false;
  fair.state = 'running';
  fair.days = TYCOON.fair.days;
  return true;
}

export function fairParts(s: TycoonSave): { quality: number; variety: number; deliveries: number } {
  const rule = TYCOON.fair, stock = new Map<string, number>();
  for (const i of s.tycoon.shelf) stock.set(i.ref, (stock.get(i.ref) ?? 0) + i.units);
  return {
    quality: Math.max(0, ...signatureItems(s).map(i => i.quality)),
    variety: Math.min(1, [...stock.values()].filter(units => units >= rule.varietyUnits).length / rule.variety) * 100,
    deliveries: Math.min(1, s.tycoon.phaseDelivered / rule.deliveries) * 100,
  };
}

export function fairScore(s: TycoonSave): number {
  const p = fairParts(s), [a, b, c] = TYCOON.fair.weights;
  return a * p.quality + b * p.variety + c * p.deliveries;
}

const weekTarget = (profit: number) => Math.round(Math.max(1000, profit * 1.1));

function weekDay(s: TycoonSave): void {
  const { weekly, history } = s.tycoon;
  if (!weekly) return;
  weekly.profit += history.at(-1)?.profit ?? 0;
  if (++weekly.days < 7) return;
  if (weekly.profit >= weekly.target) weekly.done++;
  s.tycoon.weekly = { target: weekly.profit >= weekly.target ? weekTarget(weekly.profit) : weekly.target, profit: 0, days: 0, done: weekly.done };
}

export function fairDay(s: TycoonSave): TycoonEvent[] {
  const t = s.tycoon, { fair } = t;
  weekDay(s);
  if (fair.state === 'closed' || --fair.days > 0) return [];
  if (fair.state === 'cooldown') { fair.state = 'closed'; return []; }
  const score = fairScore(s), won = score >= TYCOON.fair.win;
  fair.best = Math.max(fair.best, score);
  if (won) {
    t.won = true;
    fair.state = 'closed';
    t.weekly = { target: weekTarget(t.history.slice(-7).reduce((sum, r) => sum + r.profit, 0)), profit: 0, days: 0, done: 0 };
  } else {
    fair.state = 'cooldown';
    fair.days = TYCOON.fair.cooldown;
  }
  return [{ type: 'fair', score, won }];
}
