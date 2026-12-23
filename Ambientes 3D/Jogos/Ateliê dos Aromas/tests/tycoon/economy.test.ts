import { expect, it } from 'vitest';
import { buyChance, clampPrice, interest, lotCost, masteryLevel, refPrice, stars } from '../../src/gameplay/tycoon/Economy';
import { freshTycoon, productInfo } from '../../src/gameplay/tycoon/State';

const s = freshTycoon();
const ref = (r: string, shape: any = 'Cone', oil = false) => refPrice(s, { ref: r, shape, oil });
it('preço de referência', () => {
  expect([ref('r26'), ref('r21'), ref('r24'), ref('r24', 'Vareta'), ref('r21', 'Cone', true)]).toEqual([4, 5, 6, 9, 6]);
  const shop = freshTycoon(); shop.tycoon.levels.loja = 4;
  expect(refPrice(shop, { ref: 'r24', shape: 'Vareta', oil: false })).toBe(16);
});
it('interesse segue a fórmula', () => {
  const base = { price: 4, ref: 4, quality: 80, rep: 50 };
  expect(interest(base)).toBeCloseTo(1.3, 6);
  expect(interest({ ...base, price: 8 })).toBeCloseTo(1.3 * 0.5 ** 1.6, 6);
  expect(buyChance(99, 'any')).toBe(0.95);
});
it('limites', () => {
  expect([clampPrice(0, 4), clampPrice(99, 4), clampPrice(NaN, 4), clampPrice(4.6, 4)]).toEqual([1, 12, 4, 5]);
  expect([95, 90, 75, 60, 40, 39].map(stars)).toEqual([5, 5, 4, 3, 2, 1]);
  expect([0, 1, 2, 3, 4, 8, 99].map(masteryLevel)).toEqual([0, 1, 2, 2, 3, 5, 5]);
});
it('custo do lote', () => {
  expect([lotCost(productInfo(s, 'r26').items), lotCost(productInfo(s, 'r21').items)]).toEqual([3, 4]);
});
