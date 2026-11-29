// Boot sequence: wires state, UI, scene and renderers in the original order.
import './styles/main.css';
import { G } from './core/state.js';
import { av } from './gameplay/garden.js';
import { avatarStep } from './animations/avatar.js';
import { stopDemo } from './education/LessonManager';
import { customersEnabled } from './gameplay/Modes';
import * as LM from './gameplay/LevelManager';
import { clock } from './core/GameClock';
import { applySettings, settings } from './core/Quality';
import { setVolume } from './audio/Sound';
import { soundChanged, settings as soundSettings } from './audio/Sound';
import { assistantTick } from './gameplay/Assistant';
import { toolAt, startTool, moveTool, endTool, stopPour, toolActive } from './gameplay/Tools';
import { syncCuring } from './physics/CuringPhysics';
import { ensureGreenhouse, greenhouseTick, plotPos } from './gameplay/Greenhouse';
import { renderHud, setOrderPickHandler } from './ui/hud';
import { allLots } from './gameplay/Batches';
import { acceptOrder } from './gameplay/orders.js';
import { ensureBatchState } from './gameplay/Batches';
import { saveStore } from './persistence/SaveStore';
import { physics } from './physics/PhysicsWorld';
import * as granular from './physics/GranularSystem';
import { fresh } from './core/state.js';
import { RECIPES } from './data/recipes.js';
import { genOrders, tick } from './gameplay/orders.js';
import { nav, refreshBurnPanel, render } from './ui/render.js';
import { tabGroups, tabs } from './data/catalog.js';
import { $, clamp } from './core/util.js';
import { build } from './environments/workshop.js';
import { canvas, frame, resize } from './rendering/canvasRenderer.js';
import { tone } from './audio/feedback.js';
import { initThree } from './rendering/threeRenderer.js';
import { refreshGraphicsReadout } from './ui/settings';
import { refreshBenchStock, refreshWorkshopProgress } from './ui/WorkshopPanels';
import { resetCamera } from './environments/locations.js';
import { pickPlane } from './core/InputManager';
import { archiveTab } from './ui/ArchiveRoute';

G.S=fresh();
{let v=await saveStore.read();if(v&&v.stock&&Array.isArray(v.collection)&&Number.isInteger(v.recipe)&&RECIPES[v.recipe])G.S={...G.S,...v,burn:false}}ensureBatchState();ensureGreenhouse();
G.lessonOpen=null;
if(!G.S.chain){Object.assign(G.S,{raw:{},dried:{},plots:[null,null,null,null,null,null],rack:[null,null,null,null],clock:0,chain:1})}
function openTab(tab, toggleCurrent = false) {
  if (G.tab === 'Escola' && tab !== 'Escola') stopDemo();
  cancelSceneInput();
  document.body.classList.toggle('collapsed', toggleCurrent && G.tab === tab && !document.body.classList.contains('collapsed'));
  G.tab = tab;
  render();
}

setOrderPickHandler(id => {
  const lot = allLots().find(b => b.active === id);
  if (lot) openTab('Bancada');
  else {
    const order = G.S.orders.find(x => x.id === id);
    if (order) acceptOrder(order);
  }
});
clock.every(1, () => {
  tick(1);
  greenhouseTick(1);
  renderHud();
  refreshBurnPanel();
  refreshBenchStock();
  refreshWorkshopProgress();
  if (G.tab === 'Ajustes') refreshGraphicsReadout();
  const panel = $('panel');
  const panelInUse = panel.contains(document.activeElement) || panel.matches(':hover');
  if (!panelInUse && ['Campanha', 'Pedidos'].includes(G.tab)) render();
});
clock.every(1 / 30, avatarStep);
clock.start();
applySettings();
setVolume(settings.volume);
document.addEventListener('keydown', e => {
  if (e.target.matches?.('input,select,textarea,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key;
  const tab = /^[0-9]$/.test(key) ? tabs[key === '0' ? 9 : +key - 1] : null;
  if (tab) {
    openTab(tab);
    nav.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  else if (key === 'ArrowLeft') G.targetYaw = clamp(G.targetYaw - .25, -1.1, 1.1);
  else if (key === 'ArrowRight') G.targetYaw = clamp(G.targetYaw + .25, -1.1, 1.1);
  else if (key === '+' || key === '=') G.targetZoom = clamp(G.targetZoom * 1.12, .6, 2.6);
  else if (key === '-') G.targetZoom = clamp(G.targetZoom / 1.12, .6, 2.6);
  else if (key === 'Home' && !document.body.classList.contains('archive-view') && !$('panel').contains(document.activeElement)) resetCamera();
  else if (key.toLowerCase() === 'p') document.body.classList.toggle('collapsed');
  else if (key.toLowerCase() === 'm') $('sound').click();
  else return;
  e.preventDefault();
});
setTimeout(() => physics.init().then(() => clock.every(1 / 60, () => physics.step())).catch(e => console.warn('Rapier indisponível', e)), 1200);
clock.every(1 / 60, dt => granular.step(dt));
clock.every(.25, () => syncCuring());
clock.every(1 / 30, dt => assistantTick(dt));
if (import.meta.env.DEV) window.__atelie = { G, clock, physics, granular, av, levels: LM };
G.tab = G.S.active != null || G.S.step > 0 || Object.values(G.S.amount).some(Boolean) ? 'Bancada' : 'Pedidos';
G.sound=false;
G.spin=0;
G.shake=0;
if (!G.S.orders.length && customersEnabled()) genOrders();
if (G.S.campaign?.result) G.tab = 'Campanha';
G.tab = archiveTab(location.hash) ?? G.tab;
window.addEventListener('hashchange', () => openTab(archiveTab(location.hash) ?? 'Pedidos'));
G.targetYaw=.65;
G.targetZoom=1;
for (const group of tabGroups) {
  const container = document.createElement('div');
  container.className = 'nav-group';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', group.label);
  for (const tab of group.tabs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tab;
    button.dataset.tab = tab;
    button.setAttribute('aria-controls', 'panel');
    button.onclick = () => openTab(tab, true);
    container.append(button);
  }
  nav.append(container);
}
new MutationObserver(() => {
  const expanded = !document.body.classList.contains('collapsed');
  $('panel').inert = !expanded;
  nav.querySelector('[aria-current="page"]')?.setAttribute('aria-expanded', String(expanded));
  measureScene();
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

function measureScene() {
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const header = document.querySelector('header').getBoundingClientRect();
  const dock = $('dock').getBoundingClientRect();
  const panel = $('panel').getBoundingClientRect();
  const full = document.body.classList.contains('collapsed') || document.body.classList.contains('archive-view');
  const stacked = matchMedia('(max-width: 760px)').matches;
  G.sceneBounds = {
    left: 0,
    top: Math.max(0, header.bottom - bounds.top),
    right: !full && !stacked ? panel.left - bounds.left : bounds.width,
    bottom: Math.min(dock.top, !full && stacked ? panel.top : dock.top) - bounds.top,
  };
}

const dockObserver = new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty('--dock-height', `${entry.target.getBoundingClientRect().height}px`);
  measureScene();
});
dockObserver.observe($('dock'));
const layoutObserver = new ResizeObserver(measureScene);
for (const element of [canvas, document.querySelector('header'), $('panel')]) layoutObserver.observe(element);
G.yaw=.65;
G.zoom=1;
G.W=1;
G.H=1;
G.drag=null;
G.three=null;
G.seed=2026;
G.MAT='';
build();
G.lastT=0;
new ResizeObserver(resize).observe(canvas);
const touches = new Map();
let pinch = null;

function cancelSceneInput() {
  for (const id of touches.keys()) {
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  touches.clear();
  pinch = null;
  G.drag = null;
  stopPour();
  endTool(false);
}

function selectGardenPlot(event) {
  const point = pickPlane(event.clientX, event.clientY, .2);
  if (!point) return;
  const index = G.S.plots.findIndex((_, i) => {
    const [x, z] = plotPos(i);
    return Math.abs(point[0] - x) <= .22 && Math.abs(point[2] - z) <= .22;
  });
  if (index < 0) return;
  G.selectedPlot = index;
  document.body.classList.remove('collapsed');
  render();
  $(`garden-plot-${index}`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || touches.size >= 2) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.setPointerCapture(e.pointerId);
  if (touches.size === 2) {
    const [a, b] = touches.values();
    pinch = { d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), z: G.targetZoom };
    G.drag = null;
    endTool(false);
    return;
  }
  const tool = toolAt(e);
  if (tool) startTool(e, tool);
  else G.drag = { x: e.clientX, y: e.clientY, yaw: G.targetYaw, moved: false };
});

canvas.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && touches.size === 2) {
      const [a, b] = touches.values();
      G.targetZoom = clamp(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, .6, 2.6);
      return;
    }
    if (toolActive()) moveTool(e);
    else if (G.drag) {
      const deltaX = e.clientX - G.drag.x;
      G.drag.moved ||= Math.hypot(deltaX, e.clientY - G.drag.y) > 7;
      if (G.drag.moved) G.targetYaw = clamp(G.drag.yaw + deltaX * .006, -1.1, 1.1);
    }
  }
  canvas.style.cursor = G.drag ? 'grabbing' : toolAt(e) ? 'pointer' : 'grab';
});

canvas.addEventListener('wheel', e => {
  if (e.ctrlKey) return;
  e.preventDefault();
  G.targetZoom = clamp(G.targetZoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), .6, 2.6);
}, { passive: false });

for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(event, e => {
    if (!touches.delete(e.pointerId)) return;
    const plotPicked = event === 'pointerup' && G.tab === 'Horta' && G.drag && !G.drag.moved;
    pinch = null;
    G.drag = null;
    endTool(event === 'pointerup');
    if (plotPicked) selectGardenPlot(e);
  });
}

window.addEventListener('blur', cancelSceneInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelSceneInput();
});
$('sound').onclick = () => {
  G.sound = !G.sound;
  $('sound').setAttribute('aria-pressed', String(G.sound));
  tone();
  soundChanged();
};
$('asmr').onclick = () => {
  soundSettings.asmr = !soundSettings.asmr;
  $('asmr').setAttribute('aria-pressed', String(soundSettings.asmr));
};
G.last=0;
resize();
render();
measureScene();
requestAnimationFrame(frame);
initThree();

if(import.meta.env.PROD&&'serviceWorker' in navigator){const reg=()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline indisponível',e));document.readyState==='complete'?reg():addEventListener('load',reg)}
