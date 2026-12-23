// Main menu and panel rendering for every tab.
import { renderSettings } from './settings';
import { renderSchool } from './school';
import { renderRecipeBook } from './recipeBook';
import { benchEquipment, refreshBenchStock, renderBenchStock, renderGarden, renderMarket, renderWorkshop } from './WorkshopPanels';
import { syncLocation } from '../environments/locations.js';
import { renderAlmanac, renderCollection } from './ArchivePages';
import { archivePath, syncArchiveUrl } from './ArchiveRoute';
import { TOOL_HINTS, startPour } from '../gameplay/Tools';
import { run, level, unlocked, stars, startLevel, exitLevel, timeLeft, fmt, LEVELS, CHAPTERS, CHALLENGES, totalStars } from '../gameplay/LevelManager';
import { MODES, play, setPlay, labMode, analyse } from '../gameplay/Modes';
import { renderHud } from './hud';
import { cureProgress, cureSeconds, allLots, switchTo } from '../gameplay/Batches';
import { G } from '../core/state.js';
import { $, R2 } from '../core/util.js';
import { R, now, save } from '../core/state.js';
import { DAY, color, holders, names, stages } from '../data/catalog.js';
import { actions, button, el, entry, line, meter, note, section } from './widgets.js';
import { TIPS } from '../education/lessons.js';
import { addOil, adjust, confirmDough, dose, doughStatus, finish, ignite, needsPackaging, newBatch, PACKAGING, packagingInventory, selectPackaging, work, workNext, workshopLocked } from '../gameplay/production.js';
import { burnProgress, inspectBurn, OBSERVATION_SECONDS } from '../gameplay/StationQuality';
import { acceptOrder, dayPass } from '../gameplay/orders.js';
import { RECIPES } from '../data/recipes.js';
import { capturePanelFocus, restorePanelFocus } from './Focus';
import { STOCK_UNIT, stockQuantity } from '../gameplay/Inventory';
import { imperioAvailable } from '../core/profile';
import { switchProfile } from '../gameplay/tycoon/runtime';
import { productInfo } from '../gameplay/tycoon/State';
import { renderShop } from './tycoon/shop';
import { renderSupplies } from './tycoon/market';

export const nav=$('nav');
let panelRoute;
let previousStep;

function renderMix(panel) {
  const { low, high } = doughStatus();
  panel.append(el('p', `Faixa ideal no jogo para esta massa: ${low}–${high}% de hidratação.`));
  if (R().oil) {
    line(panel, 'Óleo / extrato', R().oil);
    const herb = G.S.tycoon && !G.S.oil ? productInfo(G.S, R().id).oilHerb : null;
    const lacking = herb && !(G.S.tycoon.oils[herb] >= 1);
    panel.append(button(G.S.oil ? 'Aroma adicionado' : lacking ? `Falta óleo de ${herb}` : 'Adicionar aroma', addOil, 'wide', G.S.oil || lacking));
  }
  const slider = el('input');
  slider.type = 'range';
  slider.min = 0;
  slider.max = 100;
  slider.value = G.S.water;
  slider.setAttribute('aria-label', 'Hidratação');
  const value = el('div', undefined, 'small');
  value.id = 'dough-status';
  slider.setAttribute('aria-describedby', value.id);
  const update = () => { value.textContent = `${Math.round(G.S.water)}% · ${doughStatus().state}`; };
  slider.oninput = () => {
    if (workshopLocked()) return;
    G.S.water = Number(slider.value);
    update();
    refreshBenchStock();
    save();
  };
  update();
  panel.append(slider, value);
  meter(panel, G.S.work * 10);
  panel.append(button('Misturar massa', work, 'wide primary'), button('Confirmar ponto', confirmDough, 'wide', G.S.work === 0));
}

/** Delivery summary kept on screen until dismissed (S3D-05). Sits right under the title. */
function showLastResult(panel) {
  const r = G.S.lastResult;
  const card = el('section', undefined, `result-card ${r.ok ? 'ok' : r.client ? 'bad' : ''}`);
  // No live region: the panel re-renders often and the toast already announces the delivery.
  card.setAttribute('aria-label', r.title);
  card.append(el('h3', `${r.ok ? '✓' : r.client ? '✗' : '•'} ${r.title}`));
  card.append(el('p', `${r.client ? r.client + ' · ' : ''}${r.recipe} · qualidade ${r.quality}%${r.minQ != null ? ` (mínimo ${r.minQ}%)` : ''}`, 'small'));
  const sign = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
  if (!G.S.tycoon) line(card, 'Moedas', `${sign(r.pay)} ◈`);
  if (r.client) line(card, 'Reputação', sign(r.rep));
  // The generic settle message repeats the requirements; the reason list explains failures better.
  if (r.message && (r.ok || !r.reasons.length)) card.append(el('p', r.message, 'small'));
  if (r.reasons.length) {
    card.append(el('h4', 'Por que não passou'));
    const list = el('ul');
    r.reasons.forEach((text) => list.append(el('li', text)));
    card.append(list);
  }
  if (r.weakest.length) {
    card.append(el('h4', r.ok ? 'Para melhorar' : 'Onde perdeu qualidade'));
    const list = el('ul');
    r.weakest.forEach((s) => list.append(el('li', `${s.label} ${s.score}% — ${s.tip}`)));
    card.append(list);
  }
  card.append(button('Entendi', () => { G.S.lastResult = null; render(); }, 'wide'));
  const anchor = panel.querySelector('h2')?.nextElementSibling?.tagName === 'P' ? panel.querySelector('h2').nextElementSibling : panel.querySelector('h2');
  (anchor ?? panel.firstChild)?.after(card);
}

function showInspection(panel, report) {
  for (const [label, score] of [
    ['Acendimento', report.ignition], ['Regularidade', report.regularity],
    ['Continuidade', report.continuity], ['Integridade', report.integrity],
    ['Formação de cinzas', report.ash], ['Perfil aromático', report.aroma],
    ['Qualidade final', report.quality],
  ]) line(panel, label, `${score}%`);
}

export function refreshBurnPanel() {
  const progress = $('burn-progress');
  if (!progress) return;
  const S = G.S;
  const ratio = S.burn ? burnProgress(S.burnAt, now()) : 0;
  progress.value = ratio;
  const description = ratio === 1 ? 'Observação concluída' : `Observação: ${Math.ceil((1 - ratio) * OBSERVATION_SECONDS)} s restantes`;
  if ($('burn-status').textContent !== description) $('burn-status').textContent = description;
  const packaging = $('burn-packaging');
  if (packaging) packaging.hidden = ratio < 1;
  $('burn-finish').disabled = ratio < 1 || workshopLocked() || (needsPackaging() && !(packagingInventory()[S.packageStyle] > 0));
  $('burn-report').hidden = ratio < 1;
}

function renderPackaging(panel) {
  const field = el('fieldset', undefined, 'entry');
  field.id = 'burn-packaging';
  field.append(el('legend', 'Embalagem do presente'));
  const inventory = packagingInventory();
  for (const [style, option] of Object.entries(PACKAGING)) {
    const selected = G.S.packageStyle === style;
    const choice = button(`${option.label} · ${inventory[style]} disponíveis`, () => selectPackaging(style), selected ? 'active' : '', inventory[style] < 1);
    choice.id = `pack-${style}`;
    choice.setAttribute('aria-pressed', String(selected));
    field.append(choice);
  }
  note(field, 'A caixa botânica rende 15% de gorjeta extra quando o presente atende ao pedido.');
  if (!inventory.kraft && !inventory.box) field.append(button('Repor embalagens no Mercado', () => { G.tab = 'Mercado'; render(); }, 'wide'));
  panel.append(field);
}

function renderBurn(panel) {
  const S = G.S;
  panel.append(el('p', `Observe a brasa e a fumaça virtuais por ${OBSERVATION_SECONDS} segundos para avaliar o lote.`));
  line(panel, 'Suporte', holders[S.holder]);
  if (S.mode === 'free') {
    const input = el('input');
    input.type = 'text';
    input.placeholder = 'Nome da sua mistura';
    input.value = S.blendName || '';
    input.setAttribute('aria-label', 'Nome da mistura');
    input.oninput = () => { S.blendName = input.value; save(); };
    panel.append(input);
  }
  if (!S.burn) {
    panel.append(button('Acender virtualmente', ignite, 'wide primary'));
    return;
  }

  const progress = el('progress');
  progress.id = 'burn-progress';
  progress.max = 1;
  progress.setAttribute('aria-label', 'Progresso do teste de queima virtual');
  const status = el('p', undefined, 'small');
  status.id = 'burn-status';
  status.setAttribute('aria-live', 'polite');
  const gift = needsPackaging();
  const finishButton = button(gift ? 'Embalar e entregar' : 'Apagar e concluir lote', finish, 'wide primary');
  finishButton.id = 'burn-finish';
  const details = el('div', undefined, 'entry');
  details.id = 'burn-report';
  details.append(el('h3', 'Inspeção virtual'));
  showInspection(details, inspectBurn(S));
  if (labMode()) {
    const report = analyse(S.amount, S.water);
    details.append(el('h3', 'Composição da mistura'));
    line(details, 'Base combustível', `${report.base}%`);
    line(details, 'Aglutinante', `${report.binder}%`);
    line(details, 'Aromáticos', `${report.aroma}%`);
    report.notes.forEach(text => note(details, text));
  }
  panel.append(progress, status, details);
  if (gift) renderPackaging(panel);
  panel.append(finishButton);
  refreshBurnPanel();
}

export function render() {
  const focused = capturePanelFocus($('panel'));
  const stepChanged = previousStep !== G.S.step;
  previousStep = G.S.step;
  const pageChanged = panelRoute !== G.tab;
  const scrollTop = $('panel').scrollTop;
  panelRoute = G.tab;
  syncLocation();
  syncArchiveUrl(G.tab);
  document.body.classList.toggle('archive-view', Boolean(archivePath(G.tab)));
  save();
  $('money').textContent = G.S.money;
  $('xp').textContent = G.S.xp;
  $('rep').textContent = G.S.rep;
  renderHud();
  $('rank').textContent = G.S.xp >= 600 ? 'Mestre artesão' : G.S.xp >= 200 ? 'Artesão' : G.S.xp >= 75 ? 'Oficial' : 'Aprendiz';
  for (const button of nav.querySelectorAll('[data-tab]')) {
    const active = button.dataset.tab === (G.tab === 'Bancada' ? 'Oficina' : G.tab);
    button.classList.toggle('active', active);
    if (active) {
      button.setAttribute('aria-current', 'page');
      button.setAttribute('aria-expanded', String(!document.body.classList.contains('collapsed')));
    } else {
      button.removeAttribute('aria-current');
      button.removeAttribute('aria-expanded');
    }
  }
  let p;
if(G.tab==='Bancada'&&workshopLocked()){p=section('Turno encerrado','Consulte o resultado para continuar.');p.append(button('Ver resultado da fase',()=>{G.tab='Campanha';render()},'wide primary'));}
else if(G.tab==='Bancada'){p=section(benchEquipment(), R().name + ' · ' +`${G.S.mode==='free'?'Modo livre':G.S.mode==='lesson'?'Prática da Escola':G.S.active?'Pedido de cliente':'Lote avulso'} · etapa ${G.S.step+1} de 7`);{let lots=allLots().filter(b=>b.step>0||Object.values(b.amount).some(Boolean)||b.active);if(lots.length>1){let row=el('div',undefined,'actions');lots.forEach(b=>row.append(button(`${(n=>n.length>18?n.slice(0,17)+'…':n)(RECIPES[b.recipe].name)} · ${b.step===5?Math.round(cureProgress(b)*100)+'% seco':stages[b.step]}`,()=>{switchTo(b.id);render()},b.id===G.S.batchId?'active':'')));p.append(row)}}{let ao=G.S.orders.find(x=>x.id===G.S.active);if(ao)note(p,`${ao.client} quer ${ao.shape.toLowerCase()} ${ao.want}. Qualidade mínima ${ao.minQ}% · ${ao.expiresAt?"paciência "+fmt(ao.expiresAt-now()):"entrega até o dia "+ao.due}.`);}let bar=el('div',undefined,'steps');stages.forEach((_,i)=>bar.append(el('i',undefined,i<G.S.step?'done':i===G.S.step?'now':'')));p.append(bar,el('h3',stages[G.S.step]));if(TOOL_HINTS[G.S.step]&&G.S.work<10)note(p,'✋ '+TOOL_HINTS[G.S.step]+' Os botões abaixo também funcionam.');if(G.S.mode==='lesson'){let n=el('div',TIPS[G.S.step],'note');n.style.borderColor='#9fc27a';p.append(n)}if(G.S.step===0){p.append(el('p','Dose os ingredientes. Use os botões para adicionar ou retirar uma unidade.'));let list=G.S.mode==='free'?names:Object.keys(R().items);for(let n of list){let e=el('div',undefined,'line'),l=el('div',undefined,'item'),d=el('i',undefined,'dot');d.style.background=color(n);l.append(d,el('span',n));let q=el('div',undefined,'qty');q.append(button('−',()=>adjust(n,-1)),el('b',`${G.S.amount[n]||0}${G.S.mode==='free'?'':` / ${R().items[n]}`} ${R().unit}`),(b=>{b.onpointerdown=ev=>{ev.preventDefault();startPour(n)};b.setAttribute('aria-label','Adicionar '+n+' (segure para despejar)');return b})(button('+',ev=>{if(ev.detail===0)adjust(n,1)})));e.append(l,q);p.append(e)}if(R().approx)note(p,'As três primeiras receitas de iniciante não têm quantidades exatas na apostila; a dosagem aqui é uma convenção de jogo.');{let tot=Object.values(G.S.amount).reduce((a,b)=>a+b,0),want=G.S.mode==='free'?null:Object.values(R().items).reduce((a,b)=>a+b,0);line(p,'Balança',`${tot}${want!=null?' / '+want:''} ${R().unit}`)}p.append(button('Confirmar dosagem',dose,'wide primary'));note(p,`Estoque em ${STOCK_UNIT}: uma marca da ficha (${R().unit}) consome ${stockQuantity(Object.keys(R().items)[0],1,R().unit)} unidade virtual. É uma equivalência de jogo, não física.`);}else if(G.S.step===1||G.S.step===2){p.append(el('p',G.S.step===1?'Triture os materiais no almofariz até formar partículas finas.':'Passe o pó pela peneira para uniformizar as partículas.'));meter(p,G.S.work*10);line(p,'Processamento',G.S.work*10+'%');p.append(button(G.S.step===1?'Triturar no pilão':'Agitar peneira',work,'wide primary'),button('Continuar',workNext,'wide',G.S.work===0));}else if(G.S.step===3){renderMix(p)}else if(G.S.step===4){p.append(el('p','Escolha a forma e modele o lote.'));actions(p,...['Cone','Vareta','Bolinha'].map(n=>button(n,()=>{if(!workshopLocked()){G.S.shape=n;render()}},G.S.shape===n?'active':'')));meter(p,G.S.work*10);p.append(button('Modelar',work,'wide primary'),button('Levar à secagem',workNext,'wide',G.S.work===0));}else if(G.S.step===5){let cp=cureProgress(G.S);p.append(el('p',`Tempo indicado na apostila: ${R().dry}. No jogo: ${G.S.cureDuration ?? cureSeconds(G.S.recipe)} s na prateleira de cura, contando mesmo enquanto você trabalha em outro lote.`));const cure=el('div');cure.id='bench-curing';meter(cure,cp*100);line(cure,'Secagem',Math.round(cp*100)+'%');cure.append(button('Retirar lote seco',()=>{G.S.work=10;workNext()},'wide primary',cp<1));p.append(cure,G.S.tycoon?button('Enquanto seca: voltar à loja',()=>{G.tab='Loja';render()},'wide'):button('Enquanto seca: atender outro pedido',()=>{G.tab='Pedidos';render()},'wide'));}else{renderBurn(p)}renderBenchStock(p);if(G.S.legacyFreeReservation)note(p,'Este lote livre veio de um registro antigo sem origem das doses. Você pode continuar a produção; retirar doses históricas não credita o estoque pago.');note(p,'Simulação educativa: porcentagens, preços e tempos acelerados são regras do jogo.');}
else if(G.tab==='Campanha'){let c=run();if(c&&c.result){let r=c.result,L=level(c.level);p=section(`Fase ${L.id} · ${L.title}`,r.reason);p.append(el('h3','★'.repeat(r.stars)+'☆'.repeat(3-r.stars)));line(p,'Pedidos entregues',r.done+'/'+L.orders.count);line(p,'Pedidos perdidos',String(r.failed));line(p,'Qualidade média',r.avgQ+'%');line(p,'Moedas ganhas',String(r.coins));if(level(c.level+1)&&unlocked(c.level+1))p.append(button('Próxima fase',()=>{exitLevel();startLevel(c.level+1);G.tab='Pedidos';render()},'wide primary'));p.append(button('Jogar de novo',()=>{exitLevel();startLevel(c.level);G.tab='Pedidos';render()},'wide'),button('Voltar à loja livre',()=>{exitLevel();render()},'wide'))}else if(c){let L=level(c.level);p=section(`Fase ${L.id} · ${L.title}`,L.goal);line(p,'Tempo restante',fmt(timeLeft()));line(p,'Entregues',c.done+'/'+L.orders.count);line(p,'Perdidos',String(c.failed));p.append(button('Ir ao balcão',()=>{G.tab='Pedidos';render()},'wide primary'),button('Abandonar fase',()=>{if(confirm('Abandonar a fase? O progresso dela será perdido.')){exitLevel();render()}},'wide'))}else{p=section('Campanha','Turnos com tempo, clientes simultâneos e estrelas. Seu estoque da loja livre fica guardado durante a fase.');p.append(el('h3','Modos de jogo'));line(p,'Modo atual',MODES.find(m=>m.id===play()).title);MODES.forEach(m=>{let e=entry(p,m.title,m.text);e.append(button(play()===m.id?'Em uso':'Jogar',()=>{setPlay(m.id);if(m.id==='loja')G.tab='Pedidos';else if(m.id==='contemplativo')G.tab='Horta';else{newBatch(G.S.recipe,'free')}render()},'wide',play()===m.id))});if(imperioAvailable(location.search)){let e=entry(p,'Império dos Aromas','Comece na cozinha de casa e leve sua marca até a Grande Feira, em seis fases. O progresso daqui fica guardado à parte.');e.append(button('Abrir o Império',()=>switchProfile('imperio'),'wide primary'))}{let e=entry(p,'Escola do artesão','Aulas, demonstrações e prática sem pressão de tempo.');e.append(button('Abrir',()=>{G.tab='Escola';render()},'wide'))}p.append(el('h3',`Campanha · ${totalStars()}/${LEVELS.length*3} ★`));let current=LEVELS.find(l=>unlocked(l.id)&&stars(l.id)===0)?.chapter??1;CHAPTERS.forEach(ch=>{let ls=LEVELS.filter(l=>l.chapter===ch.id);let got=ls.reduce((a,l)=>a+stars(l.id),0);let d=document.createElement('details');d.open=ch.id===current;let sm=document.createElement('summary');sm.textContent=`${unlocked(ls[0].id)?'':'🔒 '}Capítulo ${ch.id} · ${ch.title} · ${got}/${ls.length*3} ★`;d.append(sm,el('p',ch.summary,'small'));ls.forEach(L=>{let e=entry(d,`${L.id} · ${L.title} ${'★'.repeat(stars(L.id))}${'☆'.repeat(3-stars(L.id))}${L.challenge?' ⚡':''}`,`${L.goal} · ${fmt(L.durationSec)}${L.challenge?' · '+CHALLENGES[L.challenge].text:''}`);e.append(button(unlocked(L.id)?'Jogar':'Bloqueada',()=>{startLevel(L.id);G.tab='Pedidos';render()},'wide',!unlocked(L.id)))});p.append(d)})}}
else if (G.tab === 'Pedidos') {
  const S = G.S;
  const hour = String(8 + Math.floor(S.clock / DAY * 12)).padStart(2, '0');
  p = section('Balcão de pedidos', `Dia ${S.day} · ${hour}h · reputação ${S.rep}/100 · aluguel de 6 ◈ por dia`);
  meter(p, S.rep);
  line(p, 'Fama da loja', S.rep < 25 ? 'Desconhecida' : S.rep < 50 ? 'Conhecida no bairro' : S.rep < 75 ? 'Querida' : 'Referência');
  if (workshopLocked()) {
    note(p, 'Turno encerrado. Consulte o resultado da fase.');
    p.append(button('Ver resultado', () => { G.tab = 'Campanha'; render(); }, 'wide primary'));
  } else {
    if (S.active) note(p, 'Você tem um pedido em produção na bancada.');
    for (const order of S.orders) {
      const completed = order.items?.filter(item => item.done).length ?? 0;
      const next = order.items?.find(item => !item.done) ?? order;
      const prefix = order.type === 'atacado' ? `Atacado · ${completed}/${order.items?.length ?? 1} lotes · `
        : order.type === 'presente' ? 'Presente · '
        : order.type === 'expresso' ? 'Expresso · '
        : order.items ? `Composto · ${completed}/${order.items.length} itens · ` : '';
      const request = order.items && order.type !== 'atacado'
        ? order.items.map(item => `${item.done ? '✓ ' : ''}${R2(item.recipe)} (${item.shape.toLowerCase()})`).join(' + ')
        : `${R2(order.recipe)} em ${order.shape.toLowerCase()}`;
      const days = order.due - S.day;
      const deadline = order.expiresAt ? 'paciência ' + fmt(order.expiresAt - now()) : days <= 0 ? 'vence hoje' : `prazo: ${days} dia(s)`;
      const card = entry(p, order.client, `${prefix}Quer ${request} ${order.want}. Mínimo ${order.minQ}% · paga ${order.pay} ◈ · ${deadline}`);
      const missing = Object.entries(RECIPES[next.recipe].items).filter(([name, qty]) => (S.stock[name] || 0) < qty).map(([name]) => name);
      card.append(el('p', missing.length ? 'Falta em pó: ' + missing.join(', ') : '✓ Estoque para o próximo lote', 'small'));
      const lot = allLots().find(candidate => candidate.active === order.id);
      if (lot) {
        card.append(button(lot.id === S.batchId ? 'Continuar na bancada' : 'Retomar este lote', () => {
          if (workshopLocked()) return;
          switchTo(lot.id);
          G.tab = 'Bancada';
          render();
        }, 'wide primary'));
      } else {
        const label = completed ? order.type === 'atacado' ? 'Produzir próximo lote' : 'Produzir próximo item' : 'Aceitar e produzir';
        card.append(button(label, () => acceptOrder(order), 'wide'));
      }
    }
    if (!S.campaign) p.append(button('Encerrar o dia', () => {
      if (S.active && !confirm('Há um lote em produção. Encerrar o dia mesmo assim?')) return;
      dayPass();
      render();
    }, 'wide'));
    note(p, 'Entregas com 90% de qualidade ou mais rendem gorjeta. Pedidos vencidos ou errados reduzem a reputação.');
  }
}
else if (G.tab === 'Horta') p = renderGarden(render);
else if (G.tab === 'Oficina') p = renderWorkshop(render);
else if (G.tab === 'Loja') p = renderShop();
else if (G.tab === 'Mercado') p = G.S.tycoon ? renderSupplies() : renderMarket(render);
else if (G.tab === 'Ajustes') p = renderSettings(render);
else if (G.tab === 'Escola') p = renderSchool(render, newBatch);
else if (G.tab === 'Receitas') p = renderRecipeBook(newBatch);
else if (G.tab === 'Coleção') p = renderCollection(render);
else p = renderAlmanac();
  if (G.S.lastResult && (G.tab === 'Pedidos' || G.tab === 'Bancada' || G.tab === 'Loja' && !G.S.tycoon.report)) showLastResult(p);
  p.scrollTop = pageChanged ? 0 : scrollTop;
  refreshBenchStock();
  for (const row of p.querySelectorAll('.qty')) {
    const ingredient = row.closest('.line')?.querySelector('.item span')?.textContent;
    const remove = row.querySelector('button');
    if (ingredient && remove) remove.setAttribute('aria-label', `Retirar ${ingredient}`);
  }
  restorePanelFocus(p, focused, pageChanged || stepChanged);
}
