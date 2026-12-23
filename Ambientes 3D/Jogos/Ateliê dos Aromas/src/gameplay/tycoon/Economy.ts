import raw from '../../../data/tycoon.json';
import ingredients from '../../../data/ingredients.json';
import { RECIPES } from '../../data/recipes.js';

export type Shape = 'Cone' | 'Vareta' | 'Bolinha';
export type Pack = 'none' | 'kraft' | 'box';

export interface TycoonPhase {
  id: 1 | 2;
  name: string;
  demand: number;
  rent: number;
  priceControl: boolean;
  recipes: string[];
  goal: { profit: number; sold?: number; rep?: number };
}

export interface TycoonConfig {
  version: 1;
  yield: Record<Shape, number>;
  refPrice: Record<Shape, number>;
  rarityStep: number;
  rarityMax: number;
  unitCost: { base: number; bought: number; grown: number };
  priceExponent: number;
  packaging: Record<Pack, { label: string; demand: number; cost: number }>;
  phases: TycoonPhase[];
  upgrades: Record<string, { name: string; cost: number; minPhase: number; levels: string[]; demand?: number }>;
}

export const TYCOON = raw as TycoonConfig;

const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export function stars(quality: number): number {
  const q = finite(quality, 0);
  return q >= 90 ? 5 : q >= 75 ? 4 : q >= 60 ? 3 : q >= 40 ? 2 : 1;
}

export function rarity(recipe: number): number {
  const items = RECIPES[recipe]?.items ?? {};
  const count = Object.keys(items).filter(name => (ingredients.notPlantable as string[]).includes(name)).length;
  return Math.min(TYCOON.rarityMax, 1 + TYCOON.rarityStep * count);
}

export function refPrice(recipe: number, shape: Shape): number {
  return Math.round(TYCOON.refPrice[shape] * rarity(recipe));
}

export function clampPrice(price: number, ref: number): number {
  const safeRef = Math.max(1, Math.round(finite(ref, 1)));
  const candidate = finite(price, safeRef);
  return Math.round(Math.max(1, Math.min(safeRef * 3, candidate)));
}

export function demand(input: {
  base: number;
  price: number;
  ref: number;
  quality: number;
  rep: number;
  trend?: number;
  shop?: number;
  pack?: number;
}): number {
  const base = Math.max(0, finite(input.base, 0));
  const ref = Math.max(1, finite(input.ref, 1));
  const price = clampPrice(input.price, ref);
  const quality = Math.max(0, Math.min(100, finite(input.quality, 0)));
  const rep = Math.max(0, Math.min(100, finite(input.rep, 0)));
  const trend = Math.max(0, finite(input.trend, 1));
  const shop = Math.max(0, finite(input.shop, 1));
  const pack = Math.max(0, finite(input.pack, 1));
  const result = base * (ref / price) ** TYCOON.priceExponent
    * (0.5 + quality / 100) * (0.5 + rep / 100) * trend * shop * pack;
  return Number.isFinite(result) ? Math.max(0, result) : 0;
}

export function ingredientCost(amount: Record<string, number>): number {
  const total = Object.entries(amount ?? {}).reduce((sum, [name, rawQuantity]) => {
    const quantity = Math.max(0, finite(rawQuantity, 0));
    if (!quantity) return sum;
    const unit = (ingredients.bases as string[]).includes(name)
      ? TYCOON.unitCost.base
      : (ingredients.notPlantable as string[]).includes(name)
        ? TYCOON.unitCost.bought
        : TYCOON.unitCost.grown;
    return sum + quantity * unit;
  }, 0);
  return Math.round(total * 100) / 100;
}
