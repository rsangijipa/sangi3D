/* ───────────── Interface ───────────── */
const SELOS = { real: ['●', 'Estrutura real'], ilustrativo: ['◐', 'Ilustrativo'], ficcao: ['✦', 'Especulativo'] };
const svg = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const diz = t => { $('aviso').textContent = ''; requestAnimationFrame(() => $('aviso').textContent = t); };
const vertical = matchMedia('(min-width: 760px)');
const inicial = {};
let pontoAtivo = null, rotulosOn = true, rotulos = [], medidas = null;

function preenche(id, k) { id.style.setProperty('--k', k * 100 + '%'); }
function criaCampo(c) {
  const d = document.createElement('div'); d.className = 'campo'; if (c.only) d.dataset.only = c.only;
  d.innerHTML = `<label for="c-${c.id}">${c.rot}<output id="o-${c.id}"></output></label><input id="c-${c.id}" type="range" min="${c.min}" max="${c.max}" step="${c.passo ?? 'any'}">`;
  $('campos').append(d); const i = d.querySelector('input'), o = d.querySelector('output');
  c.poe = (v, avisa = true) => { v = clamp(v, c.min, c.max); i.value = v; preenche(i, (v - c.min) / (c.max - c.min)); if (c.id === 'foco') est.foco = v; else est.v[c.id] = v; c.mostra(); if (avisa && mundo) mundo.onAction(c.id, v); };
  c.mostra = () => { const t = c.fmt(+i.value); if (o.textContent !== t) { o.textContent = t; i.setAttribute('aria-valuetext', t); } };
  i.addEventListener('input', () => { if (c.id === 'foco') { est.focoPonto = null; marcaFoco(); } c.poe(+i.value); });
  inicial[c.id] = c.val;
}
const campoFoco = { id: 'foco', rot: 'Foco óptico', min: 0, max: 1, val: .5, fmt: () => { const micro = est.s >= .5, cam = micro && !META.unica ? camB : camA, d = cam.userData.d; if (!d) return '0'; const m = ((focoZ[micro ? 1 : 0]) - d) * focoUn; return Math.abs(m) < d * focoUn * .004 ? 'no plano' : metros(m, true); } };
const alterna = (id, on) => $(id).setAttribute('aria-pressed', String(on));

function montaInterface() {
  $('acoes').innerHTML = META.acoes.map(a => `<button class="acao" type="button" data-acao="${a.id}"${a.alterna ? ' aria-pressed="false"' : ''}>${svg(a.ic)}${a.rot}</button>`).join('');
  $('dock').innerHTML = META.acoes.map(a => `<button type="button" data-acao="${a.id}"${a.alterna ? ' aria-pressed="false"' : ''}>${svg(a.ic)}${a.curto || a.rot}</button>`).join('') +
    `<button type="button" id="dkPausa" aria-pressed="false">${svg('<path d="M8 5v14M16 5v14"/>')}Pausa</button><button type="button" id="dkCard" aria-expanded="false" aria-controls="card">${svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>')}Controles</button>`;
  document.querySelectorAll('[data-acao]').forEach(b => {
    const a = META.acoes.find(x => x.id === b.dataset.acao);
    if (a.segura) {
      const solta = () => { if (b.dataset.on) { delete b.dataset.on; mundo?.onAction(a.id, { fim: true }); } };
      b.addEventListener('pointerdown', () => { b.dataset.on = 1; mundo?.onAction(a.id, { inicio: true }); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, solta);
      b.addEventListener('click', e => { if (e.detail === 0) { mundo?.onAction(a.id, { inicio: true }); setTimeout(() => mundo?.onAction(a.id, { fim: true }), 1400); } });
    } else b.addEventListener('click', () => {
      if (a.atm) { est.atm = est.atm ? 0 : 1; mundo?.setAtmosphere(est.atm); document.querySelectorAll(`[data-acao=${a.id}]`).forEach(x => x.setAttribute('aria-pressed', String(!!est.atm))); diz(a.atm[est.atm]); }
      else { mundo?.onAction(a.id); diz(a.rot); }
    });
  });
  META.campos.forEach((c, i) => { if (i === 2) criaCampo(campoFoco); criaCampo(c); }); if (META.campos.length < 3) criaCampo(campoFoco);
  for (const x of META.extras || []) {
    const b = document.createElement('button'); b.className = 'chave'; b.type = 'button'; b.id = 'x-' + x.id; b.textContent = x.rot; if (x.only) b.dataset.only = x.only; $('extras').append(b);
    x.poe = v => { est.v[x.id] = v; alterna(b.id, v); mundo?.onAction(x.id, v); }; b.onclick = () => x.poe(!est.v[x.id]);
  }
  $('limites').innerHTML = META.limites.map(t => `<li>${t}</li>`).join(''); $('nota').textContent = META.nota;
  $('reguaNomes').innerHTML = META.regua.map(m => `<span>${metros(m)}</span>`).join('');
  $('lMacro').querySelector('small').textContent = metros(META.escala[0][1]); $('lMicro').querySelector('small').textContent = metros(META.escala.at(-1)[1]);

  /* trilho */
  const tr = $('trilho'); let puxa = false;
  const doPonteiro = e => { const r = tr.getBoundingClientRect(); vaiPara(vertical.matches ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width); };
  tr.addEventListener('pointerdown', e => { puxa = true; tr.setPointerCapture(e.pointerId); doPonteiro(e); }); tr.addEventListener('pointermove', e => puxa && doPonteiro(e));
  for (const t of ['pointerup', 'pointercancel']) tr.addEventListener(t, () => puxa = false);
  tr.addEventListener('keydown', e => { const p = { Home: 0, End: 1, PageUp: est.alvoS - .1, PageDown: est.alvoS + .1 }[e.key]; if (p !== undefined) { e.preventDefault(); vaiPara(p); } });
  $('rMacro').onclick = () => vaiPara(0); $('rMicro').onclick = () => vaiPara(META.micro);
  /* chaves */
  $('btCampo').onclick = () => { est.campo = !est.campo; alterna('btCampo', est.campo); mundo.onAction('campoEscuro', est.campo); };
  $('btCorte').onclick = () => { est.corte = !est.corte; alterna('btCorte', est.corte); mundo.onAction('corte', est.corte); };
  $('btLenta').onclick = () => { est.lenta = !est.lenta; alterna('btLenta', est.lenta); };
  $('btPausa').onclick = $('dkPausa').onclick = pausa; $('btReset').onclick = reinicia; $('btRot').onclick = mostraRotulos;
  $('btAjuda').onclick = () => $('ajuda').showModal(); $('btFecha').onclick = () => $('ajuda').close();
  $('ajuda').addEventListener('click', e => { if (e.target === $('ajuda')) $('ajuda').close(); });
  $('dkCard').onclick = () => abreCard(!$('card').classList.contains('aberto'));
  $('abertura').oninput = e => poeAbertura(+e.target.value / 100);
  $('qual').onclick = e => { const q = e.target.dataset?.q; if (q) poeQualidade(q); };
  $('retry').onclick = () => location.reload();
  vertical.addEventListener('change', () => abreCard(false)); abreCard(false);
  addEventListener('keydown', teclas); addEventListener('resize', () => { redimensiona(); medidas = null; });
  addEventListener('sangi:pause', () => { if (!est.pausa) pausa(); }); addEventListener('sangi:resume', () => { if (est.pausa) pausa(); }); addEventListener('sangi:reset', reinicia);
}
function abreCard(on) { const movel = !vertical.matches; $('card').classList.toggle('aberto', on); $('card').inert = movel && !on; $('dkCard').setAttribute('aria-expanded', String(on)); }
function pausa() { est.pausa = !est.pausa; alterna('btPausa', est.pausa); alterna('dkPausa', est.pausa); diz(est.pausa ? 'Simulação pausada' : 'Simulação em andamento'); }
function mostraRotulos() { rotulosOn = !rotulosOn; alterna('btRot', rotulosOn); $('rotulos').classList.toggle('off', !rotulosOn); }
function poeAbertura(v) { est.abertura = v; $('abertura').value = v * 100; preenche($('abertura'), v); $('aberturaV').textContent = v < .04 ? 'tudo nítido' : `f/${num(22 / Math.pow(2, v * 4), 1)}`; }
function marcaQual() { document.querySelectorAll('#qual button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === est.qual))); }
function poeQualidade(q) {
  est.qual = q; marcaQual(); const n = q === 'auto' ? nivelInicial() : ['leve', 'equilibrada', 'alta'].indexOf(q); try { localStorage.setItem('mundos:qualidade', q); } catch { /* armazenamento bloqueado */ }
  est.res = 1; if (n !== est.nivel) { est.nivel = n; redimensiona(); Gerente.abre().then(reaplica).catch(falha); } else redimensiona();
}
function reaplica() { for (const c of META.campos) c.poe(est.v[c.id]); for (const x of META.extras || []) x.poe(est.v[x.id]); mundo.onAction('campoEscuro', est.campo); mundo.onAction('corte', est.corte); trocaDominio(est.realm || 'macro'); }
function reinicia() {
  Object.assign(est, { alvoS: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, foco: .5, focoPonto: null, pausa: false, lenta: false, campo: false, corte: false, atm: 0 });
  for (const id of ['btCampo', 'btCorte', 'btLenta', 'btPausa', 'dkPausa']) alterna(id, false); document.querySelectorAll('[data-acao][aria-pressed]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  for (const c of META.campos) c.poe(c.val); campoFoco.poe(.5); for (const x of META.extras || []) x.poe(!!x.val); poeAbertura(META.abertura ?? .5); mundo.setAtmosphere(0); mundo.reinicia?.(); escolhe(null); diz('Cena reiniciada');
}
function teclas(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || $('ajuda').open) return; const campo = e.target.matches?.('input[type=range]'), botao = e.target.matches?.('button,summary,a'), k = e.key;
  if (/^[1-4]$/.test(k)) { document.querySelectorAll('#mundos a')[k - 1].click(); return; }
  if (campo && /^Arrow|Home|End|Page/.test(k)) return;
  if (k === ' ') { if (botao) return; e.preventDefault(); pausa(); }
  else if (k === 'ArrowUp' || k === '+' || k === '=') { e.preventDefault(); vaiPara(est.alvoS + (k === 'ArrowUp' && e.target.id === 'trilho' ? -.03 : .03)); }
  else if (k === 'ArrowDown' || k === '-') { e.preventDefault(); vaiPara(est.alvoS + (k === 'ArrowDown' && e.target.id === 'trilho' ? .03 : -.03)); }
  else if (k === 'ArrowLeft') { e.preventDefault(); est.vyaw = -1.2; } else if (k === 'ArrowRight') { e.preventDefault(); est.vyaw = 1.2; }
  else if (/^l$/i.test(k)) mostraRotulos(); else if (/^r$/i.test(k)) reinicia(); else if (/^h$/i.test(k)) $('ajuda').showModal();
  else if (k === 'Escape') { if ($('card').classList.contains('aberto')) { abreCard(false); $('dkCard').focus(); } else escolhe(null); }
}

/* ───────────── Pontos de interesse ───────────── */
function trocaDominio(realm) {
  const r = realm === 'membrane' ? (est.s < .5 ? 'macro' : 'micro') : realm;
  if (!mundo) return; const ps = realm === 'membrane' ? [] : mundo.pontos[r];
  $('rotulos').replaceChildren(); rotulos = ps.map(p => {
    const d = document.createElement('div'); d.className = 'rot'; d.innerHTML = `<b></b><i></i><button type="button" aria-pressed="false"><span data-m="${SELOS[p.selo][0]}">${p.nome}</span></button>`;
    d.querySelector('button').onclick = () => escolhe(p); $('rotulos').append(d); return { p, d, b: d.querySelector('button'), i: d.querySelector('i'), lado: 1, y: null, w: 0 };
  });
  $('focos').innerHTML = ps.map((p, i) => `<button type="button" data-f="${i}" aria-pressed="false">${p.nome}</button>`).join('');
  $('focos').onclick = e => { const p = ps[e.target.dataset?.f]; if (p) escolhe(p); };
  escolhe(null); medidas = null;
}
function escolhe(p) {
  const c = p || META; pontoAtivo = p; $('titulo').textContent = p ? p.nome : META.titulo; $('selo').dataset.selo = c.selo; $('selo').textContent = `${SELOS[c.selo][1]}${c.sub ? ' • ' + c.sub : ''}`;
  $('descricao').textContent = p ? p.texto : META.texto[est.s >= .5 ? 'micro' : 'macro'];
  if (p) { est.focoPonto = { pos: p.pos, realm: est.s >= .5 ? 'micro' : 'macro', p }; diz(`Foco em ${p.nome}`); if (!vertical.matches) abreCard(true); }
  marcaFoco();
}
function marcaFoco() { const p = est.focoPonto?.p; rotulos.forEach((r, i) => { const on = r.p === p; r.b.setAttribute('aria-pressed', String(on)); $('focos').children[i]?.setAttribute('aria-pressed', String(on)); }); }
const _p = V(); let caixas = [], tCaixa = 0;
function posicionaRotulos() {
  if (!rotulosOn || !rotulos.length) return; const micro = est.s >= .5, cam = micro && !META.unica ? camB : camA, W = LARG.w, H = LARG.h;
  if (performance.now() - tCaixa > 400) { tCaixa = performance.now(); caixas = [...document.querySelectorAll('#mundos,#rail,#card,#regua,#dock')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map(e => e.getBoundingClientRect()); }
  const livres = [], esq = vertical.matches ? 170 : 8, topo = vertical.matches ? 84 : 110;
  const lista = rotulos.map(r => { _p.copy(r.p.pos()).project(cam); r.x = (_p.x + 1) / 2 * W; r.yy = (1 - _p.y) / 2 * H; r.ok = _p.z < 1 && r.x > 20 && r.x < W - 20 && r.yy > topo - 20 && r.yy < H - 20 && !caixas.some(c => r.x > c.left - 6 && r.x < c.right + 6 && r.yy > c.top - 6 && r.yy < c.bottom + 6); if (!r.w) r.w = r.b.offsetWidth || 120; return r; }).sort((a, b) => a.yy - b.yy);
  for (const r of lista) {
    if (!r.ok) { r.d.style.visibility = 'hidden'; continue; }
    const cabe = l => { const x0 = l > 0 ? r.x + 34 : r.x - 34 - r.w; return x0 > esq - (vertical.matches ? 0 : 4) && x0 + r.w < W - 8 && !caixas.some(c => x0 < c.right && x0 + r.w > c.left && r.yy - 40 < c.bottom && r.yy - 8 > c.top); };
    if (!cabe(r.lado)) r.lado = -r.lado; if (!cabe(r.lado)) { r.d.style.visibility = 'hidden'; continue; }
    const x0 = r.lado > 0 ? r.x + 34 : r.x - 34 - r.w; let y = r.yy - 24;
    for (let k = 0; k < 6; k++) { const c = livres.find(o => x0 < o.x + o.w + 4 && x0 + r.w + 4 > o.x && Math.abs(y - o.y) < 31); if (!c) break; y = c.y + 31; }
    livres.push({ x: x0, y, w: r.w }); r.y = r.y === null ? y - r.yy : mix(r.y, y - r.yy, .25);
    const lx = r.lado * 34, ly = r.y; r.d.style.visibility = ''; r.d.style.transform = `translate(${r.x.toFixed(1)}px,${r.yy.toFixed(1)}px)`;
    r.b.style.transform = `translate(${(r.lado > 0 ? lx : lx - r.w).toFixed(1)}px,${(ly - 22).toFixed(1)}px)`; r.i.style.width = Math.hypot(lx, ly) + 'px'; r.i.style.transform = `rotate(${Math.atan2(ly, lx)}rad)`;
  }
}

/* ───────────── Leituras contínuas ───────────── */
let sAnt = -1;
function depois() {
  posicionaRotulos(); campoFoco.mostra();
  const cam = est.s >= .5 && !META.unica ? camB : camA, chave = est.s + cam.userData.campo + LARG.h; if (chave === sAnt) return; sAnt = chave;
  const L = escalaEm(est.s), pct = est.s * 100 + '%', p = $('pino').style; if (vertical.matches) { p.top = pct; p.left = '50%'; } else { p.left = pct; p.top = '50%'; }
  const tr = $('trilho'), rot = est.s < .465 ? 'macro' : est.s > .535 ? 'micro' : 'membrana de transição'; tr.setAttribute('aria-valuenow', Math.round(est.s * 100)); tr.setAttribute('aria-valuetext', `${metros(L)}, ${rot}`); tr.setAttribute('aria-orientation', vertical.matches ? 'vertical' : 'horizontal');
  const lp = $('lPino'), h = tr.clientHeight; lp.textContent = metros(L); lp.style.top = 50 + est.s * h + 'px'; lp.style.opacity = est.s < .07 || est.s > .93 || Math.abs(est.s - .5) < .075 ? 0 : 1;
  $('rMacro').setAttribute('aria-current', String(rot === 'macro')); $('rMicro').setAttribute('aria-current', String(rot === 'micro'));
  /* régua de nomes: posição logarítmica entre marcas vizinhas */
  const g = META.regua; let i = 0; while (i < g.length - 2 && L < g[i + 1]) i++; const f = clamp(Math.log(g[i] / L) / Math.log(g[i] / g[i + 1])), perto = f > .5 ? i + 1 : i;
  [...$('reguaNomes').children].forEach((e, j) => { e.style.color = j === perto ? 'var(--acc2)' : ''; e.style.fontWeight = j === perto ? 600 : ''; });
  if (!medidas) { const r0 = $('reguaNomes').getBoundingClientRect(); medidas = [...$('reguaNomes').children].map(e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 - r0.left; }); }
  $('reguaTraco').firstElementChild.style.left = mix(medidas[i], medidas[i + 1], f) + 'px';
  /* barra de escala verdadeira no plano focal */
  const mpp = cam.userData.campo * focoUn / LARG.h, alvo = mpp * 90, p10 = Math.pow(10, Math.floor(Math.log10(alvo))), n = [5, 2, 1].find(x => x * p10 <= alvo) * p10;
  $('barraReal').firstElementChild.style.width = n / mpp + 'px'; $('escalaAtual').textContent = `${metros(n)} • ampliação ${num(+(2.646e-4 / mpp).toPrecision(2), 2.646e-4 / mpp < 10 ? 1 : 0)}×`;
}
function mostraEstado() { $('estado').textContent = `${Math.round(medidor.fps)} qps • WebGL 2.0 • ${{ leve: 'leve', equilibrada: 'média', alta: 'alta' }[Q().nome]}`; }
function falha(e) { console.error(e); $('loading').classList.add('fim'); $('erroTexto').textContent = /webgl|context/i.test(e.message) && !renderer ? 'Este navegador não ofereceu WebGL 2. Ative a aceleração gráfica ou tente outro navegador.' : e.message || 'Falha desconhecida.'; $('error').hidden = false; mundo = null; $('retry').focus(); }

/* ───────────── Partida ───────────── */
async function parte() {
  document.fonts?.ready.then(() => { medidas = null; sAnt = -1; });
  document.querySelectorAll('#mundos a').forEach(a => a.addEventListener('click', e => { if (a.hasAttribute('aria-current')) { e.preventDefault(); return; } if (location.search && a.search !== location.search) a.search = location.search; }));
  criaRenderer(); const q = new URLSearchParams(location.search); try { est.qual = q.get('q') || localStorage.getItem('mundos:qualidade') || 'auto'; } catch { /* armazenamento bloqueado */ }
  if (!['auto', 'leve', 'equilibrada', 'alta'].includes(est.qual)) est.qual = 'auto';
  est.nivel = est.qual === 'auto' ? nivelInicial() : ['leve', 'equilibrada', 'alta'].indexOf(est.qual);
  montaInterface(); marcaQual(); for (const c of META.campos) c.poe(c.val, false); campoFoco.poe(.5, false); for (const x of META.extras || []) { est.v[x.id] = !!x.val; alterna('x-' + x.id, !!x.val); } poeAbertura(META.abertura ?? .5);
  const s = parseFloat(q.get('s')); if (s >= 0 && s <= 1) est.s = est.alvoS = s;
  ligaEntrada(); await Gerente.abre(); reaplica(); mostraEstado(); requestAnimationFrame(t => { ultimo = t; quadro(t); }); window.__ready = true;
}
window.__mundos = { est, Gerente, medidor, THREE, get renderer() { return renderer; }, get mundo() { return mundo; }, vaiPara, desenha: () => desenha(), avanca };
parte().catch(falha);
