// Game logic: laboratory analysis and campaign star rating.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { G, fresh } from '../src/core/state.js';
import { analyse } from '../src/gameplay/Modes';
import { bus } from '../src/core/EventBus';
import { levelTick, run, startLevel, exitLevel, stars } from '../src/gameplay/LevelManager';

describe('laboratory analysis', () => {
  it('praises a balanced blend', () => {
    const r = analyse({ Lavanda: 5, 'Carvão vegetal': 3, 'Goma arábica': 1.5 }, 55);
    expect(r.notes[0]).toMatch(/equilibradas/);
    expect(r.lights).toBe(100);
  });
  it('flags missing combustible base and dry dough', () => {
    const r = analyse({ Lavanda: 8, 'Goma arábica': 1 }, 30);
    expect(r.notes.join(' ')).toMatch(/Pouca base/);
    expect(r.notes.join(' ')).toMatch(/Massa seca/);
    expect(r.lights).toBeLessThan(50);
  });
});

describe('campaign', () => {
  beforeEach(() => {
    (G as any).S = fresh();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });

  it('spawns the first customer immediately and rates 3 stars for perfect delivery', () => {
    startLevel(1);
    levelTick();
    const S = (G as any).S;
    expect(S.orders).toHaveLength(1);
    for (let i = 0; i < 2; i++) {
      const o = S.orders[0] ?? { id: 99 };
      bus.emit('batch:completed', { quality: 95, pay: 30, orderId: o.id, ok: true, final: true });
      S.orders = [];
      vi.advanceTimersByTime(61_000);
      levelTick();
    }
    expect(run()!.result?.stars).toBe(3);
    expect(stars(1)).toBe(3);
    exitLevel();
    expect(S.campaign).toBeNull();
  });

  it('counts expired customers as lost', () => {
    startLevel(1);
    levelTick();
    vi.advanceTimersByTime(300_000);
    levelTick();
    expect(run()!.failed).toBeGreaterThanOrEqual(1);
  });

  it('spawns a wholesale order for two matching lots and counts only the final delivery', () => {
    startLevel(18);
    levelTick();
    const order = (G as any).S.orders[0];
    expect(order.type).toBe('atacado');
    expect(order.items).toEqual(Array.from({ length: 2 }, () => ({ recipe: order.recipe, shape: order.shape, done: false })));
    bus.emit('batch:completed', { quality: 90, pay: 0, orderId: order.id, ok: true, final: false });
    expect(run()!.done).toBe(0);
    bus.emit('batch:completed', { quality: 90, pay: order.pay, orderId: order.id, ok: true, final: true });
    expect(run()!.done).toBe(1);
  });
});
