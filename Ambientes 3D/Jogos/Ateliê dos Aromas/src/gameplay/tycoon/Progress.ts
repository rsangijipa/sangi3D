// Recipe mastery and phase goals.
import { masteryLevel } from './Economy';
import { PHASES, phaseOf, TYCOON, type ProductRef, type TycoonSave } from './State';

export function gainMastery(s: TycoonSave, ref: ProductRef, quality: number): void {
  const points = quality >= TYCOON.mastery.great ? 2 : quality >= TYCOON.mastery.good ? 1 : 0;
  s.tycoon.mastery[ref] = (s.tycoon.mastery[ref] ?? 0) + points;
}

export const isMastered = (s: TycoonSave, ref: ProductRef) => masteryLevel(s.tycoon.mastery[ref] ?? 0) >= TYCOON.mastery.automation;

export const masteredCount = (s: TycoonSave) => Object.keys(s.tycoon.mastery).filter(ref => ref.startsWith('r') && isMastered(s, ref)).length;

export function goals(s: TycoonSave): { label: string; current: number; target: number }[] {
  const t = s.tycoon, goal = phaseOf(s).goal;
  const list: [string, number, number | undefined][] = [
    ['Lucro da fase', t.phaseProfit, goal.profit], ['Vendas', t.phaseSales, goal.sales], ['Reputação', s.rep, goal.rep],
    ['Receitas dominadas', masteredCount(s), goal.mastered], ['Contratos de atacado', t.phaseWholesale, goal.wholesale],
    ['Grande Feira vencida', t.won ? 1 : 0, goal.fair ? 1 : undefined],
  ];
  return list.flatMap(([label, current, target]) => target === undefined ? [] : [{ label, current, target }]);
}

export const goalsMet = (s: TycoonSave) => goals(s).every(g => g.current >= g.target);

export function advancePhase(s: TycoonSave): boolean {
  const t = s.tycoon;
  if (t.phase >= PHASES.length || !goalsMet(s)) return false;
  t.phase++;
  t.phaseProfit = t.phaseSales = t.phaseWholesale = t.phaseDelivered = 0;
  t.entry = { money: s.money, stock: { ...s.stock }, shelf: structuredClone(t.shelf) };
  return true;
}
