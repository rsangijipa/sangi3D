import { describe, expect, it } from 'vitest';
import { clampPrice, demand, ingredientCost, refPrice, stars } from '../src/gameplay/tycoon/Economy';
import { RECIPES } from '../src/data/recipes.js';

const idx = (id: string) => RECIPES.findIndex((recipe: any) => recipe.id === id);

describe('economia do Império', () => {
  it('preço de referência considera raridade e formato', () => {
    expect(refPrice(idx('r26'), 'Cone')).toBe(4);
    expect(refPrice(idx('r21'), 'Cone')).toBe(5);
    expect(refPrice(idx('r24'), 'Cone')).toBe(6);
    expect(refPrice(idx('r26'), 'Vareta')).toBe(6);
  });
  it('demanda segue a fórmula configurada', () => {
    const base = { base: 8, price: 4, ref: 4, quality: 80, rep: 50 };
    expect(demand(base)).toBeCloseTo(10.4, 5);
    expect(demand({ ...base, price: 8 })).toBeCloseTo(10.4 * 0.5 ** 1.6, 5);
  });
  it('limita preço e trata valores não numéricos', () => {
    expect(clampPrice(0, 4)).toBe(1);
    expect(clampPrice(99, 4)).toBe(12);
    expect(clampPrice(Number.NaN, 4)).toBe(4);
    expect(clampPrice(4.6, 4)).toBe(5);
  });
  it('soma o custo estimado de cada ingrediente', () => {
    expect(ingredientCost(RECIPES[idx('r26')].items)).toBe(3);
    expect(ingredientCost(RECIPES[idx('r21')].items)).toBe(4);
  });
  it('converte qualidade em estrelas', () => {
    expect([95, 90, 75, 60, 40, 39].map(stars)).toEqual([5, 5, 4, 3, 2, 1]);
  });
});
