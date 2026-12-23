// Pure Império arithmetic: prices, demand, costs and mastery.
import { BASES, NOPLANT } from '../../data/catalog.js';
import { isOil, phaseOf, productInfo, TYCOON, type ProductRef, type Shape, type TycoonSave } from './State';

const bought = new Set<string>(NOPLANT);
const bases = new Set<string>(BASES);

export const isBase = (name: string) => bases.has(name);
export const isBought = (name: string) => bought.has(name);

export function stars(q: number): 1 | 2 | 3 | 4 | 5 {
  return q >= 90 ? 5 : q >= 75 ? 4 : q >= 60 ? 3 : q >= 40 ? 2 : 1;
}

export function rarity(items: Record<string, number>, oil: boolean): number {
  const rare = Object.keys(items).filter(isBought).length + (oil ? 1 : 0);
  return Math.min(TYCOON.rarityMax, 1 + TYCOON.rarityStep * rare);
}

export function ingredientCost(name: string): number {
  return isBase(name) ? TYCOON.unitCost.base : isBought(name) ? TYCOON.unitCost.bought : TYCOON.unitCost.grown;
}

/** Value of the ingredients of one lot; a vial of oil is added by the caller. */
export function lotCost(items: Record<string, number>): number {
  return Object.entries(items).reduce((sum, [name, qty]) => sum + qty * ingredientCost(name), 0);
}

export function refPrice(s: TycoonSave, p: { ref: ProductRef; shape: Shape; oil: boolean }): number {
  const prestige = TYCOON.stations.loja.prestige[s.tycoon.levels.loja - 1];
  const rare = isOil(p.ref) ? 1 : rarity(productInfo(s, p.ref).items, p.oil);
  return Math.max(1, Math.round(TYCOON.refPrice[p.shape] * rare * prestige));
}

export function clampPrice(price: number, ref: number): number {
  return Number.isFinite(price) ? Math.min(3 * ref, Math.max(1, Math.round(price))) : ref;
}

export function interest(a: { price: number; ref: number; quality: number; rep: number; trend?: number; pack?: number }): number {
  return (a.ref / a.price) ** TYCOON.priceExponent * (0.5 + a.quality / 100) * (0.5 + a.rep / 100) * (a.trend ?? 1) * (a.pack ?? 1);
}

export function buyChance(value: number, match: 'any' | 'hit' | 'miss'): number {
  return Math.min(0.95, TYCOON.buyBase * value * (match === 'miss' ? TYCOON.visitor.wantMiss : 1));
}

export function masteryLevel(points: number): 0 | 1 | 2 | 3 | 4 | 5 {
  return (points > 0 ? Math.min(5, 1 + Math.floor(points / 2)) : 0) as 0 | 1 | 2 | 3 | 4 | 5;
}

export function dayCosts(s: TycoonSave): { rent: number; wages: number } {
  const { staff } = s.tycoon, pay = TYCOON.staff;
  return {
    rent: phaseOf(s).rent,
    wages: (staff.jardineiro ? pay.jardineiro.wage : 0) + (staff.vendedor ? pay.vendedor.wage : 0)
      + (staff.comprador ? pay.comprador.wage : 0) + staff.artisans.length * pay.artesao.wage,
  };
}
