// Distiller: dried herbs become vials for recipes or for sale.
import { ingredientCost } from './Economy';
import type { TycoonEvent } from './events';
import { addLot } from './Shelf';
import { stationValue } from './Stations';
import { oilRef, TYCOON, type TycoonSave } from './State';

const RULES = TYCOON.still;
export const OIL_HERBS = [...new Set(Object.values(RULES.recipeOil))].sort((a, b) => a.localeCompare(b));

/** Ingredient value carried by one vial. */
export const vialCost = (herb: string) => RULES.herbs * ingredientCost(herb) / RULES.yield;

export function startStill(s: TycoonSave, herb: string): boolean {
  if (s.tycoon.levels.destilador < 1 || s.tycoon.still || !OIL_HERBS.includes(herb) || (s.dried[herb] ?? 0) < RULES.herbs) return false;
  s.dried[herb] -= RULES.herbs;
  s.tycoon.still = { herb, left: stationValue(s, 'destilador', 'seconds') };
  return true;
}

export function stillTick(s: TycoonSave, dt: number): TycoonEvent[] {
  const { still, oils } = s.tycoon;
  if (!still) return [];
  still.left = Math.max(0, still.left - dt);
  if (still.left > 0) return [];
  oils[still.herb] = (oils[still.herb] ?? 0) + RULES.yield;
  s.tycoon.still = null;
  return [{ type: 'oil', herb: still.herb }];
}

export function useOil(s: TycoonSave, herb: string): boolean {
  if (!(s.tycoon.oils[herb] >= 1)) return false;
  s.tycoon.oils[herb]--;
  return true;
}

export function bottleForSale(s: TycoonSave, herb: string): boolean {
  const units = TYCOON.yield.Frasco;
  if (!(s.tycoon.oils[herb] >= units)) return false;
  s.tycoon.oils[herb] -= units;
  addLot(s, { ref: oilRef(herb), shape: 'Frasco', oil: false, quality: 85, cost: units * vialCost(herb) });
  return true;
}
