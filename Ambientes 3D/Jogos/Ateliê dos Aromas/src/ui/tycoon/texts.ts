// Player-facing wording of the Império. Pure functions, shared by the counter, the shop and the report.
import { goals } from '../../gameplay/tycoon/Progress';
import { findItem, isOil, phaseOf, productInfo, type Order, type ProductRef, type Shape, type TycoonSave, type Visitor } from '../../gameplay/tycoon/State';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const amount = (n: number) => { const value = Math.round(n); return (value < 0 ? '−' : '') + number.format(Math.abs(value)); };
export const coins = (n: number) => `${amount(n)} ◈`;
export const cents = (n: number) => `${decimal.format(n)} ◈`;
export const signed = (n: number) => (Math.round(n) > 0 ? '+' : '') + amount(n);

export const unitsOf = (qty: number, shape: Shape) => `${amount(qty)} ${shape.toLowerCase()}${qty === 1 ? '' : 's'}`;
export const starRow = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

/** "Cone · Lavanda com Hortelã"; a vial already says what it is. */
export function productLabel(s: TycoonSave, p: { ref: ProductRef; shape: Shape; oil?: boolean }): string {
  const { name } = productInfo(s, p.ref);
  return isOil(p.ref) ? name : `${p.shape} · ${name}${p.oil ? ' (com óleo)' : ''}`;
}

const parts = (key: string) => { const [ref, shape, oil] = key.split('|'); return { ref, shape: shape as Shape, oil: oil === '1' }; };

export function ticketText(s: TycoonSave, v: Visitor): string {
  if (!v.pick) return v.said;
  return `${v.qty}× ${productLabel(s, findItem(s, v.pick) ?? parts(v.pick))}`;
}

export function ticketLabel(s: TycoonSave, v: Visitor): string {
  const { ref, shape } = parts(v.pick!), total = v.qty * v.price;
  return `Vender ${unitsOf(v.qty, shape)} de ${productInfo(s, ref).name} para ${v.client}, ${amount(total)} ${total === 1 ? 'moeda' : 'moedas'}`;
}

export function dueText(due: number, today: number): string {
  return due <= today ? 'vence hoje' : due === today + 1 ? 'vence amanhã' : `até o dia ${due}`;
}

export function orderText(s: TycoonSave, o: Order): string {
  return `${unitsOf(o.units, o.shape)} de ${productInfo(s, o.ref).name} · qualidade mínima ${o.minQ}% · ${dueText(o.due, s.day)} · paga ${coins(o.pay)}`;
}

/** The goal that still needs the most work, for the header. */
export function furthestGoal(s: TycoonSave) {
  return goals(s).reduce((a, b) => (b.current / b.target < a.current / a.target ? b : a));
}

export const goalText = (g: { label: string; current: number; target: number }) =>
  `${g.label} ${amount(Math.min(g.current, g.target))}/${amount(g.target)}`;

/** What each phase brings, shown before and right after moving up. */
export const PHASE_NEWS: Record<number, string> = {
  2: 'Você define preços e embalagens, recebe encomendas e pode contratar a jardineira.',
  3: 'Chegam o segundo nível das estações, o destilador de óleos, a pesquisa de receitas próprias e o artesão.',
  4: 'Todas as receitas ficam liberadas, junto com o terceiro nível das estações e o vendedor. Concorrentes passam a disputar a demanda.',
  5: 'Chegam o quarto nível das estações, o comprador e os contratos de atacado.',
  6: 'Você pode abrir filiais, exportar e disputar a Grande Feira com o seu produto assinatura.',
};

export const phaseTitle = (s: TycoonSave) => `Fase ${s.tycoon.phase} · ${phaseOf(s).name}`;
