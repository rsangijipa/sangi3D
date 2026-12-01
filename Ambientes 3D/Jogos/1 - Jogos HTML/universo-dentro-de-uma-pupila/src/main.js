// Aplicação: câmera por ampliação, luz/pupila, mapa radial, presets, qualidade, persistência e ciclo de vida.
import * as THREE from '../vendor/three.module.js';
import { createEyeWorld, buildEnvScene, PIGMENTS, IRIS_OUT, R_MIN, R_MAX, irisZ } from './eye.js';
import { AudioBus } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const SAVE_KEY = 'sangi.universo-pupila.v1';
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const MAG_MAX = 6000;
const MAP_R = 0.7; // raio coberto pelo mapa radial

const QUALITY = {
  economico: { label: 'Econômico', dpr: 0.75, irisA: 96, irisR: 16, irisTex: 512, fibers: 500, particles: 5000, filaments: 150, dust: 10, deepStars: 150, pointSize: 0.0055, env: 128 },
  equilibrado: { label: 'Equilibrado', dpr: 1, irisA: 128, irisR: 24, irisTex: 1024, fibers: 800, particles: 12000, filaments: 300, dust: 16, deepStars: 300, pointSize: 0.0045, env: 256 },
  alto: { label: 'Alto', dpr: 1.5, irisA: 192, irisR: 32, irisTex: 1024, fibers: 1200, particles: 20000, filaments: 500, dust: 22, deepStars: 500, pointSize: 0.004, env: 256 },
  cinematografico: { label: 'Cinematográfico', dpr: 2, irisA: 256, irisR: 48, irisTex: 2048, fibers: 1500, particles: 30000, filaments: 800, dust: 28, deepStars: 800, pointSize: 0.0035, env: 512 },
};
const QORDER = ['economico', 'equilibrado', 'alto', 'cinematografico'];

const REGIONS = {
  pupila: { name: 'Pupila', text: 'Abertura escura, não uma esfera: o raio muda com a luz (resposta de primeira ordem com atraso). Ilustrativo, sem valores clínicos.' },
  colarete: { name: 'Colarete', text: 'Faixa elevada ao redor da pupila, com criptas e sulcos; aqui, relevo procedural.' },
  fibras: { name: 'Fibras radiais', text: 'Vales de cobre e jade em torno de curvas radiais perturbadas por ruído coerente; ao ampliar, viram os filamentos do cosmos.' },
  esclera: { name: 'Esclera e córnea', text: 'Esclera discretamente vascularizada; a córnea é uma calota curva e úmida que reflete a janela da bancada.' },
};

/* ---------- estado ---------- */
const S = {
  t: 0.05, tCur: 0.05,
  sector: { theta: 0.9, r: 0.38 },
  light: { L: 0.55, az: 0.7, el: 0.35, locked: false },
  pigment: 'castanho', pupil: 0.16, lagL: 0.55,
  yaw: 0.3, pitch: 0.08, tool: 'orbit',
  focus: 0.3, autoFocus: true,
  seen: new Set(), cards: true, mode: 'obs', userPaused: false, photo: false, lost: false, disposed: false,
  prefs: { quality: 'auto', reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, dof: true, volume: 0.5, muted: false, panelOpen: !isTouch },
  presets: [],
};
let autoLevel = isTouch ? 0 : 1;
const ac = new AbortController();
const on = (t, ev, fn, o) => t.addEventListener(ev, fn, { ...(o || {}), signal: ac.signal });
const audio = new AudioBus();

/* ---------- renderer ---------- */
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' }); } catch (e) { $('nogl').hidden = false; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x24272b);
const camera = new THREE.PerspectiveCamera(38, 1, 0.004, 60);
const dirLight = new THREE.DirectionalLight(0xfff0d8, 2);
const fill = new THREE.HemisphereLight(0x9aa6b4, 0x2a2420, 0.35);
scene.add(dirLight, dirLight.target, fill);
const lampDot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe9c0 }));
scene.add(lampDot);
const pmrem = new THREE.PMREMGenerator(renderer);
const env = buildEnvScene();
let envRT = null, envDirty = true, envAt = 0;
let world = null, qualityKey = 'equilibrado';
const Q = () => QUALITY[qualityKey];
const qKey = () => (S.prefs.quality === 'auto' ? QORDER[autoLevel] : S.prefs.quality);

function lightVec(out) {
  const { az, el } = S.light;
  return out.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
}
const lv = new THREE.Vector3();
function updateLights(now) {
  lightVec(lv);
  const L = S.light.L;
  dirLight.position.copy(lv).multiplyScalar(6).add(new THREE.Vector3(0, 0, 0.8));
  dirLight.target.position.set(0, 0, 0.8);
  dirLight.intensity = 0.15 + 3.2 * L;
  lampDot.position.copy(lv).multiplyScalar(2.6).add(new THREE.Vector3(0, 0, 0.8));
  (lampDot.material.color).setScalar(0.3 + 0.7 * L);
  if (envDirty && now - envAt > 140) {
    envDirty = false; envAt = now;
    env.win.position.copy(lv).multiplyScalar(4.2).add(new THREE.Vector3(0, 0, 0.8));
    env.win.lookAt(0, 0, 0.8);
    env.win.material.color.setScalar(0.25 + 9 * L);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(env.scene, 0.02, 0.1, 60);
    scene.environment = envRT.texture;
  }
}

function resize() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q().dpr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

function buildWorld() {
  if (world) { scene.remove(world.root); world.dispose(); }
  world = createEyeWorld(renderer, Q());
  scene.add(world.root);
  world.setPigment(S.pigment);
  world.setPupil(S.pupil);
  applyStage();
}

/* ---------- câmera por ampliação ---------- */
const F = new THREE.Vector3(), target = new THREE.Vector3(), dir = new THREE.Vector3();
function focusPoint(out) {
  const r = Math.max(S.sector.r, S.pupil + 0.03);
  return out.set(r * Math.cos(S.sector.theta), r * Math.sin(S.sector.theta), irisZ(r) + 0.01);
}
function sectorV() { return clamp((S.sector.r - R_MIN) / (IRIS_OUT - R_MIN), 0, 1); }
function placeCamera() {
  const t = S.tCur;
  focusPoint(F);
  const a = sstep(0.26, 0.5, t);
  target.set(0, 0, 0.7).lerp(F, a);
  let dist;
  if (t < 0.34) dist = lerp(3.4, 1.2, sstep(0, 0.34, t));
  else if (t < 0.66) dist = lerp(1.2, 0.16, sstep(0.34, 0.66, t));
  else dist = lerp(0.16, -0.38, sstep(0.66, 1, t));
  if (dist > 0 && camera.aspect < 1) dist *= 1 + (1 / camera.aspect - 1) * 0.5; // retrato: afasta para caber o olho
  const ylim = lerp(3.0, 0.55, a), plim = lerp(1.3, 0.45, a);
  const yaw = clamp(S.yaw, -ylim, ylim), pitch = clamp(S.pitch, -plim, plim);
  dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(camera.position.x - dir.x, camera.position.y - dir.y, camera.position.z - dir.z);
  camera.near = t < 0.34 ? 0.05 : 0.003; camera.far = 60;
  camera.fov = lerp(38, 46, sstep(0.5, 1, t)); camera.updateProjectionMatrix();
}
const bgA = new THREE.Color(0x24272b), bgB = new THREE.Color(0x03050c);
function applyStage() { if (!world) return; world.setStage(S.tCur, { theta: S.sector.theta, v: sectorV() }, S.pigment); scene.background.copy(bgA).lerp(bgB, world.deep || 0); }

const stageName = (t) => (t < 0.34 ? 'Macro · bancada óptica' : t < 0.66 ? 'Microscópio · íris' : 'Ficção cósmica');
function updateStageUI() {
  const t = S.tCur, mag = Math.round(Math.exp(t * Math.log(MAG_MAX)));
  $('stage').textContent = stageName(t);
  $('mag').textContent = `ampliação relativa ×${mag.toLocaleString('pt-BR')}`;
  const fiction = t > 0.66;
  document.body.classList.toggle('fiction', fiction);
  $('banner').textContent = fiction ? 'FICÇÃO: metáfora visual. Não há cosmos real dentro de um olho.' : 'Modelo anatômico ILUSTRATIVO · não é diagnóstico nem visão clínica';
  $('lens').style.opacity = t > 0.3 && t < 0.7 ? String(Math.min(1, (t - 0.3) * 8, (0.7 - t) * 8)) : '0';
  $('sl_t').value = S.t;
}

/* ---------- pupila / foco / regiões ---------- */
function stepPupil(dt) {
  S.lagL += (S.light.L - S.lagL) * (1 - Math.exp(-dt / 0.15)); // atraso do reflexo
  const targetR = R_MAX - (R_MAX - R_MIN) * S.lagL;
  S.pupil += (targetR - S.pupil) * (1 - Math.exp(-dt / 0.55)); // 1ª ordem
  S.pupil = clamp(S.pupil, R_MIN, R_MAX);
  if (world) world.setPupil(S.pupil);
}
const idealFocus = (t) => 0.2 + 0.6 * t;
function regionAt(r) {
  if (r < S.pupil) return 'pupila';
  if (r < S.pupil + 0.3 * (IRIS_OUT - S.pupil)) return 'colarete';
  if (r < IRIS_OUT) return 'fibras';
  return 'esclera';
}
function pickRegion(key) {
  const first = !S.seen.has(key);
  S.seen.add(key);
  const rg = REGIONS[key];
  const card = $('card');
  card.hidden = !S.cards;
  $('cardName').textContent = rg.name;
  $('cardText').textContent = rg.text;
  $('seen').textContent = `${S.seen.size}/4 regiões`;
  if (first && S.seen.size === 4) toast('As quatro regiões anatômicas ilustrativas foram identificadas.');
  save();
}
function drawMap() {
  const c = $('map'), g = c.getContext('2d'), W = c.width, cx = W / 2, R = W / 2 - 4, k = R / MAP_R;
  g.clearRect(0, 0, W, W);
  g.fillStyle = '#d8d0c2'; g.beginPath(); g.arc(cx, cx, R, 0, 7); g.fill();
  const pg = PIGMENTS[S.pigment];
  g.fillStyle = `rgb(${pg.mid})`; g.beginPath(); g.arc(cx, cx, IRIS_OUT * k, 0, 7); g.fill();
  g.fillStyle = `rgb(${pg.inner})`; g.beginPath(); g.arc(cx, cx, (S.pupil + 0.3 * (IRIS_OUT - S.pupil)) * k, 0, 7); g.fill();
  g.fillStyle = '#050304'; g.beginPath(); g.arc(cx, cx, S.pupil * k, 0, 7); g.fill();
  g.strokeStyle = '#ffffff55'; g.lineWidth = 1;
  for (const r of [S.pupil, S.pupil + 0.3 * (IRIS_OUT - S.pupil), IRIS_OUT]) { g.beginPath(); g.arc(cx, cx, r * k, 0, 7); g.stroke(); }
  const px = cx + Math.cos(S.sector.theta) * S.sector.r * k, py = cx - Math.sin(S.sector.theta) * S.sector.r * k;
  g.strokeStyle = '#e0a455'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cx); g.lineTo(cx + Math.cos(S.sector.theta) * R, cx - Math.sin(S.sector.theta) * R); g.stroke();
  g.fillStyle = '#e0a455'; g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill();
}
on($('map'), 'pointerdown', (e) => {
  const c = $('map'), b = c.getBoundingClientRect(), W = c.width;
  const x = ((e.clientX - b.left) / b.width) * W - W / 2, y = ((e.clientY - b.top) / b.height) * W - W / 2;
  const r = (Math.hypot(x, y) / (W / 2 - 4)) * MAP_R;
  pickRegion(regionAt(r));
  S.sector.theta = Math.atan2(-y, x);
  S.sector.r = clamp(r, 0.28, 0.5);
  sectorChanged();
});
function sectorChanged() { drawMap(); applyStage(); save(); }

/* ---------- UI ---------- */
function toast(text, ms = 3400) {
  const t = $('toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms);
}
function setT(v, instant = false) { S.t = clamp(v, 0, 1); if (instant) S.tCur = S.t; }
const MODES = { obs: { t: 0.08, open: ['d_luz', 'd_mapa'] }, micro: { t: 0.5, open: ['d_amp', 'd_mapa'] }, trans: { t: 0.85, open: ['d_amp'] }, comp: { t: 0.08, open: ['d_luz', 'd_comp'] } };
function setMode(m) {
  S.mode = m;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  for (const d of document.querySelectorAll('#panel details')) d.open = MODES[m].open.includes(d.id);
  setT(MODES[m].t);
  save();
}
function setPhoto(v) { S.photo = v; document.body.classList.toggle('photo', v); }
function togglePause() {
  S.userPaused = !S.userPaused;
  $('btnPause').setAttribute('aria-pressed', String(S.userPaused));
  $('btnPause').textContent = S.userPaused ? '▶ Retomar' : '⏸ Pausar';
  if (S.userPaused) audio.suspend(); else audio.resume();
}
function closeDialogs() { for (const d of document.querySelectorAll('.dialog')) d.hidden = true; }
function openDialog(id) { closeDialogs(); $(id).hidden = false; $(id).querySelector('button,select,input')?.focus(); }
function syncUI() {
  $('sl_L').value = S.light.L; $('sl_focus').value = S.focus; $('sl_t').value = S.t;
  $('lockLight').checked = S.light.locked; $('autoFocus').checked = S.autoFocus; $('cardsOn').checked = S.cards;
  $('pigment').value = S.pigment;
  $('setQuality').value = S.prefs.quality; $('setReduce').checked = S.prefs.reduceMotion; $('setDof').checked = S.prefs.dof;
  $('setVol').value = S.prefs.volume; $('setMute').checked = S.prefs.muted;
  $('btnMute').textContent = S.prefs.muted ? '🔇' : '🔊'; $('btnMute').setAttribute('aria-pressed', String(S.prefs.muted));
  $('panel').classList.toggle('open', S.prefs.panelOpen); $('btnPanel').setAttribute('aria-expanded', String(S.prefs.panelOpen));
  $('btnToolLight').setAttribute('aria-pressed', String(S.tool === 'light'));
  $('seen').textContent = `${S.seen.size}/4 regiões`;
  document.body.classList.toggle('reduce', S.prefs.reduceMotion);
  renderPresets(); drawMap();
}
$('sl_L').addEventListener('input', (e) => { S.light.L = +e.target.value; envDirty = true; save(); }, { signal: ac.signal });
on($('sl_focus'), 'input', (e) => { S.focus = +e.target.value; S.autoFocus = false; $('autoFocus').checked = false; });
on($('autoFocus'), 'change', (e) => { S.autoFocus = e.target.checked; });
on($('sl_t'), 'input', (e) => setT(+e.target.value));
on($('lockLight'), 'change', (e) => { S.light.locked = e.target.checked; save(); });
on($('cardsOn'), 'change', (e) => { S.cards = e.target.checked; $('card').hidden = !S.cards || !$('cardName').textContent; });
on($('pigment'), 'change', (e) => { S.pigment = e.target.value; world.setPigment(S.pigment); applyStage(); drawMap(); save(); });
for (const b of document.querySelectorAll('[data-light]')) on(b, 'click', () => {
  const p = { frontal: [0.0, 0.12], rasante: [1.38, 0.12], lateral: [0.8, 0.55] }[b.dataset.light];
  S.light.az = p[0]; S.light.el = p[1]; S.light.locked = true; $('lockLight').checked = true; envDirty = true; save();
});
on($('btnToolLight'), 'click', () => { S.tool = S.tool === 'light' ? 'orbit' : 'light'; syncUI(); toast(S.tool === 'light' ? 'Ferramenta Luz: arraste para mover a fonte.' : 'Ferramenta Órbita.'); });
on($('btnZoomIn'), 'click', () => setT(S.t + 0.08));
on($('btnZoomOut'), 'click', () => setT(S.t - 0.08));
on($('btnBack'), 'click', () => { setT(0.5); toast('De volta ao mesmo setor, em ampliação de microscópio.'); });
for (const b of document.querySelectorAll('[data-mode]')) on(b, 'click', () => setMode(b.dataset.mode));
on($('btnPanel'), 'click', () => { S.prefs.panelOpen = !S.prefs.panelOpen; syncUI(); save(); });
on($('btnSettings'), 'click', () => openDialog('settings'));
for (const b of document.querySelectorAll('[data-close]')) on(b, 'click', closeDialogs);
on($('btnPhoto'), 'click', () => setPhoto(true));
on($('btnPhotoExit'), 'click', () => setPhoto(false));
on($('btnShot'), 'click', () => { renderer.render(scene, camera); canvas.toBlob((b) => { if (!b) return; download(b, `pupila-${stageName(S.tCur).split(' ')[0].toLowerCase()}.png`); }, 'image/png'); });
on($('btnPause'), 'click', togglePause);
on($('btnMute'), 'click', () => { S.prefs.muted = !S.prefs.muted; audio.start(); audio.setMuted(S.prefs.muted); syncUI(); save(); });
on($('setQuality'), 'change', (e) => { S.prefs.quality = e.target.value; applyQuality(true); save(); });
on($('setReduce'), 'change', (e) => { S.prefs.reduceMotion = e.target.checked; syncUI(); save(); });
on($('setDof'), 'change', (e) => { S.prefs.dof = e.target.checked; save(); });
on($('setVol'), 'input', (e) => { S.prefs.volume = +e.target.value; audio.start(); audio.setVolume(S.prefs.volume); save(); });
on($('setMute'), 'change', (e) => { S.prefs.muted = e.target.checked; audio.setMuted(S.prefs.muted); syncUI(); save(); });
on($('btnReset'), 'click', resetAll);
on($('btnExport'), 'click', exportPresets);
on($('btnImport'), 'click', () => $('fileImport').click());
on($('btnCapture'), 'click', capturePair);
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- presets (pares macro/cósmico) ---------- */
function snapThumb(tv) {
  const save_ = S.tCur; S.tCur = tv; applyStage(); placeCamera(); updateLights(performance.now() + 1000);
  renderer.render(scene, camera);
  const c = document.createElement('canvas'); c.width = 160; c.height = 90;
  const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, 160, 90);
  S.tCur = save_; applyStage(); placeCamera();
  return c.toDataURL('image/jpeg', 0.6);
}
function capturePair() {
  if (S.presets.length >= 6) { toast('Limite de 6 presets: exclua um para salvar outro.'); return; }
  envDirty = true; updateLights(performance.now() + 1000);
  const p = {
    id: Date.now().toString(36), name: `Par ${S.presets.length + 1} · ${PIGMENTS[S.pigment].label}`, pigment: S.pigment,
    light: { L: S.light.L, az: S.light.az, el: S.light.el }, sector: { ...S.sector }, thumbs: [snapThumb(0.05), snapThumb(0.95)],
  };
  S.presets.push(p); renderPresets(); save(); toast('Par macro/cósmico salvo.');
}
function renderPresets() {
  const ul = $('presets'); ul.textContent = '';
  for (const p of S.presets) {
    const li = document.createElement('li');
    for (const t of p.thumbs) { const im = document.createElement('img'); im.src = t; im.alt = ''; li.append(im); }
    const nm = document.createElement('span'); nm.textContent = p.name;
    const open = document.createElement('button'); open.textContent = 'Abrir'; open.onclick = () => openPreset(p.id);
    const del = document.createElement('button'); del.textContent = '✕'; del.setAttribute('aria-label', 'Excluir'); del.onclick = () => { S.presets = S.presets.filter((x) => x.id !== p.id); renderPresets(); save(); };
    li.append(nm, open, del); ul.append(li);
  }
}
function openPreset(id) {
  const p = S.presets.find((x) => x.id === id); if (!p) return;
  S.pigment = p.pigment; Object.assign(S.light, p.light); S.sector = { ...p.sector }; S.light.locked = true;
  world.setPigment(S.pigment); envDirty = true; syncUI(); sectorChanged(); toast(`Preset aberto: ${p.name}`);
}

/* ---------- entrada ---------- */
const keys = new Set();
on(window, 'keydown', (e) => {
  if (e.target.matches?.('input,select,textarea')) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') { e.preventDefault(); togglePause(); return; }
  if (k === 'p') setPhoto(!S.photo);
  else if (k === 'l') { S.tool = S.tool === 'light' ? 'orbit' : 'light'; syncUI(); }
  else if (k === 'r') setT(0.5);
  else if (k === 'a') { S.autoFocus = !S.autoFocus; $('autoFocus').checked = S.autoFocus; }
  else if (k === 'escape') { if (S.photo) setPhoto(false); else closeDialogs(); }
  else if (k === 'arrowleft') { S.sector.theta += 0.05; sectorChanged(); }
  else if (k === 'arrowright') { S.sector.theta -= 0.05; sectorChanged(); }
  else if (k === 'arrowup') { S.sector.r = clamp(S.sector.r + 0.01, 0.28, 0.5); sectorChanged(); }
  else if (k === 'arrowdown') { S.sector.r = clamp(S.sector.r - 0.01, 0.28, 0.5); sectorChanged(); }
  else if (k === '[') { S.focus = clamp(S.focus - 0.03, 0, 1); S.autoFocus = false; $('autoFocus').checked = false; $('sl_focus').value = S.focus; }
  else if (k === ']') { S.focus = clamp(S.focus + 0.03, 0, 1); S.autoFocus = false; $('autoFocus').checked = false; $('sl_focus').value = S.focus; }
  keys.add(k);
  if (k.startsWith('arrow')) e.preventDefault();
});
on(window, 'keyup', (e) => keys.delete(e.key.toLowerCase()));
on(window, 'blur', () => keys.clear());
const ptr = new Map();
let pinch0 = 0, t0 = 0;
on(canvas, 'pointerdown', (e) => {
  audio.start(); canvas.setPointerCapture(e.pointerId);
  ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); t0 = S.t; }
});
on(canvas, 'pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (ptr.size >= 2) { const [a, b] = [...ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0 > 0) setT(t0 + (d - pinch0) * 0.0026); return; }
  if (S.tool === 'light') { if (!S.light.locked) { S.light.az += dx * 0.006; S.light.el = clamp(S.light.el - dy * 0.006, -0.15, 1.35); envDirty = true; } else toast('Fonte travada: destrave em Luz.', 1600); }
  else { S.yaw -= dx * 0.005; S.pitch = clamp(S.pitch + dy * 0.005, -1.3, 1.3); }
});
const pEnd = (e) => { ptr.delete(e.pointerId); pinch0 = 0; };
on(canvas, 'pointerup', pEnd); on(canvas, 'pointercancel', pEnd);
on(canvas, 'wheel', (e) => { e.preventDefault(); setT(S.t - e.deltaY * 0.0007); }, { passive: false });

/* ---------- qualidade ---------- */
function applyQuality(force) {
  const k = qKey();
  if (!force && k === qualityKey && world) { resize(); return; }
  qualityKey = k; resize(); buildWorld(); envDirty = true;
}
const ft = new Float32Array(90);
let ftI = 0, ftN = 0, qCool = 0, lowSince = 0;
function autoQuality(ms, now) {
  ft[ftI = (ftI + 1) % ft.length] = ms; ftN = Math.min(ft.length, ftN + 1);
  if (S.prefs.quality !== 'auto' || ftN < 60 || now < qCool || document.hidden) return;
  let s = 0; for (let i = 0; i < ftN; i++) s += ft[i];
  const avg = s / ftN, limit = isTouch ? 36 : 22;
  if (avg > limit && autoLevel > 0) { autoLevel--; qCool = now + 6000; ftN = 0; applyQuality(); toast(`Qualidade adaptada: ${Q().label}`, 2000); }
  else if (avg < limit * 0.5 && autoLevel < 2) { lowSince = lowSince || now; if (now - lowSince > 9000) { autoLevel++; qCool = now + 6000; ftN = 0; lowSince = 0; applyQuality(); } }
  else lowSince = 0;
}

/* ---------- persistência ---------- */
let saveH = 0;
const snapshot = () => ({ schema: 1, prefs: S.prefs, pigment: S.pigment, light: S.light, sector: S.sector, seen: [...S.seen], cards: S.cards, presets: S.presets, mode: S.mode });
function save() { clearTimeout(saveH); saveH = setTimeout(() => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* indisponível */ } }, 600); }
function validate(d) {
  if (!d || typeof d !== 'object' || d.schema !== 1) return null;
  const o = { prefs: {}, presets: [] };
  const pr = d.prefs || {};
  if (['auto', ...QORDER].includes(pr.quality)) o.prefs.quality = pr.quality;
  for (const k of ['reduceMotion', 'dof', 'muted', 'panelOpen']) if (typeof pr[k] === 'boolean') o.prefs[k] = pr[k];
  if (typeof pr.volume === 'number') o.prefs.volume = clamp(pr.volume, 0, 1);
  if (PIGMENTS[d.pigment]) o.pigment = d.pigment;
  const l = d.light || {};
  o.light = { L: clamp(+l.L || 0.55, 0, 1), az: clamp(+l.az || 0, -6.3, 6.3), el: clamp(+l.el || 0.3, -0.15, 1.35), locked: !!l.locked };
  const s = d.sector || {};
  o.sector = { theta: isFinite(+s.theta) ? +s.theta : 0.9, r: clamp(+s.r || 0.38, 0.28, 0.5) };
  o.seen = (Array.isArray(d.seen) ? d.seen : []).filter((k) => REGIONS[k]);
  o.cards = d.cards !== false;
  for (const p of (Array.isArray(d.presets) ? d.presets : []).slice(0, 6)) {
    if (!p || !PIGMENTS[p.pigment] || !Array.isArray(p.thumbs) || p.thumbs.length !== 2 || !p.thumbs.every((t) => typeof t === 'string' && /^data:image\/(jpeg|png);base64,/.test(t) && t.length < 60000)) continue;
    o.presets.push({ id: String(p.id || Math.random()).slice(0, 16), name: String(p.name || 'Preset').slice(0, 60), pigment: p.pigment, light: { L: clamp(+p.light?.L || 0.5, 0, 1), az: +p.light?.az || 0, el: clamp(+p.light?.el || 0.3, -0.15, 1.35) }, sector: { theta: +p.sector?.theta || 0, r: clamp(+p.sector?.r || 0.38, 0.28, 0.5) }, thumbs: p.thumbs });
  }
  return o;
}
function apply(v) {
  Object.assign(S.prefs, v.prefs); if (v.pigment) S.pigment = v.pigment;
  Object.assign(S.light, v.light); S.sector = v.sector; S.seen = new Set(v.seen); S.cards = v.cards; S.presets = v.presets;
  S.lagL = S.light.L; S.pupil = R_MAX - (R_MAX - R_MIN) * S.light.L;
}
function load() { try { const v = validate(JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')); if (v) { apply(v); return true; } } catch (e) { /* ignora */ } return false; }
function exportPresets() { download(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }), 'pupila-presets.json'); }
on($('fileImport'), 'change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const v = validate(JSON.parse(await f.text())); if (!v) throw new Error('esquema'); apply(v); world.setPigment(S.pigment); envDirty = true; syncUI(); sectorChanged(); toast('Presets importados.'); }
  catch (err) { toast('Arquivo inválido: esperado JSON Sangi3D, schema 1.'); }
});
function resetAll() {
  if (!confirm('Reiniciar? Presets e ajustes serão apagados.')) return;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
  Object.assign(S, { t: 0.05, tCur: 0.05, sector: { theta: 0.9, r: 0.38 }, pigment: 'castanho', seen: new Set(), presets: [], cards: true, focus: 0.3, autoFocus: true });
  Object.assign(S.light, { L: 0.55, az: 0.7, el: 0.35, locked: false });
  S.lagL = 0.55; S.pupil = 0.16; $('card').hidden = true;
  world.setPigment(S.pigment); envDirty = true; syncUI(); applyStage(); toast('Reiniciado.');
}

/* ---------- loop ---------- */
const isPaused = () => S.userPaused || window.__SANGI_PAUSED__ || document.hidden || S.lost;
let rafId = 0, last = performance.now(), clock = 0, frames = 0, fpsT = performance.now(), fps = 0, histT = 0, uiT = 0;
const hoc = document.createElement('canvas'); hoc.width = 64; hoc.height = 36; const hctx = hoc.getContext('2d', { willReadFrequently: true });
function drawHist() {
  hctx.drawImage(canvas, 0, 0, 64, 36);
  const d = hctx.getImageData(0, 0, 64, 36).data, bins = new Array(32).fill(0);
  for (let i = 0; i < d.length; i += 4) bins[Math.min(31, ((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 256 * 32) | 0)]++;
  const c = $('hist'), g = c.getContext('2d'), mx = Math.max(...bins) || 1;
  g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#7fd6c4';
  bins.forEach((v, i) => { const h = Math.sqrt(v / mx) * (c.height - 4); g.fillRect(i * (c.width / 32) + 1, c.height - h, c.width / 32 - 2, h); });
}
function frame(now) {
  rafId = requestAnimationFrame(frame);
  if (S.disposed) return;
  const raw = (now - last) / 1000; last = now;
  if (isPaused()) return;
  const dt = Math.min(0.1, raw);
  clock += dt;
  if (keys.has('+') || keys.has('=')) setT(S.t + dt * 0.25);
  if (keys.has('-') || keys.has('_')) setT(S.t - dt * 0.25);
  const kf = 1 - Math.exp(-dt * (S.prefs.reduceMotion ? 14 : 4.5));
  S.tCur += (S.t - S.tCur) * kf;
  if (Math.abs(S.t - S.tCur) < 1e-4) S.tCur = S.t;
  stepPupil(dt);
  applyStage();
  placeCamera();
  updateLights(now);
  world.update(clock);
  if (S.autoFocus) { S.focus += (idealFocus(S.tCur) - S.focus) * (1 - Math.exp(-dt * 3)); }
  const blur = S.prefs.dof ? Math.min(10, Math.abs(S.focus - idealFocus(S.tCur)) * 18) : 0;
  canvas.style.filter = blur > 0.25 ? `blur(${blur.toFixed(1)}px)` : '';
  audio.update(S.tCur, S.lagL);
  renderer.render(scene, camera);
  frames++;
  if (now - fpsT > 1000) { fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now; }
  if (now - histT > 500) { histT = now; if (!S.photo) drawHist(); }
  if (now - uiT > 120) { uiT = now; updateStageUI(); $('sl_focus').value = S.focus; $('rdPupil').textContent = `${((S.pupil / IRIS_OUT) * 100).toFixed(0)} % do raio da íris`; drawMap(); }
  autoQuality(raw * 1000, now);
}

function dispose() {
  if (S.disposed) return; S.disposed = true;
  cancelAnimationFrame(rafId); ac.abort(); clearTimeout(saveH);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* noop */ }
  if (world) { scene.remove(world.root); world.dispose(); }
  if (envRT) envRT.dispose(); pmrem.dispose(); audio.dispose();
  renderer.dispose(); renderer.forceContextLoss?.();
}
on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); S.lost = true; $('lost').hidden = false; });
on(canvas, 'webglcontextrestored', () => { S.lost = false; $('lost').hidden = true; resize(); buildWorld(); envDirty = true; });
on(window, 'resize', resize);
on(window, 'orientationchange', () => setTimeout(resize, 200));
on(window, 'pagehide', (e) => { if (!e.persisted) dispose(); });
on(document, 'visibilitychange', () => { if (document.hidden) audio.suspend(); else { last = performance.now(); if (!S.userPaused) audio.resume(); } });
on(window, 'sangi:pause', () => audio.suspend());
on(window, 'sangi:resume', () => { last = performance.now(); if (!S.userPaused) audio.resume(); });
on(window, 'sangi:mute', () => audio._apply());
on(window, 'sangi:reset', () => { S.userPaused = false; resetAll(); });
on(window, 'sangi:quality', (e) => { const q = e.detail && e.detail.quality, m = { low: 'economico', medium: 'equilibrado', high: 'alto', ultra: 'cinematografico' }; const k = QORDER.includes(q) ? q : m[q]; if (k) { S.prefs.quality = k; syncUI(); applyQuality(true); } });
on(window, 'sangi:dispose', dispose);

window.pupilaDiagnostics = () => ({ t: S.tCur, stage: stageName(S.tCur), pupil: S.pupil, light: { ...S.light }, sector: { ...S.sector }, seen: [...S.seen], quality: qualityKey, fps: +fps.toFixed(1), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, memory: { ...renderer.info.memory }, presets: S.presets.length, camera: camera.position.toArray() });
window.pupila = { S, setT, pickRegion, capturePair, openPreset, setMode, sectorChanged, regionAt, camera, world: () => world, rebuild: () => { buildWorld(); } };

/* ---------- início ---------- */
const loaded = load();
qualityKey = qKey();
resize();
audio.setVolume(S.prefs.volume); audio.setMuted(S.prefs.muted);
buildWorld();
S.tCur = S.t;
syncUI(); setMode('obs'); S.tCur = S.t; updateStageUI();
$('loading').hidden = true;
rafId = requestAnimationFrame(frame);
