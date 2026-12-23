// What the public wants today: trends every few days and, later, competitors.
import { roll, TYCOON, unlockedRecipes, type ProductRef, type TycoonSave } from './State';

export function trendOf(s: TycoonSave, ref: ProductRef): number {
  const { trend, rivals } = s.tycoon;
  const factor = trend.up.includes(ref) ? TYCOON.trend.up : trend.down.includes(ref) ? TYCOON.trend.down : 1;
  return factor * (rivals[ref] ?? 1);
}

export function newDayMarket(s: TycoonSave): void {
  const t = s.tycoon, recipes = unlockedRecipes(s);
  if (t.phase >= 2 && s.day >= t.trend.until) {
    const pool = [...recipes];
    const draw = () => pool.splice(Math.floor(roll(s) * pool.length), 1)[0];
    t.trend = { up: Array.from({ length: TYCOON.trend.count }, draw), down: Array.from({ length: TYCOON.trend.count }, draw), until: s.day + TYCOON.trend.days };
  }
  t.rivals = t.phase >= TYCOON.competitors.fromPhase
    ? Object.fromEntries(recipes.map(ref => [ref, 1 - TYCOON.competitors.swing * roll(s)])) : {};
}
