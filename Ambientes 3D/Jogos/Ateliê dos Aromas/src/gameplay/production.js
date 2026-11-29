// Seven-step incense production pipeline.
import { unlimitedStock } from './Modes';
import { sfx } from '../audio/Sound';
import { allLots, startLot, resumeNext, CURE_STEP, cureSeconds } from './Batches';
import { adjustReservation } from './Inventory';
import { job } from './garden.js';
import { curingCap } from './Greenhouse';
import { G, now, R } from '../core/state.js';
import { bus } from '../core/EventBus';
import { render } from '../ui/render.js';
import { clamp } from '../core/util.js';
import { toast, tone } from '../audio/feedback.js';
import { genOrders } from './orders.js';
import { assessDough, burnProgress, doughProfile, explainResult, inspectBurn } from './StationQuality';
import { RECIPES } from '../data/recipes.js';

export const PACKAGING = {
  kraft: { label: 'Papel kraft', qty: 5, cost: 8 },
  box: { label: 'Caixa botânica', qty: 3, cost: 14 },
};

const initialPackaging = { kraft: 6, box: 2 };

export function packagingInventory() {
  return G.S.packagingStock ?? initialPackaging;
}

export function needsPackaging() {
  return G.S.orders.some(order => order.id === G.S.active && order.type === 'presente');
}

export function selectPackaging(style) {
  const S = G.S;
  if (productionBlocked() || S.step !== 6 || !S.burn || !needsPackaging() || burnProgress(S.burnAt, now()) < 1) return;
  if (!(packagingInventory()[style] > 0)) return;
  S.packageStyle = style;
  render();
}

export function buyPackaging(style) {
  if (productionBlocked()) return;
  const S = G.S;
  const { qty, cost } = PACKAGING[style];
  if (S.money < cost) return toast('Moedas insuficientes');
  S.money -= cost;
  S.packagingStock = { ...packagingInventory(), [style]: packagingInventory()[style] + qty };
  render();
}

export function workshopLocked() {
  const campaign = G.S.campaign;
  return Boolean(campaign && (campaign.result || campaign.endsAt <= now()));
}

function productionBlocked() { return G.S.timeline?.paused || workshopLocked(); }

export function newBatch(i, mode = 'guided', moduleId = null) {
  if (productionBlocked()) return;
  startLot(i, mode, null, i >= 23 ? 'Vareta' : 'Cone');
  G.S.moduleId = moduleId;
  G.tab = 'Bancada';
  document.body.classList.remove('collapsed');
  render();
}

export function advance(score = 100) {
  const S = G.S;
  if (productionBlocked() || S.step >= 6) return;
  if (S.step === CURE_STEP - 1 && allLots().filter(b => b.step === CURE_STEP).length >= curingCap()) {
    toast(`Prateleiras de cura cheias (${curingCap()}). Retire um lote seco ou melhore a secagem final.`);
    return;
  }

  S.scores.push(clamp(score, 0, 100));
  S.step++;
  S.work = 0;
  if (S.step === CURE_STEP) {
    S.cureAt = now();
    S.cureDuration = cureSeconds(S.recipe, S.campaign?.cureMultiplier ?? 1);
  }
  G.spin = 0;
  G.shake = .4;
  tone(480);
  render();
}

export function adjust(name, delta) {
  const S = G.S;
  if (productionBlocked() || G.tab !== 'Bancada' || S.step !== 0) return;
  if (!adjustReservation(S, name, delta, R().unit, unlimitedStock())) {
    if (delta > 0) toast('Sem estoque disponível. Consulte a Horta, a Oficina ou o Mercado.');
    return;
  }
  G.shake = .2;
  tone(240);
  render();
}

export function dose() {
  const S = G.S;
  if (productionBlocked() || S.step !== 0) return;
  if (!Object.values(S.amount).some(Boolean)) {
    toast('Adicione ingredientes primeiro.');
    return;
  }
  const ingredients = R().items;
  const keys = new Set([...Object.keys(ingredients), ...Object.keys(S.amount)]);
  let error = 0;
  for (const name of keys) error += Math.abs((ingredients[name] || 0) - (S.amount[name] || 0));
  advance(S.mode === 'free' ? 100 : Math.max(0, 100 - error * 12));
}

export function work() {
  const S = G.S;
  if (productionBlocked() || S.step < 1 || S.step > 4) return;
  const bonus = S.step === 1 && (S.equip?.grinding ?? 0) >= 1 ? 2 : 1;
  S.work = clamp(S.work + bonus, 0, 10);
  G.spin += .6;
  G.shake = .2;
  [null, sfx.grind, sfx.sieve, sfx.dough, sfx.dough][S.step]?.();
  render();
}

export function doughStatus() {
  const S = G.S;
  const profile = doughProfile(S.recipe, S.mode === 'free' ? S.amount : undefined);
  return { ...profile, ...assessDough(S.water, profile) };
}

export function confirmDough() {
  if (G.S.step !== 3 || G.S.work === 0) return;
  advance(Math.round(G.S.work * 6 + doughStatus().score * .4));
}

export function workNext() {
  let score = G.S.work * 10;
  if (G.S.step === 4) score *= .8 + .2 * doughStatus().score / 100;
  advance(Math.round(score));
}

export function ignite() {
  const S = G.S;
  if (productionBlocked() || S.step !== 6 || S.burn) return;
  S.burn = true;
  S.burnAt = now();
  sfx.ignite();
  render();
}

function settleOrder(order, quality, packaging) {
  const S = G.S;
  const item = order.items?.[S.item ?? 0];
  const target = order.items ? item : order;
  if (!target || item?.done) return { pay: 0, ok: false, final: false, message: 'Item do pedido já encerrado.' };

  const matches = S.recipe === target.recipe && S.shape === target.shape && quality >= order.minQ;
  if (item) {
    item.done = true;
    if (!matches) order.bad = true;
    if (!order.items.every(candidate => candidate.done)) {
      const done = order.items.filter(candidate => candidate.done).length;
      const unit = order.type === 'atacado' ? 'lote' : 'item';
      const message = matches
        ? `${order.client}: ${unit} ${done}/${order.items.length} entregue. Pagamento ao fechar o pedido.`
        : `${order.client}: ${unit} ${done}/${order.items.length} fora da especificação.`;
      return { pay: 0, ok: matches, final: false, message };
    }
  }

  const ok = matches && !order.bad;
  const qualityTip = ok && quality >= 90 ? Math.round(order.pay * .3) : 0;
  const boxTip = ok && packaging === 'box' ? Math.round(order.pay * .15) : 0;
  const tip = qualityTip + boxTip;
  const total = ok ? order.pay + tip : order.items ? 0 : Math.round(order.pay * .3);
  const pay = Math.max(0, total - (order.paid || 0));
  S.rep = clamp(S.rep + (ok ? 4 + (tip ? 3 : 0) : -6), 0, 100);
  S.orders = S.orders.filter(candidate => candidate !== order);
  if (!S.campaign) genOrders();

  const message = ok
    ? `${order.client} adorou!${tip ? ` Gorjeta +${tip}` : ''}`
    : order.items
      ? `${order.client}: pedido ${order.type === 'atacado' ? 'de atacado' : 'composto'} fora da especificação.`
      : `${order.client} esperava ${order.shape.toLowerCase()} com ${order.minQ}%+.`;
  return { pay, ok, final: true, message };
}

export function finish() {
  const S = G.S;
  const t = now();
  if (productionBlocked() || S.step !== 6 || !S.burn || burnProgress(S.burnAt, t) < 1) return;

  const inspection = inspectBurn(S);
  const quality = inspection.quality;
  const order = S.orders.find(candidate => candidate.id === S.active);
  if (order?.expiresAt != null && order.expiresAt <= t) return;
  const packaging = order?.type === 'presente' ? S.packageStyle : null;
  if (order?.type === 'presente') {
    const supply = packagingInventory();
    if (!(supply[packaging] > 0)) return toast('Escolha uma embalagem disponível antes de entregar o presente.');
    S.packagingStock = { ...supply, [packaging]: supply[packaging] - 1 };
  }
  const repBefore = S.rep;
  const wanted = order?.items ? order.items[S.item ?? 0] : order;
  const explained = explainResult(inspection, order ? {
    client: order.client,
    minQ: order.minQ,
    wantedShape: wanted?.shape,
    wantedRecipe: wanted ? RECIPES[wanted.recipe]?.name : undefined,
    shape: S.shape,
    recipe: R().name,
  } : {});
  const delivery = order ? settleOrder(order, quality, packaging) : {
    pay: S.campaign || S.mode === 'free' || S.mode === 'lesson' ? 0 : Math.round(12 + quality * .26),
    ok: false,
    final: true,
    message: S.mode === 'lesson' ? 'Prática concluída!' : '',
  };

  if (S.mode === 'lesson') {
    S.lessons.pratica = true;
    if (S.moduleId) {
      S.school ??= { done: {}, log: [] };
      S.school.practices ??= [];
      S.school.practices.unshift({ id: S.moduleId, recipe: S.recipe, quality, day: S.day, at: t });
    }
  }
  S.active = null;
  S.money += delivery.pay;
  S.xp += Math.round(quality / 4);
  S.completed++;
  S.collection.unshift({
    name: S.mode === 'free' ? (S.blendName || 'Mistura autoral') : undefined,
    recipe: S.recipe,
    q: quality,
    shape: S.shape,
    day: S.day,
    mode: S.mode,
    ingredients: { ...S.amount },
    unit: R().unit,
    inspection,
    ...(S.moduleId ? { moduleId: S.moduleId } : {}),
    ...(packaging ? { packaging } : {}),
  });
  S.notes.unshift(`${R().name} · ${quality}% · dia ${S.day}`);
  // Persistent summary until the player dismisses it (S3D-05).
  S.lastResult = {
    title: order ? (!delivery.final ? 'Item registrado' : delivery.ok ? 'Pedido aprovado' : 'Pedido reprovado') : 'Lote concluído',
    ok: delivery.ok,
    client: order?.client ?? null,
    recipe: R().name,
    quality,
    minQ: order?.minQ ?? null,
    pay: delivery.pay,
    rep: S.rep - repBefore,
    message: delivery.message,
    reasons: explained.reasons,
    weakest: explained.weakest,
  };
  Object.assign(S, { step: 0, amount: {}, reservations: {}, legacyFreeReservation: false, moduleId: null, blendName: '', work: 0, water: 0, oil: false, scores: [], burn: false, burnAt: null, cureAt: null, cureDuration: undefined, packageStyle: null });
  S.batchId = S.batchSeq++;
  const resumed = resumeNext();
  if (order && !resumed) G.tab = 'Pedidos';
  bus.emit('batch:completed', { quality, pay: delivery.pay, orderId: order?.id ?? null, ok: delivery.ok, final: delivery.final });
  if (order) job('counter', 1.2, 'Entregando ao cliente', () => {});
  const detail = delivery.message ? ` · ${delivery.message}` : '';
  toast(`Lote concluído! ${quality}% · +${delivery.pay} moedas${detail}`);
  tone(700);
  render();
}
