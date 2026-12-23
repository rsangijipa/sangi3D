// Loja: phase goals, customers at the counter, orders and the shelf.
import { G as GState, save } from '../../core/state.js';
import { act } from '../../gameplay/tycoon/runtime';
import { DAY } from '../../data/catalog.js';
import { clampPrice, refPrice, stars } from '../../gameplay/tycoon/Economy';
import { closeDay, needsRescue, payLoan } from '../../gameplay/tycoon/Day';
import { serve } from '../../gameplay/tycoon/Market';
import { acceptOrder, available, deliver, dueToday, refuseOrder } from '../../gameplay/tycoon/Orders';
import { goalsMet } from '../../gameplay/tycoon/Progress';
import { canPrice, finalPrice, forecast, reservedUnits, setHeld, setPack, setPrice } from '../../gameplay/tycoon/Shelf';
import { phaseOf, productInfo, shelfKey, TYCOON, type Pack, type ShelfItem, type TycoonSave } from '../../gameplay/tycoon/State';
import { actions, button, el, entry, line, meter, note, section } from '../widgets.js';
import { live, refreshLive, resetLive } from './live';
import { phaseGate, phaseGoals, phaseNews } from './phase';
import { portrait } from './portrait';
import { renderHelp, renderReport } from './report';
import { cents, coins, orderText, phaseTitle, productLabel, starRow, ticketLabel, ticketText } from './texts';

const G = GState as any;
const state = () => G.S as TycoonSave;

export function refreshShop(): void {
  if (G.tab === 'Loja') refreshLive();
}

function person(root: HTMLElement, name: string, text: string): HTMLElement {
  const card = el('div', undefined, 'entry person') as HTMLElement, words = el('div');
  words.append(el('strong', name), el('p', text));
  card.append(portrait(name), words);
  root.append(card);
  return card;
}

function queue(root: HTMLElement): () => void {
  const s = state();
  if (!s.tycoon.visitors.length) { note(root, 'Ninguém no balcão agora. Os clientes entram sozinhos.'); return () => {}; }
  const bars = s.tycoon.visitors.map(v => {
    const card = person(root, v.client, ticketText(s, v));
    if (!v.pick) return null;
    meter(card, 0);
    const sell = button(`Vender · ${coins(v.qty * v.price)}`, () => { sell.disabled = true; act(x => serve(x, v.id)); }, 'primary') as HTMLButtonElement;
    sell.setAttribute('aria-label', ticketLabel(s, v));
    card.append(sell);
    return { id: v.id, bar: card.querySelector<HTMLElement>('.meter span')! };
  });
  return () => {
    for (const row of bars) {
      const v = row && state().tycoon.visitors.find(x => x.id === row.id);
      if (row && v) row.bar.style.width = `${v.left / v.patience * 100}%`;
    }
  };
}

function orders(root: HTMLElement): () => void {
  const s = state(), t = s.tycoon;
  if (t.phase < 2) { note(root, 'Encomendas chegam na fase 2, com a banca de feira.'); return () => {}; }
  if (!t.orders.length) { note(root, 'Nenhuma encomenda no momento.'); return () => {}; }
  const kind = { encomenda: 'Encomenda', atacado: t.phase >= 6 ? 'Exportação' : 'Atacado' };
  const rows = t.orders.map(order => {
    const card = person(root, order.client, `${kind[order.kind]}: ${orderText(s, order)}`);
    const ready = el('p', undefined, 'small') as HTMLElement;
    card.append(ready);
    const act1 = order.accepted
      ? button(`Entregar · ${coins(order.pay)}`, () => act(x => deliver(x, order.id)), 'primary') as HTMLButtonElement : null;
    if (act1) actions(card, act1);
    else actions(card, button('Aceitar', () => act(x => { acceptOrder(x, order.id); }), 'primary'), button('Recusar', () => act(x => refuseOrder(x, order.id))));
    return { order, ready, act1 };
  });
  note(root, `Encomenda aceita e não entregue no prazo tira ${TYCOON.orders.latePenalty} pontos de reputação.`);
  return () => {
    for (const { order, ready, act1 } of rows) {
      const units = available(state(), order);
      ready.textContent = `Prontas na prateleira: ${Math.min(units, order.units)}/${order.units}`;
      if (act1) act1.disabled = units < order.units;
    }
  };
}

function priceRow(card: HTMLElement, item: ShelfItem, name: string): () => void {
  const row = el('div', undefined, 'line price') as HTMLElement, box = el('div', undefined, 'qty'), value = el('b') as HTMLElement, hint = el('span') as HTMLElement;
  const change = (step: number) => () => { setPrice(state(), shelfKey(item), item.price + step); refreshShop(); save(); };
  const less = button('−', change(-1)) as HTMLButtonElement, more = button('+', change(1)) as HTMLButtonElement;
  less.setAttribute('aria-label', `Baixar o preço de ${name}`);
  more.setAttribute('aria-label', `Subir o preço de ${name}`);
  value.setAttribute('aria-live', 'polite');
  box.append(less, value, more);
  row.append(hint, box);
  card.append(row);
  return () => {
    const ref = refPrice(state(), item);
    value.textContent = coins(item.price);
    hint.textContent = `Preço (referência ${coins(ref)})`;
    less.disabled = clampPrice(item.price - 1, ref) === item.price;
    more.disabled = clampPrice(item.price + 1, ref) === item.price;
  };
}

function packRow(card: HTMLElement, item: ShelfItem, name: string): void {
  const select = el('select') as HTMLSelectElement;
  select.setAttribute('aria-label', `Embalagem de ${name}`);
  for (const [id, pack] of Object.entries(TYCOON.packaging)) {
    const extra = pack.cost ? ` · preço +${Math.round((pack.price - 1) * 100)}%, custa ${cents(pack.cost)}` : '';
    const option = el('option', pack.label + extra) as HTMLOptionElement;
    option.value = id;
    select.append(option);
  }
  select.value = item.pack;
  select.onchange = () => { setPack(state(), shelfKey(item), select.value as Pack); refreshShop(); save(); };
  card.append(select);
}

/** Items whose extra options the player left open. */
const opened = new Set<string>();

function shelf(root: HTMLElement): () => void {
  const s = state(), stocked = s.tycoon.shelf.filter(i => i.units > 0), empty = s.tycoon.shelf.filter(i => i.units <= 0);
  if (!stocked.length) {
    note(root, 'A prateleira está vazia. Cada lote feito à mão vira unidades para vender.');
    root.append(button('Produzir na bancada', () => act(() => { G.tab = 'Bancada'; }), 'wide primary'));
  }
  const cards = stocked.map(item => {
    const name = productLabel(s, item);
    const card = entry(root, name, '') as HTMLElement, info = card.querySelector('p') as HTMLElement;
    const price = canPrice(s) ? priceRow(card, item, name) : () => {};
    if (canPrice(s)) {
      const more = el('details') as HTMLDetailsElement;
      more.open = opened.has(name);
      more.ontoggle = () => { if (more.open) opened.add(name); else opened.delete(name); };
      more.append(el('summary', 'Embalagem e reserva'));
      card.append(more);
      packRow(more, item, name);
      const keep = button('', () => { setHeld(state(), shelfKey(item), !item.held); refreshShop(); save(); }, 'wide') as HTMLButtonElement;
      keep.dataset.focusKey = `guardar ${name}`;
      more.append(keep);
      return { item, info, price, keep };
    }
    return { item, info, price, keep: null };
  });
  if (empty.length) {
    const details = el('details') as HTMLElement;
    details.append(el('summary', `Esgotados (${empty.length})`));
    for (const item of empty) line(details, productLabel(s, item), coins(finalPrice(item)));
    root.append(details);
  }
  return () => {
    const now = state();
    for (const { item, info, price, keep } of cards) {
      const promised = reservedUnits(now, item), quality = stars(item.quality);
      info.textContent = `${starRow(quality)} · ${item.units} un.${promised ? ` (${promised} reservadas)` : ''} · custo ${cents(item.cost)} · cliente paga ${coins(finalPrice(item))} · `
        + (item.held ? 'guardado' : `vende ~${forecast(now, item)}/dia`);
      price();
      if (keep) {
        keep.textContent = item.held ? 'Voltar a vender no balcão' : 'Guardar para encomendas';
        keep.setAttribute('aria-pressed', String(Boolean(item.held)));
      }
    }
  };
}

function closeButton(panel: HTMLElement): void {
  panel.append(button('Fechar o dia', () => {
    const due = dueToday(state()).length;
    if (due && !confirm(`${due === 1 ? 'Uma encomenda aceita vence' : `${due} encomendas aceitas vencem`} hoje. Fechar o dia mesmo assim?`)) return;
    act(closeDay);
  }, 'wide'));
}

function loan(panel: HTMLElement, s: TycoonSave): void {
  if (!s.tycoon.loan) return;
  const card = entry(panel, 'Empréstimo em aberto', `Faltam ${coins(s.tycoon.loan)}. Sem juros e sem prazo.`) as HTMLElement;
  actions(card, button('Pagar metade', () => act(x => { payLoan(x, Math.ceil(x.tycoon.loan / 2)); }), '', s.money <= 0),
    button('Pagar tudo', () => act(x => { payLoan(x, x.tycoon.loan); }), 'primary', s.money < s.tycoon.loan));
}

export function renderShop(): HTMLElement {
  resetLive();
  const s = state(), t = s.tycoon;
  if (t.report) return renderReport(t.report);
  const panel = section(phaseTitle(s), t.phase === 1 ? 'Produza, ponha na prateleira e venda a quem chega ao balcão.' : 'Defina preços, atenda o balcão e cuide das encomendas.') as HTMLElement;
  phaseNews(panel, s, () => act(() => {}));
  live(panel, () => 'dia', root => {
    line(root, 'Agora', '');
    meter(root, 0);
    const value = root.querySelector<HTMLElement>('.line b')!, bar = root.querySelector<HTMLElement>('.meter span')!;
    return () => {
      const { day, clock } = state();
      value.textContent = `Dia ${day} · ${String(8 + Math.floor(clock / DAY * 12)).padStart(2, '0')}h`;
      bar.style.width = `${clock / DAY * 100}%`;
    };
  });
  live(panel, () => String(goalsMet(state())), root => {
    phaseGate(root, state());
    root.append(el('h3', 'Metas da fase'));
    const update = phaseGoals(root, state());
    if (phaseOf(state()).goal.profit) root.append(el('p', 'O lucro entra na meta quando o dia fecha.', 'small'));
    return update;
  });
  live(panel, () => `${needsHelpKey()}`, root => { renderHelp(root, state()); return () => {}; });
  loan(panel, s);
  panel.append(el('h3', 'Balcão'));
  live(panel, () => state().tycoon.visitors.map(v => v.id).join(), queue);
  panel.append(el('h3', 'Encomendas'));
  live(panel, () => `${state().day}:${state().tycoon.orders.map(o => o.id + (o.accepted ? '*' : '')).join()}`, orders);
  panel.append(el('h3', 'Prateleira'));
  live(panel, () => state().tycoon.shelf.map(i => shelfKey(i) + (i.units > 0)).join(), shelf);
  if (t.phase < 2) note(panel, 'Na fase 2 você passa a definir preços e embalagens.');
  else renderTrend(panel, s);
  closeButton(panel);
  note(panel, `Fechar o dia cobra ${coins(phaseOf(s).rent)} de aluguel e os salários. O que sobrou continua na prateleira.`);
  refreshShop();
  return panel;
}

const needsHelpKey = () => { const s = state(), t = s.tycoon; return [t.loanOffer, t.restartOffer, needsRescue(s)].join(); };

/** What the public wants now; the Mercado shows the same card. */
export function renderTrend(panel: HTMLElement, s: TycoonSave): void {
  const { trend, rivals } = s.tycoon;
  if (!trend.up.length) return;
  const names = (refs: string[]) => refs.map(ref => productInfo(s, ref).name).join(', ');
  const card = entry(panel, 'O que o público quer', `Em alta: ${names(trend.up)}. Em baixa: ${names(trend.down)}. Muda no dia ${trend.until}.`) as HTMLElement;
  const contested = Object.entries(rivals).filter(([, factor]) => factor < 0.87).map(([ref]) => ref);
  if (contested.length) card.append(el('p', `Concorrentes fortes hoje: ${names(contested.slice(0, 4))}${contested.length > 4 ? ` e mais ${contested.length - 4}` : ''}.`));
}
