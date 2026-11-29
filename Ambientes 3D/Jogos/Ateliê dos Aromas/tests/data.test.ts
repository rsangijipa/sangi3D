// Content integrity: recipes, campaign levels, school modules, equipment.
import { describe, expect, it } from 'vitest';
import recipes from '../data/recipes.json';
import levels from '../data/levels.json';
import school from '../data/school.json';
import ingredients from '../data/ingredients.json';
import equipment from '../data/equipment.json';

const byId = Object.fromEntries((recipes as any[]).map((r) => [r.id, r]));
const plantable = (n: string) => !ingredients.bases.includes(n) && !ingredients.notPlantable.includes(n);
const L = levels.levels as any[];

describe('recipes', () => {
  it('has the 40 formulas from the apostila with unique ids', () => {
    expect(recipes).toHaveLength(40);
    expect(new Set(recipes.map((r: any) => r.id)).size).toBe(40);
  });
  it('every recipe has a binder and a combustible base', () => {
    for (const r of recipes as any[]) {
      const keys = Object.keys(r.items);
      expect(keys.some((k) => ['Carvão vegetal', 'Madeira neutra'].includes(k)), r.name).toBe(true);
    }
  });
});

describe('campaign levels', () => {
  it('has 50 levels numbered 1..50 in 10 chapters', () => {
    expect(L.map((l) => l.id)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(new Set(L.map((l) => l.chapter)).size).toBe(10);
    for (let c = 1; c <= 10; c++) expect(L.filter((l) => l.chapter === c)).toHaveLength(5);
  });
  it('references existing recipes and valid shapes', () => {
    for (const l of L) {
      for (const r of l.recipes) expect(byId[r], `level ${l.id} recipe ${r}`).toBeDefined();
      for (const s of l.shapes) expect(['Cone', 'Vareta', 'Bolinha']).toContain(s);
    }
  });
  it('star thresholds are reachable and non-decreasing', () => {
    for (const l of L) {
      const d = l.stars.ordersDone;
      expect(d[2], `level ${l.id}`).toBeLessThanOrEqual(l.orders.count);
      expect(d[0] <= d[1] && d[1] <= d[2], `level ${l.id}`).toBe(true);
      const q = l.stars.minAvgQuality;
      expect(q[0] <= q[1] && q[1] <= q[2] && q[2] <= 100, `level ${l.id}`).toBe(true);
    }
  });
  it('every ingredient is in stock or can be grown in the level', () => {
    for (const l of L)
      for (const rid of l.recipes)
        for (const [n, q] of Object.entries(byId[rid].items) as [string, number][]) {
          const fromStock = (l.stock[n] ?? 0) + (l.garden?.dried?.[n] ?? 0) + (l.garden?.raw?.[n] ?? 0) >= q;
          const grown = !!l.garden?.plots && plantable(n);
          expect(fromStock || grown, `level ${l.id}: ${n} for ${rid}`).toBe(true);
        }
  });
  it('challenge ids exist', () => {
    for (const l of L) if (l.challenge) expect((levels as any).challenges[l.challenge]).toBeDefined();
  });
});

describe('school', () => {
  it('has the 15 GDD modules with valid quizzes', () => {
    expect(school.modules).toHaveLength(15);
    for (const m of school.modules as any[]) {
      expect(m.quiz.length).toBeGreaterThanOrEqual(2);
      for (const q of m.quiz) expect(q.a).toBeLessThan(q.o.length);
      if (m.practice?.kind === 'batch') expect(byId[m.practice.recipe]).toBeDefined();
    }
  });
});

describe('equipment', () => {
  it('capacities match their tiers', () => {
    for (const e of equipment.equipment as any[]) if (e.capacity) expect(e.capacity).toHaveLength(e.tiers.length);
  });
});
