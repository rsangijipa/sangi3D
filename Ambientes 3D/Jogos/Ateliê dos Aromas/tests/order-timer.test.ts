import { describe, expect, it } from 'vitest';
import { DAY } from '../src/data/catalog.js';
import { orderWaitSeconds } from '../src/ui/hud';

describe('order countdown', () => {
  it('counts down with campaign patience independently from the shop clock', () => {
    const order = { due: 5, expiresAt: 100 };
    expect(orderWaitSeconds(order, { day: 1, clock: 0 }, 87)).toBe(13);
    expect(orderWaitSeconds(order, { day: 1, clock: 0 }, 105)).toBe(0);
  });

  it('counts down through the due day in the shop and clamps overdue orders', () => {
    const order = { due: 2 };
    expect(orderWaitSeconds(order, { day: 1, clock: 15 }, 100)).toBe(DAY * 2 - 15);
    expect(orderWaitSeconds(order, { day: 2, clock: DAY - 5 }, 999)).toBe(5);
    expect(orderWaitSeconds(order, { day: 3, clock: 10 }, 999)).toBe(0);
  });
});
