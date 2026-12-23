// Closing and opening the day, debt, phase restart and the rescue kit.
import { branchDay, fairDay } from './Brand';
import { dayCosts } from './Economy';
import type { TycoonEvent } from './events';
import { newDayMarket } from './Trend';
import { dueToday, scheduleOffers } from './Orders';
import { restock } from './Staff';
import { emptyToday, TYCOON, unlockedRecipes, type DayReport, type TycoonSave } from './State';
import { missingCost, missingItems } from './Supplies';

export { spendEssential } from './Supplies';

const clampRep = (n: number) => Math.min(100, Math.max(0, n));

function reputationChange(s: TycoonSave, late: number): number {
  const { today } = s.tycoon, rules = TYCOON.visitor;
  const quality = today.units ? today.starSum / today.units : 3;
  const ratio = today.ratioUnits ? today.ratioSum / today.ratioUnits : 1;
  return (quality >= 4 ? 2 : quality <= 2 ? -2 : 0) + Math.min(4, today.delivered)
    - Math.min(rules.maxMissPenalty, Math.max(0, today.missed - rules.freeMisses))
    - (ratio > 2 ? 2 : ratio > 1.3 ? 1 : 0) - TYCOON.orders.latePenalty * late;
}

function checkDebt(s: TycoonSave): TycoonEvent[] {
  const t = s.tycoon;
  if (s.money >= 0) { t.negativeDays = 0; t.loanOffer = null; t.restartOffer = false; return []; }
  if (++t.negativeDays < TYCOON.loan.afterDays) return [];
  t.negativeDays = 0;
  if (t.loan > 0) { t.restartOffer = true; return [{ type: 'restart' }]; }
  const { rent, wages } = dayCosts(s);
  t.loanOffer = Math.ceil(-s.money + TYCOON.loan.coverDays * (rent + wages));
  return [{ type: 'loan' }];
}

/** Ends the day once: while the report is open a second call does nothing. */
export function closeDay(s: TycoonSave): TycoonEvent[] {
  const t = s.tycoon;
  if (t.report) return [];
  const late = dueToday(s);
  const events: TycoonEvent[] = late.map(o => ({ type: 'late', id: o.id }));
  t.orders = t.orders.filter(o => o.accepted && !late.includes(o));
  t.visitors = [];
  t.offerTimes = [];
  branchDay(s);
  const { today } = t, { rent, wages } = dayCosts(s);
  const profit = today.sales + today.tips + today.orders + today.branches - today.cogs - rent - wages;
  const before = s.rep;
  s.rep = clampRep(s.rep + reputationChange(s, late.length));
  s.money += today.branches - rent - wages;
  t.phaseProfit += profit;
  t.lifetimeProfit += profit;
  const report: DayReport = {
    day: s.day, sales: today.sales, tips: today.tips, orders: today.orders, branches: today.branches, cogs: today.cogs, rent, wages, profit,
    units: today.units, missed: today.missed, rep: s.rep - before, tip: '', top: [...today.top].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
  };
  t.report = report;
  t.history = [...t.history, report].slice(-30);
  t.today = emptyToday();
  t.creditUsed = 0;
  t.rescued = false;
  s.day++;
  s.clock = 0;
  events.push({ type: 'day', report }, ...fairDay(s), ...checkDebt(s));
  return events;
}

export function openDay(s: TycoonSave): TycoonEvent[] {
  if (!s.tycoon.report) return [];
  s.tycoon.report = null;
  s.tycoon.nextVisitor = 4;
  newDayMarket(s);
  scheduleOffers(s);
  restock(s);
  return [];
}

export function acceptLoan(s: TycoonSave): void {
  const t = s.tycoon;
  if (t.loanOffer === null || t.loan > 0) return;
  s.money += t.loanOffer;
  t.loan = t.loanOffer;
  t.loanOffer = null;
  t.negativeDays = 0;
}

/** Turns down a loan or a restart; the count of negative days starts again. */
export function declineHelp(s: TycoonSave): void {
  s.tycoon.loanOffer = null;
  s.tycoon.restartOffer = false;
  s.tycoon.negativeDays = 0;
}

export function payLoan(s: TycoonSave, amount: number): number {
  const paid = Number.isFinite(amount) ? Math.max(0, Math.min(amount, s.tycoon.loan, s.money)) : 0;
  s.tycoon.loan -= paid;
  s.money -= paid;
  return paid;
}

/** Back to the start of the phase. Recipes, mastery, stations and staff stay. */
export function restartPhase(s: TycoonSave): void {
  const t = s.tycoon, { rent, wages } = dayCosts(s);
  // An entry balance spent to zero would only repeat the crisis, so guarantee three days of costs.
  s.money = Math.max(t.entry.money, 100, 3 * (rent + wages));
  s.stock = { ...t.entry.stock };
  s.clock = 0;
  Object.assign(t, {
    shelf: structuredClone(t.entry.shelf), visitors: [], orders: [], offerTimes: [], nextVisitor: 4, today: emptyToday(), report: null,
    phaseProfit: 0, phaseSales: 0, phaseWholesale: 0, phaseDelivered: 0, negativeDays: 0, creditUsed: 0, loan: 0, loanOffer: null, restartOffer: false,
  });
  scheduleOffers(s);
}

/** True for whoever has no money, no goods, no lot and no way to start one. Once a day. */
export function needsRescue(s: TycoonSave): boolean {
  const t = s.tycoon, recipes = unlockedRecipes(s);
  const producing = s.batches?.length > 0 || Object.values(s.amount ?? {}).some((n: any) => n > 0) || s.step > 0;
  return !(t.rescued || producing || t.shelf.some(i => i.units > 0) || recipes.some(r => !missingItems(s, r).length)
    || s.money >= Math.min(...recipes.map(r => missingCost(s, r))));
}

/** Basic kit of powders for one lot. */
export function rescue(s: TycoonSave): boolean {
  if (!needsRescue(s)) return false;
  for (const [name, qty] of Object.entries(TYCOON.loan.rescue)) s.stock[name] = (s.stock[name] ?? 0) + qty;
  return s.tycoon.rescued = true;
}
