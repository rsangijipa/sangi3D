import { G as GState, now } from '../core/state.js';
import { RECIPES } from '../data/recipes.js';
import { DAY, stages } from '../data/catalog.js';
import { allLots, cureProgress, switchTo } from '../gameplay/Batches';
import { fmt, level, run, timeLeft } from '../gameplay/LevelManager';
import { renderImperioHud } from './tycoon/hud';

interface OrderItem { recipe: number; done: boolean }

interface Order {
  id: number;
  client: string;
  type: string;
  recipe: number;
  shape: string;
  due: number;
  expiresAt?: number;
  patience?: number;
  items?: OrderItem[];
}

interface ShopClock { day: number; clock: number }

const G = GState as any;
let onPick: (orderId: number) => void = () => {};
const tickets = new Map<number, ReturnType<typeof createTicket>>();

export function setOrderPickHandler(fn: (orderId: number) => void): void {
  onPick = fn;
}

export function orderWaitSeconds(order: Pick<Order, 'due' | 'expiresAt'>, shop: ShopClock, timestamp: number): number {
  if (order.expiresAt != null) return Math.max(0, order.expiresAt - timestamp);
  return Math.max(0, (order.due - shop.day + 1) * DAY - shop.clock);
}

function createTicket(id: number) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ticket';
  const client = document.createElement('b');
  const recipe = document.createElement('span');
  recipe.className = 'ticket-recipe';
  const stage = document.createElement('small');
  const countdown = document.createElement('span');
  countdown.className = 'ticket-countdown';
  countdown.setAttribute('role', 'timer');
  countdown.setAttribute('aria-live', 'off');
  const progress = document.createElement('i');
  progress.setAttribute('aria-hidden', 'true');
  button.append(client, recipe, stage, countdown, progress);
  button.onclick = () => {
    const lot = allLots().find(candidate => candidate.active === id);
    if (lot) switchTo(lot.id);
    onPick(id);
  };
  return { button, client, recipe, stage, countdown, progress };
}

function labelOrder(order: Order): string {
  if (!order.items) return RECIPES[order.recipe].name;
  if (order.type === 'atacado') return `Atacado · ${order.items.filter(item => item.done).length}/${order.items.length} lotes`;
  return order.items.map(item => `${item.done ? '✓ ' : ''}${RECIPES[item.recipe].name}`).join(' + ');
}

let phaseChip: HTMLElement | null = null;

export function renderHud(): void {
  const day = document.getElementById('day');
  if (day) day.textContent = `Dia ${G.S.day}`;
  const bar = document.getElementById('orderbar');
  if (!bar) return;
  if (G.S.tycoon) return renderImperioHud(bar);
  const campaign = run();
  const orders: Order[] = campaign?.result || (!campaign && (G.S.play ?? 'loja') !== 'loja') ? [] : G.S.orders;
  const byId = new Set(orders.map(order => order.id));
  for (const [id, ticket] of tickets) {
    if (byId.has(id)) continue;
    ticket.button.remove();
    tickets.delete(id);
  }

  if (campaign && !campaign.result) {
    const config = level(campaign.level)!;
    if (!phaseChip) {
      phaseChip = document.createElement('div');
      phaseChip.className = 'levelchip';
      phaseChip.append(document.createElement('b'), document.createElement('span'), document.createElement('small'));
      bar.prepend(phaseChip);
    }
    phaseChip.children[0].textContent = `Fase ${config.id}`;
    phaseChip.children[1].textContent = fmt(timeLeft());
    phaseChip.children[2].textContent = `${campaign.done}/${config.orders.count} entregues`;
  } else if (phaseChip) {
    phaseChip.remove();
    phaseChip = null;
  }

  const lots = allLots();
  const timestamp = now();
  for (const order of orders) {
    let ticket = tickets.get(order.id);
    if (!ticket) {
      ticket = createTicket(order.id);
      tickets.set(order.id, ticket);
      bar.append(ticket.button);
    }
    const lot = lots.find(candidate => candidate.active === order.id);
    const stage = lot ? (lot.step === 5 ? `secando ${Math.round(cureProgress(lot) * 100)}%` : stages[lot.step]) : 'aguardando';
    const seconds = orderWaitSeconds(order, G.S, timestamp);
    const fraction = Math.min(1, seconds / (order.patience ?? 5 * DAY));
    const time = fmt(seconds);
    ticket.button.classList.toggle('current', lot?.id === G.S.batchId);
    ticket.button.classList.toggle('urgent', seconds < (order.expiresAt == null ? 60 : (order.patience ?? 60) * 0.25));
    ticket.button.setAttribute('aria-label', `Pedido de ${order.client}, ${time} restantes`);
    ticket.client.textContent = order.client;
    ticket.recipe.textContent = labelOrder(order);
    ticket.stage.textContent = `${order.shape} · ${stage}`;
    ticket.countdown.textContent = time;
    ticket.progress.style.width = `${Math.round(fraction * 100)}%`;
  }
  bar.hidden = orders.length === 0 && !phaseChip;
}
