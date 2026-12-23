// Shared by the pace files: one file per style, so Vitest runs them side by side.
import { expect, it } from 'vitest';
import { play, type Style } from './bot';

const RUNS = Number(process.env.SIM_RUNS ?? 20);
export const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
export const runs = (style: Style) => Array.from({ length: RUNS }, (_, i) => play(style, (i + 1) * 7919, 200));

export function finishes(style: Style): void {
  it(`${style} termina sem travar`, () => {
    const all = runs(style);
    expect(all.some(r => r.stuck)).toBe(false);
    expect(median(all.map(r => r.days.reduce((a, b) => a + b, 0)))).toBeLessThanOrEqual(90);
  }, 120_000);
}
