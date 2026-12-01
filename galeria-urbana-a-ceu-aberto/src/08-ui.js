/* ===== QualityManager ===== */
const Quality = {
  levels: { baixa: { dpr: 1, shadow: 1024, particles: 0.35 }, media: { dpr: 1.35, shadow: 2048, particles: 0.7 }, alta: { dpr: 2, shadow: 3072, particles: 1 } },
  choice: store.get('quality', 'auto'), current: isTouch ? 'media' : 'alta', scale: 1, acc: 0, frames: 0, cool: 4, fps: 0,
  apply(renderer) {
    this.renderer = renderer; const key = this.choice === 'auto' ? this.current : this.choice, q = this.levels[key];
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr) * (this.choice === 'auto' ? this.scale : 1));
    renderer.setSize(innerWidth, innerHeight, false);
    if (Env.sun.shadow.mapSize.x !== q.shadow) { Env.sun.shadow.mapSize.set(q.shadow, q.shadow); Env.sun.shadow.map?.dispose(); Env.sun.shadow.map = null; Env.shadowDirty = true; }
    Env.particleScale = q.particles; this.key = key;
  },
  set(c) { this.choice = c; this.scale = 1; this.current = isTouch ? 'media' : 'alta'; store.set('quality', c); this.apply(this.renderer); },
  tick(dt) { // média de quadros com histerese e intervalo mínimo entre trocas
    this.acc += dt; this.frames++; this.cool -= dt;
    if (this.acc < 2) return; this.fps = this.frames / this.acc; this.acc = this.frames = 0;
    if (this.choice !== 'auto' || this.cool > 0 || document.hidden) return;
    if (this.fps < 27) { if (this.scale > 0.75) this.scale -= 0.15; else if (this.current === 'alta') { this.current = 'media'; this.scale = 1; } else if (this.current === 'media') { this.current = 'baixa'; this.scale = 1; } else return; this.cool = 6; this.apply(this.renderer); }
    else if (this.fps > 56 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.15); this.cool = 8; this.apply(this.renderer); }
  },
};

/* ===== UIManager ===== */
const PALETTE = ['#e8462f', '#f2742e', '#f2b632', '#f6e27a', '#6a9a3a', '#2f8f5b', '#24a7a0', '#1f6fb2', '#27408b', '#6b3fa0', '#c23c7a', '#f08ca0', '#7a3b22', '#b5764a', '#f1ede0', '#a7a59c', '#4a4d4f', '#111214'];
const ICON = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  spray: ICON('<path d="M8 10h8v11H8zM10 10V7h4v3M12 7V5"/><path d="M17 4h.1M20 3h.1M20 6h.1M17 7h.1"/>'),
  brush: ICON('<path d="M14 4l6 6-7 5-4-4zM9 11c-4 1-3 6-6 8 4 2 9 1 10-4"/>'),
  roller: ICON('<path d="M4 4h13v5H4zM17 6h3v6h-8v3M10 15h4v6h-4z"/>'),
  stencil: ICON('<path d="M4 4h16v16H4z" stroke-dasharray="3 2.2"/><path d="M12 8l1.4 2.8 3 .4-2.2 2.1.5 3-2.700-1.4-2.700 1.4.5-3-2.200-2.100 3-.4z"/>'),
  erase: ICON('<path d="M4 15l9-9 7 7-6 6H8zM8.500 10.500l7 7M11 19h9"/>'),
  pick: ICON('<path d="M14 5l5 5M16 8l-9 9-3 3 .5-4 8.500-9M16 3c2-2 7 3 5 5l-3 2-4-4z"/>'),
  look: ICON('<path d="M7 11V6a1.500 1.500 0 013 0v4-6a1.500 1.500 0 013 0v6-5a1.500 1.500 0 013 0v7-3a1.500 1.500 0 013 0v6c0 4-3 6-6 6-4 0-5-2-8-8 1-2 2-1 2 0z"/>'),
  undo: ICON('<path d="M9 7L4 12l5 5M4 12h10c4 0 6 2 6 6"/>'), redo: ICON('<path d="M15 7l5 5-5 5M20 12H10c-4 0-6 2-6 6"/>'),
  save: ICON('<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>'), photo: ICON('<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>'),
  full: ICON('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'), panel: ICON('<path d="M3 4h18v16H3zM15 4v16"/>'),
};
const UI = {
  recent: store.get('recent', []), tab: 'cor', activeWall: 'atrio', toastTimer: 0,
  init(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    document.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', ICONS[el.dataset.icon]));
    const tools = $('#tools');
    [['spray', '1'], ['brush', '2'], ['roller', '3'], ['stencil', '4'], ['erase', '5'], ['pick', '6'], ['look', 'H']].forEach(([k, key]) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = k; b.title = `${TOOL_NAMES[k]} (${key})`; b.innerHTML = `${ICONS[k]}<span>${TOOL_NAMES[k]}</span>`; b.onclick = () => this.setTool(k); tools.appendChild(b);
    });
    const pal = $('#swatches');
    PALETTE.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = c; b.dataset.color = c; b.setAttribute('aria-label', 'Cor ' + c); b.onclick = () => this.setColor(c); pal.appendChild(b); });
    $('#colorInput').oninput = (e) => this.setColor(e.target.value);
    const bind = (id, fn, fmt) => { const el = $('#' + id), out = $(`output[for="${id}"]`); const run = () => { fn(+el.value); if (out) out.textContent = fmt(+el.value); Input.updateCursor(); }; el.addEventListener('input', run); run(); };
    bind('size', (v) => (Paint.size = v / 100), (v) => v + ' cm');
    bind('flow', (v) => (Paint.flow = v / 100), (v) => v + '%');
    bind('dripAmount', (v) => (Paint.dripAmount = v / 100), (v) => v + '%');
    bind('stScale', (v) => (Paint.stencilScale = v / 100), (v) => v + ' cm');
    bind('stAngle', (v) => (Paint.angle = v * Math.PI / 180), (v) => v + '°');
    $('#drip').onchange = (e) => (Paint.drip = e.target.checked);
    $('#stText').oninput = (e) => { Paint.stencilText = e.target.value.toUpperCase(); if (Paint.stencil !== 'texto') this.setStencil('texto'); else this.drawStencilIcons(); };
    const grid = $('#stencils');
    for (const [k, s] of Object.entries(STENCILS)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.st = k; b.setAttribute('aria-label', 'Estêncil ' + s.name); b.title = s.name; const c = canvasOf(96, 96); b.appendChild(c); b.onclick = () => this.setStencil(k); grid.appendChild(b); }
    this.drawStencilIcons(); this.setStencil('vitoria');
    document.querySelectorAll('[role="tab"]').forEach((t) => (t.onclick = () => this.setTab(t.dataset.tab)));
    this.buildLayers(); this.renderHistory();
    $('#undo').onclick = () => { Input.finishStroke(); Paint.undo(); }; $('#redo').onclick = () => { Input.finishStroke(); Paint.redo(); };
    const clearBtn = $('#clearWall');
    clearBtn.onclick = () => {
      const s = Paint.surfaces.find((q) => q.id === this.activeWall);
      if (clearBtn.dataset.armed) { Paint.clearWall(s); delete clearBtn.dataset.armed; this.labelClear(); this.toast('Camada limpa. Dá para desfazer.'); }
      else { clearBtn.dataset.armed = '1'; clearBtn.textContent = 'Confirmar limpeza'; clearTimeout(this.armT); this.armT = setTimeout(() => { delete clearBtn.dataset.armed; this.labelClear(); }, 3500); }
    };
    // ambiente
    bind('hour', (v) => { Env.setHour(v / 10); }, (v) => { const h = v / 10; return `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`; });
    bind('wind', (v) => (Env.wind = v / 100), (v) => v + '%');
    $('#rain').onchange = (e) => Env.setRain(e.target.checked);
    $('#calm').checked = reducedMotion; $('#calm').onchange = (e) => (Env.motion = e.target.checked ? 0.15 : 1);
    $('#sound').onchange = (e) => { if (e.target.checked) { if (!Sound.start()) { e.target.checked = false; this.toast('Este navegador não liberou o áudio.'); } } else Sound.stop(); };
    for (const k of Object.keys(Sound.levels)) bind('vol-' + k, () => {}, (v) => v + '%'), ($('#vol-' + k).value = Sound.levels[k] * 100), ($(`output[for="vol-${k}"]`).textContent = Math.round(Sound.levels[k] * 100) + '%'), $('#vol-' + k).addEventListener('input', (e) => Sound.setLevel(k, e.target.value / 100));
    $('#quality').value = Quality.choice; $('#quality').onchange = (e) => Quality.set(e.target.value);
    // câmeras
    document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => { Input.finishStroke(); const [m, w] = b.dataset.cam.split(':'); Cam.setMode(m, w); if (w) this.setWall(w); }));
    $('#panelBtn').onclick = () => this.togglePanel();
    $('#panelClose').onclick = () => this.togglePanel(false);
    $('#fullBtn').onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { this.toast('Tela cheia não está disponível nesta visualização.'); } };
    $('#photoBtn').onclick = () => this.photo(true); $('#photoExit').onclick = () => this.photo(false);
    $('#photoShot').onclick = () => this.openExport('foto');
    bind('pFov', (v) => { if (this.photoOn) { Cam.fov = v; } }, (v) => v + '°');
    bind('pExp', (v) => (renderer.toneMappingExposure = v / 100), (v) => (v / 100).toFixed(2));
    // exportação
    $('#exportBtn').onclick = () => this.openExport('obra');
    document.querySelectorAll('[name="exp"]').forEach((r) => (r.onchange = () => this.makeExport(r.value)));
    $('#expWall').innerHTML = WALLS.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');
    $('#expWall').onchange = () => this.makeExport(document.querySelector('[name="exp"]:checked').value);
    $('#expSave').onclick = () => this.download(); $('#expClose').onclick = () => $('#exportDlg').close();
    Bus.on('paint:history', () => this.renderHistory()); Bus.on('paint:pending', () => ($('#undo').disabled = false)); Bus.on('ui:toast', (m) => this.toast(m));
    Bus.on('ui:color', (c) => { this.setColor(c); this.setTool(this.prevTool || 'spray'); this.toast('Cor capturada.'); });
    Bus.on('paint:wall', (id) => this.setWall(id));
    Bus.on('camera:mode', ({ mode, wall }) => {
      document.querySelectorAll('[data-cam]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === (wall ? `${mode}:${wall}` : mode))));
      document.body.dataset.cam = mode;
      $('#hint').textContent = { walk: isTouch ? 'Joystick anda · arraste fora dos murais para olhar · arraste no mural para pintar' : 'WASD anda · arraste fora dos murais (ou botão direito) para olhar · arraste no mural para pintar', wall: isTouch ? 'Um dedo pinta · dois dedos movem e ampliam' : 'Arraste para pintar · botão direito move · rolagem amplia', aerial: 'Arraste fora dos murais para girar · amplie com rolagem ou pinça', maquete: 'Vista ortográfica · arraste fora dos murais para girar', cine: 'Percurso cinematográfico · escolha outra câmera para voltar' }[mode];
    });
    Bus.on('save:pending', () => ($('#saveState').textContent = 'Salvando…'));
    Bus.on('save:ok', () => ($('#saveState').textContent = 'Salvo neste navegador'));
    Bus.on('save:fail', () => ($('#saveState').textContent = 'Não salvo: exporte a obra'));
    Bus.on('save:fail', () => this.toast('Não foi possível salvar neste navegador. Exporte sua obra antes de sair.'));
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false));
    this.setColor(Paint.color, true); this.setTool('spray'); this.setTab('cor'); this.setWall('atrio');
    this.togglePanel(innerWidth > 900);
  },
  key(e, down) {
    if ($('#exportDlg').open || /SELECT|TEXTAREA/.test(e.target.tagName) || e.target.tagName === 'INPUT' && /^(text|color)$/.test(e.target.type)) return;
    if (e.target.tagName === 'INPUT' && (e.code === 'Space' || e.code.startsWith('Arrow'))) return;
    if (!down) { Cam.keys.delete(e.code); if (e.code === 'Space') Input.spaceDown = false; return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyZ') { e.preventDefault(); Input.finishStroke(); e.shiftKey ? Paint.redo() : Paint.undo(); return; }
    if (mod && e.code === 'KeyY') { e.preventDefault(); Input.finishStroke(); Paint.redo(); return; }
    if (mod) return;
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); Input.spaceDown = true; }
    if (/^(Key[WASD]|Arrow|ShiftLeft)/.test(e.code)) { Cam.keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
    const map = { Digit1: 'spray', Digit2: 'brush', Digit3: 'roller', Digit4: 'stencil', Digit5: 'erase', Digit6: 'pick', KeyH: 'look' };
    if (map[e.code]) this.setTool(map[e.code]);
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') { const el = $('#size'); el.value = +el.value + (e.code === 'BracketLeft' ? -2 : 2); el.dispatchEvent(new Event('input')); }
    if (e.code === 'KeyR') { const el = $('#stAngle'); el.value = ((+el.value + 15 + 180) % 360) - 180; el.dispatchEvent(new Event('input')); }
    if (e.code === 'KeyF') $('#fullBtn').click();
    if (e.code === 'KeyP') this.photo(!this.photoOn);
    if (e.code === 'KeyU') this.togglePanel();
    if (e.code === 'Escape' && this.photoOn) this.photo(false);
  },
  setTool(k) { if (k === 'pick' && Paint.tool !== 'pick') this.prevTool = Paint.tool === 'look' ? 'spray' : Paint.tool; Input.finishStroke?.(); Paint.tool = k; document.body.dataset.tool = k; document.querySelectorAll('[data-tool]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.tool === k)); }); if (k === 'stencil') this.setTab('cor'); if (k === 'spray') Sound.rattle(); Input.ring && Input.updateCursor(); },
  setColor(c, silent) {
    Paint.color = c; $('#colorInput').value = c; $('#chip').style.background = c; $('#hex').textContent = c.toUpperCase();
    document.querySelectorAll('.sw').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === c)));
    if (!silent) { clearTimeout(this.recentT); this.recentT = setTimeout(() => { this.recent = [c, ...this.recent.filter((x) => x !== c)].slice(0, 9); store.set('recent', this.recent); this.renderRecent(); }, 500); }
    this.renderRecent(); this.drawStencilIcons(); Input.ring && Input.updateCursor();
  },
  renderRecent() { const box = $('#recent'); box.replaceChildren(...this.recent.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).map((c) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = c; b.setAttribute('aria-label', 'Cor recente ' + c); b.onclick = () => this.setColor(c); return b; })); },
  drawStencilIcons() { document.querySelectorAll('#stencils button').forEach((b) => { const g = b.firstChild.getContext('2d'); g.clearRect(0, 0, 96, 96); g.save(); g.translate(48, 48); g.scale(82, 82); g.fillStyle = g.strokeStyle = '#f1ede0'; STENCILS[b.dataset.st].draw(g, b.dataset.st === 'texto' ? 'Abc' : ''); g.restore(); }); },
  setStencil(k) { Paint.stencil = k; $('#stName').textContent = STENCILS[k].name; document.querySelectorAll('#stencils button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.st === k))); Input.ring && Input.updateCursor(); },
  setTab(t) { this.tab = t; document.querySelectorAll('[role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t))); document.querySelectorAll('[role="tabpanel"]').forEach((p) => (p.hidden = p.id !== 'tab-' + t)); },
  togglePanel(force) { const open = force ?? !document.body.classList.contains('panel-open'); document.body.classList.toggle('panel-open', open); $('#panelBtn').setAttribute('aria-expanded', String(open)); Cam.panelOpen = open; },
  setWall(id) { this.activeWall = id; $('#wallName').textContent = WALLS.find((w) => w.id === id).name; this.labelClear(); },
  labelClear() { const b = $('#clearWall'); delete b.dataset.armed; b.textContent = `Limpar camada “${LAYERS[Paint.layer].name}” do Mural ${WALLS.find((w) => w.id === this.activeWall).short[0]}`; },
  buildLayers() {
    const box = $('#layers'); box.replaceChildren();
    [...LAYERS].reverse().forEach((l) => {
      const row = document.createElement('div'); row.className = 'layer';
      row.innerHTML = `<label class="pickl"><input type="radio" name="layer" ${Paint.layer === l.id ? 'checked' : ''}><b>${l.name}</b></label><label class="eye"><input type="checkbox" ${l.visible ? 'checked' : ''}> visível</label><input type="range" min="0" max="100" value="${l.opacity * 100}" aria-label="Opacidade da camada ${l.name}">`;
      const [radio, eye, range] = row.querySelectorAll('input');
      radio.onchange = () => { Input.finishStroke(); Paint.settle(); Paint.layer = l.id; this.labelClear(); };
      eye.onchange = () => { l.visible = eye.checked; Paint.compositeAll(); };
      range.oninput = () => { l.opacity = range.value / 100; Paint.compositeAll(); };
      box.appendChild(row);
    });
  },
  renderHistory() {
    const list = $('#history'), applied = Paint.undoStack.length, all = [...Paint.undoStack, ...[...Paint.redoStack].reverse()];
    list.replaceChildren(...all.map((e, i) => {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
      const dot = document.createElement('i'); dot.style.background = ['erase', 'clear'].includes(e.tool) ? 'transparent' : e.color;
      const txt = document.createElement('span'); txt.textContent = `${TOOL_NAMES[e.tool]} · Mural ${WALLS.find((w) => w.id === e.wall).short[0]} · ${LAYERS[e.li].name}`;
      const tm = document.createElement('small'); tm.textContent = e.time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      b.append(dot, txt, tm); if (i >= applied) b.className = 'undone'; if (i === applied - 1) b.setAttribute('aria-current', 'step');
      b.onclick = () => { Input.finishStroke(); Paint.jumpTo(i + 1); }; li.appendChild(b); return li;
    }).reverse());
    $('#histEmpty').hidden = all.length > 0; $('#undo').disabled = !applied && !Paint.action; $('#redo').disabled = !Paint.redoStack.length;
  },
  toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('show'), 3400); },
  photo(on) {
    if (on === this.photoOn) return; this.photoOn = on; Input.finishStroke(); document.body.classList.toggle('photo', on);
    if (on) { this.savedFov = Cam.fov; this.savedTool = Paint.tool; this.setTool('look'); $('#pFov').value = Cam.fov; $('#pFov').closest('label').hidden = Cam.mode !== 'walk'; $('output[for="pFov"]').textContent = Math.round(Cam.fov) + '°'; }
    else { Cam.fov = this.savedFov; this.setTool(this.savedTool); }
  },
  async openExport(kind) {
    Input.finishStroke(); $('#expWall').value = this.activeWall;
    document.querySelector(`[name="exp"][value="${kind}"]`).checked = true;
    // a foto é capturada antes de o diálogo cobrir a cena
    this.shot = await this.capture(); $('#exportDlg').showModal(); await this.makeExport(kind);
  },
  capture() {
    return new Promise((res) => { const v = [Input.ring.visible, Input.ghost.visible]; Input.ring.visible = Input.ghost.visible = false; this.renderer.render(this.scene, Cam.active); this.renderer.domElement.toBlob((b) => res(b), 'image/png'); [Input.ring.visible, Input.ghost.visible] = v; });
  },
  async makeExport(kind) {
    const wallId = $('#expWall').value, token = (this.expToken = (this.expToken || 0) + 1);
    $('#expWallRow').hidden = kind === 'foto'; $('#expSave').disabled = true;
    let blob = this.shot;
    if (kind !== 'foto') { const s = Paint.surfaces.find((q) => q.id === wallId), c = Paint.flatten(s, kind === 'obra'); blob = await new Promise((r) => c.toBlob(r, 'image/png')); }
    if (token !== this.expToken) return;
    if (!blob) { $('#expInfo').textContent = 'Não foi possível gerar a imagem.'; return; }
    this.blob = blob; this.fileName = `galeria-do-beco-${kind}${kind === 'foto' ? '' : '-' + wallId}.png`;
    if (this.url) URL.revokeObjectURL(this.url);
    const img = $('#expImg');
    // data: URL mantém a prévia utilizável com "salvar imagem" (toque longo ou botão direito)
    img.src = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    img.alt = 'Prévia da imagem exportada';
    $('#expInfo').textContent = `PNG · ${(blob.size / 1048576).toFixed(2)} MB`; $('#expSave').disabled = false;
  },
  async download() {
    if (!this.blob) return;
    try {
      if (window.claude?.use) {
        const dl = await window.claude.use('downloads');
        if (dl) { await dl.save({ filename: this.fileName, data: this.blob }); $('#expInfo').textContent = 'Imagem entregue ao navegador.'; return; }
        $('#expInfo').textContent = 'Download indisponível aqui. Toque e segure (ou clique com o botão direito) na prévia para salvar.'; return;
      }
      const a = document.createElement('a'); this.url = URL.createObjectURL(this.blob); a.href = this.url; a.download = this.fileName; a.click(); $('#expInfo').textContent = 'Download solicitado ao navegador.';
    } catch { $('#expInfo').textContent = 'O download não foi concluído. Você também pode salvar a prévia com toque longo ou botão direito.'; }
  },
  initJoystick() {
    const base = $('#joy'), knob = base.firstElementChild; let id = null;
    const set = (x, y) => { Cam.joy.x = x; Cam.joy.y = y; knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; };
    const move = (e) => { const r = base.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 44, y = (e.clientY - r.top - r.height / 2) / 44; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } set(x, y); };
    base.addEventListener('pointerdown', (e) => { id = e.pointerId; base.setPointerCapture(id); move(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) base.addEventListener(n, () => { id = null; set(0, 0); });
  },
};
