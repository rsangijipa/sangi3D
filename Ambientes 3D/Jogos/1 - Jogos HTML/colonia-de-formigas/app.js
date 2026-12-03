(() => {
  'use strict';
  const { Colony, nodes, point } = AntSim;
  const $ = (id) => document.getElementById(id);

  let sim = new Colony();
  let base = new Colony();
  let paused = false;
  let ended = false;
  let speed = 1;
  let trails = true;
  let showBase = true;
  let view = 'global';
  let quality = 'auto';
  let acc = 0;
  let last = performance.now();
  let ui = 0;

  const msg = (s) => { $('msg').textContent = s; };
  const pressed = (selector, el) => document.querySelectorAll(selector).forEach((b) => b.setAttribute('aria-pressed', String(b === el)));

  const route = $('route');
  function routes() {
    const old = route.value;
    route.replaceChildren(new Option('Selecione uma rota', ''));
    for (const e of sim.edges) {
      if (e.open) route.add(new Option(`${e.blocked ? '× ' : ''}${nodes[e.a].n} ↔ ${nodes[e.b].n}`, e.i));
    }
    route.value = old;
    if (route.selectedIndex < 0) route.value = '';
  }
  routes();

  function reset() {
    sim = new Colony();
    base = new Colony();
    paused = false;
    ended = false;
    acc = 0;
    speed = 1;
    $('pause').textContent = 'Pausar';
    $('exit').textContent = 'Encerrar';
    $('evap').value = sim.p.evap;
    $('explore').value = sim.p.explore;
    $('rainBtn')?.setAttribute('aria-pressed', 'false');
    pressed('[data-speed]', document.querySelector('[data-speed="1"]'));
    routes();
    msg('Colônia de Atta sexdens restaurada (seed 126).');
  }

  function togglePause() {
    if (ended) { reset(); return; }
    paused = !paused;
    $('pause').textContent = paused ? 'Retomar' : 'Pausar';
  }

  $('pause').onclick = togglePause;
  $('reset').onclick = () => { if (confirm('Reiniciar e descartar alterações deste cenário?')) reset(); };
  $('exit').onclick = () => {
    if (ended) { reset(); return; }
    if (confirm('Encerrar a observação?')) {
      paused = true;
      ended = true;
      $('pause').textContent = 'Nova sessão';
      $('exit').textContent = 'Nova sessão';
      msg('Sessão encerrada.');
    }
  };

  document.querySelectorAll('[data-speed]').forEach((b) => {
    b.onclick = () => {
      speed = +b.dataset.speed;
      pressed('[data-speed]', b);
    };
  });

  document.querySelectorAll('[data-view]').forEach((b) => {
    b.onclick = () => {
      view = b.dataset.view;
      pressed('[data-view]', b);
      const nextBtn = $('nextAnt');
      if (nextBtn) nextBtn.hidden = view !== 'follow';
      window.AntScene?.setView(view);
      if (view === 'map') drawMap();
    };
  });

  $('nextAnt')?.addEventListener('click', () => {
    window.AntScene?.nextFollowedAnt();
  });

  $('center').onclick = () => window.AntScene?.setView(view);

  $('trails').onclick = () => {
    trails = !trails;
    $('trails').setAttribute('aria-pressed', String(trails));
  };

  $('rainBtn')?.addEventListener('click', () => {
    const next = !sim.raining;
    sim.setRaining(next);
    $('rainBtn').setAttribute('aria-pressed', String(next));
    msg(next ? 'Chuva na superfície: forrageiras recolhem-se para o ninho.' : 'Chuva cessou: forrageamento retomado.');
  });

  document.querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => {
      if (b.id === 'layout') return;
      $('layout').dataset.tab = b.dataset.tab;
      pressed('#mobileTabs button', b);
    };
  });

  $('addFood').onclick = () => {
    if (ended) return;
    const n = +$('foodSite').value;
    sim.setFood(n, sim.food[n] + 60);
    msg(`Folhas em ${nodes[n].n}: ${sim.food[n]} unidades.`);
  };

  $('clearFood').onclick = () => {
    if (ended) return;
    const n = +$('foodSite').value;
    sim.setFood(n, 0);
    msg('Fonte removida. Trilhas químicas enfraquecerão por evaporação.');
  };

  $('block').onclick = () => {
    if (ended) return;
    if (route.value === '' || !sim.toggle(+route.value)) {
      msg('Selecione uma rota disponível antes de confirmar.');
      return;
    }
    const e = sim.edges[+route.value];
    msg(e.blocked ? 'Galeria bloqueada; feromônio de alarme emitido e rotas alternativas buscadas.' : 'Galeria reaberta.');
    routes();
  };

  $('cancel').onclick = () => { route.value = ''; msg('Seleção cancelada.'); };
  $('evap').oninput = (e) => { if (!ended) sim.p.evap = +e.target.value; };
  $('explore').oninput = (e) => { if (!ended) sim.p.explore = +e.target.value; };
  $('quality').onchange = (e) => { quality = e.target.value; };
  $('baseline').onclick = () => { showBase = !showBase; msg(showBase ? 'Referência visível.' : 'Referência ocultada.'); };
  $('help').onclick = () => $('guide').showModal();
  $('closeGuide').onclick = () => $('guide').close();

  let hidden = false;
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    acc = 0;
    last = performance.now();
  });

  const canvas = $('fallback');
  const ctx = canvas.getContext('2d');
  function fit(c) {
    const r = c.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(r.width * d);
    const h = Math.round(r.height * d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return [w, h];
  }

  let mapping;
  function drawMap() {
    if (canvas.hidden) return;
    const [w, h] = fit(canvas);
    if (!w || !h) return;
    const scale = Math.min(w / (view === 'macro' ? 5.7 : 9.6), h / (view === 'macro' ? 3.8 : 6.4));
    const cx = w / 2;
    const cy = view === 'macro' ? h * 0.12 - 1.2 * scale : h * 0.23;
    const X = (x) => cx + x * scale;
    const Y = (y) => cy - y * scale;
    mapping = { X, Y };

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#6a7c58');
    grad.addColorStop(0.22, '#506142');
    grad.addColorStop(0.225, '#78563c');
    grad.addColorStop(1, '#33241a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (const e of sim.edges) {
      if (!e.open) continue;
      const a = nodes[e.a], b = nodes[e.b];
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X(a.x), Y(a.y));
      ctx.quadraticCurveTo(X((a.x + b.x) / 2), Y((a.y + b.y) / 2 + 0.2), X(b.x), Y(b.y));
      ctx.strokeStyle = '#a17b54';
      ctx.lineWidth = scale * 0.36;
      ctx.stroke();
      ctx.strokeStyle = '#2b221a';
      ctx.lineWidth = scale * 0.26;
      ctx.stroke();

      if (trails && e.p > 0.04) {
        ctx.strokeStyle = `rgba(185,225,113,${Math.min(0.9, e.p * 0.6)})`;
        ctx.lineWidth = Math.max(2, scale * 0.05);
        ctx.stroke();
      }
      if (e.blocked) {
        const p = point(e, 0.5);
        ctx.fillStyle = '#ef9f80';
        ctx.font = `bold ${scale * 0.35}px system-ui`;
        ctx.textAlign = 'center';
        ctx.fillText('×', X(p.x), Y(p.y) + scale * 0.12);
      }
    }

    for (const [i, n] of nodes.entries()) {
      if ((i === 10 && !sim.edges[13].open) || (i === 11 && !sim.edges[15].open)) continue;
      ctx.fillStyle = (i === 1 || i === 2) ? '#465b38' : '#30251d';
      ctx.strokeStyle = '#a17b54';
      ctx.lineWidth = scale * 0.05;
      ctx.beginPath();
      ctx.ellipse(X(n.x), Y(n.y), scale * 0.39, scale * 0.23, 0, 0, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e9dbc4';
      ctx.font = `${Math.max(10, scale * 0.12)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(n.n, X(n.x), Y(n.y) - scale * 0.29);
      if (sim.food[i] > 0) {
        ctx.fillStyle = '#c8dd90';
        ctx.fillText(sim.food[i] + ' un.', X(n.x), Y(n.y) + scale * 0.08);
      }
    }

    for (const a of sim.ants) {
      const p = sim.position(a);
      ctx.fillStyle = a.caste === 'queen' ? '#f2d085' : a.carry === 'leaf' ? '#9de06c' : a.caste === 'major' ? '#d96b4e' : '#d7c4a2';
      ctx.beginPath();
      ctx.ellipse(X(p.x), Y(p.y), Math.max(2, scale * 0.048), Math.max(1.5, scale * 0.03), 0, 0, 7);
      ctx.fill();
    }
  }

  canvas.onclick = (e) => {
    if (!mapping) return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * canvas.width / r.width;
    const y = (e.clientY - r.top) * canvas.height / r.height;
    let best = Infinity, id = -1;
    for (const ed of sim.edges) {
      if (!ed.open) continue;
      for (let t = 0; t <= 1; t += 0.1) {
        const p = point(ed, t);
        const d = Math.hypot(mapping.X(p.x) - x, mapping.Y(p.y) - y);
        if (d < best) { best = d; id = ed.i; }
      }
    }
    if (best < canvas.width * 0.055 && id >= 0) {
      route.value = id;
      msg('Trecho selecionado. Confirme no painel de intervenções.');
    }
  };

  function graph() {
    const c = $('graph');
    const [w, h] = fit(c);
    if (!w || !h) return;
    const g = c.getContext('2d');
    g.clearRect(0, 0, w, h);
    const max = Math.max(10, sim.delivered, base.delivered);
    const t = Math.max(1, sim.time);
    g.strokeStyle = '#35463a';
    for (let i = 1; i < 4; i++) {
      g.beginPath(); g.moveTo(0, h * i / 4); g.lineTo(w, h * i / 4); g.stroke();
    }
    for (const [m, color] of [[base, '#e4af6e'], [sim, '#bddd91']]) {
      if (m === base && !showBase) continue;
      g.beginPath();
      g.moveTo(0, h - 8);
      for (const p of m.history) g.lineTo((p.t / t) * w, h - 8 - (p.d / max) * (h - 16));
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.stroke();
    }
  }

  function update() {
    $('ants').textContent = sim.ants.length;
    $('delivered').textContent = sim.delivered;
    $('pher').textContent = sim.edges.reduce((s, e) => s + e.p, 0).toFixed(1);
    $('dig').textContent = Math.round(((sim.dig + sim.dig2) * 0.5) * 100) + '%';
    const t = Math.floor(sim.time);
    $('clock').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    $('evapVal').textContent = sim.p.evap.toFixed(3).replace('.', ',');
    $('exploreVal').textContent = sim.p.explore.toFixed(2).replace('.', ',');
    $('comparison').textContent = `Atual: ${sim.delivered} · Referência: ${base.delivered} · Δ ${sim.delivered - base.delivered}`;
    if ((sim.edges[13].open && !route.querySelector('[value="13"]')) || (sim.edges[15].open && !route.querySelector('[value="15"]'))) {
      routes();
    }
    graph();
  }

  const casteNames = { queen: 'Rainha', major: 'Soldado', media: 'Forrageira', minor: 'Cuidadora', excavator: 'Escavadeira' };
  const stateNames = { explore: 'Explorando', harvest: 'Cortando folha', return: 'Transportando', tend: 'Cuidando da cria', excavate: 'Escavando', patrol: 'Patrulhando', shelter: 'Abrigada' };

  window.AntApp = {
    get sim() { return sim; },
    get base() { return base; },
    get trails() { return trails; },
    get quality() { return quality; },
    get view() { return view; },
    selectRoute(i) { route.value = i; msg('Trecho selecionado. Confirme no painel.'); },
    setFollowInfo(ant) {
      if (view !== 'follow') return;
      $('viewNote').textContent = `Seguindo #${ant.id} (${casteNames[ant.caste] || ant.caste}) · ${stateNames[ant.state] || ant.state}${ant.carry !== 'none' ? ' · Carga: ' + ant.carry : ''}`;
    },
    use3D() {
      canvas.hidden = true;
      if (view !== 'follow') $('viewNote').textContent = '3D · arraste para orbitar · pinça/roda para zoom';
    },
    fallback(isMap = false) {
      canvas.hidden = false;
      $('viewNote').textContent = isMap ? 'Mapa funcional da colônia · clique em uma galeria' : 'Mapa 2D funcional · motor 3D indisponível';
    }
  };

  function tick(now) {
    const dt = Math.min(0.15, (now - last) / 1000);
    last = now;
    if (!paused && !hidden) {
      acc += dt * speed;
      let n = 0;
      while (acc >= 0.05 && n++ < 40) {
        sim.step();
        base.step();
        acc -= 0.05;
      }
    }
    drawMap();
    window.AntScene?.draw(dt);
    if (now - ui > 250) { update(); ui = now; }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
