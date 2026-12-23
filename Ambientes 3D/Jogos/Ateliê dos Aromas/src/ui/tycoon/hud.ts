// Header numbers and the tickets above the menu: one tap sells from any tab.
import { G as GState } from '../../core/state.js';
import { act } from '../../gameplay/tycoon/runtime';
import { serve } from '../../gameplay/tycoon/Market';
import { available } from '../../gameplay/tycoon/Orders';
import { phaseOf, type Order, type TycoonSave, type Visitor } from '../../gameplay/tycoon/State';
import { el } from '../widgets.js';
import { portrait } from './portrait';
import { amount, coins, dueText, furthestGoal, goalText, productLabel, ticketLabel, ticketText } from './texts';

const G = GState as any;
interface Ticket { node: HTMLElement; update: () => void }
const tickets = new Map<string, Ticket>();

function shell(tag: 'button' | 'div', name: string, text: string, kind: string) {
  const node = el(tag, undefined, `ticket ${kind}`) as HTMLElement, body = el('span', undefined, 'ticket-body');
  const price = el('span', undefined, 'ticket-countdown') as HTMLElement, detail = el('span', text, 'ticket-recipe') as HTMLElement;
  body.append(el('b', name), price, detail);
  node.append(portrait(name), body);
  return { node, price, detail };
}

function visitorTicket(s: TycoonSave, v: Visitor): Ticket {
  // Who only looks around is a notice, not a control.
  const { node, price } = shell(v.pick ? 'button' : 'div', v.client, ticketText(s, v), v.pick ? 'buyer' : 'browsing');
  if (!v.pick) return { node, update: () => {} };
  const sell = node as HTMLButtonElement, bar = el('i') as HTMLElement;
  sell.type = 'button';
  sell.setAttribute('aria-label', ticketLabel(s, v));
  price.textContent = coins(v.qty * v.price);
  bar.setAttribute('aria-hidden', 'true');
  sell.append(bar);
  sell.onclick = () => { sell.disabled = true; act(x => serve(x, v.id)); };
  return { node, update: () => {
    const live = (G.S as TycoonSave).tycoon.visitors.find(x => x.id === v.id);
    if (!live) return;
    bar.style.width = `${live.left / live.patience * 100}%`;
    sell.classList.toggle('urgent', live.left < live.patience * 0.25);
  } };
}

function orderTicket(s: TycoonSave, order: Order): Ticket {
  const { node, price, detail } = shell('button', order.client, '', 'order');
  (node as HTMLButtonElement).type = 'button';
  node.onclick = () => act(() => { G.tab = 'Loja'; document.body.classList.remove('collapsed'); });
  return { node, update: () => {
    const now = G.S as TycoonSave, ready = Math.min(order.units, available(now, order));
    price.textContent = `${ready}/${order.units}`;
    detail.textContent = `${productLabel(now, order)} · ${dueText(order.due, now.day)}`;
    node.classList.toggle('urgent', order.due <= now.day);
    node.setAttribute('aria-label', `Encomenda de ${order.client}: ${ready} de ${order.units} prontas, ${dueText(order.due, now.day)}. Abrir a Loja`);
  } };
}

export function renderImperioHud(bar: HTMLElement): void {
  const s = G.S as TycoonSave, t = s.tycoon, goal = furthestGoal(s);
  document.getElementById('money')!.textContent = amount(s.money);
  document.getElementById('rep')!.textContent = String(Math.round(s.rep));
  document.getElementById('day')!.textContent = `Dia ${s.day} · ${phaseOf(s).name}`;
  const goalNode = document.getElementById('goal')!;
  goalNode.hidden = false;
  goalNode.textContent = goalText(goal);

  // The shop is closed while the summary waits, and new proposals expire at closing time.
  document.querySelector('#nav [data-tab="Loja"]')?.classList.toggle('attention', t.report !== null || t.orders.some(o => !o.accepted));

  const wanted = new Map<string, () => Ticket>();
  for (const v of t.visitors) wanted.set(`v${v.id}`, () => visitorTicket(s, v));
  for (const o of t.orders) if (o.accepted) wanted.set(`o${o.id}`, () => orderTicket(s, o));
  for (const [key, ticket] of tickets) if (!wanted.has(key)) { ticket.node.remove(); tickets.delete(key); }
  for (const [key, create] of wanted) {
    let ticket = tickets.get(key);
    if (!ticket) {
      tickets.set(key, ticket = create());
      const firstOrder = bar.querySelector('.ticket.order');
      if (key[0] === 'v') bar.insertBefore(ticket.node, firstOrder);
      else bar.append(ticket.node);
    }
    ticket.update();
  }
  bar.hidden = wanted.size === 0;
}
