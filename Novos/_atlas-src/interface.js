/* ───────────── Interface e gerenciador de vistas ───────────── */
let atual = null, tempo = 0, pausado = false, rotulos = !matchMedia('(max-width: 480px)').matches, escala = 1, ultimo = performance.now(), W = 1, H = 1, livre = { x: 0, y: 0, w: 1, h: 1 };
const leituras = {};
const le = (id, texto) => { const e = leituras[id]; if (e && e.textContent !== texto) e.textContent = texto; };
const avisa = t => { $('aviso').textContent = t; };

function area() {
  // Parte da tela sem painéis: a cena é centralizada nela, não na janela inteira.
  const p = $('painel').getBoundingClientRect(), a = $('abas').getBoundingClientRect(), b = $('barra').getBoundingClientRect(), estreito = p.width > W * .6;
  livre = estreito ? { x: 0, y: b.bottom, w: W, h: Math.max(H * .3, p.top - b.bottom) } : { x: p.right, y: 0, w: W - p.right, h: a.top };
}
function tamanho() {
  W = innerWidth; H = innerHeight; const pr = Math.min(devicePixelRatio, 2) * escala;
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false); if (NIVEL) pos.tamanho(Math.round(W * pr), Math.round(H * pr));
  area(); camera.aspect = W / H; camera.setViewOffset(W, H, W / 2 - (livre.x + livre.w / 2), H / 2 - (livre.y + livre.h / 2), W, H); camera.updateProjectionMatrix();
}
function distancia(d) { const t = Math.tan(camera.fov * Math.PI / 360), [w, h] = d.tam; return Math.max(h / 2 / t * H / livre.h, w / 2 / t * H / livre.w) * 1.04; }
let voo = null;
function enquadra(ja) {
  if (!atual) return; const d = atual.def, D = distancia(d), [az, el] = d.cam, alvo = V(...d.alvo), p = alvo.clone().add(V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(D));
  orbit.minDistance = D * (d.perto || .22); orbit.maxDistance = D * 1.7; orbit.minPolarAngle = .15; orbit.maxPolarAngle = Math.PI * (d.polar || .53);
  if (ja || CALMO) { voo = null; camera.position.copy(p); orbit.target.copy(alvo); orbit.update(); }
  else voo = { t: 0, p0: camera.position.clone(), a0: orbit.target.clone(), p, alvo };
}
orbit.addEventListener('start', () => { voo = null; });

function descarta(v) {
  v.inst?.fim?.(); const G = new Set(), M = new Set(), T = new Set();
  v.cena.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) G.add(o.geometry); if (o.isDirectionalLight) o.dispose(); [].concat(o.material || []).forEach(m => M.add(m)); });
  M.forEach(m => { for (const k in m) if (m[k]?.isTexture && k !== 'envMap') T.add(m[k]); m.dispose(); }); G.forEach(g => g.dispose()); T.forEach(t => t.dispose()); v.cena.userData.lixo?.forEach(x => x.dispose()); v.cena.environment = null;
}

function controle(c) {
  if (c.tipo === 'linha') { const d = document.createElement('div'); d.className = 'linha'; c.itens.forEach(i => d.append(controle(i))); return d; }
  if (c.tipo === 'faixa') {
    const d = document.createElement('div'), id = 'c-' + c.id; d.className = 'campo';
    d.innerHTML = `<label for="${id}"><span>${c.texto}</span><output for="${id}"></output></label><input type="range" id="${id}" min="${c.min}" max="${c.max}" step="${c.passo}" value="${c.valor}">${c.pontas ? `<div class="pontas"><span>${c.pontas[0]}</span><span>${c.pontas[1]}</span></div>` : ''}`;
    const i = d.querySelector('input'), o = d.querySelector('output'), f = () => { const v = +i.value, s = c.formato(v); o.textContent = s; i.setAttribute('aria-valuetext', s); i.style.setProperty('--k', (v - c.min) / (c.max - c.min) * 100 + '%'); c.acao(v); };
    i.addEventListener('input', f); f(); return d;
  }
  const b = document.createElement('button'); b.type = 'button'; b.className = 'b' + (c.principal ? ' p' : ''); b.id = 'c-' + c.id; b.textContent = c.texto; c.el = b;
  if ('liga' in c) { b.setAttribute('aria-pressed', c.liga); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); c.acao(v); }; } else b.onclick = () => c.acao(b);
  return b;
}

let troca = 0;
async function abre(id) {
  const def = VISTAS.find(v => v.id === id) || VISTAS[0], n = ++troca; if (atual?.def === def) return; montaAbas(def.tema);
  document.querySelectorAll('#abas button').forEach(b => { const s = b.dataset.v === def.id; b.setAttribute('aria-selected', s); b.tabIndex = s ? 0 : -1; if (s) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  history.replaceState(null, '', '#' + def.id); canvas.classList.add('troca'); $('rotulos').classList.add('off');
  await new Promise(r => setTimeout(r, atual ? 260 : 30)); if (n !== troca) return;
  if (atual) { descarta(atual); atual = null; }
  $('titulo').textContent = def.titulo; $('lead').textContent = def.lead; $('escala').textContent = def.escala || '';
  for (const [i, l] of [['observar', def.observar], ['ciencia', def.ciencia]]) $(i).innerHTML = l.map(x => `<li>${x}</li>`).join('');
  $('corpo').scrollTop = 0; tempo = 0;
  const cena = new THREE.Scene(), inst = def.monta({ cena, r: rngOf(1234), le });
  cena.traverse(o => [].concat(o.material || []).forEach(m => { if (m.isMeshStandardMaterial && !m.userData.env) { m.envMapIntensity *= cena.userData.env ?? 1; m.userData.env = true; } }));
  $('leituras').replaceChildren(...inst.leituras.flatMap(([k, r]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = r; leituras[k] = b; return [a, b]; })); $('leituras').hidden = !inst.leituras.length;
  $('controles').replaceChildren(...inst.controles.map(controle)); $('controles').hidden = !inst.controles.length;
  const R = $('rotulos'); R.replaceChildren(); const marcas = inst.rotulos.map(([html, p]) => { const e = document.createElement('div'); e.className = 'rot'; e.innerHTML = `<i></i><b></b><span>${html}</span>`; R.append(e); return { e, l: e.children[0], s: e.children[2], p, w: 0 }; });
  marcas.forEach(m => { m.w = m.s.offsetWidth; m.h = m.s.offsetHeight; });
  atual = { def, cena, inst, marcas }; pos.abre = def.abre ?? 18; pos.raioAO = def.ao ?? .5;
  tamanho(); enquadra(true); inst.tick(0, .001); passo(.001); renderer.info.reset(); desenha();
  canvas.setAttribute('aria-label', `Cena 3D: ${def.titulo}. Setas giram a câmera, mais e menos aproximam.`); avisa(`Vista ${def.titulo} aberta`);
  canvas.classList.remove('troca'); $('carga').classList.add('fim'); $('rotulos').classList.toggle('off', !rotulos); ultimo = performance.now(); amostras = []; quadro = 0;
}

const pv = V();
function rotula() {
  if (!rotulos || !atual) return; const caixas = [], cx = livre.x + livre.w / 2;
  const L = atual.marcas.map(m => { pv.copy(typeof m.p === 'function' ? m.p() : m.p).project(camera); return { m, x: (pv.x * .5 + .5) * W, y: (.5 - pv.y * .5) * H, z: pv.z }; }).sort((a, b) => a.y - b.y);
  for (const { m, x, y, z } of L) {
    const fora = z > 1 || x < livre.x + 8 || x > livre.x + livre.w - 8 || y < livre.y + 4 || y > livre.y + livre.h - 4; m.e.style.visibility = fora ? 'hidden' : ''; if (fora) continue;
    const lado = x < cx ? -1 : 1, gap = W < 700 ? 16 : 34; let bx = lado < 0 ? x - gap - m.w : x + gap, by = y - m.h / 2 - 12; bx = clamp(bx, livre.x + 6, livre.x + livre.w - m.w - 6);
    for (let k = 0; k < 8; k++) { const c = caixas.find(c => bx < c[0] + c[2] + 4 && bx + m.w + 4 > c[0] && by < c[1] + c[3] + 4 && by + m.h + 4 > c[1]); if (!c) break; by = c[1] + c[3] + 5; }
    by = clamp(by, livre.y + 4, livre.y + livre.h - m.h - 4); caixas.push([bx, by, m.w, m.h]);
    m.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.s.style.transform = `translate(${(bx - x).toFixed(1)}px,${(by - y).toFixed(1)}px)`;
    const ex = clamp(0, bx - x, bx - x + m.w), ey = by - y + m.h / 2, d = Math.hypot(ex, ey); m.l.style.width = d.toFixed(1) + 'px'; m.l.style.transform = `rotate(${Math.atan2(ey, ex).toFixed(3)}rad)`;
  }
}
function passo(dt) {
  if (voo) { voo.t = Math.min(1, voo.t + dt / .8); const k = sstep(0, 1, voo.t); camera.position.lerpVectors(voo.p0, voo.p, k); orbit.target.lerpVectors(voo.a0, voo.alvo, k); if (voo.t === 1) voo = null; }
  orbit.update(); const lim = atual.def.tam[0] * .5, a = V(...atual.def.alvo), d = orbit.target.clone().sub(a); if (d.length() > lim) orbit.target.copy(a).add(d.setLength(lim));
}
function desenha() { if (NIVEL) pos.desenha(atual.cena, camera.position.distanceTo(orbit.target), tempo); else { renderer.setRenderTarget(null); renderer.render(atual.cena, camera); } }

let amostras = [], quadro = 0, media = 0;
function laco(agora) {
  requestAnimationFrame(laco); const bruto = (agora - ultimo) / 1000; ultimo = agora; if (!atual || document.hidden) return;
  // O carimbo do rAF pode vir atrasado e deixar o intervalo negativo.
  const dt = clamp(bruto, 0, .05); if (!pausado) { tempo += dt; atual.inst.tick(tempo, dt); }
  passo(dt); renderer.info.reset(); desenha(); rotula();
  // Reduz a resolução aos poucos se o aparelho não acompanhar.
  if (++quadro > 40 && bruto < .5) { amostras.push(bruto); if (amostras.length >= 60) { media = amostras.sort((a, b) => a - b)[30] * 1000; amostras = []; if (media > 30 && escala > .55 && QUAL !== 'alta') { escala = Math.max(.55, escala - .15); tamanho(); } } }
}

const TEMAS = { 1: 'Defesa e ataque', 2: 'Reprodução e dispersão', 3: 'Ambientes extremos' };
let doTema = [], temaAtual = null;
function montaAbas(t) {
  if (t === temaAtual) return; temaAtual = t; doTema = VISTAS.filter(v => v.tema === t); $('tema').value = t; $('abas').replaceChildren(); $('abas').scrollLeft = 0; document.title = `Atlas Botânico Vivo — ${TEMAS[t]}`;
  doTema.forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.dataset.v = v.id; b.textContent = v.aba; b.title = `${v.titulo} (${i + 1})`; b.setAttribute('aria-controls', 'painel'); b.onclick = () => abre(v.id); $('abas').append(b); });
}
[...new Set(VISTAS.map(v => v.tema))].forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = TEMAS[t]; $('tema').append(o); });
$('tema').onchange = e => abre(VISTAS.find(v => v.tema === +e.target.value).id);
$('abas').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = (doTema.indexOf(atual?.def) + d + doTema.length) % doTema.length; $('abas').children[i].focus(); abre(doTema[i].id); });
const fRot = () => { rotulos = !rotulos; $('btRot').setAttribute('aria-pressed', rotulos); $('rotulos').classList.toggle('off', !rotulos); };
const fPausa = () => { pausado = !pausado; const b = $('btPausa'); b.setAttribute('aria-pressed', pausado); b.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausar'); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${pausado ? 'M7 4.5v15l12-7.5z' : 'M8 5v14M16 5v14'}"/></svg>`; avisa(pausado ? 'Pausado' : 'Em movimento'); };
$('btRot').onclick = fRot; $('btRot').setAttribute('aria-pressed', rotulos); $('btCam').onclick = () => enquadra(); $('btPausa').onclick = fPausa;
const NQ = { leve: 'Leve', auto: 'Auto', alta: 'Alta' }; $('qual').textContent = NQ[QUAL]; $('qual').setAttribute('aria-label', `Qualidade ${NQ[QUAL]}. Trocar`); $('qual').hidden = !window.S3D; $('qual').onclick = () => S3D.quality({ leve: 'auto', auto: 'alta', alta: 'leve' }[QUAL]);
$('dobra').onclick = () => { const a = $('painel').classList.toggle('aberto'); $('dobra').setAttribute('aria-expanded', a); $('dobra').setAttribute('aria-label', a ? 'Recolher texto da vista' : 'Mostrar texto da vista'); $('dobra').innerHTML = `<svg viewBox="0 0 24 24"><path d="${a ? 'm6 9 6 6 6-6' : 'm6 15 6-6 6 6'}"/></svg>`; };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !atual) return; const forma = /^(INPUT|BUTTON|SUMMARY|SELECT)$/.test(e.target.tagName), k = e.key;
  if (/^[1-9]$/.test(k) && doTema[k - 1]) abre(doTema[k - 1].id); else if (k === 'r' || k === 'R') enquadra(); else if (k === 'l' || k === 'L') fRot();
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
function foto(w = 96, h = 60) { atual.inst.tick(tempo, 0); renderer.info.reset(); desenha(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, w, h); return Array.from(g.getImageData(0, 0, w, h).data).filter((_, i) => i % 4 < 3); }
// Diagnóstico usado nos testes (memória, triângulos, estado da simulação).
window.__atlas = { vistas: VISTAS.map(v => v.id), abre, get pronto() { return !!atual; }, info: () => { let tri = 0, obj = 0; atual.cena.traverse(o => { if (o.isMesh && o.visible) { obj++; tri += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } }); return { vista: atual.def.id, tri: Math.round(tri), obj, chamadas: renderer.info.render.calls, geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures, programas: renderer.info.programs.length, media: +media.toFixed(1), escala, nivel: NIVEL }; }, sim: () => atual.inst.depura?.(), avanca: (s, h = 1 / 60) => { for (let i = 0; i < s / h; i++) { tempo += h; atual.inst.tick(tempo, h); } }, camera, orbit, vista: () => atual, foto };
abre(location.hash.slice(1) || VISTAS[0].id).then(() => requestAnimationFrame(laco)).catch(e => { console.error(e); $('carga').innerHTML = '<span>Não foi possível montar a cena. Recarregue a página.</span>'; });
