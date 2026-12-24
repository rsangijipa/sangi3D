import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { QUALITY, ORDER, FLAME, ZONES, NIVEL, SHADOW_EVERY } from './config.js';
import { Air } from './air.js';
import { FlameSim } from './flameSim.js';
import { makeFlameUniforms, makeFlameMesh, makeSlice } from './flameRender.js';
import { Smoke } from './smoke.js';
import { buildLab, updateVane, drawVane, Tracers, BENCH_R } from './lab.js';
import { Post } from './post.js';
import { Rig, VIEWS } from './rig.js';
import { tempField, profileR } from './thermalModel.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const canvas = $('#gl');
const fail = (msg) => { const l = $('#loading'); l.hidden = false; l.textContent = msg; };
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { fail('Este laboratório precisa de WebGL 2. Ative a aceleração gráfica ou use outro navegador.'); throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = NIVEL === 'leve' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
let qAuto = true, qName = { leve: 'baixa', medio: 'media', ultra: 'ultra' }[NIVEL] || (small ? 'media' : 'alta'), q = QUALITY[qName];
let qCeil = { leve: 0, medio: 1, ultra: 3 }[NIVEL] ?? (small ? 1 : 2); // teto da qualidade automática

const state = { mode: 0, tool: 'mover', speed: 1, paused: false, bundle: false, extended: true, amb: .3, aperture: .45, autoFocus: true, focusPoint: new THREE.Vector3(), exposure: 1, calm: reducedMQ.matches, canBlow: true, tracers: false, selected: null, realPuff: false };

// ---------- cena ----------
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x030405);
const fx = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .3, 600);
const rig = new Rig(camera);
const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(), envRT = pmrem.fromScene(room, .05);
scene.environment = envRT.texture; pmrem.dispose();
const lab = buildLab(scene, q);
const hemi = new THREE.HemisphereLight(0x8fa6c4, 0x140f0a, .3); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x7f9cc8, .06); moon.position.set(-30, 50, 40); scene.add(moon);
const flameLights = [0.27, 0.5, 0.76].map((u) => {
  const l = new THREE.PointLight(0xff9a45, 100, 0, 2); l.userData.u = u;
  l.shadow.camera.near = .35; l.shadow.camera.far = 130; l.shadow.bias = -.0025; l.shadow.normalBias = .045; l.shadow.radius = 3;
  l.shadow.camera.layers.set(0); scene.add(l); return l;
});

const uni = makeFlameUniforms();
let flame, proxy;
function makeFlames() {
  for (const m of [flame, proxy]) if (m) { m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); }
  flame = makeFlameMesh(uni, q.steps, true); fx.add(flame);
  proxy = makeFlameMesh(uni, 28, false); scene.add(proxy);
}
makeFlames();
const slice = makeSlice(uni); fx.add(slice);
const smoke = new Smoke(uni); fx.add(smoke.points);
const tracers = new Tracers(); scene.add(tracers.mesh);
const air = new Air(), sim = new FlameSim();
const post = new Post(renderer, q);

// ---------- qualidade ----------
function applyShadows() {
  const n = state.extended ? q.lights : 1;
  flameLights.forEach((l, i) => {
    const on = n === 3 ? true : i === 1; l.visible = on; l.castShadow = on;
    if (l.shadow.mapSize.x !== q.shadow) { l.shadow.mapSize.set(q.shadow, q.shadow); l.shadow.map?.dispose(); l.shadow.map = null; }
    l.shadow.radius = state.extended ? 4 : 1;
  });
  $('#nSrc').textContent = !state.extended ? 'Uma fonte quase sem tamanho: bordas de sombra mais duras. É útil para comparar.'
    : q.lights === 3 ? 'Três luzes ao longo do eixo da chama: a penumbra vertical vem do comprimento da fonte.'
      : 'Nesta qualidade há uma luz com bordas filtradas (penumbra aproximada). Em Alta são três luzes ao longo da chama.';
}
function resize(forceRatio) {
  const w = innerWidth, h = innerHeight;
  let ratio = forceRatio || Math.min(devicePixelRatio || 1, q.dpr);
  ratio = Math.min(ratio, Math.sqrt((forceRatio ? 5.5e6 : q.maxPx || 3.2e6) / (w * h)));
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  const bw = Math.floor(w * ratio), bh = Math.floor(h * ratio);
  post.setSize(bw, bh, q); camera.aspect = w / h; camera.updateProjectionMatrix();
  rig.fit = w / h < 1 ? Math.min(1.7, 0.95 / Math.sqrt(w / h)) : 1;
}
function setQuality(name) {
  qName = name; q = QUALITY[name];
  makeFlames(); smoke.cap = q.smoke; smoke.n = Math.min(smoke.n, q.smoke); history.length = 0;
  lab.mirror.getRenderTarget().setSize(q.mirror, Math.round(q.mirror * 1.42));
  lab.cubeRT.setSize(q.cube, q.cube); cubeDirty = true;
  smokeDetail(); applyShadows(); resize(); updateRewind();
}
function smokeDetail() { const u = smoke.mat.uniforms, hi = qName === 'ultra'; u.uFine.value = hi ? .75 : 1; u.uDens.value = hi ? .65 : 1; }

// ---------- histórico (câmera lenta com rebobinagem) ----------
const history = []; const HDT = 1 / 90, HMAX = 360; let hAcc = 0, scrub = 0;
function record() { history.push({ sim: sim.snapshot(), air: air.snapshot(), smoke: smoke.snapshot(), vane: { ...lab.vaneState } }); if (history.length > HMAX) history.shift(); }
function restore(i) { const s = history[i]; if (!s) return; sim.restore(s.sim); air.restore(s.air); smoke.restore(s.smoke); Object.assign(lab.vaneState, s.vane); }
function advance(dt) {
  let left = dt;
  while (left > 1e-7) {
    const h = Math.min(left, 1 / 120); left -= h;
    const w = air.step(h); sim.step(h, w, state.canBlow); smoke.step(h, sim, air); updateVane(lab, h, w); tracers.update(h, w);
    hAcc += h; if (hAcc >= HDT) { hAcc %= HDT; record(); }
  }
}
function updateRewind() {
  const s = $('#sRew'); s.max = Math.max(0, history.length - 1); if (!scrub) s.value = s.max;
  const back = (history.length - 1 - +s.value) * HDT;
  $('#oRew').textContent = back < .005 ? 'agora' : `−${back.toFixed(2)} s simulados`;
}
function setPaused(p) {
  if (!p && scrub) { history.length = +$('#sRew').value + 1; scrub = 0; }
  state.paused = p; $('#bPause').textContent = p ? 'Retomar' : 'Pausar'; $('#bPause').setAttribute('aria-pressed', p); syncTime(); updateRewind();
}
function setSpeed(v) {
  if (state.bundle && !state.realPuff && v > .25) { v = .25; hint('No feixe, o tempo real fica bloqueado para evitar cintilação rápida. A opção está no painel Tempo.'); }
  state.speed = v; setPaused(false);
}
function syncTime() {
  const label = state.paused ? 'pausa' : state.speed === 1 ? '1×' : state.speed === .25 ? '¼×' : state.speed === .1 ? '1/10×' : '1/30×';
  $('#chipTime').textContent = label;
  $$('[data-speed]').forEach(b => b.setAttribute('aria-pressed', !state.paused && +b.dataset.speed === state.speed));
}

// ---------- desfazer ----------
const undo = [];
function capture() {
  return {
    items: lab.items.map(i => [i.position.x, i.position.z, i.rotation.y]), probe: lab.probe.position.toArray(),
    nozzle: { ...air.nozzle }, drift: air.drift, bundle: state.bundle, extended: state.extended, amb: state.amb, canBlow: state.canBlow
  };
}
function pushUndo(snap = capture()) { undo.push(snap); if (undo.length > 40) undo.shift(); $('#bUndo').disabled = false; }
function applyUndo() {
  const s = undo.pop(); if (!s) return;
  s.items.forEach(([x, z, r], i) => { lab.items[i].position.set(x, 0, z); lab.items[i].rotation.y = r; });
  lab.probe.position.fromArray(s.probe); Object.assign(air.nozzle, s.nozzle); air.drift = s.drift;
  state.extended = s.extended; state.amb = s.amb; state.canBlow = s.canBlow; setBundle(s.bundle);
  applyShadows(); syncControls(); cubeDirty = true; $('#bUndo').disabled = !undo.length;
}
function setBundle(on) {
  state.bundle = on; sim.bundle = on; lab.extraWicks.visible = on;
  if (on && !state.realPuff && state.speed > .1) { state.speed = .1; syncTime(); hint('Feixe em 1/10×: a oscilação de cerca de 10 Hz aparece como 1 ciclo por segundo.'); }
}

// ---------- objetos ----------
function placeNozzle() {
  const a = air.nozzle.angle; lab.blower.position.set(Math.cos(a) * 15, 0, Math.sin(a) * 15); lab.blower.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
}
function constrain(item, x, z) { // contato: sem atravessar a vela, outros objetos ou a borda
  const R = item.userData.item.radius;
  for (let k = 0; k < 6; k++) {
    const obstacles = [[0, 0, 3.3], [lab.blower.position.x, lab.blower.position.z, 2.2], ...lab.items.filter(o => o !== item).map(o => [o.position.x, o.position.z, o.userData.item.radius])];
    for (const [ox, oz, or] of obstacles) { const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz) || .001, min = R + or; if (d < min) { x = ox + dx / d * min; z = oz + dz / d * min; } }
    const d = Math.hypot(x, z), max = BENCH_R - R * .6; if (d > max) { x *= max / d; z *= max / d; }
  }
  item.position.x = x; item.position.z = z; cubeDirty = true;
}
function select(item) { state.selected = item; $('#selObj').value = item ? item.userData.item.id : ''; }
function rotateSelected(a) { if (!state.selected) return hint('Escolha um objeto primeiro.'); pushUndo(); state.selected.rotation.y += a; cubeDirty = true; }
function nudge(dx, dz) { if (!state.selected) return hint('Escolha um objeto primeiro.'); pushUndo(); constrain(state.selected, state.selected.position.x + dx, state.selected.position.z + dz); }

// ---------- ações ----------
function blowOnce() {
  if (state.paused) setPaused(false);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  air.gust(right.x, right.z, state.canBlow ? 2.35 : 1.15, .42);
}
function toggleLit() { if (state.paused) setPaused(false); if (sim.alive) sim.extinguish(); else sim.ignite(); }
function resetAll() {
  air.reset(); sim.reset(); smoke.clear(); history.length = 0; undo.length = 0; scrub = 0; $('#bUndo').disabled = true;
  Object.assign(lab.vaneState, { x: 0, z: 0, vx: 0, vz: 0 });
  lab.items.forEach(i => { const [x, z, r] = i.userData.item.home; i.position.set(x, 0, z); i.rotation.y = r; });
  lab.probe.position.set(3.3, 10.2, 1.2);
  Object.assign(state, { speed: 1, extended: true, amb: .3, aperture: .45, autoFocus: true, exposure: 1, canBlow: true, tracers: false, realPuff: false });
  setBundle(false); select(null); applyShadows(); setPaused(false); setView('macro'); setMode(0); syncControls(); cubeDirty = true;
}
function setView(id) { const v = rig.view(id); state.aperture = v.ap; state.autoFocus = true; $('#sAp').value = v.ap * 100; $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === id)); }
function setMode(m) {
  state.mode = m; $$('[data-mode]').forEach(b => b.setAttribute('aria-checked', +b.dataset.mode === m));
  slice.visible = m > 0; uni.uMode.value = m;
  $('#legend').hidden = m === 0; $('#legend').classList.toggle('mini', m === 2); $('#legTherm').hidden = m !== 1;
  $('#legText').textContent = ['', 'Corte vertical pelo eixo. Cores e isotermas a cada 200 °C vêm de um modelo interpolado.', 'Regiões em um corte vertical. Os limites reais são graduais e as temperaturas citadas variam entre fontes.', 'Realça variações horizontais de densidade do ar. A pluma invisível continua muito acima da chama.'][m];
  if ((m === 1 || m === 2) && rig.goal.dist < 24 && rig.goal.dist > 14) { rig.goal.t.set(0, 10.3, 0); rig.goal.dist = 26; rig.goal.el = .08; }
  if (m === 3 && rig.goal.dist < 34) { rig.goal.t.set(0, 15.5, 0); rig.goal.dist = 46; rig.goal.el = .05; }
}
const TITLES = { ar: 'Correntes de ar', tempo: 'Tempo', luz: 'Luz e sombra', optica: 'Óptica e conforto' };
function openPanel(id) {
  const p = $('#panel'), same = !p.hidden && p.dataset.open === id;
  p.hidden = same; p.dataset.open = same ? '' : id; $('#ptitle').textContent = TITLES[id];
  $$('[data-panel]').forEach(d => d.hidden = d.dataset.panel !== id);
  $$('[data-tab]').forEach(b => b.setAttribute('aria-pressed', !same && b.dataset.tab === id));
}
function setTool(t) { state.tool = t; canvas.classList.toggle('blow', t === 'soprar'); $$('[data-tool]').forEach(b => b.setAttribute('aria-checked', b.dataset.tool === t)); hint(t === 'soprar' ? 'Arraste pelo ar perto da chama: a direção e a velocidade do gesto criam a corrente.' : 'Arraste objetos, o soprador ou o termopar. No vazio, o arrasto move a câmera.'); }
let hintTimer;
function hint(t) { $('#hint').textContent = t; clearTimeout(hintTimer); hintTimer = setTimeout(() => $('#hint').textContent = '', 7000); }
function observe(on) { $('#ui').hidden = on; $('#bShow').hidden = !on; $('#tags').hidden = on; canvas.focus(); }

function syncControls() {
  const s = Math.round(air.nozzle.strength * 100); $('#sStr').value = s; $('#oStr').textContent = s ? s + ' / 150' : 'desligado';
  const a = Math.round(((air.nozzle.angle * 180 / Math.PI) % 360 + 360) % 360); $('#sAng').value = a; $('#oAng').textContent = a + '°';
  $$('[data-air]').forEach(b => b.setAttribute('aria-pressed', b.dataset.air === air.nozzle.mode));
  $('#sDrift').value = Math.round(air.drift * 100); $('#cTr').checked = state.tracers; tracers.mesh.visible = state.tracers; $('#cBlow').checked = state.canBlow;
  $('#cBundle').checked = state.bundle; $('#cReal').checked = state.realPuff; $('#sAmb').value = state.amb * 100;
  $$('[data-src]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.src === 'ext') === state.extended));
  $('#sAp').value = state.aperture * 100; $('#sExp').value = state.exposure * 100; $('#cCalm').checked = state.calm;
  placeNozzle(); syncTime();
}
// eventos de interface
$$('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
$$('[data-mode]').forEach(b => b.onclick = () => setMode(+b.dataset.mode));
$$('[data-tab]').forEach(b => b.onclick = () => openPanel(b.dataset.tab));
$('#pclose').onclick = () => openPanel($('#panel').dataset.open);
$$('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
$$('[data-speed]').forEach(b => b.onclick = () => setSpeed(+b.dataset.speed));
$$('[data-air]').forEach(b => b.onclick = () => { pushUndo(); air.nozzle.mode = b.dataset.air; if (!air.nozzle.strength) air.nozzle.strength = .6; syncControls(); });
$$('[data-src]').forEach(b => b.onclick = () => { pushUndo(); state.extended = b.dataset.src === 'ext'; applyShadows(); syncControls(); });
$$('[data-nudge]').forEach(b => b.onclick = () => { const [x, z] = b.dataset.nudge.split(',').map(Number); nudge(x, z); });
let gesture = new Set();
function slider(id, fn, undoable = true) { const el = $(id); el.addEventListener('input', () => { if (undoable && !gesture.has(id)) { pushUndo(); gesture.add(id); } fn(+el.value); syncControls(); }); el.addEventListener('change', () => gesture.delete(id)); }
slider('#sStr', v => air.nozzle.strength = v / 100); slider('#sAng', v => air.nozzle.angle = v * Math.PI / 180);
slider('#sDrift', v => air.drift = v / 100); slider('#sAmb', v => state.amb = v / 100);
slider('#sAp', v => state.aperture = v / 100, false); slider('#sExp', v => state.exposure = v / 100, false);
$('#sRew').addEventListener('input', () => { if (!state.paused) { const v = $('#sRew').value; setPaused(true); $('#sRew').value = v; } scrub = 1; restore(+$('#sRew').value); updateRewind(); });
$('#cTr').onchange = e => { state.tracers = e.target.checked; syncControls(); };
$('#cBlow').onchange = e => { pushUndo(); state.canBlow = e.target.checked; };
$('#cBundle').onchange = e => { pushUndo(); setBundle(e.target.checked); setPaused(false); };
$('#cReal').onchange = e => { state.realPuff = e.target.checked; if (!state.realPuff && state.bundle && state.speed > .25) setSpeed(.1); };
$('#cCalm').onchange = e => { state.calm = e.target.checked; };
reducedMQ.addEventListener?.('change', e => { state.calm = e.matches; syncControls(); });
$('#selQ').onchange = e => { qAuto = e.target.value === 'auto'; if (!qAuto) setQuality(e.target.value); };
lab.items.forEach(i => $('#selObj').add(new Option(i.userData.item.nome, i.userData.item.id)));
$('#selObj').onchange = e => select(lab.items.find(i => i.userData.item.id === e.target.value) || null);
$('#rotL').onclick = () => rotateSelected(.2); $('#rotR').onclick = () => rotateSelected(-.2);
$('#bFocus').onclick = () => { state.autoFocus = true; $('#nFocus').textContent = 'Foco na chama.'; };
$('#bPause').onclick = () => setPaused(!state.paused);
function stepFrame() { if (!state.paused) setPaused(true); if (scrub) { history.length = +$('#sRew').value + 1; scrub = 0; } advance(1 / 90); updateRewind(); }
$('#bStep').onclick = stepFrame;
$('#bPuff').onclick = blowOnce; $('#bLit').onclick = toggleLit; $('#bUndo').onclick = applyUndo; $('#bReset').onclick = resetAll;
$('#bHide').onclick = () => observe(true); $('#bShow').onclick = () => observe(false);
$('#bInfo').onclick = () => $('#dInfo').showModal();
$$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

// ---------- ponteiro: manipulação direta ----------
const ray = new THREE.Raycaster(); ray.layers.set(0);
const ndc = new THREE.Vector2(), plane = new THREE.Plane(), P = new THREE.Vector3(), V = new THREE.Vector3();
const pointers = new Map(); let drag = null, pinch = null, lastTap = 0;
function setRay(e) { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function ancestor(o, test) { while (o) { if (test(o)) return o; o = o.parent; } return null; }
function pick() {
  const targets = [lab.probe, lab.blower, ...lab.items];
  const hits = ray.intersectObjects(targets, true);
  for (const h of hits) {
    if (ancestor(h.object, o => o === lab.probe)) return { type: 'probe', point: h.point };
    if (ancestor(h.object, o => o === lab.blower)) return { type: 'blower', point: h.point };
    const it = ancestor(h.object, o => o.userData.item); if (it) return { type: 'item', item: it, point: h.point };
  }
  return null;
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus({ preventScroll: true }); try { canvas.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; return; }
  setRay(e);
  const now = performance.now(), dbl = now - lastTap < 300; lastTap = now;
  if (dbl) { const h = ray.intersectObjects(scene.children, true).find(h => h.object.visible && h.object.material?.visible !== false); if (h) { state.focusPoint.copy(h.point); state.autoFocus = false; state.aperture = Math.max(state.aperture, .35); syncControls(); hint('Plano de foco movido. Use "Focar na chama" para voltar.'); } }
  if (e.button === 1 || e.button === 2 || e.shiftKey) { drag = { type: 'pan' }; return; }
  if (state.tool === 'soprar') { drag = { type: 'wind', t: performance.now() }; return; }
  const hit = pick();
  if (!hit) {
    // clicar no pavio apagado reacende
    if (!sim.alive) { V.set(0, FLAME.baseY + .6, 0); if (ray.ray.distanceToPoint(V) < 1.2) { toggleLit(); return; } }
    drag = { type: 'orbit' }; return;
  }
  drag = { type: hit.type, item: hit.item, before: capture(), moved: false };
  if (hit.type === 'item') { select(hit.item); plane.set(new THREE.Vector3(0, 1, 0), -hit.point.y); drag.h = hit.point.y; drag.off = hit.item.position.clone().sub(hit.point); hint(hit.item.userData.item.nome + ' · arraste; Q e E giram'); }
  if (hit.type === 'blower') { drag.h = 9.2; if (!air.nozzle.strength) { air.nozzle.strength = .55; syncControls(); } hint('Arraste o soprador ao redor da vela. A intensidade fica no painel Ar.'); }
  if (hit.type === 'probe') { // a sonda se move no plano que passa pelo eixo da chama, para "entrar" nela de fato
    camera.getWorldDirection(V); V.y = 0; V.normalize(); drag.normal = V.clone();
    const bead = lab.probe.position.clone().project(camera); drag.screen = [(bead.x + 1) / 2 * innerWidth - e.clientX, (1 - bead.y) / 2 * innerHeight - e.clientY];
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2 && pinch) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; rig.zoom(pinch.d / Math.max(d, 1)); rig.pan(mx - pinch.mx, my - pinch.my); pinch = { d, mx, my }; return; }
  if (!drag) return;
  if (dx || dy) drag.moved = true;
  if (drag.type === 'orbit') rig.orbit(dx * .006, dy * .004);
  else if (drag.type === 'pan') rig.pan(dx, dy);
  else if (drag.type === 'wind') {
    const now = performance.now(), el = Math.max(12, now - drag.t); if (now - drag.t < 32) { drag.ax = (drag.ax || 0) + dx; drag.ay = (drag.ay || 0) + dy; return; }
    const gx = (drag.ax || 0) + dx, gy = (drag.ay || 0) + dy; drag.ax = drag.ay = 0; drag.t = now;
    // quanto mais perto da chama na tela, maior o efeito
    sim.axis(.5, V).project(camera); const fxp = (V.x + 1) / 2 * innerWidth, fyp = (1 - V.y) / 2 * innerHeight;
    const near = Math.exp(-Math.pow(Math.hypot(e.clientX - fxp, e.clientY - fyp) / (Math.min(innerWidth, innerHeight) * .3), 2));
    const speed = Math.hypot(gx, gy) / el, power = Math.min(1.25, speed * .34) * near;
    if (power > .02) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      const L = Math.hypot(gx, gy) || 1, wx = right.x * gx / L - fwd.x * gy / L * .7, wz = right.z * gx / L - fwd.z * gy / L * .7;
      air.gust(wx, wz, power, .22); if (state.paused) setPaused(false);
    }
  } else {
    setRay(drag.type === 'probe' ? { clientX: e.clientX + drag.screen[0], clientY: e.clientY + drag.screen[1] } : e);
    if (drag.type === 'probe') { if (!drag.moved) return; sim.axis(0.5, V); plane.setFromNormalAndCoplanarPoint(drag.normal, V); if (ray.ray.intersectPlane(plane, P)) { lab.probe.position.set(THREE.MathUtils.clamp(P.x, -12, 12), THREE.MathUtils.clamp(P.y, FLAME.baseY - .3, 22), THREE.MathUtils.clamp(P.z, -12, 12)); } }
    else { plane.set(new THREE.Vector3(0, 1, 0), -drag.h); if (!ray.ray.intersectPlane(plane, P)) return; if (drag.type === 'item') constrain(drag.item, P.x + drag.off.x, P.z + drag.off.z); else { air.nozzle.angle = (Math.atan2(P.z, P.x) + Math.PI * 2) % (Math.PI * 2); syncControls(); } }
  }
});
function release(e) { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (drag?.before && drag.moved) pushUndo(drag.before); drag = null; }
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * .0013)); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select,dialog')) return;
  const k = e.key.toLowerCase();
  if (e.target.closest?.('button') && (k === ' ' || k === 'enter')) return;
  if (k === ' ') { e.preventDefault(); setPaused(!state.paused); }
  else if (k === '.') stepFrame();
  else if ('1234'.includes(k)) setMode(+k - 1);
  else if (k === 'b') blowOnce();
  else if (k === 'r') toggleLit();
  else if (k === 'm') setTool(state.tool === 'mover' ? 'soprar' : 'mover');
  else if (k === 'h') observe(!$('#ui').hidden);
  else if (k === 'p') takePhoto();
  else if (k === 'z') applyUndo();
  else if (k === 'f') state.autoFocus = true;
  else if (k === 'q') rotateSelected(.2);
  else if (k === 'e') rotateSelected(-.2);
  else if (k === '+' || k === '=') rig.zoom(.88);
  else if (k === '-') rig.zoom(1.14);
  else if (k === 'escape') { if ($('#ui').hidden) observe(false); else if (!$('#panel').hidden) openPanel($('#panel').dataset.open); }
  else if (k.startsWith('arrow')) { e.preventDefault(); const x = k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0, y = k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0; if (e.shiftKey && state.selected) nudge(x, y); else rig.orbit(-x * .12, -y * .08); }
});

// ---------- instrumentos ----------
let probeT = 25, cubeDirty = true;
const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), occ = new THREE.Raycaster();
function probeTarget() {
  const p = lab.probe.position, u = (p.y - FLAME.baseY) / sim.H; sim.axis(Math.max(0, u), A);
  if (u > 1.5) { A.x += A.x * (u - 1.5) * .7; A.z += A.z * (u - 1.5) * .7; }
  const r = Math.hypot(p.x - A.x, p.z - A.z); return 25 + (tempField(u, r, profileR(u) * sim.W) - 25) * sim.lit;
}
function luxReading() {
  lab.luxFace.getWorldPosition(A); N.set(0, 0, 1).transformDirection(lab.luxFace.matrixWorld);
  const samples = state.extended ? [.27, .5, .76] : [.5]; let E = 0, blocked = 0;
  for (const u of samples) {
    sim.axis(u, B); const dir = B.clone().sub(A), d = dir.length(); dir.normalize();
    occ.set(A, dir); occ.far = d - .4; occ.near = .05;
    const hit = occ.intersectObjects(lab.items.filter(i => i !== lab.lux), true).some(h => h.object.material !== undefined && h.object.visible && !h.object.isReflector);
    if (hit) blocked++; else E += Math.max(0, N.dot(dir)) / Math.pow(d / 100, 2) / samples.length;
  }
  return { E: E * sim.intensity, d: A.distanceTo(sim.axis(.5, B)), shade: blocked / samples.length };
}
function placeTag(el, world, dx = 14, dy = -14) {
  V.copy(world).project(camera);
  const vis = V.z < 1 && Math.abs(V.x) < 1.02 && Math.abs(V.y) < 1.02;
  el.style.display = vis ? '' : 'none'; if (!vis) return;
  const x = Math.min(innerWidth - el.offsetWidth - 6, Math.max(6, (V.x + 1) / 2 * innerWidth + dx)), y = Math.min(innerHeight - 40, Math.max(6, (1 - V.y) / 2 * innerHeight + dy));
  el.style.transform = `translate(${x}px,${y}px)`; el._x = x; el._y = y;
}
const zoneTags = ZONES.map(z => { const d = document.createElement('div'); d.className = 'tag zone'; d.style.borderLeftColor = z.color; const b = document.createElement('b'); b.textContent = `${z.nome} · ${z.t}`; const s = document.createElement('small'); s.textContent = z.texto; d.append(b, s); $('#tags').append(d); return d; });
let lastRead = 0;
function instruments(now) {
  const narrow = innerWidth < 760;
  const right = new THREE.Vector3(camera.matrixWorld.elements[0], 0, camera.matrixWorld.elements[2]).normalize();
  const placed = [];
  ZONES.map((z, i) => ({ z, i })).sort((a, b) => b.z.u - a.z.u).forEach(({ z, i }) => {
    const el = zoneTags[i]; if (state.mode !== 2 || !sim.alive) { el.style.display = 'none'; return; }
    sim.axis(z.u, A); A.addScaledVector(right, z.side * profileR(z.u) * sim.W);
    el.querySelector('small').style.display = narrow ? 'none' : '';
    placeTag(el, A, z.side < 0 ? -el.offsetWidth - 40 : 46, -16);
    if (el.style.display === 'none') return;
    // evita sobreposição entre rótulos do mesmo lado
    let x = el._x, y = el._y;
    for (const o of placed) if (x < o.x + o.w && x + el.offsetWidth > o.x && y < o.y + o.h + 4 && y + el.offsetHeight > o.y) y = o.y + o.h + 6;
    el.style.transform = `translate(${x}px,${y}px)`; placed.push({ x, y, w: el.offsetWidth, h: el.offsetHeight });
  });
  if (now - lastRead > 140) {
    lastRead = now;
    $('#tProbe b').textContent = `≈ ${Math.round(probeT / 10) * 10} °C`;
    const l = luxReading();
    $('#tLux b').textContent = l.shade === 1 ? `em sombra · ${l.d.toFixed(1)} cm` : `≈ ${l.E.toFixed(l.E < 20 ? 1 : 0)} lx · ${l.d.toFixed(1)} cm${l.shade ? ' · penumbra' : ''}`;
    const st = !sim.alive ? (state.canBlow ? 'chama apagada · toque no pavio ou em Acender' : 'chama apagada') : air.w.mag > .55 || sim.turb > .42 ? 'chama perturbada' : state.bundle ? 'feixe oscilando' : 'chama estável';
    if ($('#status').textContent !== st) $('#status').textContent = st;
    $('#bLit').textContent = sim.alive ? 'Apagar' : 'Acender';
    if (state.paused) updateRewind(); else if (!$('#panel').hidden) updateRewind();
  }
  if (state.mode === 2) $('#tProbe').style.display = 'none'; else placeTag($('#tProbe'), lab.probe.position);
  const showLux = state.mode === 0 && camera.position.distanceTo(lab.lux.position) < 75;
  if (showLux) { lab.luxFace.getWorldPosition(A); placeTag($('#tLux'), A, 16, 4); } else $('#tLux').style.display = 'none';
}

// ---------- quadro ----------
const smooth = { pos: flameLights.map(() => new THREE.Vector3(0, 9.4, 0)), I: 1 };
let frame = 0, wallT = 0;
function updateVisuals(dt) {
  for (let i = 0; i < uni.uSpine.value.length; i++) uni.uSpine.value[i].set(sim.pos[i * 2], sim.pos[i * 2 + 1]);
  uni.uH.value = sim.H; uni.uW.value = sim.W; uni.uTime.value = sim.t; uni.uTurb.value = sim.turb; uni.uLit.value = sim.lit; uni.uPuff.value = sim.puff; uni.uPuffPhase.value = sim.puffPhase;
  flame.userData.fit(sim); proxy.userData.fit(sim); flame.visible = proxy.visible = sim.lit > .002;
  const k = state.calm ? Math.min(1, dt * 2) : 1;
  smooth.I += (sim.intensity - smooth.I) * (state.calm ? Math.min(1, dt * 1.5) : 1);
  const active = flameLights.filter(l => l.visible).length;
  flameLights.forEach((l, i) => { sim.axis(state.extended && active === 3 ? l.userData.u : .5, A); smooth.pos[i].lerp(A, k); l.position.copy(smooth.pos[i]); l.intensity = 520 * smooth.I / active; });
  hemi.intensity = state.amb * .75; moon.intensity = state.amb * .22; scene.environmentIntensity = .012 + state.amb * .11;
  const lightColor = state.bundle ? 0xff9440 : 0xff9a47; flameLights.forEach(l => l.color.setHex(lightColor));
  lab.sss.value = smooth.I; lab.emberMat.emissiveIntensity = sim.alive ? 2.6 : 3.2 * Math.exp(-sim.outAge / 2.4);
  const su = smoke.mat.uniforms; su.uLightPos.value.copy(flameLights[1].position); su.uLight.value = smooth.I; su.uSchl.value = state.mode === 3 ? 1 : 0; smoke.points.visible = state.mode !== 3;
  const ht = Math.min(1, Math.max(0, (probeT - 200) / 1100)); lab.bead.material.emissiveIntensity = ht * 3;
  drawVane(lab, air.t, air.w); smoke.sync();
}
function render() {
  rig.update(Math.min(.05, lastDt));
  const bh = post.sceneRT.height, mode = state.mode;
  if (SHADOW_EVERY > 1) { renderer.shadowMap.autoUpdate = false; if (frame % SHADOW_EVERY === 0) renderer.shadowMap.needsUpdate = true; }
  if (lab.dust) { const u = lab.dust.material.uniforms; u.uTime.value = wallT; u.uLit.value = sim.lit; u.uScale.value = bh / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))); }
  // reflexo curvo: captura periódica da cena ao redor da esfera
  if (cubeDirty || (!state.paused && frame % q.cubeEvery === 0)) {
    lab.sphere.getWorldPosition(lab.cubeCam.position); lab.sphereGroup.visible = false; lab.mirror.visible = false;
    renderer.shadowMap.needsUpdate = true;
    lab.cubeCam.update(renderer, scene); lab.sphereGroup.visible = true; lab.mirror.visible = true; lab.cubeRT.texture.needsPMREMUpdate = true; cubeDirty = false;
  }
  renderer.setRenderTarget(post.sceneRT); renderer.render(scene, camera);
  // profundidade de campo
  const focusDist = state.autoFocus ? camera.position.distanceTo(sim.axis(.45, A)) : camera.position.distanceTo(state.focusPoint);
  const amount = mode ? 0 : state.aperture;
  const du = post.dof.uniforms; du.tColor.value = post.sceneRT.texture; du.tDepth.value = post.depth; du.uNear.value = camera.near; du.uFar.value = camera.far; du.uFocus.value = focusDist; du.uAmount.value = amount;
  du.uTexel.value.set(1 / post.sceneRT.width, 1 / bh);
  post.pass(post.dof, post.dofRT);
  // chama, fumaça e instrumentos de corte em resolução própria
  uni.uDepth.value = post.depth; uni.uRes.value.set(post.flameRT.width, post.flameRT.height); uni.uInvProj.value.copy(camera.projectionMatrixInverse); uni.uCamWorld.value.copy(camera.matrixWorld);
  uni.uGain.value = mode === 0 ? 1 : mode === 2 ? .08 : mode === 3 ? .12 : .05;
  smoke.mat.uniforms.uScale.value = post.flameRT.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  renderer.setRenderTarget(post.flameRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false; renderer.render(fx, camera); renderer.autoClear = true;
  const cu = post.compose.uniforms; cu.tScene.value = post.dofRT.texture; cu.tFlame.value = post.flameRT.texture;
  const flameDist = camera.position.distanceTo(sim.axis(.45, A));
  cu.uBlur.value = Math.min(1, Math.abs(1 - focusDist / flameDist) * amount) * bh / 900;
  cu.uSceneMul.value = [1, .13, .2, .09][mode]; cu.uMono.value = mode ? .9 : 0;
  post.pass(post.compose, post.compRT);
  const fu = post.final.uniforms; fu.uTime.value = wallT; fu.uAspect.value = camera.aspect; fu.uExposure.value = state.exposure * (state.calm ? .85 : 1);
  fu.uGrain.value = state.calm || mode ? 0 : .022; fu.uBloom.value = mode ? .04 : state.calm ? .06 : .1; fu.uHaze.value = state.calm || mode ? 0 : sim.lit;
  sim.axis(1.02, A).project(camera); fu.uHazeA.value.set(A.x * .5 + .5, A.y * .5 + .5); sim.axis(2.6, B).project(camera); fu.uHazeB.value.set(B.x * .5 + .5, B.y * .5 + .5);
  post.bloomAndFinal();
}

// ---------- fotografia ----------
let photoBlob = null;
function takePhoto() {
  const prev = renderer.getPixelRatio();
  resize(Math.max(prev, Math.min(2.5, 2560 / innerWidth))); cubeDirty = true; render();
  const src = renderer.domElement, out = document.createElement('canvas'); out.width = src.width; out.height = src.height;
  const c = out.getContext('2d'); c.drawImage(src, 0, 0);
  const s = out.width / innerWidth;
  if (state.mode === 2) { c.font = `600 ${12 * s}px ui-monospace, monospace`; zoneTags.forEach((el) => { if (el.style.display === 'none') return; const r = el.getBoundingClientRect(); if (!r.width) return; const text = el.querySelector('b').textContent; c.fillStyle = 'rgba(6,8,10,.8)'; c.fillRect(r.left * s, r.top * s, c.measureText(text).width + 16 * s, 22 * s); c.fillStyle = '#e6e2d8'; c.fillText(text, r.left * s + 8 * s, r.top * s + 15 * s); }); }
  // o aviso viaja com a imagem, para que ela não seja lida como medição
  const label = ['Imagem sintética · simulação visual', 'Mapa térmico ILUSTRATIVO · não é medição', 'Regiões ILUSTRATIVAS · temperaturas aproximadas de literatura', 'Schlieren ILUSTRATIVO · não é registro óptico'][state.mode];
  const fs = Math.max(11, 12 * s * (innerWidth < 500 ? .85 : 1)); c.font = `${fs}px ui-monospace, monospace`;
  c.fillStyle = 'rgba(0,0,0,.62)'; c.fillRect(0, out.height - fs * 2.1, out.width, fs * 2.1); c.fillStyle = '#e6e2d8'; c.fillText('Laboratório da Chama · ' + label, fs, out.height - fs * .75);
  const url = out.toDataURL('image/png'); $('#shot').src = url;
  out.toBlob(b => photoBlob = b, 'image/png');
  resize(); render();
  $('#dPhoto').showModal();
}
$('#bPhoto').onclick = takePhoto;
$('#bSave').onclick = async () => {
  if (!photoBlob) return; const filename = 'laboratorio-da-chama.png';
  try {
    if (window.claude?.use) {
      const dl = await window.claude.use('downloads');
      if (!dl) { $('#nShot').textContent = 'Salvar não está disponível nesta visualização. Toque e segure a imagem ou use o botão direito.'; return; }
      await dl.save({ filename, data: photoBlob });
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(photoBlob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  } catch { $('#nShot').textContent = 'Não foi possível salvar. Toque e segure a imagem ou use o botão direito.'; }
};

// ---------- laço ----------
let last = performance.now(), lastDt = .016, raf = 0, avg = 16, slow = 0, fast = 0, cool = 6;
function tick(now) {
  raf = requestAnimationFrame(tick);
  const raw = (now - last) / 1000, dt = Math.min(.05, Math.max(0, raw)); last = now; lastDt = dt; wallT += dt; frame++;
  if (!state.paused) advance(dt * state.speed);
  probeT += (probeTarget() - probeT) * Math.min(1, dt * (state.paused ? 0 : state.speed) * 3.2); // inércia ilustrativa da sonda
  updateVisuals(dt); render(); instruments(now);
  // qualidade adaptativa com histerese
  if (raw > 0 && raw < .5) avg += (raw * 1000 - avg) * .05;
  cool -= dt;
  if (qAuto && cool <= 0) {
    slow = avg > (qName === 'ultra' ? 22 : 31) ? slow + dt : 0; fast = avg < 17.5 ? fast + dt : 0; const i = ORDER.indexOf(qName);
    if (slow > 3 && i > 0) { if (i === 3) qCeil = 2; setQuality(ORDER[i - 1]); cool = 10; slow = 0; }
    else if (fast > 12 && i < qCeil) { setQuality(ORDER[i + 1]); cool = 20; fast = 0; }
  }
  if (frame % 40 === 0) $('#nPerf').textContent = `Perfil ${qName}${qAuto ? ' (automático)' : ''} · ${Math.round(1000 / Math.max(avg, 1))} quadros/s neste aparelho`;
}
const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
const stop = () => { cancelAnimationFrame(raf); raf = 0; };
document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => resize(), 80); });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); fail('O contexto gráfico foi interrompido. Aguarde ou recarregue a página.'); });
canvas.addEventListener('webglcontextrestored', () => location.reload());
function dispose() {
  stop();
  for (const s of [scene, fx]) s.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { Object.values(m).forEach(v => v?.isTexture && v.dispose()); m.dispose(); }); o.shadow?.map?.dispose(); });
  lab.textures.forEach(t => t.dispose()); lab.mirror.dispose(); lab.cubeRT.dispose(); envRT.dispose(); room.dispose?.(); smoke.dispose(); post.dispose(); renderer.dispose();
}
addEventListener('pagehide', (e) => { if (!e.persisted) dispose(); });

smoke.cap = q.smoke; smokeDetail(); camera.layers.enable(3);
addEventListener('s3d:nivel', (e) => { const n = { leve: 0, medio: 1, alto: 2, ultra: 3 }[e.detail]; if (n < qCeil) { qCeil = n; if (qAuto && ORDER.indexOf(qName) > n) setQuality(ORDER[n]); } });
applyShadows(); resize(); rig.view('macro', true); setView('macro'); setMode(0); setTool('mover'); syncControls();
for (let i = 0; i < 90; i++) advance(1 / 90);
$('#loading').hidden = true; start();
hint(small ? 'Arraste para observar; use dois dedos para aproximar. Experimente "Desenhar vento".' : 'Arraste para observar e role para aproximar. Tecla M: desenhar vento. Tecla B: soprar.');
window.__lab = { state, sim, air, smoke, rig, lab, history, setMode, setView, setQuality, advance, takePhoto, QUALITY, stats: () => ({ q: qName, avg, n: smoke.n, h: history.length, geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures }), setAuto: (v) => qAuto = v };
