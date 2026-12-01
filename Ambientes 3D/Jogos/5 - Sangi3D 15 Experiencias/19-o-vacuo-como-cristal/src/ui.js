// UI: DOM, acessibilidade, gráfico de intensidade, mostrador angular e ciclo guiado.

const $ = (id) => document.getElementById(id);
const fmt = (v, d = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const deg = (rad) => rad * 180 / Math.PI;

export const MODEL_DOC = `
<p><b>A estrela é fictícia</b> e os números são didáticos. A birrefringência do vácuo é uma <b>previsão da QED</b> (Euler–Heisenberg): campos magnéticos intensos tornam o vácuo levemente anisotrópico. Há evidência observacional compatível em magnetar (raio-X polarizado), mas <b>não há confirmação laboratorial</b> — os campos exigidos (≈10⁵–10⁹ T) estão fora de qualquer laboratório.</p>
<h3>Equações implementadas</h3>
<div class="equation">|B|(p) = M · (R*/r)³ · √(1 + 3cos²θ)          (dipolo analítico)
δ = κ · ∫ |B| ds        com κ = 0,19 rad/(u.n.·m), amostrado ao longo do raio
lâmina: Q' = I·cos2χ,  U' = I·sin2χ·cos δ,  V' = I·sin2χ·sin δ   (χ = 30°)
quadro do observador: (Q, U) = rotação de (Q', U') por 2β (β = eixo rápido médio)
analisador: I(θ) = ½ · (I + Q·cos 2θ + U·sin 2θ)      (lei de Malus)</div>
<h3>Hipóteses e simplificações</h3>
<ul>
<li>A dependência de Δn com |B| é de primeira ordem; a QED completa dá termos quadráticos em E·B — a escala do acoplamento aqui é <b>amplificada didaticamente</b>.</li>
<li>A rotação do quadro do eixo rápido ao longo do caminho é colapsada numa média (β); a rotação geométrica completa (Bertrand/Berry) não é simulada.</li>
<li>A polarização de entrada é fixa em 30° do eixo rápido na emissão — escolha de projeto, não afirmação astrofísica.</li>
<li>Campo desligado ⇒ luz tratada como não polarizada (Q = U = 0): curva plana por convenção de referência.</li>
<li>Falsa cor mapeia δ; é <b>visualização didática, não cor física</b>.</li>
</ul>
<h3>Unidades e limites</h3>
<p>Campo e intensidade em unidades normalizadas (u.n.); distâncias em metros de cena (R* = 12 m); λ de referência 600 nm; ângulos em graus na interface e radianos no cálculo. Presets: Inicial (0,45 u.n.), Contraste (0,15 u.n.), Extremo seguro (1,0 u.n. — saturação de parâmetros, não de dano).</p>`;

export function createUI({ sim, scene, audio, quality, prefs, hooks = {} }) {
  const els = {};
  for (const id of ['scene', 'topbar', 'tools', 'mission', 'inspector', 'chart-wrap', 'dial-wrap', 'legend', 'status', 'toast',
    'pause', 'sound', 'guide-btn', 'settings-btn', 'hud-btn', 'restore-pause', 'restore-hud-btn',
    'ro-delta', 'ro-polar', 'ro-dominant', 'ro-intensity', 'ro-path', 'ro-b',
    'in-analyzer', 'in-field', 'in-dipaz', 'in-dipel', 'in-obsaz', 'in-obsdist',
    'out-analyzer', 'out-field', 'out-dipaz', 'out-dipel', 'out-obsaz', 'out-obsdist',
    'chart', 'compare-note', 'dial', 'dial-out', 'dial-hint',
    'onboarding', 'onboard-action', 'onboard-dismiss', 'diagnostic-label',
    'settings-dialog', 'model-dialog', 'confirm-dialog', 'quality', 'ambient-volume', 'effects-volume',
    'ambient-volume-out', 'effects-volume-out', 'motion-toggle', 'light-toggle', 'metrics',
    'export-btn', 'import-btn', 'reset-prefs', 'reset-sim', 'confirm-yes', 'fatal', 'fatal-message', 'fatal-readings',
    'backend', 'viewbar', 'inspector-close', 'guide-progress', 'mission-text', 'guide-next', 'guide-exit',
    'tool-analytic', 'tool-field', 'tool-compare', 'tool-free', 'tool-diag', 'model-btn-undefined']) {
    els[id] = $(id);
  }

  let hudHidden = false, paused = false, guided = false, comparing = false;
  let statusTimer = 0, toastTimer = 0;

  const status = (text, sticky = false) => {
    els.status.textContent = text;
    els.status.classList.add('show');
    clearTimeout(statusTimer);
    if (!sticky) statusTimer = setTimeout(() => els.status.classList.remove('show'), 3600);
  };
  const toast = (text) => {
    els.toast.textContent = text;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 4200);
  };

  // ── Leituras ───────────────────────────────────────────────────────────────
  function readouts() {
    const m = sim.measure();
    els['ro-delta'].textContent = `${fmt(m.delta)} rad · ${fmt(deg(m.delta), 1)}°`;
    els['ro-polar'].textContent = `${fmt(m.polarization * 100, 1)}%`;
    els['ro-dominant'].textContent = m.polarization < 0.02 ? '— (sem eixo definido)' : `${fmt(m.dominant, 1)}°`;
    els['ro-intensity'].textContent = fmt(m.intensity, 3) + ' u.n.';
    els['ro-path'].textContent = `${fmt(m.pathLength, 1)} m`;
    els['ro-b'].textContent = fmt(m.localB, 3) + ' u.n.';
    return m;
  }

  // ── Gráfico I(θ) ───────────────────────────────────────────────────────────
  const chart = els.chart.getContext('2d');
  function drawChart(m) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = els.chart.clientWidth || 408, h = els.chart.clientHeight || 92;
    if (els.chart.width !== w * dpr) { els.chart.width = w * dpr; els.chart.height = h * dpr; }
    chart.setTransform(dpr, 0, 0, dpr, 0, 0);
    chart.clearRect(0, 0, w, h);
    const padL = 30, padR = 6, padT = 8, padB = 16;
    const x = (d) => padL + (d / 180) * (w - padL - padR);
    const y = (v) => padT + (1 - v) * (h - padT - padB);
    chart.strokeStyle = 'rgba(255,255,255,.14)';
    chart.lineWidth = 1;
    chart.beginPath();
    chart.moveTo(padL, padT); chart.lineTo(padL, h - padB); chart.lineTo(w - padR, h - padB);
    chart.stroke();
    chart.fillStyle = 'rgba(255,255,255,.45)';
    chart.font = '9px system-ui';
    chart.textAlign = 'center';
    for (const [d, label] of [[0, '0°'], [45, '45°'], [90, '90°'], [135, '135°'], [180, '180°']]) {
      chart.fillText(label, x(d), h - 4);
      chart.fillRect(x(d), h - padB, 1, 3);
    }
    chart.textAlign = 'right';
    chart.fillText('1', padL - 4, y(1) + 3);
    chart.fillText('0', padL - 4, y(0) + 3);
    chart.textAlign = 'left';
    chart.fillText('u.n.', 4, padT + 8);
    // referência com campo desligado (comparação)
    if (comparing) {
      chart.strokeStyle = 'rgba(99,196,212,.85)';
      chart.setLineDash([4, 3]);
      chart.beginPath();
      chart.moveTo(padL, y(0.5)); chart.lineTo(w - padR, y(0.5));
      chart.stroke();
      chart.setLineDash([]);
    }
    // curva do modelo
    const curve = sim.curve(65);
    chart.strokeStyle = '#e8b96f';
    chart.lineWidth = 2;
    chart.beginPath();
    curve.forEach((p, i) => { const X = x(p.deg), Y = y(Math.max(0, Math.min(1, p.value))); i ? chart.lineTo(X, Y) : chart.moveTo(X, Y); });
    chart.stroke();
    // marcador do ângulo atual
    const th = sim.state.analyzer;
    chart.strokeStyle = 'rgba(255,255,255,.5)';
    chart.lineWidth = 1;
    chart.beginPath(); chart.moveTo(x(th), padT); chart.lineTo(x(th), h - padB); chart.stroke();
    const I = m.intensity;
    chart.fillStyle = '#ffd9a0';
    chart.beginPath(); chart.arc(x(th), y(I), 3.4, 0, Math.PI * 2); chart.fill();
  }

  // ── Mostrador angular ──────────────────────────────────────────────────────
  const dial = els.dial.getContext('2d');
  function drawDial() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const size = 112;
    dial.setTransform(dpr, 0, 0, dpr, 0, 0);
    dial.clearRect(0, 0, size, size);
    const c = size / 2, r = 48;
    dial.strokeStyle = 'rgba(255,255,255,.22)';
    dial.lineWidth = 1;
    dial.beginPath(); dial.arc(c, c, r, Math.PI, TAU); dial.stroke(); // semicírculo superior
    for (let a = 0; a <= 180; a += 15) {
      const t = Math.PI - a * Math.PI / 180;
      const inner = a % 45 === 0 ? r - 7 : r - 4;
      dial.beginPath();
      dial.moveTo(c + Math.cos(t) * r, c - Math.sin(t) * r);
      dial.lineTo(c + Math.cos(t) * inner, c - Math.sin(t) * inner);
      dial.strokeStyle = a % 45 === 0 ? 'rgba(232,185,111,.7)' : 'rgba(255,255,255,.25)';
      dial.stroke();
      if (a % 45 === 0) {
        dial.fillStyle = 'rgba(255,255,255,.55)';
        dial.font = '8.5px system-ui';
        dial.textAlign = 'center';
        dial.fillText(String(a) + '°', c + Math.cos(t) * (r - 15), c - Math.sin(t) * (r - 15) + 3);
      }
    }
    const th = sim.state.analyzer * Math.PI / 180;
    dial.strokeStyle = '#ffd9a0';
    dial.lineWidth = 2.4;
    dial.beginPath();
    dial.moveTo(c, c);
    dial.lineTo(c + Math.cos(Math.PI - th) * (r - 2), c - Math.sin(Math.PI - th) * (r - 2));
    dial.stroke();
    dial.fillStyle = '#e8b96f';
    dial.beginPath(); dial.arc(c, c, 3, 0, TAU); dial.fill();
  }

  function syncAnalyzerUI() {
    const th = sim.state.analyzer;
    els['in-analyzer'].value = String(th);
    els['out-analyzer'].textContent = `${fmt(th, 1)}°`;
    els.dial.setAttribute('aria-valuenow', String(Math.round(th)));
    els.dial.setAttribute('aria-valuetext', `${fmt(th, 1)} graus`);
    els['dial-out'].textContent = `θ = ${fmt(th, 1)}°`;
    scene.setFilterAxis(th);
    drawDial();
  }

  function setAnalyzer(value, { fromDrag = false, announce = false } = {}) {
    sim.set({ analyzer: value });
    syncAnalyzerUI();
    if (fromDrag) audio.tick();
    hooks.onModelChanged?.();
    if (announce) status(`Analisador em ${fmt(sim.state.analyzer, 1)}° — I = ${fmt(sim.measure().intensity, 3)} u.n.`);
  }

  // arraste no mostrador
  {
    let dragging = false;
    const angleFromEvent = (e) => {
      const rect = els.dial.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * 112 - 56;
      const y = 56 - (e.clientY - rect.top) / rect.height * 112;
      let a = Math.atan2(y, -x) * 180 / Math.PI; // 0 à direita, 90 acima
      return ((a % 180) + 180) % 180;
    };
    els.dial.addEventListener('pointerdown', (e) => {
      dragging = true;
      els.dial.setPointerCapture(e.pointerId);
      setAnalyzer(angleFromEvent(e), { fromDrag: true });
    });
    els.dial.addEventListener('pointermove', (e) => { if (dragging) setAnalyzer(angleFromEvent(e), { fromDrag: true }); });
    const stop = () => { dragging = false; };
    els.dial.addEventListener('pointerup', stop);
    els.dial.addEventListener('pointercancel', stop);
    els.dial.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setAnalyzer(sim.state.analyzer - step, { fromDrag: true }); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setAnalyzer(sim.state.analyzer + step, { fromDrag: true }); e.preventDefault(); }
      else if (e.key === 'Home') { setAnalyzer(0); }
      else if (e.key === 'End') { setAnalyzer(90); }
    });
  }

  // ── Sliders do painel ──────────────────────────────────────────────────────
  const bindRange = (inputId, outId, apply, format) => {
    const input = els[inputId];
    input.addEventListener('input', () => {
      apply(parseFloat(input.value));
      els[outId].textContent = format(parseFloat(input.value));
      audio.tick();
      hooks.onModelChanged?.();
    });
  };
  const nfmt = (v, d = 2, suffix = '') => `${fmt(v, d)}${suffix}`;

  bindRange('in-analyzer', 'out-analyzer', (v) => setAnalyzer(v), (v) => `${fmt(v, 1)}°`);
  bindRange('in-field', 'out-field', (v) => sim.set({ fieldMagnitude: v }), (v) => `${fmt(v, 2)} u.n.`);
  bindRange('in-dipaz', 'out-dipaz', (v) => sim.set({ dipoleAz: v }), (v) => `${fmt(v, 0)}°`);
  bindRange('in-dipel', 'out-dipel', (v) => sim.set({ dipoleElev: v }), (v) => `${fmt(v, 0)}°`);
  bindRange('in-obsaz', 'out-obsaz', (v) => sim.set({ obsAz: v }), (v) => `${fmt(v, 0)}°`);
  bindRange('in-obsdist', 'out-obsdist', (v) => sim.set({ obsDist: v }), (v) => `${fmt(v, 1)} m`);

  function syncSliders() {
    const s = sim.state;
    els['in-field'].value = String(s.fieldMagnitude);
    els['out-field'].textContent = nfmt(s.fieldMagnitude, 2, ' u.n.');
    els['in-dipaz'].value = String(s.dipoleAz);
    els['out-dipaz'].textContent = `${fmt(s.dipoleAz, 0)}°`;
    els['in-dipel'].value = String(s.dipoleElev);
    els['out-dipel'].textContent = `${fmt(s.dipoleElev, 0)}°`;
    els['in-obsaz'].value = String(s.obsAz);
    els['out-obsaz'].textContent = `${fmt(s.obsAz, 0)}°`;
    els['in-obsdist'].value = String(s.obsDist);
    els['out-obsdist'].textContent = `${fmt(s.obsDist, 1)} m`;
  }

  // ── Presets ────────────────────────────────────────────────────────────────
  function applyPreset(name) {
    if (!sim.setPreset(name)) return;
    document.querySelectorAll('.chip[data-preset]').forEach((chip) =>
      chip.setAttribute('aria-pressed', String(chip.dataset.preset === name)));
    syncSliders();
    syncAnalyzerUI();
    hooks.onModelChanged?.();
    hooks.onFieldStructureChanged?.();
    status(`Preset ${name} aplicado.`, false);
    audio.blip(true);
  }
  document.querySelectorAll('.chip[data-preset]').forEach((chip) =>
    chip.addEventListener('click', () => applyPreset(chip.dataset.preset)));

  // ── Ferramentas ────────────────────────────────────────────────────────────
  function setAnalytic(on, announce = true) {
    scene.setAnalytic(on);
    els['tool-analytic'].setAttribute('aria-pressed', String(on));
    els.legend.hidden = !on;
    els['diagnostic-label'].hidden = !(on && els['tool-diag'].getAttribute('aria-pressed') === 'true');
    if (announce) status(on
      ? 'Modo analítico: falsa cor mostra o retardamento δ. Cor não física.'
      : 'Observação natural: sem falsa cor nem linhas de campo.');
  }
  els['tool-analytic'].addEventListener('click', () => setAnalytic(scene.isAnalytic() === false));

  function setFieldOn(on, announce = true) {
    sim.set({ fieldOn: on });
    els['tool-field'].setAttribute('aria-pressed', String(on));
    els['tool-field'].querySelector('.tool-text').textContent = on ? 'Campo ligado' : 'Campo desligado';
    hooks.onModelChanged?.();
    if (announce) status(on ? 'Campo ligado: o vácuo volta a defasar a luz.' : 'Campo desligado: curva de referência plana (não polarizada).');
  }
  els['tool-field'].addEventListener('click', () => setFieldOn(sim.state.fieldOn === false));

  els['tool-compare'].addEventListener('click', () => {
    comparing = !comparing;
    els['tool-compare'].setAttribute('aria-pressed', String(comparing));
    els['compare-note'].textContent = comparing
      ? 'comparação: tracejado = campo desligado (0,5 u.n.)'
      : 'curva do modelo · u.n.';
    hooks.onChartDirty?.();
  });

  function setFreeView(on) {
    scene.setInstrumentVisible(!on);
    els['tool-free'].setAttribute('aria-pressed', String(on));
    status(on ? 'Vista livre: polarímetro escondido.' : 'Polarímetro em cena.');
  }
  els['tool-free'].addEventListener('click', () => setFreeView(els['tool-free'].getAttribute('aria-pressed') === 'false'));

  els['tool-diag'].addEventListener('click', () => {
    const on = els['tool-diag'].getAttribute('aria-pressed') === 'false';
    els['tool-diag'].setAttribute('aria-pressed', String(on));
    els['diagnostic-label'].hidden = !(on && scene.isAnalytic());
    status(on ? 'Diagnóstico didático ativado (só no modo analítico).' : 'Diagnóstico desativado.');
  });

  // ── Ciclo guiado ───────────────────────────────────────────────────────────
  const GUIDE = [
    { text: 'Passo 1 · Gire o mostrador do analisador e observe a curva I(θ) mudar no gráfico.', check: () => prefs.data.guided.spun },
    { text: 'Passo 2 · Compare: desligue o campo (C) e ligue novamente — a curva plana é a referência sem vácuo anisotrópico.', check: () => prefs.data.guided.compared },
    { text: 'Passo 3 · Encontre a orientação predominante: gire o mostrador até o ângulo de máxima transmissão (erro ≤ 8°).', check: () => prefs.data.guided.aligned },
  ];
  let guideStep = 0;

  function guidedRefresh() {
    if (!guided) return;
    const step = GUIDE[guideStep];
    els['guide-progress'].textContent = `passo ${guideStep + 1} de ${GUIDE.length}`;
    els['mission-text'].textContent = step.text;
    els['guide-next'].textContent = guideStep === GUIDE.length - 1 ? 'Concluir' : 'Próximo passo';
    if (step.check()) {
      if (guideStep < GUIDE.length - 1) guideStep += 1;
      else {
        prefs.data.guided.completed = true;
        prefs.save();
        els['mission-text'].textContent = 'Ciclo concluído — orientação predominante registrada nas observações.';
        els['guide-next'].disabled = true;
        toast('Observação registrada: eixo predominante e leituras do modelo.');
        hooks.onGuidedComplete?.();
        return;
      }
      guidedRefresh();
    }
  }
  function startGuide() {
    guided = true;
    els.mission.hidden = false;
    els['guide-next'].disabled = false;
    guideStep = Math.min(prefs.data.guided.step ?? 0, GUIDE.length - 1);
    guidedRefresh();
    status('Ciclo guiado retomado.', false);
  }
  els['guide-btn'].addEventListener('click', startGuide);
  els['guide-next'].addEventListener('click', () => {
    if (guideStep < GUIDE.length - 1) { guideStep += 1; prefs.data.guided.step = guideStep; prefs.save(); guidedRefresh(); }
    else { // conclusão manual também registra
      prefs.data.guided.completed = true; prefs.save();
      els['guide-next'].disabled = true;
      els['mission-text'].textContent = 'Ciclo encerrado. A exploração livre continua disponível.';
      hooks.onGuidedComplete?.();
    }
  });
  els['guide-exit'].addEventListener('click', () => {
    guided = false;
    els.mission.hidden = true;
    status('Exploração livre.');
  });

  function guidedEvent(kind, ok) {
    if (!guided) return;
    if (kind === 'spin') prefs.data.guided.spun = true;
    if (kind === 'compare') prefs.data.guided.compared = true;
    if (kind === 'align' && ok) prefs.data.guided.aligned = true;
    prefs.data.guided.step = guideStep;
    prefs.save();
    guidedRefresh();
  }

  // alinhamento no passo 3: ao soltar o mostrador perto do eixo predominante
  els.dial.addEventListener('pointerup', () => {
    if (!guided || guideStep !== 2) return;
    const m = sim.measure();
    let diff = Math.abs(sim.state.analyzer - m.dominant);
    diff = Math.min(diff, 180 - diff);
    const ok = m.polarization > 0.05 && diff <= 8;
    guidedEvent('align', ok);
    if (ok) { audio.chime(); toast(`Alinhado: eixo predominante em ${fmt(m.dominant, 1)}° (erro ${fmt(diff, 1)}°).`); }
    else audio.blip(false);
  });

  // ── Pausa, HUD, som ────────────────────────────────────────────────────────
  function setPaused(value) {
    paused = value;
    const label = value ? 'Retomar' : 'Pausar';
    els.pause.textContent = label;
    els.pause.setAttribute('aria-pressed', String(value));
    els['restore-pause'].textContent = label;
    hooks.onPause?.(value);
    status(value ? 'Simulação pausada. A câmera continua disponível.' : 'Ciclo retomado.');
  }
  els.pause.addEventListener('click', () => setPaused(!paused));
  els['restore-pause'].addEventListener('click', () => setPaused(!paused));

  function setSound(on) {
    try {
      if (on) audio.ensure();
      audio.setMuted(!on);
      els.sound.setAttribute('aria-pressed', String(on));
      els.sound.textContent = on ? 'Silenciar' : 'Som';
      status(on ? 'Áudio ambiente ativado.' : 'Silencioso.');
    } catch (error) {
      status(error.message);
    }
  }
  els.sound.addEventListener('click', () => setSound(audio.isMuted()));

  function setHudHidden(value) {
    hudHidden = value;
    document.body.classList.toggle('hud-hidden', value);
    prefs.data.hudHidden = value;
    prefs.save();
    status(value ? 'Modo contemplativo — HUD recolhido (H ou botão para voltar).' : 'HUD restaurado.');
  }
  els['hud-btn'].addEventListener('click', () => setHudHidden(true));
  els['restore-hud-btn'].addEventListener('click', () => setHudHidden(false));

  // ── Diálogos ───────────────────────────────────────────────────────────────
  const openDialog = (dlg) => {
    document.body.classList.add('modal-open');
    dlg.showModal();
  };
  const closeDialog = (dlg) => {
    dlg.close();
    document.body.classList.remove('modal-open');
  };
  document.querySelectorAll('dialog [data-close]').forEach((btn) =>
    btn.addEventListener('click', () => closeDialog(btn.closest('dialog'))));
  document.querySelectorAll('dialog').forEach((dlg) =>
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(dlg); }));
  els['settings-btn'].addEventListener('click', () => openDialog(els['settings-dialog']));

  // documento do modelo
  $('model-open')?.addEventListener('click', () => openDialog(els['model-dialog']));

  els['confirm-yes'].addEventListener('click', () => {
    closeDialog(els['confirm-dialog']);
    hooks.onReset?.();
  });

  // ajustes
  els.quality.addEventListener('change', () => { hooks.onQualitySelect?.(els.quality.value); });
  els['ambient-volume'].addEventListener('input', () => {
    const v = parseFloat(els['ambient-volume'].value) / 100;
    audio.setLevels({ ambient: v });
    els['ambient-volume-out'].textContent = `${Math.round(v * 100)}%`;
    prefs.data.volumes.ambient = v; prefs.save();
  });
  els['effects-volume'].addEventListener('input', () => {
    const v = parseFloat(els['effects-volume'].value) / 100;
    audio.setLevels({ effects: v });
    els['effects-volume-out'].textContent = `${Math.round(v * 100)}%`;
    prefs.data.volumes.effects = v; prefs.save();
  });
  els['motion-toggle'].addEventListener('change', () => {
    prefs.data.reducedMotion = els['motion-toggle'].checked;
    hooks.onPrefsChanged?.();
    prefs.save();
  });
  els['light-toggle'].addEventListener('change', () => {
    prefs.data.reducedLight = els['light-toggle'].checked;
    hooks.onPrefsChanged?.();
    prefs.save();
  });
  els['reset-sim'].addEventListener('click', () => openDialog(els['confirm-dialog']));
  els['reset-prefs'].addEventListener('click', () => {
    hooks.onErasePrefs?.();
    status('Preferências apagadas. A experiência continua com os padrões.');
  });

  // export/import
  els['export-btn'].addEventListener('click', () => {
    const payload = {
      app: 'o-vacuo-como-cristal', version: 1,
      exportedAt: new Date().toISOString(),
      state: sim.serialize(),
      guided: prefs.data.guided,
      observations: prefs.data.observations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'o-vacuo-como-cristal-observacoes.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    status('Observações exportadas.');
  });
  els['import-btn'].addEventListener('change', async () => {
    const [file] = els['import-btn'].files;
    els['import-btn'].value = '';
    if (!file) return;
    if (file.size > 3000000) { status('Arquivo acima do limite de 3 MB.'); return; }
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'o-vacuo-como-cristal' || typeof data.state !== 'object') throw new Error('formato');
      if (Array.isArray(data.observations)) prefs.data.observations = data.observations.slice(-50);
      if (data.guided && typeof data.guided === 'object') prefs.data.guided = { ...prefs.data.guided, ...data.guided };
      if (data.state) hooks.onImportState?.(data.state);
      prefs.save();
      status('Observações importadas.');
      toast('Estado e observações importados.');
    } catch {
      status('O arquivo não contém uma exportação válida.');
    }
  });

  // ── Onboarding ─────────────────────────────────────────────────────────────
  function dismissOnboarding() {
    els.onboarding.hidden = true;
    prefs.data.onboarded = true;
    prefs.save();
  }
  els['onboard-dismiss'].addEventListener('click', dismissOnboarding);
  els['onboard-action'].addEventListener('click', () => {
    dismissOnboarding();
    // primeira ação prática: varredura demonstrada no próprio ambiente
    const from = sim.state.analyzer;
    const target = (from + 55) % 180;
    hooks.onDemoScan?.(from, target);
    status('Observe o gráfico e o filtro girando: a transmissão depende da orientação.');
  });

  // ── Vistas ─────────────────────────────────────────────────────────────────
  els.viewbar.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      els.viewbar.querySelectorAll('.view-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      hooks.onView?.(view);
      if (view !== 'home') status(view === 'detalhe'
        ? 'Vista de detalhe: aproximação da superfície e das regiões quentes.'
        : view === 'contexto'
          ? 'Vista contextual: escala do campo e do observador.'
          : 'Vista geral: observador + polarímetro.');
    });
  });
  function markView(view) {
    els.viewbar.querySelectorAll('.view-btn').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  }

  // ── Atualização periódica (5 Hz, não por quadro) ───────────────────────────
  let lastChart = 0, lastReadout = 0, lastAlignCheck = 0;
  function refresh(now, forceChart = false) {
    if (now - lastReadout > 220) { lastReadout = now; readouts(); }
    if (now - lastChart > 220 || forceChart) { lastChart = now; drawChart(sim.measure()); }
  }

  return {
    els, status, toast, readouts, drawChart, drawDial,
    setAnalytic, setFieldOn, setPaused, setSound, setHudHidden, markView,
    applyPreset, syncSliders, syncAnalyzerUI, setAnalyzer,
    startGuide, guidedEvent, refresh,
    get paused() { return paused; },
    get hudHidden() { return hudHidden; },
    get guided() { return guided; },
    isComparing: () => comparing,
    openDialog, closeDialog,
    syncPrefsUI() {
      els['motion-toggle'].checked = !!prefs.data.reducedMotion;
      els['light-toggle'].checked = !!prefs.data.reducedLight;
      els['ambient-volume'].value = String(Math.round((prefs.data.volumes?.ambient ?? 0.45) * 100));
      els['effects-volume'].value = String(Math.round((prefs.data.volumes?.effects ?? 0.55) * 100));
      els['ambient-volume-out'].textContent = `${Math.round((prefs.data.volumes?.ambient ?? 0.45) * 100)}%`;
      els['effects-volume-out'].textContent = `${Math.round((prefs.data.volumes?.effects ?? 0.55) * 100)}%`;
    },
    showFatal(message, readings) {
      els.fatal.hidden = false;
      els['fatal-message'].textContent = message;
      els['fatal-readings'].textContent = readings || '';
    },
  };
}
