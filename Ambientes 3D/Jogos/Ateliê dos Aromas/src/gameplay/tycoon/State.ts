import { fresh } from '../../core/state.js';
import { RECIPES } from '../../data/recipes.js';
import { TYCOON } from './Economy';
import type { Pack, Shape } from './Economy';

export interface Product {
  recipe: number;
  shape: Shape;
  units: number;
  quality: number;
  cost: number;
  price: number;
  pack: Pack;
}

export interface DayReport {
  day: number;
  lines: { recipe: number; shape: Shape; sold: number; revenue: number }[];
  revenue: number;
  cogs: number;
  rent: number;
  profit: number;
  rep: number;
}

export interface Tycoon {
  version: 1;
  phase: 1 | 2;
  shelf: Product[];
  profit: number;
  sold: number;
  shop: 0 | 1;
  report: DayReport | null;
}

export function freshTycoon() {
  const state: any = fresh();
  state.plots = [];
  state.rack = [];
  state.equip = { greenhouse: 0, herbDrying: 0, shaping: 0, curing: 0, grinding: 0 };
  state.tycoon = {
    version: 1,
    phase: 1,
    shelf: [],
    profit: 0,
    sold: 0,
    shop: 0,
    report: null,
  } satisfies Tycoon;
  return state;
}

export function phaseOf(state: any) {
  return TYCOON.phases.find(phase => phase.id === state?.tycoon?.phase) ?? TYCOON.phases[0];
}

export function unlockedRecipes(state: any): number[] {
  const allowed = new Set(phaseOf(state).recipes);
  return RECIPES.flatMap((recipe, index) => allowed.has(recipe.id) ? [index] : []);
}
