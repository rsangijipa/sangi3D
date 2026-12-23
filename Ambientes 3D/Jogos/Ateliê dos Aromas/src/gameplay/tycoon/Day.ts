import { G } from '../../core/state.js';
import { DAY } from '../../data/catalog.js';
import { RECIPES } from '../../data/recipes.js';
import { clamp } from '../../core/util.js';
import { TYCOON, refPrice, stars } from './Economy';
import { forecast } from './Shelf';
import { phaseOf, unlockedRecipes } from './State';
import type { DayReport, Product } from './State';

export function closeDay(state: any = G.S): DayReport | null {
  if (!state?.tycoon || state.tycoon.report) return null;
  const day = state.day;
  const lines: DayReport['lines'] = [];
  let revenue = 0;
  let cogs = 0;
  let packagingTotal = 0;
  let totalSold = 0;
  let weightedStars = 0;
  let expensiveSale = false;

  for (const product of state.tycoon.shelf as Product[]) {
    const sold = forecast(state, product);
    const lineRevenue = sold * product.price;
    const packagingCost = TYCOON.packaging[product.pack]?.cost ?? 0;
    revenue += lineRevenue;
    packagingTotal += sold * packagingCost;
    cogs += sold * (product.cost + packagingCost);
    totalSold += sold;
    weightedStars += sold * stars(product.quality);
    if (sold > 0 && product.price > refPrice(product.recipe, product.shape) * 2) expensiveSale = true;
    lines.push({ recipe: product.recipe, shape: product.shape, sold, revenue: lineRevenue });
    product.units = Math.max(0, product.units - sold);
  }

  const rent = phaseOf(state).rent;
  const profit = revenue - cogs - rent;
  state.money = Math.max(0, state.money + revenue - Math.round(packagingTotal) - rent);
  state.tycoon.profit += profit;
  state.tycoon.sold += totalSold;

  if (totalSold > 0) {
    const average = weightedStars / totalSold;
    if (average >= 4) state.rep = clamp((state.rep ?? 50) + 2, 0, 100);
    else if (average <= 2) state.rep = clamp((state.rep ?? 50) - 2, 0, 100);
    if (expensiveSale) state.rep = clamp((state.rep ?? 50) - 1, 0, 100);
  }

  const report: DayReport = {
    day,
    lines,
    revenue,
    cogs: Math.round(cogs * 100) / 100,
    rent,
    profit: Math.round(profit * 100) / 100,
    rep: state.rep ?? 50,
  };
  state.tycoon.report = report;
  state.day = day + 1;
  state.clock = 0;
  rescue(state);
  return report;
}

export function dismissReport(state: any = G.S): void {
  if (state?.tycoon) state.tycoon.report = null;
}

export function goalStatus(state: any = G.S): { done: boolean; items: { label: string; current: number; target: number }[] } {
  const phase = phaseOf(state);
  const goal = phase.goal;
  const items = [{ label: 'Lucro acumulado', current: state.tycoon.profit, target: goal.profit }];
  if (phase.id === 1) items.push({ label: 'Unidades vendidas', current: state.tycoon.sold, target: goal.sold ?? 0 });
  else items.push({ label: 'Reputação', current: state.rep ?? 50, target: goal.rep ?? 0 });
  return { done: items.every(item => item.current >= item.target), items };
}

export function advancePhase(state: any = G.S): boolean {
  if (!state?.tycoon || state.tycoon.phase !== 1 || !goalStatus(state).done) return false;
  state.tycoon.phase = 2;
  return true;
}

export function rescue(state: any = G.S): boolean {
  if (!state?.tycoon || state.money >= 10) return false;
  if (state.tycoon.shelf.some((product: Product) => product.units > 0)) return false;
  const currentBusy = state.active != null || state.step > 0
    || Object.values(state.amount ?? {}).some((quantity: any) => Number(quantity) > 0)
    || (state.batches ?? []).some((lot: any) => lot.active != null || lot.step > 0
      || Object.values(lot.amount ?? {}).some((quantity: any) => Number(quantity) > 0));
  if (currentBusy) return false;
  const canProduce = unlockedRecipes(state).some(index => Object.entries(RECIPES[index].items)
    .every(([name, quantity]) => (state.stock?.[name] ?? 0) >= quantity));
  if (canProduce) return false;
  state.money += 20;
  return true;
}

export function tycoonTick(state: any = G.S, dt: number): boolean {
  if (!state?.tycoon || state.tycoon.report || !Number.isFinite(dt) || dt <= 0) return false;
  state.clock = (state.clock ?? 0) + dt;
  if (state.clock < DAY) return false;
  return Boolean(closeDay(state));
}
