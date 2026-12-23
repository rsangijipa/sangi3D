// End of day: result, advice, help when the cash runs out and the way into the next day.
import { G as GState } from '../../core/state.js';
import { act } from '../../gameplay/tycoon/runtime';
import { stars } from '../../gameplay/tycoon/Economy';
import { acceptLoan, declineHelp, needsRescue, openDay, rescue, restartPhase } from '../../gameplay/tycoon/Day';
import { goalsMet } from '../../gameplay/tycoon/Progress';
import { PHASES, productInfo, TYCOON, type DayReport, type TycoonSave } from '../../gameplay/tycoon/State';
import { actions, button, el, line, note, section } from '../widgets.js';
import { barChart } from './chart';
import { phaseGate, phaseNews } from './phase';
import { coins, signed, unitsOf } from './texts';

const G = GState as any;

/** One sentence: the most useful thing to do next. */
export function advice(s: TycoonSave, r: DayReport): string {
  const t = s.tycoon, units = t.shelf.reduce((sum, i) => sum + i.units, 0);
  if (s.money < 0) return 'O caixa está negativo. Venda o que tem antes de comprar mais.';
  if (r.units === 0) return 'Nada foi vendido. Produza um lote antes de abrir.';
  if (r.missed > TYCOON.visitor.freeMisses) return `${r.missed} clientes foram embora sem atendimento. Toque nas fichas para vender de qualquer aba.`;
  if (t.phase < PHASES.length && goalsMet(s)) return 'As metas desta fase estão cumpridas. Você já pode avançar.';
  if (units === 0) return 'A prateleira ficou vazia. Produza antes de abrir o próximo dia.';
  if (r.profit < 0) return 'Os custos passaram das vendas. Venda mais unidades ou reduza salários.';
  if (r.rep < 0) return 'A reputação caiu. Capriche na qualidade e evite preços muito acima da referência.';
  const weak = t.shelf.find(i => i.units > 0 && stars(i.quality) <= 2);
  if (weak) return `${productInfo(s, weak.ref).name} está com qualidade baixa. Um lote melhor sobe a média e a reputação.`;
  if (units < r.units) return 'O estoque não cobre um dia igual a este. Deixe um lote secando antes de abrir.';
  return t.phase < 3 ? 'Dia equilibrado. Continue assim para cumprir as metas da fase.' : 'Dia equilibrado. Guarde uma parte do lucro para a próxima melhoria.';
}

function help(panel: HTMLElement, s: TycoonSave): void {
  const t = s.tycoon;
  if (t.loanOffer !== null && t.loan === 0) {
    const card = el('section', undefined, 'result-card bad') as HTMLElement;
    card.append(el('h3', 'Empréstimo sem juros'), el('p', `São ${coins(t.loanOffer)} agora, sem juros e sem prazo. Você paga quando quiser, na aba Loja. Só um empréstimo por vez.`));
    actions(card, button(`Aceitar ${coins(t.loanOffer)}`, () => act(acceptLoan), 'primary'), button('Recusar', () => act(declineHelp)));
    panel.append(card);
  }
  if (t.restartOffer) {
    const card = el('section', undefined, 'result-card bad') as HTMLElement;
    card.append(el('h3', 'Recomeçar esta fase'), el('p', 'O caixa e o estoque voltam ao que eram no início da fase. As metas, as encomendas e o empréstimo são zerados.'),
      el('p', 'Receitas, maestria, estações e equipe ficam com você.'));
    actions(card, button('Recomeçar a fase', () => { if (confirm('Recomeçar a fase com o caixa e o estoque do início dela?')) act(restartPhase); }, 'primary'),
      button('Continuar assim', () => act(declineHelp)));
    panel.append(card);
  }
  if (needsRescue(s)) {
    const card = el('section', undefined, 'result-card') as HTMLElement;
    card.append(el('h3', 'Kit de emergência'), el('p', 'Sem moedas, estoque nem insumos, a vizinhança ajuda com bases e ervas para um lote. Uma vez por dia.'));
    actions(card, button('Receber o kit', () => act(rescue), 'primary'));
    panel.append(card);
  }
}
export { help as renderHelp };

export function renderReport(r: DayReport): HTMLElement {
  const s = G.S as TycoonSave;
  const panel = section(`Resumo do dia ${r.day}`, r.profit >= 0 ? 'O dia terminou com lucro.' : 'O dia terminou com prejuízo.') as HTMLElement;
  const hero = el('p', undefined, 'hero-number');
  hero.append(el('b', `${signed(r.profit)} ◈`), el('span', 'lucro do dia'));
  panel.append(hero);
  note(panel, advice(s, r));
  help(panel, s);
  phaseNews(panel, s, () => act(() => {}));
  phaseGate(panel, s);
  // One highlighted way forward: moving up when the goals are met, otherwise the next day.
  const next = s.tycoon.phase < PHASES.length && goalsMet(s) ? 'wide' : 'wide primary';
  if (!s.tycoon.restartOffer) panel.append(button('Abrir o próximo dia', () => { G.S.lastResult = null; act(openDay); }, next));

  panel.append(el('h3', 'Contas do dia'));
  line(panel, 'Vendas no balcão', coins(r.sales));
  if (r.tips) line(panel, 'Gorjetas', coins(r.tips));
  if (r.orders) line(panel, 'Encomendas', coins(r.orders));
  if (r.branches) line(panel, 'Filiais', coins(r.branches));
  line(panel, 'Custo do que saiu', coins(-r.cogs));
  line(panel, 'Aluguel', coins(-r.rent));
  if (r.wages) line(panel, 'Salários', coins(-r.wages));
  line(panel, 'Unidades vendidas', String(r.units));
  line(panel, 'Clientes perdidos', String(r.missed));
  line(panel, 'Reputação', `${signed(r.rep)} (agora ${Math.round(s.rep)}/100)`);
  line(panel, 'Caixa', coins(s.money));

  if (r.top.length) {
    panel.append(el('h3', 'O que mais vendeu'));
    for (const item of r.top) line(panel, `${productInfo(s, item.ref).name} · ${unitsOf(item.units, item.shape)}`, coins(item.revenue));
  }
  const week = s.tycoon.history.slice(-7).map(d => ({ label: `Dia ${d.day}`, value: d.profit }));
  if (week.length > 1) panel.append(barChart(week, 'Lucro por dia'));
  return panel;
}
