// Buying powders: market counter, buyer and the rescue kit share these prices.
import { isBase, isBought } from './Economy';
import { productInfo, TYCOON, type ProductRef, type TycoonSave } from './State';

export const supplyPrice = (name: string) => isBase(name) ? TYCOON.unitCost.base : isBought(name) ? TYCOON.unitCost.bought : TYCOON.unitCost.herbPowder;

export function missingItems(s: TycoonSave, ref: ProductRef): [string, number][] {
  return Object.entries(productInfo(s, ref).items).map(([name, qty]) => [name, qty - (s.stock[name] ?? 0)] as [string, number]).filter(([, qty]) => qty > 0);
}
export const missingCost = (s: TycoonSave, ref: ProductRef) => missingItems(s, ref).reduce((sum, [name, qty]) => sum + qty * supplyPrice(name), 0);

/** Pays for basics. Without cash, a small daily credit keeps the workshop running. */
export function spendEssential(s: TycoonSave, cost: number): boolean {
  if (!(cost >= 0)) return false;
  const credit = cost - Math.max(0, s.money);
  if (credit > 0) {
    if (s.tycoon.creditUsed + credit > TYCOON.loan.dailyCredit) return false;
    s.tycoon.creditUsed += credit;
  }
  s.money -= cost;
  return true;
}

export function buySupply(s: TycoonSave, name: string, qty: number): boolean {
  const cost = Math.ceil(qty * supplyPrice(name));
  if (isBought(name)) {
    if (s.money < cost) return false;
    s.money -= cost;
  } else if (!spendEssential(s, cost)) return false;
  s.stock[name] = (s.stock[name] ?? 0) + qty;
  return true;
}
