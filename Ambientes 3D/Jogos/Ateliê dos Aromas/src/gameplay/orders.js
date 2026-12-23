// Customer orders, days and real-time clock.
import { clockRuns } from './Modes';
import { DAILY_WAGE } from './Assistant';
import { levelTick } from './LevelManager';
import { startLot, dropLotsForOrder } from './Batches';
import { workshopLocked } from './production.js';
import { G, now } from '../core/state.js';
import { bus } from '../core/EventBus';
import { CLIENTS, DAY, WANTS } from '../data/catalog.js';
import { clamp } from '../core/util.js';
import { toast, tone } from '../audio/feedback.js';
import { RECIPES } from '../data/recipes.js';
import { render } from '../ui/render.js';
import { imperioTick } from './tycoon/runtime';

export function genOrders(max=3){let lvl=G.S.xp>=200?40:G.S.xp>=75?30:23,mult=.8+(G.S.rep??50)/250,pick=a=>a[Math.floor(Math.random()*a.length)],shapeFor=r=>r>=23?'Vareta':pick(['Cone','Cone','Vareta','Bolinha']);while(G.S.orders.length<max){let rec=Math.floor(Math.random()*lvl),shape=shapeFor(rec),roll=Math.random(),type=G.S.xp>=75&&roll<.2?'composto':roll<.32?'presente':'simples';let o={id:G.S.orderSeq++,client:pick(CLIENTS),want:pick(WANTS),recipe:rec,shape,type,due:G.S.day+2+Math.floor(Math.random()*3),pay:Math.round((22+Math.floor(Math.random()*22))*mult*(type==='composto'?1.8:type==='presente'?1.4:1)),minQ:type==='presente'?85:50+Math.floor(Math.random()*6)*6};if(type==='composto'){let r2=Math.floor(Math.random()*lvl);o.items=[{recipe:rec,shape,done:false},{recipe:r2,shape:shapeFor(r2),done:false}]}G.S.orders.push(o)}}

export function dayPass(){G.S.day++;let lost=G.S.orders.filter(o=>o.due<G.S.day);if(lost.length){lost.forEach(o=>dropLotsForOrder(o.id));G.S.rep=clamp(G.S.rep-5*lost.length,0,100);toast(`${lost.length} pedido(s) venceram. Reputação −${5*lost.length}. Lotes mantidos para uso avulso.`)}G.S.orders=G.S.orders.filter(o=>!lost.includes(o));G.S.money=Math.max(0,G.S.money-6-(G.S.assistant?.hired?DAILY_WAGE:0));genOrders()}

export function acceptOrder(order) {
  if (workshopLocked() || (order.expiresAt != null && order.expiresAt <= now())) return;
  const item = order.items?.findIndex(candidate => !candidate.done);
  if (item === -1) return;
  const requested = item == null ? order : order.items[item];
  const missing = Object.entries(RECIPES[requested.recipe].items)
    .filter(([name, quantity]) => (G.S.stock[name] ?? 0) < quantity)
    .map(([name, quantity]) => `${name} (${G.S.stock[name] ?? 0}/${quantity})`);
  if (missing.length && !confirm(`Falta em pó: ${missing.join(', ')}.\nConsulte a Horta, a Oficina ou o Mercado. Aceitar mesmo assim?`)) return;
  startLot(requested.recipe, 'guided', order.id, requested.shape, item ?? null);
  G.tab = 'Bancada';
  document.body.classList.remove('collapsed');
  render();
}

export function tick(dt){if(G.S.tycoon){imperioTick(dt);return}if(G.S.campaign){levelTick();return}if(!clockRuns())return;G.S.clock+=dt;if(G.S.clock>=DAY){G.S.clock=0;dayPass();if(G.tab==='Pedidos')render()}if(G.S.orders.length<4&&Math.random()<dt/(90-(G.S.rep??50)*.4)){genOrders(G.S.orders.length+1);toast('Novo cliente no balcão!');bus.emit('order:new',{id:G.S.orders.at(-1).id,client:G.S.orders.at(-1).client});tone(620);if(G.tab==='Pedidos')render()}}
