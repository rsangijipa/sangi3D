// Aplicação: renderer, entrada, câmera, escalas, diário, qualidade, persistência e ciclo de vida.
import * as THREE from '../vendor/three.module.js';
import { Sim, DT, TAU, LIMITS, EDGES } from './sim.js';
import { REGIONS, QUALITY, QUALITY_ORDER, SURFACE_SPAWN, surfaceGround, ORGAN_SPAWN, ORGAN_R, CAP_SPAWN, CAP_BOUND } from './world.js';
import { AudioBus } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SAVE_KEY = 'sangi.anatomia-deus.v1';
const SEED = 20260;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const OBS = [
  { id: 'relevo', scale: 'surface', title: 'Costelas sob o musgo', text: 'As cristas formam arcos regulares sob líquen e musgo; a erosão corre ao longo delas, como se a pedra acompanhasse uma musculatura.' },
  { id: 'poro', scale: 'surface', title: 'Abertura respiratória', text: 'Doze pétalas se abrem na inspiração e se fecham na expiração. O poro só oferece passagem segura depois de um ciclo completo observado.' },
  { id: 'membrana', scale: 'organ', title: 'Membrana perlada', text: 'Cortinas finas oscilam com defasagem em relação ao relevo: a mesma respiração, atrasada pela distância.' },
  { id: 'vaso', scale: 'organ', title: 'Corrente em um vaso', text: 'A vazão de cada vaso depende da diferença de pressão e da resistência; o sentido é do tronco arterial aos leitos e, daí, à veia de retorno.' },
  { id: 'celula', scale: 'cap', title: 'Células em fila', text: 'Discos vermelhos e um leucócito pálido seguem o capilar; o pulso acelera e desacelera todo o comboio sem saltos.' },
  { id: 'filamento', scale: 'cap', title: 'Filamentos', text: 'Fios delicados cruzam o espaço entre os capilares. Sua função é ficcional; aqui servem de escala visual.' },
];
const NODE_NAMES = ['Reservatório (saída)', 'Bifurcação central', 'Ramo ocidental', 'Ramo oriental', 'Leito A', 'Leito B', 'Leito C', 'Coletor venoso', 'Reservatório (retorno)'];
const SCALE_INFO = {
  surface: { name: 'Superfície continental', size: '≈ 240 m de tile · escala ficcional', trail: 'Superfície' },
  organ: { name: 'Cavidade do órgão', size: '≈ 70 m de comprimento · escala ficcional', trail: 'Órgão' },
  cap: { name: 'Rede capilar', size: '≈ micrômetros (ilustrativo)', trail: 'Capilares' },
};
const TRANSITION = {
  'surface>organ': 'Atravessando o poro — de quilômetros para dezenas de metros',
  'organ>cap': 'Seguindo o leito até os capilares — de metros para micrômetros (ficção)',
  'cap>organ': 'Voltando ao órgão — de micrômetros para metros',
  'organ>surface': 'Voltando ao poro — de dezenas de metros para a superfície',
};

/* ---------- estado ---------- */
const sim = new Sim(SEED);
const audio = new AudioBus();
const S = {
  scale: 'surface', mode: 'expedicao', userPaused: false, photo: false, transitioning: false, lost: false, disposed: false,
  obs: new Set(), hypo: false, poreBph: null,
  prefs: { quality: 'auto', reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, bob: true, volume: 0.6, muted: false, panelOpen: !isTouch },
  returns: {}, selected: -1, fade: 450,
};
let autoLevel = isTouch ? 0 : 1;
const ac = new AbortController();
const on = (t, ev, fn, opt) => t.addEventListener(ev, fn, { ...(opt || {}), signal: ac.signal });

/* ---------- renderer ---------- */
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
} catch (e) {
  $('nogl').hidden = false;
  throw e;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.2, 700);
camera.rotation.order = 'YXZ';
const view = { yaw: 0, pitch: 0 };
const uniforms = { uPhase: { value: 0 } };
let region = null;
let qualityKey = 'equilibrado';
const Q = () => QUALITY[qualityKey];

function currentQualityKey() { return S.prefs.quality === 'auto' ? QUALITY_ORDER[autoLevel] : S.prefs.quality; }

function resize() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q().dpr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

/* ---------- regiões ---------- */
function buildRegion(name) {
  const r = REGIONS[name](Q(), { uniforms, seed: SEED });
  scene.add(r.group);
  scene.fog = r.fog;
  scene.background = r.bg;
  camera.near = r.near; camera.far = r.far; camera.updateProjectionMatrix();
  renderer.toneMappingExposure = r.exposure;
  renderer.shadowMap.enabled = Q().shadows && name === 'surface';
  markPoisDone(r);
  return r;
}
function teardownRegion() {
  if (!region) return;
  scene.remove(region.group);
  region.dispose();
  region = null;
  S.selected = -1;
}
function markPoisDone(r) {
  for (const m of r.markers) m.userData.done = !!(m.userData.poi.obs && S.obs.has(m.userData.poi.obs));
}

function placeCamera(name, from) {
  const sv = S.returns;
  if (name === 'surface') {
    const rp = from === 'organ' && sv.surface ? sv.surface : null;
    const px = rp ? rp.x : SURFACE_SPAWN.x, pz = rp ? rp.z : SURFACE_SPAWN.z;
    camera.position.set(px, surfaceGround(px, pz, sim.bph) + 1.7, pz);
    view.yaw = rp ? rp.yaw : Math.atan2(-(30 - px), -(-16 - pz)) ; view.pitch = -0.05;
  } else if (name === 'organ') {
    const rp = from === 'cap' && sv.organ ? sv.organ : null;
    camera.position.copy(rp ? new THREE.Vector3(rp.x, rp.y, rp.z) : ORGAN_SPAWN);
    view.yaw = rp ? rp.yaw : 0; view.pitch = 0;
  } else {
    camera.position.copy(CAP_SPAWN); view.yaw = 0; view.pitch = 0;
  }
}

async function goTo(name, { from } = {}) {
  if (S.transitioning || S.lost || S.disposed) return false;
  S.transitioning = true;
  const prev = S.scale;
  if (prev && region) {
    if (prev === 'surface') S.returns.surface = { x: camera.position.x + Math.sin(view.yaw) * 4, z: camera.position.z + Math.cos(view.yaw) * 4, yaw: view.yaw };
    if (prev === 'organ') S.returns.organ = { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: view.yaw };
  }
  const msg = TRANSITION[`${prev}>${name}`];
  if (region && msg) { $('fadeMsg').textContent = msg; $('fade').classList.add('on'); await sleep(S.fade); }
  teardownRegion();
  S.scale = name;
  region = buildRegion(name);
  audio.setScale(name);
  placeCamera(name, from || prev);
  updateScaleUI();
  await sleep(region && msg ? 120 : 0);
  $('fade').classList.remove('on');
  S.transitioning = false;
  save();
  return true;
}

/* ---------- observações / diário ---------- */
function toast(text, ms = 3600) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), ms);
}
function registerObs(id) {
  if (S.obs.has(id)) { toast('Já registrado no diário.'); return; }
  const o = OBS.find((x) => x.id === id);
  S.obs.add(id);
  if (id === 'poro') S.poreBph = sim.bph;
  toast(`Diário (${S.obs.size}/6): ${o.title}`);
  if (region) markPoisDone(region);
  renderDiary();
  checkDone();
  save();
}
// Rota segura: um ciclo respiratório COMPLETO (2π de fase) depois de registrar a abertura.
function routeOpen() { return S.poreBph !== null && sim.bph - S.poreBph >= TAU; }
function expeditionDone() { return S.obs.size >= OBS.length && S.hypo; }
let doneAnnounced = false;
function checkDone() {
  if (expeditionDone() && !doneAnnounced) { doneAnnounced = true; toast('Expedição concluída: seis observações e a relação respiração–corrente identificadas.', 6000); }
}
function answerHypothesis(choice) {
  const d = sim.hypothesisData();
  if (!d) { toast('Aguarde amostras de inspiração e expiração (cerca de um ciclo respiratório).'); return; }
  const truth = d.ins > d.exp ? 'ins' : 'exp';
  if (choice === truth) { S.hypo = true; toast('Relação identificada: a inspiração amplia o retorno venoso e, com ele, a corrente de nutrientes.', 5200); checkDone(); save(); renderDiary(); updatePanel(true); }
  else toast('A medição não sustenta essa resposta. Compare os dois valores medidos.');
}

function renderDiary() {
  const ul = $('diaryList');
  ul.textContent = '';
  for (const o of OBS) {
    const li = document.createElement('li');
    const done = S.obs.has(o.id);
    li.className = done ? 'done' : '';
    const b = document.createElement('b');
    b.textContent = (done ? '✓ ' : '○ ') + o.title;
    const s = document.createElement('span');
    s.textContent = done ? o.text : `Pendente — ${SCALE_INFO[o.scale].trail}.`;
    li.append(b, s);
    ul.append(li);
  }
  $('diaryHypo').textContent = S.hypo ? '✓ Relação identificada: inspiração amplia o retorno venoso.' : '○ Relação respiração–corrente ainda não identificada (painel › Hipótese).';
  $('diaryRoute').textContent = routeOpen() ? '✓ Rota segura pelo poro aberta.' : S.obs.has('poro') ? '○ Rota pelo poro: observe um ciclo respiratório completo.' : '○ Rota pelo poro: registre a abertura respiratória.';
  $('diaryCount').textContent = `${S.obs.size}/6`;
}

/* ---------- interação ---------- */
const ray = new THREE.Raycaster();
function nearbyPoi() {
  if (!region) return null;
  let best = null, bk = Infinity;
  for (const p of region.pois) {
    const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
    const dy = region.name === 'surface' ? 0 : camera.position.y - p.y;
    const d = Math.hypot(dx, dy, dz);
    if (d >= p.r) continue;
    // prioridade: observação pendente < portal < observação já registrada; depois a mais próxima
    const tier = p.obs ? (S.obs.has(p.obs) ? 2 : 0) : 1;
    const key = tier * 1000 + d;
    if (key < bk) { best = p; bk = key; }
  }
  return best;
}
function selectEdge(i) {
  S.selected = i;
  if (region && region.select) region.select(i);
  if (i >= 0 && region && region.name === 'organ') registerObs('vaso');
  updatePanel(true);
}
function pickVessel(ndcX, ndcY) {
  if (!region || region.name !== 'organ') return false;
  ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
  const hit = ray.intersectObjects(region.vesselMeshes, false)[0];
  if (hit) { selectEdge(hit.object.userData.edge); return true; }
  return false;
}
function inspect() {
  if (S.transitioning || !region) return;
  audio.start();
  const p = nearbyPoi();
  if (p && p.portal) {
    if (p.portal === 'organ' && !routeOpen()) {
      toast(S.obs.has('poro') ? 'O poro ainda está contraído: aguarde um ciclo respiratório completo.' : 'Registre primeiro a abertura respiratória observando-a de perto (F).');
      return;
    }
    goTo(p.portal);
    return;
  }
  if (p && p.obs) { registerObs(p.obs); return; }
  if (pickVessel(0, 0)) return;
  toast('Nada ao alcance: aproxime-se de um marcador ou mire um vaso.');
}
function doReturn() {
  if (S.scale === 'cap') goTo('organ', { from: 'cap' });
  else if (S.scale === 'organ') goTo('surface', { from: 'organ' });
}

/* ---------- entrada ---------- */
const keys = new Set();
const joy = { x: 0, y: 0 };
const touchBtn = { up: false, down: false };
on(window, 'keydown', (e) => {
  if (e.target.matches?.('input,select,textarea')) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') { e.preventDefault(); togglePause(); return; }
  if (k === 'f') inspect();
  else if (k === 'r') doReturn();
  else if (k === 'p') setPhoto(!S.photo);
  else if (k === 'm') { S.prefs.muted = !S.prefs.muted; audio.setMuted(S.prefs.muted); syncSettings(); save(); }
  else if (k === 'v') cycleVessel();
  else if (k === 'escape') { if (S.mode === 'contemplativo') setMode('expedicao'); else if (S.photo) setPhoto(false); else closeDialogs(); }
  keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
});
on(window, 'keyup', (e) => keys.delete(e.key.toLowerCase()));
on(window, 'blur', () => { keys.clear(); joy.x = joy.y = 0; });

let drag = null;
on(canvas, 'pointerdown', (e) => {
  audio.start();
  if (S.mode === 'contemplativo') { setMode('expedicao'); return; }
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
});
on(canvas, 'pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const k = e.pointerType === 'touch' ? 0.0048 : 0.0035;
  view.yaw -= (e.clientX - drag.x) * k;
  view.pitch = clamp(view.pitch - (e.clientY - drag.y) * k, -1.4, 1.4);
  drag.x = e.clientX; drag.y = e.clientY;
});
on(canvas, 'pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  if (moved < 6 && performance.now() - drag.t < 350) {
    pickVessel((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  }
  drag = null;
});
on(canvas, 'pointercancel', () => { drag = null; });

// joystick virtual
const joyEl = $('joy'), knob = $('joyKnob');
let joyId = null;
function joyMove(e) {
  const r = joyEl.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2 - 8;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > R) { dx *= R / d; dy *= R / d; }
  joy.x = dx / R; joy.y = dy / R;
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
on(joyEl, 'pointerdown', (e) => { audio.start(); joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
on(joyEl, 'pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = (e) => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
on(joyEl, 'pointerup', joyEnd); on(joyEl, 'pointercancel', joyEnd);
const hold = (id, k) => {
  const el = $(id);
  on(el, 'pointerdown', (e) => { e.preventDefault(); touchBtn[k] = true; });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) on(el, ev, () => { touchBtn[k] = false; });
};
hold('btnUp', 'up'); hold('btnDown', 'down');
on($('btnInspect'), 'click', inspect);
on($('btnReturn'), 'click', doReturn);

/* ---------- movimento ---------- */
const fwd = new THREE.Vector3(), rgt = new THREE.Vector3(), mv = new THREE.Vector3();
let walked = 0;
function updateMove(dt) {
  if (S.transitioning || S.mode === 'contemplativo' || S.debugFree) return;
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - joy.y;
  const r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
  const u = (keys.has('e') || touchBtn.up ? 1 : 0) - (keys.has('q') || touchBtn.down ? 1 : 0);
  const fast = keys.has('shift') ? 2.2 : 1;
  camera.rotation.set(view.pitch, view.yaw, 0);
  const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
  if (S.scale === 'surface') {
    mv.set(-sy * f + cy * r, 0, -cy * f - sy * r);
    if (mv.lengthSq() > 1) mv.normalize();
    const sp = 6 * fast * dt;
    const p = camera.position;
    const tryMove = (nx, nz) => {
      nx = clamp(nx, -100, 100); nz = clamp(nz, -100, 100);
      const dist = Math.hypot(nx - p.x, nz - p.z);
      if (dist < 1e-5) return;
      const h0 = surfaceGround(p.x, p.z, sim.bph), h1 = surfaceGround(nx, nz, sim.bph);
      if ((h1 - h0) / dist > 1.1) return; // encosta íngreme demais
      p.x = nx; p.z = nz; walked += dist;
    };
    tryMove(p.x + mv.x * sp, p.z); tryMove(p.x, p.z + mv.z * sp);
    const bob = S.prefs.bob && !S.prefs.reduceMotion ? Math.sin(walked * 2.2) * 0.05 : 0;
    const gy = surfaceGround(p.x, p.z, sim.bph) + 1.7 + bob;
    p.y += (gy - p.y) * Math.min(1, dt * 14);
  } else {
    fwd.set(-sy * Math.cos(view.pitch), Math.sin(view.pitch), -cy * Math.cos(view.pitch));
    rgt.set(cy, 0, -sy);
    mv.set(0, 0, 0).addScaledVector(fwd, f).addScaledVector(rgt, r);
    mv.y += u;
    if (mv.lengthSq() > 1) mv.normalize();
    const sp = (S.scale === 'organ' ? 8 : 3.5) * fast * dt;
    const p = camera.position;
    p.addScaledVector(mv, sp);
    if (S.scale === 'organ') {
      const k = Math.hypot(p.x / (ORGAN_R.x * 0.9), p.y / (ORGAN_R.y * 0.85), p.z / (ORGAN_R.z * 0.95));
      if (k > 1) p.multiplyScalar(1 / k);
    } else {
      p.x = clamp(p.x, -CAP_BOUND, CAP_BOUND); p.y = clamp(p.y, -CAP_BOUND, CAP_BOUND); p.z = clamp(p.z, -CAP_BOUND, CAP_BOUND);
    }
  }
}

const look = new THREE.Vector3();
function updateContemplative(t) {
  const p = camera.position;
  if (S.scale === 'surface') {
    const c = region.poreCenter, a = t * 0.045, g = surfaceGround(c.x + Math.cos(a) * 46, c.z + Math.sin(a) * 46, sim.bph);
    p.set(c.x + Math.cos(a) * 46, g + 12, c.z + Math.sin(a) * 46);
    look.set(c.x, c.y + 2, c.z);
  } else if (S.scale === 'organ') {
    p.set(Math.sin(t * 0.05) * 12, Math.sin(t * 0.07) * 4, 20 * Math.cos(t * 0.04));
    look.set(0, 0, -14);
  } else {
    p.set(Math.cos(t * 0.06) * 8, Math.sin(t * 0.05) * 3, Math.sin(t * 0.06) * 8);
    look.set(0, 0, 0);
  }
  camera.lookAt(look);
  view.yaw = camera.rotation.y; view.pitch = camera.rotation.x;
  camera.rotation.set(view.pitch, view.yaw, 0);
}

/* ---------- interface ---------- */
function setMode(m) {
  S.mode = m;
  document.body.dataset.mode = m;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  if (m === 'contemplativo') { closeDialogs(); $('panel').classList.remove('open'); toast('Modo contemplativo: toque ou Esc para sair.', 3000); }
}
function setPhoto(on_) { S.photo = on_; document.body.classList.toggle('photo', on_); if (on_) closeDialogs(); }
function togglePause() {
  S.userPaused = !S.userPaused;
  $('btnPause').setAttribute('aria-pressed', String(S.userPaused));
  $('btnPause').textContent = S.userPaused ? '▶ Retomar' : '⏸ Pausar';
  if (S.userPaused) audio.suspend(); else audio.resume();
}
function closeDialogs() { for (const d of document.querySelectorAll('.dialog')) d.hidden = true; }
function openDialog(id) { closeDialogs(); $(id).hidden = false; $(id).querySelector('button,input,select')?.focus(); }
function updateScaleUI() {
  const info = SCALE_INFO[S.scale];
  $('scaleName').textContent = info.name;
  $('scaleSize').textContent = info.size;
  const order = ['surface', 'organ', 'cap'];
  $('trail').textContent = order.slice(0, order.indexOf(S.scale) + 1).map((k) => SCALE_INFO[k].trail).join(' › ');
  document.body.dataset.scale = S.scale;
  $('scaleBar').style.setProperty('--lvl', String(order.indexOf(S.scale)));
  $('btnReturn').hidden = S.scale === 'surface';
}
function cycleVessel() {
  if (S.scale !== 'organ') { toast('Selecione vasos na cavidade do órgão.'); return; }
  selectEdge((S.selected + 1) % EDGES.length);
}

let panelT = 0;
function updatePanel(force) {
  const now = performance.now();
  if (!force && now - panelT < 200) return;
  panelT = now;
  const p = sim.params;
  $('rdPulse').textContent = `${(sim.pulseHz * 60).toFixed(0)} bpm`;
  $('rdResp').textContent = `${(p.breath * 60).toFixed(1)} ciclos/min`;
  $('rdTemp').textContent = `${(34 + p.temp * 6).toFixed(1)} u.f.`;
  $('rdFlow').textContent = sim.flowAvg[0].toFixed(2);
  $('rdBal').textContent = `${sim.balanceError().toExponential(1)} (u)`;
  $('rdCycles').textContent = String(sim.cycles);
  $('meterInsp').style.width = `${(sim.insp * 100).toFixed(0)}%`;
  $('meterPulse').style.width = `${(sim.pulse * 100).toFixed(0)}%`;
  const v = $('vesselInfo');
  if (S.selected >= 0) {
    const e = EDGES[S.selected], f = sim.flowAvg[S.selected];
    v.hidden = false;
    $('vName').textContent = `${e.name} (${e.kind})`;
    $('vDir').textContent = `Sentido: ${NODE_NAMES[f >= 0 ? e.a : e.b]} → ${NODE_NAMES[f >= 0 ? e.b : e.a]}`;
    $('vFlow').textContent = `Vazão ${Math.abs(f).toFixed(2)} u/s`;
    $('vBar').style.width = `${clamp(Math.abs(f) / 45, 0, 1) * 100}%`;
  } else v.hidden = true;
  const d = sim.hypothesisData();
  $('hypoData').textContent = d ? `Retorno venoso medido — inspiração: ${d.ins.toFixed(2)} · expiração: ${d.exp.toFixed(2)}` : 'Coletando amostras de inspiração e expiração…';
  $('hypoBtns').hidden = S.hypo;
  $('hypoDone').hidden = !S.hypo;
}
function syncSliders() {
  for (const k of ['breath', 'circ', 'temp']) $('sl_' + k).value = sim.params[k];
}
for (const k of ['breath', 'circ', 'temp']) {
  const el = $('sl_' + k);
  el.min = LIMITS[k][0]; el.max = LIMITS[k][1]; el.step = 0.005;
  on(el, 'input', () => { sim.setParam(k, el.value); updatePanel(true); save(); });
}
$('hint').hidden = true;
function updateHint() {
  const p = region && !S.transitioning ? nearbyPoi() : null;
  const h = $('hint');
  if (!p || S.mode === 'contemplativo') { h.hidden = true; return; }
  h.hidden = false;
  let txt = p.label;
  if (p.obs && S.obs.has(p.obs)) txt += ' (registrado)';
  if (p.portal === 'organ' && !routeOpen()) txt += ' — poro contraído';
  h.textContent = `${isTouch ? 'Inspecionar' : 'F'}: ${txt}`;
}

/* ---------- configurações, persistência ---------- */
function syncSettings() {
  $('setQuality').value = S.prefs.quality;
  $('setReduce').checked = S.prefs.reduceMotion;
  $('setBob').checked = S.prefs.bob;
  $('setVol').value = S.prefs.volume;
  $('setMute').checked = S.prefs.muted;
  $('btnMute').textContent = S.prefs.muted ? '🔇' : '🔊';
  $('btnMute').setAttribute('aria-pressed', String(S.prefs.muted));
  $('panel').classList.toggle('open', S.prefs.panelOpen && S.mode !== 'contemplativo');
  $('btnPanel').setAttribute('aria-expanded', String(S.prefs.panelOpen));
  document.body.classList.toggle('reduce', S.prefs.reduceMotion);
}
let saveH = 0;
function snapshot() {
  return { schema: 1, prefs: S.prefs, params: sim.params, obs: [...S.obs], hypo: S.hypo, routeOpen: routeOpen(), cycles: sim.cycles, scale: S.scale };
}
function save() {
  clearTimeout(saveH);
  saveH = setTimeout(() => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* armazenamento indisponível */ } }, 600);
}
function validate(d) {
  if (!d || typeof d !== 'object' || d.schema !== 1) return null;
  const out = { prefs: {}, params: {}, obs: [], hypo: !!d.hypo, routeOpen: !!d.routeOpen, scale: ['surface', 'organ', 'cap'].includes(d.scale) ? d.scale : 'surface' };
  const pr = d.prefs || {};
  if (['auto', ...QUALITY_ORDER].includes(pr.quality)) out.prefs.quality = pr.quality;
  for (const k of ['reduceMotion', 'bob', 'muted', 'panelOpen']) if (typeof pr[k] === 'boolean') out.prefs[k] = pr[k];
  if (typeof pr.volume === 'number') out.prefs.volume = clamp(pr.volume, 0, 1);
  const pa = d.params || {};
  for (const k of Object.keys(LIMITS)) if (typeof pa[k] === 'number' && isFinite(pa[k])) out.params[k] = clamp(pa[k], ...LIMITS[k]);
  out.obs = (Array.isArray(d.obs) ? d.obs : []).filter((x) => OBS.some((o) => o.id === x));
  return out;
}
function applyLoaded(v) {
  Object.assign(S.prefs, v.prefs);
  for (const k in v.params) sim.setParam(k, v.params[k]);
  S.obs = new Set(v.obs); S.hypo = v.hypo; S.poreBph = v.obs.includes('poro') ? (v.routeOpen ? -Infinity : sim.bph) : null;
  doneAnnounced = expeditionDone();
}
function load() {
  try {
    const v = validate(JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'));
    if (v) { applyLoaded(v); return v; }
  } catch (e) { /* ignora estado inválido */ }
  return null;
}
async function resetAll() {
  if (!confirm('Reiniciar a expedição? O diário e os ajustes serão apagados.')) return;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
  sim.reset();
  hookSim();
  S.obs = new Set(); S.hypo = false; S.poreBph = null; S.returns = {}; S.selected = -1; doneAnnounced = false;
  S.prefs = { ...S.prefs, quality: 'auto', bob: true, volume: 0.6, muted: false };
  syncSliders(); syncSettings(); renderDiary(); updatePanel(true);
  S.scale = 'x'; region && teardownRegion();
  await goTo('surface');
  toast('Expedição reiniciada.');
}
function exportDiary() {
  const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'diario-deus-adormecido.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
on($('fileImport'), 'change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const v = validate(JSON.parse(await f.text()));
    if (!v) throw new Error('esquema');
    applyLoaded(v);
    syncSliders(); syncSettings(); renderDiary(); updatePanel(true); applyQuality(); save();
    toast('Diário importado.');
  } catch (err) { toast('Arquivo inválido: esperado diário Sangi3D, schema 1.'); }
});

/* ---------- qualidade ---------- */
function applyQuality(force) {
  const k = currentQualityKey();
  if (!force && k === qualityKey && region) { resize(); return; }
  qualityKey = k;
  resize();
  if (region && !S.transitioning) {
    const keepName = S.scale;
    teardownRegion();
    region = buildRegion(keepName);
  }
}
const ft = new Float32Array(90);
let ftI = 0, ftN = 0, qCool = 0, lowSince = 0;
function autoQuality(dtMs, now) {
  ft[ftI = (ftI + 1) % ft.length] = dtMs; ftN = Math.min(ft.length, ftN + 1);
  if (S.prefs.quality !== 'auto' || ftN < 60 || now < qCool || S.transitioning || document.hidden) return;
  let s = 0; for (let i = 0; i < ftN; i++) s += ft[i];
  const avg = s / ftN, limit = isTouch ? 36 : 22;
  if (avg > limit && autoLevel > 0) { autoLevel--; qCool = now + 6000; ftN = 0; applyQuality(); toast(`Qualidade adaptada: ${Q().label}`, 2200); }
  else if (avg < limit * 0.5 && autoLevel < 2) {
    lowSince = lowSince || now;
    if (now - lowSince > 9000) { autoLevel++; qCool = now + 6000; ftN = 0; lowSince = 0; applyQuality(); }
  } else lowSince = 0;
}

/* ---------- ciclo de vida ---------- */
function hookSim() {
  sim.onPulse = () => audio.thump();
  sim.onCycle = () => { renderDiary(); };
}
const isPaused = () => S.userPaused || window.__SANGI_PAUSED__ || document.hidden || S.lost;
let rafId = 0, last = performance.now(), acc = 0, clock = 0, frames = 0, fpsT = performance.now(), fps = 0;
function frame(now) {
  rafId = requestAnimationFrame(frame);
  if (S.disposed) return;
  const rawDt = (now - last) / 1000;
  last = now;
  if (isPaused()) { return; }
  const dt = Math.min(0.1, rawDt);
  acc += dt;
  let steps = 0;
  while (acc >= DT && steps++ < 5) { sim.step(DT); acc -= DT; }
  if (steps) audio.update(sim.insp, sim.pulse);
  uniforms.uPhase.value = sim.bph;
  clock += dt;
  if (region && !S.transitioning) {
    if (S.mode === 'contemplativo') updateContemplative(clock); else { updateMove(dt); camera.rotation.set(view.pitch, view.yaw, 0); }
    region.update(sim, dt, clock, camera);
    updateHint();
  }
  updatePanel();
  renderer.render(scene, camera);
  frames++;
  if (now - fpsT > 1000) { fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now; }
  autoQuality(rawDt * 1000, now);
}

function dispose() {
  if (S.disposed) return;
  S.disposed = true;
  cancelAnimationFrame(rafId);
  ac.abort();
  clearTimeout(saveH);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* noop */ }
  teardownRegion();
  audio.dispose();
  renderer.dispose();
  renderer.forceContextLoss?.();
}

on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); S.lost = true; $('lost').hidden = false; });
on(canvas, 'webglcontextrestored', () => {
  S.lost = false; $('lost').hidden = true;
  const n = S.scale; teardownRegion(); region = buildRegion(n); resize();
});
on(window, 'resize', resize);
on(window, 'orientationchange', () => setTimeout(resize, 200));
on(window, 'pagehide', (e) => { if (!e.persisted) dispose(); });
on(document, 'visibilitychange', () => { if (document.hidden) audio.suspend(); else if (!S.userPaused) { audio.resume(); last = performance.now(); } });
on(window, 'sangi:pause', () => audio.suspend());
on(window, 'sangi:resume', () => { last = performance.now(); if (!S.userPaused) audio.resume(); });
on(window, 'sangi:mute', () => audio._apply());
on(window, 'sangi:reset', () => { S.userPaused = false; resetAll(); });
on(window, 'sangi:quality', (e) => {
  const q = e.detail && e.detail.quality, m = { low: 'economico', medium: 'equilibrado', high: 'alto', ultra: 'cinematografico' };
  const k = QUALITY_ORDER.includes(q) ? q : m[q];
  if (k) { S.prefs.quality = k; syncSettings(); applyQuality(); }
});
on(window, 'sangi:dispose', dispose);

/* ---------- UI wiring ---------- */
for (const b of document.querySelectorAll('[data-mode]')) on(b, 'click', () => setMode(b.dataset.mode));
on($('btnPanel'), 'click', () => { S.prefs.panelOpen = !S.prefs.panelOpen; syncSettings(); save(); });
on($('btnDiary'), 'click', () => openDialog('diary'));
on($('btnSettings'), 'click', () => openDialog('settings'));
on($('btnPhoto'), 'click', () => setPhoto(true));
on($('btnPhotoExit'), 'click', () => setPhoto(false));
on($('btnShot'), 'click', () => {
  renderer.render(scene, camera);
  canvas.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = `deus-adormecido-${S.scale}.png`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
});
on($('btnPause'), 'click', togglePause);
on($('btnMute'), 'click', () => { S.prefs.muted = !S.prefs.muted; audio.start(); audio.setMuted(S.prefs.muted); syncSettings(); save(); });
on($('btnVessel'), 'click', cycleVessel);
on($('hypoIns'), 'click', () => answerHypothesis('ins'));
on($('hypoExp'), 'click', () => answerHypothesis('exp'));
for (const b of document.querySelectorAll('[data-close]')) on(b, 'click', closeDialogs);
on($('setQuality'), 'change', (e) => { S.prefs.quality = e.target.value; applyQuality(true); save(); });
on($('setReduce'), 'change', (e) => { S.prefs.reduceMotion = e.target.checked; S.fade = e.target.checked ? 150 : 450; syncSettings(); save(); });
on($('setBob'), 'change', (e) => { S.prefs.bob = e.target.checked; save(); });
on($('setVol'), 'input', (e) => { S.prefs.volume = +e.target.value; audio.start(); audio.setVolume(S.prefs.volume); save(); });
on($('setMute'), 'change', (e) => { S.prefs.muted = e.target.checked; audio.setMuted(S.prefs.muted); syncSettings(); save(); });
on($('btnReset'), 'click', resetAll);
on($('btnExport'), 'click', exportDiary);
on($('btnImport'), 'click', () => $('fileImport').click());
on($('btnExport2'), 'click', exportDiary);

// bússola
function updateCompass() { $('compassNeedle').style.transform = `rotate(${(-view.yaw * 180) / Math.PI}deg)`; }
setInterval(updateCompass, 120);

/* ---------- diagnóstico para QA ---------- */
async function stress(n, fast = true) {
  const before = { ...renderer.info.memory };
  const old = S.fade; if (fast) S.fade = 30;
  for (let i = 0; i < n; i++) {
    await goTo('organ'); await goTo('cap'); await goTo('organ', { from: 'cap' }); await goTo('surface', { from: 'organ' });
  }
  S.fade = old;
  return { before, after: { ...renderer.info.memory } };
}
window.atlasDiagnostics = () => ({
  scale: S.scale, mode: S.mode, quality: qualityKey, fps: +fps.toFixed(1), obs: [...S.obs], hypo: S.hypo, routeOpen: routeOpen(), cycles: sim.cycles,
  triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, memory: { ...renderer.info.memory },
  balanceError: sim.balanceError(), flows: Array.from(sim.flowAvg), insp: sim.insp, pulse: sim.pulse, camera: camera.position.toArray(),
});
window.atlas = { sim, S, goTo, stress, registerObs, inspect, selectEdge, setMode, camera, view, answerHypothesis, region: () => region, OBS };

/* ---------- início ---------- */
const loaded = load();
hookSim();
if (loaded) for (const k in loaded.params) sim.setParam(k, loaded.params[k]);
S.fade = S.prefs.reduceMotion ? 150 : 450;
syncSettings(); syncSliders(); renderDiary(); updatePanel(true); setMode('expedicao');
qualityKey = currentQualityKey();
resize();
audio.setVolume(S.prefs.volume); audio.setMuted(S.prefs.muted);
S.scale = 'surface';
region = buildRegion('surface');
placeCamera('surface');
updateScaleUI();
$('loading').hidden = true;
rafId = requestAnimationFrame(frame);
