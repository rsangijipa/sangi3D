/* ───────────── Interface e gerenciador de vistas ───────────── */
let atual = null, tempo = 0, pausado = false, rotulos = !matchMedia('(max-width: 480px)').matches, escala = QUAL === "alta" ? 1 : INTEGRADA || TOQUE ? .55 : .85, ultimo = performance.now(), W = 1, H = 1, livre = { x: 0, y: 0, w: 1, h: 1 };
const leituras = {};
const le = (id, texto) => { const e = leituras[id]; if (e && e.textContent !== texto) e.textContent = texto; };
const avisa = t => { $('aviso').textContent = t; };

function area() {
  // Parte da tela sem painéis: a cena é centralizada nela, não na janela inteira.
  const p = $('painel').getBoundingClientRect(), a = $('abas').getBoundingClientRect(), b = $('barra').getBoundingClientRect(), estreito = p.width > W * .6;
  livre = estreito ? { x: 0, y: b.bottom, w: W, h: Math.max(H * .3, p.top - b.bottom) } : { x: p.right, y: 0, w: W - p.right, h: a.top };
}
function tamanho() {
  W = innerWidth; H = innerHeight; const pr = Math.min(devicePixelRatio, TOQUE || INTEGRADA ? 1.5 : 2);
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  area(); camera.aspect = W / H; treme(0, 0); parado = -1;
}
function treme(x, y) { camera.setViewOffset(W, H, W / 2 - (livre.x + livre.w / 2) + x, H / 2 - (livre.y + livre.h / 2) + y, W, H); camera.updateProjectionMatrix(); }
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r - .5; };
let parado = -1, quieto = 0; const antes = new THREE.Matrix4();
function distancia(d) { const t = Math.tan(camera.fov * Math.PI / 360), [w, h] = d.tam; return Math.max(h / 2 / t * H / livre.h, w / 2 / t * H / livre.w) * 1.04; }
let voo = null;
function enquadra(ja) {
  if (!atual) return; const d = atual.def, D = distancia(d), [az, el] = d.cam, alvo = V(...d.alvo), p = alvo.clone().add(V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(D));
  orbit.minDistance = d.min || D * (d.perto || .22); orbit.maxDistance = d.max || D * 1.7; if (!ja && !CALMO) { const q = camera.position.distanceTo(orbit.target); orbit.minDistance = Math.min(orbit.minDistance, q); orbit.maxDistance = Math.max(orbit.maxDistance, q); } orbit.minPolarAngle = .15; orbit.maxPolarAngle = Math.PI * (d.polar || .53);
  if (ja || CALMO) { voo = null; pos.abre = d.abre ?? 18; camera.position.copy(p); orbit.target.copy(alvo); orbit.update(); }
  else voo = { t: 0, s0: new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)), s1: new THREE.Spherical().setFromVector3(p.clone().sub(alvo)), a0: orbit.target.clone(), alvo, ab0: pos.abre, ab1: d.abre ?? 18 }; voo && (voo.s1.theta += Math.round((voo.s0.theta - voo.s1.theta) / TAU) * TAU);
}
orbit.addEventListener('start', () => { voo = null; });

function descarta(v) {
  v.inst?.fim?.(); const G = new Set(), M = new Set(), T = new Set();
  v.cena.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) G.add(o.geometry); if (o.isDirectionalLight) o.dispose(); [].concat(o.material || []).forEach(m => M.add(m)); });
  M.forEach(m => { for (const k in m) if (m[k]?.isTexture && k !== 'envMap') T.add(m[k]); m.dispose(); }); G.forEach(g => g.dispose()); T.forEach(t => t.dispose()); v.cena.userData.lixo?.forEach(x => x.dispose()); v.cena.environment = null;
}

function controle(c) {
  if (c.tipo === 'linha') { const d = document.createElement('div'); d.className = 'linha'; if (c.em) d.dataset.em = c.em.join(' '); c.itens.forEach(i => d.append(controle(i))); return d; }
  if (c.tipo === 'faixa') {
    const d = document.createElement('div'), id = 'c-' + c.id; d.className = 'campo'; if (c.em) d.dataset.em = c.em.join(' ');
    d.innerHTML = `<label for="${id}"><span>${c.texto}</span><output for="${id}"></output></label><input type="range" id="${id}" min="${c.min}" max="${c.max}" step="${c.passo}" value="${c.valor}">${c.pontas ? `<div class="pontas"><span>${c.pontas[0]}</span><span>${c.pontas[1]}</span></div>` : ''}`;
    const i = d.querySelector('input'), o = d.querySelector('output'), f = () => { const v = +i.value, s = c.formato(v); o.textContent = s; i.setAttribute('aria-valuetext', s); i.style.setProperty('--k', (v - c.min) / (c.max - c.min) * 100 + '%'); c.acao(v); };
    i.addEventListener('input', f); f(); return d;
  }
  const b = document.createElement('button'); b.type = 'button'; b.className = 'b' + (c.principal ? ' p' : ''); b.id = 'c-' + c.id; b.textContent = c.texto; if (c.em) b.dataset.em = c.em.join(' '); c.el = b;
  if ('liga' in c) { b.setAttribute('aria-pressed', c.liga); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); c.acao(v); }; } else b.onclick = () => c.acao(b);
  return b;
}

const ABAS = VISTAS.flatMap(v => (v.etapas || [{}]).map(e => Object.assign(Object.create(v), e, { id: e.id || v.id, vista: v })));
function textos(def) {
  $('titulo').textContent = def.titulo; $('lead').textContent = def.lead; $('escala').textContent = def.escala || '';
  for (const [i, l] of [['observar', def.observar], ['ciencia', def.ciencia]]) $(i).innerHTML = l.map(x => `<li>${x}</li>`).join('');
  $('corpo').scrollTop = 0; canvas.setAttribute('aria-label', `Cena 3D: ${def.titulo}. Setas giram a câmera, mais e menos aproximam.`);
}
/** Mostra só os controles, leituras e rótulos da etapa. */
function filtra(def) {
  document.querySelectorAll('#controles [data-em]').forEach(e => { e.hidden = !e.dataset.em.split(' ').includes(def.id); });
  atual.marcas.forEach(m => { m.some = m.em && !m.em.includes(def.id); });
}
let troca = 0;
async function abre(id) {
  const def = ABAS.find(v => v.id === id) || ABAS[0], n = ++troca; if (atual?.def === def) return;
  document.querySelectorAll('#abas button').forEach(b => { const s = b.dataset.v === def.id; b.setAttribute('aria-selected', s); b.tabIndex = s ? 0 : -1; if (s) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  history.replaceState(null, '', '#' + def.id); 
  if (atual && atual.def.vista === def.vista) { atual.def = def; textos(def); atual.inst.etapa?.(def.id); filtra(def); tamanho(); pos.raioAO = def.ao ?? .5; enquadra(); avisa(`Etapa ${def.titulo} aberta`); return; }
  canvas.classList.add('troca'); $('rotulos').classList.add('off');
  await new Promise(r => setTimeout(r, atual ? 260 : 30)); if (n !== troca) return;
  if (atual) { descarta(atual); atual = null; }
  textos(def); tempo = 0;
  const cena = new THREE.Scene(), inst = def.monta({ cena, r: rngOf(1234), le });
  cena.traverse(o => [].concat(o.material || []).forEach(m => { if (m.isMeshStandardMaterial && !m.userData.env) { m.envMapIntensity *= cena.userData.env ?? 1; m.userData.env = true; } }));
  $('leituras').replaceChildren(...inst.leituras.flatMap(([k, r]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = r; leituras[k] = b; return [a, b]; })); $('leituras').hidden = !inst.leituras.length;
  $('controles').replaceChildren(...inst.controles.map(controle)); $('controles').hidden = !inst.controles.length;
  const R = $('rotulos'); R.replaceChildren(); const marcas = inst.rotulos.map(([html, p, em]) => { const e = document.createElement('div'); e.className = 'rot'; e.innerHTML = `<i></i><b></b><span>${html}</span>`; R.append(e); return { e, l: e.children[0], s: e.children[2], p, em, w: 0 }; });
  marcas.forEach(m => { m.w = m.s.offsetWidth; m.h = m.s.offsetHeight; });
  atual = { def, cena, inst, marcas }; inst.etapa?.(def.id); filtra(def); pos.abre = def.abre ?? 18; pos.raioAO = def.ao ?? .5;
  tamanho(); enquadra(true); pos.abreAlvo = pos.abre; inst.tick(0, .001); passo(.001); renderer.info.reset(); desenha();
  avisa(`Vista ${def.titulo} aberta`);
  canvas.classList.remove('troca'); $('carga').classList.add('fim'); $('rotulos').classList.toggle('off', !rotulos); ultimo = performance.now(); amostras = []; quadro = 0;
}

const pv = V();
function rotula() {
  if (!rotulos || !atual) return; const caixas = [], cx = livre.x + livre.w / 2;
  const L = atual.marcas.map(m => { const q = typeof m.p === 'function' ? m.p() : m.p; if (!q) return { m, x: 0, y: 0, z: 9 }; pv.copy(q).project(camera); return { m, x: (pv.x * .5 + .5) * W, y: (.5 - pv.y * .5) * H, z: pv.z }; }).sort((a, b) => a.y - b.y);
  for (const { m, x, y, z } of L) {
    const fora = m.some || z > 1 || x < livre.x + 8 || x > livre.x + livre.w - 8 || y < livre.y + 4 || y > livre.y + livre.h - 4; m.e.style.visibility = fora ? 'hidden' : ''; if (fora) continue;
    const lado = x < cx ? -1 : 1, gap = W < 700 ? 16 : 34; let bx = lado < 0 ? x - gap - m.w : x + gap, by = y - m.h / 2 - 12; bx = clamp(bx, livre.x + 6, livre.x + livre.w - m.w - 6);
    for (let k = 0; k < 8; k++) { const c = caixas.find(c => bx < c[0] + c[2] + 4 && bx + m.w + 4 > c[0] && by < c[1] + c[3] + 4 && by + m.h + 4 > c[1]); if (!c) break; by = c[1] + c[3] + 5; }
    by = clamp(by, livre.y + 4, livre.y + livre.h - m.h - 4); caixas.push([bx, by, m.w, m.h]);
    m.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.s.style.transform = `translate(${(bx - x).toFixed(1)}px,${(by - y).toFixed(1)}px)`;
    const ex = clamp(0, bx - x, bx - x + m.w), ey = by - y + m.h / 2, d = Math.hypot(ex, ey); m.l.style.width = d.toFixed(1) + 'px'; m.l.style.transform = `rotate(${Math.atan2(ey, ex).toFixed(3)}rad)`;
  }
}
function passo(dt) {
  if (voo) { parado = -1; voo.t = Math.min(1, voo.t + dt / 1.6); const k = sstep(0, 1, sstep(-.15, 1, voo.t) * 1.02), a = voo.s0, b = voo.s1; orbit.target.lerpVectors(voo.a0, voo.alvo, k); pos.abre = mix(voo.ab0, voo.ab1, k);
    camera.position.setFromSphericalCoords(Math.exp(mix(Math.log(a.radius), Math.log(b.radius), k)), mix(a.phi, b.phi, k), mix(a.theta, b.theta, k)).add(orbit.target); if (voo.t === 1) voo = null; }
  orbit.update(); const lim = atual.def.tam[0] * .5, a = V(...atual.def.alvo), d = orbit.target.clone().sub(a); if (d.length() > lim) orbit.target.copy(a).add(d.setLength(lim));
}
function desenha(k = -1) {
  const s = atual.cena.userData.sol; if (s) { s.shadow.radius = s.userData.raio + (k > 0 ? k % 64 / 4096 : 0); if (k < 0 && atual.vivo !== false) s.shadow.needsUpdate = true; }
  if (NIVEL) pos.desenha(atual.cena, camera.position.distanceTo(orbit.target), tempo, escala, k); else { renderer.setRenderTarget(null); renderer.render(atual.cena, camera); }
}
/** Em movimento: resolução ajustada ao aparelho. Parada: soma quadros levemente deslocados até a imagem ficar limpa, e então descansa. */
function quadroAtual() {
  camera.updateMatrixWorld(); let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(camera.matrixWorld.elements[i] - antes.elements[i])); antes.copy(camera.matrixWorld);
  atual.vivo = !pausado && (atual.inst.vivo ? atual.inst.vivo() : true); const mexe = atual.vivo || voo || d > 2e-4;
  quieto = mexe ? 0 : quieto + 1; if (quieto < 5) { if (parado >= 0) { treme(0, 0); parado = -1; } desenha(); return true; }
  if (++parado >= (NIVEL ? pos.quadros : 1)) { parado = Math.min(parado, 1e6); return false; }
  const p = 1 / renderer.getPixelRatio(); if (parado) treme(halton(parado, 2) * p, halton(parado, 3) * p); desenha(parado); if (parado) treme(0, 0); return false;
}

let amostras = [], quadro = 0, media = 0;
function laco(agora) {
  requestAnimationFrame(laco); const bruto = (agora - ultimo) / 1000; ultimo = agora; if (!atual || document.hidden) return;
  // O carimbo do rAF pode vir atrasado e deixar o intervalo negativo.
  const dt = clamp(bruto, 0, .05); if (!pausado) { tempo += dt; atual.inst.tick(tempo, dt); }
  passo(dt); renderer.info.reset(); const movendo = quadroAtual(); rotula();
  // Ajusta a resolução do movimento para manter a fluidez.
  if (!movendo) { amostras.length = 0; quadro = 0; } else if (++quadro > 4 && bruto < 3) { amostras.push(bruto * 1000); if (amostras.length >= (bruto > .15 ? 4 : 10)) { media = amostras.sort((a, b) => a - b)[amostras.length >> 1]; amostras = []; quadro = 0; if (QUAL !== 'alta' && (media > 34 || (media < 19 && escala < 1))) { const e = clamp(escala * clamp(Math.sqrt(27 / media), .7, 1.12), .36, 1); if (Math.abs(e - escala) > .03) escala = Math.round(e * 50) / 50; } } }
}

document.title = TITULO; $('obra').textContent = OBRA; document.documentElement.style.cssText = Object.entries(CORES).map(([k, v]) => `--${k}:${v}`).join(';');
ABAS.forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.dataset.v = v.id; b.textContent = v.aba; b.title = `${v.titulo} (${i + 1})`; b.setAttribute('aria-controls', 'painel'); b.onclick = () => abre(v.id); $('abas').append(b); });
$('abas').hidden = ABAS.length < 2;
$('abas').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = (ABAS.indexOf(atual?.def) + d + ABAS.length) % ABAS.length; $('abas').children[i].focus(); abre(ABAS[i].id); });
const fSom = () => { const v = som.alterna(); $('btSom').setAttribute('aria-pressed', v); avisa(v ? 'Som ligado' : 'Som desligado'); }; $('btSom').onclick = fSom;
/* Ponteiro na cena: passar, tocar e arrastar peças; o que a cena não usar fica com a câmera. */
const raio = new THREE.Raycaster(), pt = new THREE.Vector2(); let baixo = null, pegou = false;
const mira = e => { const r = canvas.getBoundingClientRect(); pt.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); raio.setFromCamera(pt, camera); return raio; };
canvas.addEventListener('pointerdown', e => { if (!atual) return; baixo = { x: e.clientX, y: e.clientY, id: e.pointerId }; pegou = !!atual.inst.pega?.(mira(e)); if (pegou) { orbit.enabled = false; canvas.setPointerCapture(e.pointerId); } }, true);
canvas.addEventListener('pointermove', e => { if (!atual) return; if (pegou) atual.inst.arrasta?.(mira(e)); else if (!e.buttons) canvas.classList.toggle('alvo', !!atual.inst.passa?.(mira(e))); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (!baixo || !atual) return; if (pegou) atual.inst.solta?.(mira(e)); else if (t === 'pointerup' && e.target === canvas && Math.hypot(e.clientX - baixo.x, e.clientY - baixo.y) < 7) atual.inst.clica?.(mira(e)); pegou = false; orbit.enabled = true; baixo = null; });
const fRot = () => { rotulos = !rotulos; $('btRot').setAttribute('aria-pressed', rotulos); $('rotulos').classList.toggle('off', !rotulos); };
const fPausa = () => { pausado = !pausado; const b = $('btPausa'); b.setAttribute('aria-pressed', pausado); b.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausar'); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${pausado ? 'M7 4.5v15l12-7.5z' : 'M8 5v14M16 5v14'}"/></svg>`; avisa(pausado ? 'Pausado' : 'Em movimento'); };
$('btRot').onclick = fRot; $('btRot').setAttribute('aria-pressed', rotulos); $('btCam').onclick = () => enquadra(); $('btPausa').onclick = fPausa;
const NQ = { leve: 'Leve', auto: 'Auto', alta: 'Alta' }; $('qual').textContent = NQ[QUAL]; $('qual').setAttribute('aria-label', `Qualidade ${NQ[QUAL]}. Trocar`); $('qual').hidden = !window.S3D; $('qual').onclick = () => S3D.quality({ leve: 'auto', auto: 'alta', alta: 'leve' }[QUAL]);
$('dobra').onclick = () => { const a = $('painel').classList.toggle('aberto'); $('dobra').setAttribute('aria-expanded', a); $('dobra').setAttribute('aria-label', a ? 'Recolher texto da vista' : 'Mostrar texto da vista'); $('dobra').innerHTML = `<svg viewBox="0 0 24 24"><path d="${a ? 'm6 9 6 6 6-6' : 'm6 15 6-6 6 6'}"/></svg>`; };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !atual) return; const forma = /^(INPUT|BUTTON|SUMMARY|SELECT)$/.test(e.target.tagName), k = e.key;
  if (/^[1-9]$/.test(k) && ABAS[k - 1]) abre(ABAS[k - 1].id); else if (k === 'm' || k === 'M') fSom(); else if (k === 'r' || k === 'R') enquadra(); else if (k === 'l' || k === 'L') fRot();
  else if (k === ' ' && !forma) { e.preventDefault(); fPausa(); }
  else if (!forma && /^(Arrow|[+=-]$)/.test(k)) {
    e.preventDefault(); voo = null; const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
    if (k === 'ArrowLeft') s.theta -= .12; if (k === 'ArrowRight') s.theta += .12; if (k === 'ArrowUp') s.phi -= .09; if (k === 'ArrowDown') s.phi += .09; if (k === '-') s.radius *= 1.1; if (k === '+' || k === '=') s.radius /= 1.1;
    s.phi = clamp(s.phi, orbit.minPolarAngle, orbit.maxPolarAngle); s.radius = clamp(s.radius, orbit.minDistance, orbit.maxDistance); camera.position.setFromSpherical(s).add(orbit.target);
  }
});
let tr; addEventListener('resize', () => { clearTimeout(tr); tr = setTimeout(() => { tamanho(); enquadra(true); }, 120); });
addEventListener('hashchange', () => abre(location.hash.slice(1)));
document.addEventListener('visibilitychange', () => { ultimo = performance.now(); });
// Ponte do Launcher (sangi-bridge.js): pausa, retomada e reinício vindos do player.
addEventListener('sangi:pause', () => { if (!pausado) fPausa(); });
addEventListener('sangi:resume', () => { if (pausado) fPausa(); });
addEventListener('sangi:reset', () => location.reload());
if (window.__SANGI_PAUSED__ && !pausado) fPausa();
/** Miniatura da cena (sem interface) para o teste comparar o antes e o depois de um controle. */
function foto(w = 96, h = 60) { atual.inst.tick(tempo, 0); renderer.info.reset(); parado = -1; quieto = 0; desenha(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, w, h); return Array.from(g.getImageData(0, 0, w, h).data).filter((_, i) => i % 4 < 3); }
// Diagnóstico usado nos testes (memória, triângulos, estado da simulação).
window.__cena = { vistas: ABAS.map(v => v.id), abre, get pronto() { return !!atual; }, info: () => { let tri = 0, obj = 0; atual.cena.traverse(o => { if (o.isMesh && o.visible) { obj++; tri += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } }); return { vista: atual.def.id, tri: Math.round(tri), obj, chamadas: renderer.info.render.calls, geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures, programas: renderer.info.programs.length, media: +media.toFixed(1), escala, parado, nivel: NIVEL }; }, sim: () => atual.inst.depura?.(), avanca: (s, h = 1 / 60) => { for (let i = 0; i < s / h; i++) { tempo += h; atual.inst.tick(tempo, h); passo(h); } }, fps: async () => { const t = performance.now(); let n = 0; while (performance.now() - t < 1500) { await new Promise(requestAnimationFrame); n++; } return +(n / (performance.now() - t) * 1000).toFixed(1); }, camera, orbit, vista: () => atual, foto };
abre(location.hash.slice(1) || ABAS[0].id).then(() => requestAnimationFrame(laco)).catch(e => { console.error(e); $('carga').innerHTML = '<span>Não foi possível montar a cena. Recarregue a página.</span>'; });
