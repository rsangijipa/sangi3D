import { expect, it } from 'vitest';
import { play } from './bot';
import { median, runs } from './paceCases';

const TARGET = [[3, 5], [6, 8], [8, 10], [10, 13], [12, 15], [12, 15]];

it('equilibrado fica nas faixas da spec', () => {
  const all = runs('equilibrado');
  expect(all.some(r => r.stuck)).toBe(false);
  TARGET.forEach(([lo, hi], i) => {
    const m = median(all.map(r => r.days[i]));
    expect(m, `fase ${i + 1}`).toBeGreaterThanOrEqual(lo);
    expect(m, `fase ${i + 1}`).toBeLessThanOrEqual(hi);
  });
}, 120_000);
it('nada fica negativo ou não finito', () => {
  const { state } = play('equilibrado', 1);
  expect(state.tycoon.shelf.every(i => Number.isInteger(i.units) && i.units >= 0)).toBe(true);
  expect(Number.isFinite(state.money)).toBe(true);
});
