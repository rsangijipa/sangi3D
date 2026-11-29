import { G as state, plantable, R } from '../core/state.js';
import { BASES, NOPLANT, holders, names } from '../data/catalog.js';
import { RECIPES } from '../data/recipes.js';
import { allLots, CURE_STEP, cureProgress, switchTo } from '../gameplay/Batches';
import { collect, curingCap, hang, harvest, harvestYield, humidity, IDEAL, macerate, moistureLabel, plotCapacity, sow, stageOf, STAGES, tierName, trayCapacity, upgrade, upgradeCost, water, waterAll, type UpgradeId } from '../gameplay/Greenhouse';
import { DAILY_WAGE, dismiss, HIRE_COST, hire, hired } from '../gameplay/Assistant';
import { gardenJobs } from '../gameplay/garden.js';
import { buyPackaging, needsPackaging, PACKAGING, packagingInventory, workNext, workshopLocked } from '../gameplay/production.js';
import { unlimitedStock } from '../gameplay/Modes';
import { toast } from '../audio/feedback.js';
import { actions, button, el, entry, line, meter, note, section } from './widgets.js';
import { STOCK_UNIT } from '../gameplay/Inventory';

const G = state as any;
const makeSection = (title: string, subtitle?: string) => section(title, subtitle) as HTMLElement;
const equipment = ['Balança', 'Pilão', 'Peneira', 'Tigela de mistura', 'Prensa e moldes', 'Prateleira de cura', 'Incensário de teste'];

export function benchEquipment(): string {
  return equipment[G.S.step] ?? equipment[0];
}

export function renderBenchStock(panel: HTMLElement) {
  const card = el('details', undefined, 'entry station-inventory');
  card.append(el('summary', `Estoque na estação de ${benchEquipment().toLowerCase()}`));
  card.open = G.S.step === 0;
  const stock = el('div');
  stock.id = 'bench-inventory';
  card.append(stock);
  panel.append(card);
  refreshBenchStock();
}

export function refreshBenchStock() {
  const overlay = document.getElementById('station-stock')!;
  overlay.hidden = G.tab !== 'Bancada' || workshopLocked();
  if (overlay.hidden) return;
  const S = G.S;
  const ingredients = Object.keys(S.mode === 'free' ? S.amount : R().items);
  const title = document.getElementById('station-stock-title')!;
  title.textContent = benchEquipment();
  const captions = S.step === 3 ? [`Jarra · ${Math.round(100 - S.water)}% disponível`] : [];
  if (S.step === CURE_STEP) captions.push(`${allLots().filter(lot => lot.step === CURE_STEP).length}/${curingCap()} vagas em uso`);
  if (S.step === 6 && needsPackaging()) captions.push(`${packagingInventory().kraft} papéis · ${packagingInventory().box} caixas`);
  if (!captions.length) captions.push(...ingredients.slice(0, 3).map(name => `${name} · ${unlimitedStock() ? '∞' : S.stock[name] ?? 0}`));
  if (!captions.length) captions.push('Escolha o primeiro ingrediente');
  document.getElementById('station-stock-brief')!.textContent = captions.join(' / ');

  const inventory = document.getElementById('bench-inventory');
  if (!inventory) return;
  const fragment = document.createDocumentFragment();
  if (S.step === 3) {
    line(fragment, 'Água restante na jarra', `${Math.round(100 - S.water)}%`);
    if (R().oil) line(fragment, R().oil, S.oil ? 'Adicionado ao lote' : 'Disponível para este lote');
  }
  if (S.step === CURE_STEP) line(fragment, 'Vagas de cura', captions[0]);
  if (S.step === 6 && needsPackaging()) {
    for (const [style, option] of Object.entries(PACKAGING)) line(fragment, option.label, String(packagingInventory()[style as keyof typeof PACKAGING]));
  }
  for (const name of ingredients) line(fragment, name, `${unlimitedStock() ? '∞' : S.stock[name] ?? 0} ${STOCK_UNIT} no estoque · ${S.amount[name] ?? 0} ${R().unit} da ficha no lote`);
  inventory.replaceChildren(fragment);
}

let seed = 'Lavanda';

export function renderGarden(rerender: () => void): HTMLElement {
  const S = G.S;
  const panel = makeSection('Horta', 'Cultive, regue e colha os ingredientes do ateliê. Leve as ervas frescas para a Oficina.');
  const selector = el('select') as HTMLSelectElement;
  selector.setAttribute('aria-label', 'Semente');
  for (const name of plantable()) selector.append(el('option', name));
  selector.value = seed;
  selector.onchange = () => { seed = selector.value; };
  panel.append(selector);
  if (!S.plots.length) note(panel, S.campaign ? 'Esta fase não usa a horta.' : 'Amplie a estufa no Mercado.');
  else actions(panel, button('Regar os que precisam', waterAll));
  (S.plots as Array<Parameters<typeof harvestYield>[0] | null>).forEach((plot, index) => {
    const card = entry(panel, `Canteiro ${index + 1}${plot ? ` · ${plot.h}` : ' · vazio'}`, plot ? (plot.busy === 'sowing' ? 'Plantando…' : STAGES[stageOf(plot)]) : 'Pronto para plantar');
    card.id = `garden-plot-${index}`;
    card.classList.toggle('selected-plot', G.selectedPlot === index);
    if (!plot) {
      card.append(button(S.campaign ? 'Plantar · grátis na fase' : 'Plantar · 2 ◈', () => sow(index, seed), 'wide primary', workshopLocked()));
      return;
    }
    meter(card, plot.p * 100);
    line(card, 'Solo', `${moistureLabel(plot.m)} · ${Math.round(Math.min(plot.m, 1) * 100)}%`);
    const forecast = el('span');
    forecast.className = 'garden-forecast';
    forecast.textContent = `Colheita prevista · ${harvestYield(plot)} un.`;
    card.append(forecast);
    actions(card, button(plot.busy === 'watering' ? 'Regando…' : 'Regar', () => water(index), 'garden-water', !!plot.busy || plot.m > IDEAL[1] || workshopLocked()),
      button(plot.busy === 'harvesting' ? 'Colhendo…' : 'Colher', () => harvest(index), `garden-harvest${plot.p >= 1 ? ' primary' : ''}`, plot.p < 1 || !!plot.busy || workshopLocked()));
  });
  panel.append(button('Ir para secagem e estoque', () => { G.tab = 'Oficina'; rerender(); }, 'wide'));
  return panel;
}

export function renderWorkshop(rerender: () => void): HTMLElement {
  const S = G.S;
  const panel = makeSection('Oficina', 'Seque as colheitas, prepare os ingredientes e acompanhe a despensa e os lotes em cura.');
  const currentLot = allLots()[0];
  if (currentLot.active != null || currentLot.step || Object.values(currentLot.amount).some(Boolean)) {
    panel.append(button('Retomar lote na bancada', () => { G.tab = 'Bancada'; rerender(); }, 'wide primary', workshopLocked()));
  }
  panel.append(el('h3', 'Varal de ervas'));
  line(panel, 'Umidade do ar', `${Math.round(humidity() * 100)}%`);
  panel.lastElementChild?.setAttribute('id', 'workshop-humidity');
  line(panel, 'Bandejas livres', `${S.rack.filter((tray: unknown) => !tray).length}/${trayCapacity()}`);
  panel.append(button(S.fan ? 'Desligar ventilador' : 'Ligar ventilador', () => { S.fan = !S.fan; rerender(); }, S.fan ? 'wide active' : 'wide', workshopLocked()));
  for (const [name, quantity] of Object.entries(S.raw as Record<string, number>)) {
    if (!quantity) continue;
    const card = entry(panel, name, `${quantity} un. frescas da horta`);
    card.append(button('Pendurar no varal', () => hang(name), 'wide', workshopLocked()));
  }
  for (const [index, tray] of S.rack.entries()) {
    if (!tray) continue;
    const card = entry(panel, `${tray.h} · bandeja ${index + 1}`, `${tray.q} un. · ${tray.busy ? 'Em preparo' : tray.p >= 1 ? 'Seca' : `Secando · ${Math.round(tray.p * 100)}%`}`);
    card.dataset.dryingTray = String(index);
    meter(card, tray.p * 100);
    card.append(button('Recolher', () => collect(index), 'wide', !!tray.busy || tray.p < 1 || workshopLocked()));
  }
  panel.append(el('h3', 'Ingredientes secos'));
  const tasks = gardenJobs();
  const dry = Object.entries(S.dried as Record<string, number>).filter(([, quantity]) => quantity > 0);
  if (!dry.length) note(panel, 'As ervas recolhidas e os insumos secos do Mercado ficam aqui.');
  for (const [name, quantity] of dry) {
    const reserved = tasks.reduce((sum: number, task: any) => sum + (task.kind === 'macerate' && task.herb === name ? task.quantity : 0), 0);
    const card = entry(panel, name, `${quantity - reserved} un. disponíveis · ${S.stock[name] ?? 0} em pó`);
    card.append(button('Macerar no pilão', () => macerate(name), 'wide', reserved >= quantity || workshopLocked()));
  }
  if (tasks.length) note(panel, tasks.map((task: { label: string }) => task.label).join(' · '));

  panel.append(el('h3', 'Cura final'));
  const curing = allLots().filter(lot => lot.step === CURE_STEP);
  line(panel, 'Prateleiras em uso', `${curing.length}/${curingCap()}`);
  for (const lot of curing) {
    const progress = cureProgress(lot);
    const card = entry(panel, RECIPES[lot.recipe].name, `${lot.shape} · ${Math.round(progress * 100)}% seco`);
    card.dataset.curingLot = String(lot.id);
    meter(card, progress * 100);
    card.append(button('Retirar para testar', () => {
      if (workshopLocked() || cureProgress(lot) < 1) return;
      switchTo(lot.id);
      G.tab = 'Bancada';
      S.work = 10;
      workNext();
    }, 'wide', progress < 1 || workshopLocked()));
  }

  const stock = el('details', undefined, 'entry');
  stock.append(el('summary', 'Despensa · ingredientes em pó'));
  for (const name of names) line(stock, name, `${S.stock[name] ?? 0} ${STOCK_UNIT}`);
  note(stock, 'u.v. = unidade virtual de estoque. Nesta versão, uma marca em g ou col. da ficha consome uma unidade virtual; não é uma conversão física entre gramas e colheres.');
  panel.append(stock);
  return panel;
}

function updateMeter(card: HTMLElement, progress: number, description?: string) {
  const label = card.querySelector('p');
  if (label && description) label.textContent = description;
  const bar = card.querySelector<HTMLElement>('.meter span');
  if (bar) bar.style.width = `${Math.round(progress * 100)}%`;
}

export function refreshWorkshopProgress() {
  const S = G.S;
  const locked = workshopLocked();
  if (G.tab === 'Horta') {
    (S.plots as Array<Parameters<typeof harvestYield>[0] | null>).forEach((plot, index) => {
      const card = document.getElementById(`garden-plot-${index}`);
      if (!card || !plot) return;
      updateMeter(card, plot.p, plot.busy === 'sowing' ? 'Plantando…' : STAGES[stageOf(plot)]);
      const soil = card.querySelector('.line b');
      if (soil) soil.textContent = `${moistureLabel(plot.m)} · ${Math.round(Math.min(plot.m, 1) * 100)}%`;
      const forecast = card.querySelector('.garden-forecast');
      if (forecast) forecast.textContent = `Colheita prevista · ${harvestYield(plot)} un.`;
      const waterButton = card.querySelector<HTMLButtonElement>('.garden-water');
      if (waterButton) waterButton.disabled = !!plot.busy || plot.m > IDEAL[1] || locked;
      const harvestButton = card.querySelector<HTMLButtonElement>('.garden-harvest');
      if (harvestButton) {
        harvestButton.classList.toggle('primary', plot.p >= 1);
        harvestButton.disabled = plot.p < 1 || !!plot.busy || locked;
      }
    });
  } else if (G.tab === 'Oficina') {
    const air = document.querySelector('#workshop-humidity b');
    if (air) air.textContent = `${Math.round(humidity() * 100)}%`;
    for (const card of document.querySelectorAll<HTMLElement>('[data-drying-tray]')) {
      const tray = S.rack[Number(card.dataset.dryingTray)];
      if (!tray) continue;
      updateMeter(card, tray.p, `${tray.q} un. · ${tray.busy ? 'Em preparo' : tray.p >= 1 ? 'Seca' : `Secando · ${Math.round(tray.p * 100)}%`}`);
      const collectButton = card.querySelector('button');
      if (collectButton) collectButton.disabled = !!tray.busy || tray.p < 1 || locked;
    }
    for (const lot of allLots().filter(candidate => candidate.step === CURE_STEP)) {
      const card = document.querySelector<HTMLElement>(`[data-curing-lot="${lot.id}"]`);
      if (!card) continue;
      const progress = cureProgress(lot);
      updateMeter(card, progress, `${lot.shape} · ${Math.round(progress * 100)}% seco`);
      const removeButton = card.querySelector('button');
      if (removeButton) removeButton.disabled = progress < 1 || locked;
    }
  } else if (G.tab === 'Bancada' && S.step === CURE_STEP) {
    const card = document.getElementById('bench-curing');
    if (!card) return;
    const progress = cureProgress(S);
    updateMeter(card, progress);
    const value = card.querySelector('.line b');
    if (value) value.textContent = `${Math.round(progress * 100)}%`;
    const removeButton = card.querySelector('button');
    if (removeButton) removeButton.disabled = progress < 1 || locked;
  }
}

export function renderMarket(rerender: () => void): HTMLElement {
  const S = G.S;
  const panel = makeSection('Mercado botânico', 'Encomende bases, resinas, especiarias e suprimentos externos. As ervas plantáveis vêm da sua horta.');
  const buy = (cost: number, modify: () => void) => () => {
    if (workshopLocked()) return;
    if (S.money < cost) return void toast('Moedas insuficientes');
    S.money -= cost;
    modify();
    rerender();
  };
  panel.append(el('h3', 'Bases e aglutinantes'));
  for (const name of BASES) {
    const card = entry(panel, name, `${S.stock[name] ?? 0} un. no estoque`);
    card.append(button('Pedir 10 · 5 ◈', buy(5, () => { S.stock[name] = (S.stock[name] ?? 0) + 10; }), 'wide', workshopLocked()));
  }
  panel.append(el('h3', 'Resinas e especiarias secas'));
  for (const name of NOPLANT) {
    const card = entry(panel, name, `${S.dried[name] ?? 0} un. secas · ${S.stock[name] ?? 0} em pó`);
    card.append(button('Pedir 4 secas · 6 ◈', buy(6, () => { S.dried[name] = (S.dried[name] ?? 0) + 4; }), 'wide', workshopLocked()));
  }
  panel.append(el('h3', 'Embalagens e suportes'));
  for (const [style, option] of Object.entries(PACKAGING)) {
    const card = entry(panel, option.label, `${packagingInventory()[style as keyof typeof PACKAGING]} disponíveis`);
    card.append(button(`Pedir ${option.qty} · ${option.cost} ◈`, () => buyPackaging(style), 'wide', workshopLocked()));
  }
  holders.forEach((name: string, index: number) => {
    const owned = S.holders.includes(index);
    const card = entry(panel, name, 'Suporte para a inspeção');
    const equip = () => { S.holder = index; rerender(); };
    card.append(button(S.holder === index ? 'Em uso' : owned ? 'Equipar' : 'Pedir · 15 ◈', owned ? equip : buy(15, () => { S.holders.push(index); S.holder = index; }), 'wide', S.holder === index || workshopLocked()));
  });
  if (!S.campaign) {
    panel.append(el('h3', 'Equipamentos e assistência'));
    const upgrades: Array<[UpgradeId, string, string]> = [
      ['greenhouse', 'Estufa', `${plotCapacity()} canteiros`], ['herbDrying', 'Secagem de ervas', `${trayCapacity()} bandejas`],
      ['shaping', 'Modelagem', 'Moldes ampliam a faixa de pressão'], ['curing', 'Cura final', `${curingCap()} vagas`],
      ['grinding', 'Moagem', 'Moinho manual para reduzir o trabalho no pilão'],
    ];
    for (const [id, label, description] of upgrades) {
      const cost = upgradeCost(id);
      const card = entry(panel, `${label} · ${tierName(id)}`, description);
      card.append(button(cost == null ? 'Nível máximo' : `Melhorar · ${cost} ◈`, () => upgrade(id), 'wide', cost == null));
    }
    const employed = hired();
    const card = entry(panel, 'Assistente da estufa', `Rega, colhe e cuida do varal · ${DAILY_WAGE} ◈/dia`);
    card.append(button(employed ? 'Dispensar' : `Contratar · ${HIRE_COST} ◈`, () => { if (employed) dismiss(); else hire(); rerender(); }, 'wide'));
  }
  return panel;
}
