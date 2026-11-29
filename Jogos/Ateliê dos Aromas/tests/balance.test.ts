// Balancing model for campaign levels. A lot takes about 61 s of work and observation
// (dosing, grinding, sieving, mixing, shaping, testing) plus real-time curing
// (30 s for spoon recipes, 45 s for gram recipes) that overlaps with other lots.
// Greenhouse levels add one growth + drying cycle (~65 s) up front.
import { describe, expect, it } from 'vitest';
import levels from '../data/levels.json';
import recipes from '../data/recipes.json';

export const ACTIVE_PER_LOT = 61;
const byId = Object.fromEntries((recipes as any[]).map((r) => [r.id, r]));
const cure = (rid: string) => (byId[rid].unit === 'g' ? 45 : 30);

/** Seconds a competent player needs to finish every order of a level. */
export function requiredTime(l: any): number {
  const maxCure = Math.max(...l.recipes.map(cure));
  const types = l.orders.types as string[];
  const lots = types.reduce((sum, type) => sum + (type === 'atacado' || type === 'composto' ? 2 : 1), 0) / types.length;
  return Math.round(l.orders.count * ACTIVE_PER_LOT * lots + maxCure + (l.garden ? 65 : 0));
}

describe('level balance', () => {
  for (const l of levels.levels as any[]) {
    it(`level ${l.id} (${l.title}) fits its time limit`, () => {
      expect(l.durationSec, `needs ~${requiredTime(l)} s`).toBeGreaterThanOrEqual(requiredTime(l) * 1.1);
    });
    it(`level ${l.id} customers wait long enough for one lot`, () => {
      const patience = l.orders.patienceSec * (l.challenge === 'rush' ? 0.6 : 1) * 0.85; // worst reputation
      const oneLot = ACTIVE_PER_LOT + Math.max(...l.recipes.map(cure)) + (l.garden ? 65 : 0);
      expect(patience, `patience ${Math.round(patience)} s vs lot ${oneLot} s`).toBeGreaterThanOrEqual(oneLot);
      if (l.orders.types.includes('atacado')) expect(l.orders.patienceSec * 1.3 * 0.85).toBeGreaterThanOrEqual(oneLot + ACTIVE_PER_LOT);
    });
  }
});
