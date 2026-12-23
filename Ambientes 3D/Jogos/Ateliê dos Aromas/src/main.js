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
import { setVolume, setChannelVolume, setAudioPaused } from './audio/Sound';
import { ensureTimeline, advanceTimeline } from './core/SessionTime';
import { recoverProgress } from './ui/Recovery';
import { SAVE_VERSION } from './persistence/SaveSchema';
import { INVENTORY_VERSION } from './gameplay/Inventory';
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
import { activeProfile } from './core/profile';
import { freshTycoon } from './gameplay/tycoon/State';
import { RECIPES } from './data/recipes.js';
import { genOrders, tick } from './gameplay/orders.js';
import { nav, refreshBurnPanel, render } from './ui/render.js';
import { tabGroups, tycoonTabGroups } from './data/catalog.js';
import { $, clamp } from './core/util.js';
import { build, rebuild } from './environments/workshop.js';
import { canvas, frame, resize } from './rendering/canvasRenderer.js';
import { tone } from './audio/feedback.js';
import { initThree } from './rendering/threeRenderer.js';
import { refreshGraphicsReadout } from './ui/settings';
import { refreshBenchStock, refreshWorkshopProgress } from './ui/WorkshopPanels';
import { refreshShop } from './ui/tycoon/shop';
import { resetCamera } from './environments/locations.js';
import { pickPlane } from './core/InputManager';
import { archiveTab } from './ui/ArchiveRoute';

// The Império is a second save profile over the same workshop; everything it adds hangs on G.S.tycoon.
const imperio = activeProfile() === 'imperio';
const menu = imperio ? tycoonTabGroups : tabGroups;
const tabs = menu.flatMap(group => group.tabs);
const homeTab = imperio ? 'Loja' : 'Pedidos';
const tabFromHash = () => { const tab = archiveTab(location.hash); return tabs.includes(tab) ? tab : undefined; };
document.body.classList.toggle('imperio', imperio);

G.S = imperio ? freshTycoon() : fresh();
{
  let value = await saveStore.read();
  if (!value && saveStore.recovery.length) value = await recoverProgress();
  if (value) G.S = { ...G.S, ...value };
}
ensureTimeline(G.S); ensureBatchState(); ensureGreenhouse();
G.S.schemaVersion = SAVE_VERSION; G.S.inventoryVersion = INVENTORY_VERSION;
clock.onAdvance(dt => advanceTimeline(G.S, dt));
clock.setPaused(document.hidden || G.S.timeline.paused);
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
  refreshShop();
  if (G.tab === 'Ajustes') refreshGraphicsReadout();
  const panel = $('panel');
  const panelInUse = panel.contains(document.activeElement) || panel.matches(':hover');
  if (!panelInUse && ['Campanha', 'Pedidos'].includes(G.tab)) render();
  const warning = saveStore.storageWarning || (saveStore.recovery.length ? 'Um registro inválido foi preservado. A cópia de recuperação está disponível em Ajustes.' : '');
  $('save-status').hidden = !warning;
  $('save-status').textContent = warning;
});
clock.every(5, () => saveStore.write(G.S));
clock.every(1 / 30, avatarStep);
clock.start();
applySettings();
setVolume(settings.volume);
setChannelVolume('ambience', settings.ambienceVolume);
setChannelVolume('tools', settings.toolsVolume);
setChannelVolume('ui', settings.uiVolume);
document.addEventListener('keydown', e => {
  if (clock.paused) return;
  if (e.target.matches?.('input,select,textarea,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key;
  const tab = /^[0-9]$/.test(key) ? tabs[key === '0' ? 9 : +key - 1] : null;
  if (tab) {
    openTab(tab);
    nav.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  else if (key === 'ArrowLeft') G.targetYaw = clamp(G.targetYaw - .25, -1.5, 1.5);
  else if (key === 'ArrowRight') G.targetYaw = clamp(G.targetYaw + .25, -1.5, 1.5);
  else if (key === 'ArrowUp' && !$('panel').contains(document.activeElement)) G.targetPitch = clamp((G.targetPitch ?? 0) + .1, -.45, .5);
  else if (key === 'ArrowDown' && !$('panel').contains(document.activeElement)) G.targetPitch = clamp((G.targetPitch ?? 0) - .1, -.45, .5);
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
if (import.meta.env.DEV) window.__atelie = { G, clock, physics, granular, av, levels: LM, rebuild };
G.tab = G.S.active != null || G.S.step > 0 || Object.values(G.S.amount).some(Boolean) ? 'Bancada' : homeTab;
G.sound=false;
G.spin=0;
G.shake=0;
if (!G.S.orders.length && customersEnabled()) genOrders();
if (G.S.campaign?.result) G.tab = 'Campanha';
G.tab = tabFromHash() ?? G.tab;
window.addEventListener('hashchange', () => openTab(tabFromHash() ?? homeTab));
G.targetYaw=.65;
G.targetZoom=1;
for (const group of menu) {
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
// Phones (S3D-02): production tabs stay in the bar; the other groups and audio open in a sheet.
const moreButton = document.createElement('button');
moreButton.type = 'button';
moreButton.id = 'nav-more';
moreButton.textContent = 'Mais';
moreButton.setAttribute('aria-expanded', 'false');
moreButton.setAttribute('aria-controls', 'nav');
function setMoreOpen(open) {
  document.body.classList.toggle('nav-more-open', open);
  moreButton.setAttribute('aria-expanded', String(open));
}
moreButton.onclick = () => setMoreOpen(!document.body.classList.contains('nav-more-open'));
nav.firstElementChild.append(moreButton);
nav.addEventListener('click', e => {
  if (e.target.closest('[data-tab]')) setMoreOpen(false);
});
$('audio-controls').addEventListener('click', () => setMoreOpen(false));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('nav-more-open')) {
    setMoreOpen(false);
    moreButton.focus();
  }
});
document.addEventListener('pointerdown', e => {
  if (document.body.classList.contains('nav-more-open') && !e.target.closest('#dock')) setMoreOpen(false);
});

// Phones (S3D-03): the panel opens short so the scene keeps most of the screen; the handle
// switches to a tall panel for long lists.
const panelHandle = document.createElement('button');
panelHandle.type = 'button';
panelHandle.id = 'panel-handle';
panelHandle.setAttribute('aria-controls', 'panel');
function setPanelTall(tall) {
  document.body.classList.toggle('panel-tall', tall);
  panelHandle.setAttribute('aria-expanded', String(tall));
  panelHandle.textContent = tall ? 'Reduzir painel ▾' : 'Ampliar painel ▴';
}
panelHandle.onclick = () => setPanelTall(!document.body.classList.contains('panel-tall'));
setPanelTall(false);
document.body.append(panelHandle);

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
  document.documentElement.style.setProperty('--header-bottom', `${header.bottom}px`);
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
  // The handle sits on the panel's top edge.
  document.documentElement.style.setProperty('--panel-top', `${panel.top}px`);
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

// Orbit limits: past ±1.5 rad the rear wall turns edge-on and starts to hide the room.
const YAW_LIMIT = 1.5;
const PITCH_MIN = -0.45;
const PITCH_MAX = 0.5;
canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('pointerdown', e => {
  if (clock.paused) return;
  if ((e.button !== 0 && e.button !== 2) || touches.size >= 2) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.setPointerCapture(e.pointerId);
  // Right button always orbits, even over a tool.
  if (e.button === 2) {
    G.drag = { x: e.clientX, y: e.clientY, yaw: G.targetYaw, pitch: G.targetPitch ?? 0, moved: false };
    return;
  }
  if (touches.size === 2) {
    const [a, b] = touches.values();
    pinch = { d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), z: G.targetZoom };
    G.drag = null;
    endTool(false);
    return;
  }
  const tool = toolAt(e);
  if (tool) startTool(e, tool);
  else G.drag = { x: e.clientX, y: e.clientY, yaw: G.targetYaw, pitch: G.targetPitch ?? 0, moved: false };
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
      const deltaY = e.clientY - G.drag.y;
      G.drag.moved ||= Math.hypot(deltaX, deltaY) > 7;
      if (G.drag.moved) {
        G.targetYaw = clamp(G.drag.yaw + deltaX * .006, -YAW_LIMIT, YAW_LIMIT);
        // Drag down tilts toward a top view, drag up toward a lower angle.
        G.targetPitch = clamp(G.drag.pitch + deltaY * .004, PITCH_MIN, PITCH_MAX);
      }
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
  if (document.hidden) { clock.update(); cancelSceneInput(); saveStore.write(G.S); }
  applyPauseState();
});
let pauseFocus = null;
function applyPauseState() {
  const paused = G.S.timeline.paused;
  clock.setPaused(document.hidden || paused);
  setAudioPaused(document.hidden || paused);
  $('pause-shade').hidden = !paused;
  $('layout').inert = paused;
  $('dock').inert = paused;
  document.querySelector('header').inert = paused;
}
function togglePause() {
  clock.update();
  const paused = !G.S.timeline.paused;
  if (paused) { pauseFocus = document.activeElement; cancelSceneInput(); }
  G.S.timeline.paused = paused;
  applyPauseState(); saveStore.write(G.S);
  if (paused) $('resume').focus();
  else if (pauseFocus?.isConnected) pauseFocus.focus({ preventScroll: true });
  else $('pause').focus();
}
$('pause').onclick = togglePause;
$('resume').onclick = togglePause;
$('pause-shade').addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); $('resume').focus(); } });
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,select,textarea,[contenteditable]')) return;
  if (e.key.toLowerCase() === 'k' || e.key === 'Escape' && G.S.timeline.paused) { e.preventDefault(); togglePause(); }
});
window.addEventListener('pagehide', () => { clock.update(); saveStore.write(G.S); void saveStore.flush(); });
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
applyPauseState();
if (G.S.timeline.paused) $('resume').focus();

if(import.meta.env.PROD&&'serviceWorker' in navigator){const reg=()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline indisponível',e));document.readyState==='complete'?reg():addEventListener('load',reg)}
