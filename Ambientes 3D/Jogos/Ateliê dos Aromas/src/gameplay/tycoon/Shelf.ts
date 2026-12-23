import { G } from '../../core/state.js';
import { RECIPES } from '../../data/recipes.js';
import { clampPrice, demand, refPrice, TYCOON } from './Economy';
import type { Pack, Shape } from './Economy';
import type { Product } from './State';

type ShelfState = { tycoon: { phase: 1 | 2; shelf: Product[]; shop: 0 | 1 }; rep: number };

export function addLot(state: ShelfState, lot: { recipe: number; shape: Shape; quality: number; cost: number }): number {
  const units = TYCOON.yield[lot.shape] ?? 0;
  if (!units || !RECIPES[lot.recipe]) return 0;
  const quality = Math.max(0, Math.min(100, Number.isFinite(lot.quality) ? lot.quality : 0));
  const unitCost = Math.max(0, Number.isFinite(lot.cost) ? lot.cost : 0) / units;
  const existing = state.tycoon.shelf.find(product => product.recipe === lot.recipe && product.shape === lot.shape);
  if (existing) {
    const total = existing.units + units;
    existing.quality = Math.round((existing.quality * existing.units + quality * units) / total);
    existing.cost = Math.round(((existing.cost * existing.units + unitCost * units) / total) * 100) / 100;
    existing.units = total;
  } else {
    state.tycoon.shelf.push({
      recipe: lot.recipe,
      shape: lot.shape,
      units,
      quality,
      cost: Math.round(unitCost * 100) / 100,
      price: refPrice(lot.recipe, lot.shape),
      pack: 'none',
    });
  }
  return units;
}

function productFor(state: ShelfState, recipe: number, shape: Shape): Product | undefined {
  return state.tycoon.shelf.find(product => product.recipe === recipe && product.shape === shape);
}

export function setPrice(state: ShelfState, recipe: number, shape: Shape, price: number): boolean {
  const phase = TYCOON.phases.find(item => item.id === state.tycoon.phase);
  if (!phase?.priceControl) return false;
  const product = productFor(state, recipe, shape);
  if (!product) return false;
  product.price = clampPrice(price, refPrice(recipe, shape));
  return true;
}

export function setPack(state: ShelfState, recipe: number, shape: Shape, pack: Pack): boolean {
  const phase = TYCOON.phases.find(item => item.id === state.tycoon.phase);
  if (!phase?.priceControl || !TYCOON.packaging[pack]) return false;
  const product = productFor(state, recipe, shape);
  if (!product) return false;
  product.pack = pack;
  return true;
}

export function forecast(state: ShelfState, product: Product): number {
  const phase = TYCOON.phases.find(item => item.id === state.tycoon.phase) ?? TYCOON.phases[0];
  const pack = TYCOON.packaging[product.pack]?.demand ?? 1;
  const shop = state.tycoon.shop ? (TYCOON.upgrades.shop.demand ?? 1) : 1;
  return Math.min(product.units, Math.round(demand({
    base: phase.demand,
    price: product.price,
    ref: refPrice(product.recipe, product.shape),
    quality: product.quality,
    rep: (state as any).rep ?? 50,
    shop,
    pack,
  })));
}
