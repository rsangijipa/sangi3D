// ─────────────────────────────────────────────────────────────────────────────
// O Vácuo como Cristal — inicialização, loop único, persistência e integração.
// ─────────────────────────────────────────────────────────────────────────────

import { createSimulation, STAR_RADIUS, PRESETS } from './simulation.js';
import { createScene } from './scene.js';
import { createUI, MODEL_DOC } from './ui.js';
import { createInteraction } from './interaction.js';
import { createAudio } from './audio.js';
import { createQuality } from './quality.js';

const STORE_KEY = 'sangi3d:15:19:v1';

// ── Preferências versionadas (apenas serializável) ───────────────────────────
function loadPrefs() {
  const fallback = {
    version: 1,
    quality: 'AUTO',
    reducedMotion: false,
    reducedLight: false,
    volumes: { ambient: 0.45, effects: 0.55 },
    onboarded: false,
    hudHidden: false,
    guided: { step: 0, spun: false, compared: false, aligned: false, completed: false },
    observations: [],
    state: null,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (!raw || typeof raw !== 'object') return { data: fallback, save() {} };
    const data = { ...fallback, ...raw, volumes: { ...fallback.volumes, ...(raw.volumes || {}) }, guided: { ...fallback.guided, ...(raw.guided || {}) } };
    let timer = 0;
    return {
      data,
      save() {
        clearTimeout(timer);
        timer = setTimeout(() => {
          try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* quota: segue sem persistir */ }
        }, 400);
      },
    };
  } catch {
    return { data: fallback, save() {} };
  }
}

const prefs = loadPrefs();
const audio = createAudio();

function boot() {
  const canvas = document.getElementById('scene');
  const sim = createSimulation(prefs.data.state || {});
  const scene = createScene(canvas, sim);

  const coarse = matchMedia('(pointer: coarse)').matches;
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');

  let paused = false;
  let view = 'geral';
  let hudWasHidden = false;
  let lastVersion = -1;
  let mapTimer = 0, mapBusy = false, mapQueued = false;
  let filterLevel = 1;

  // ── UI ─────────────────────────────────────────────────────────────────────
  const ui = createUI({ sim, scene, audio, quality: null, prefs, hooks: {
    onModelChanged: () => { lastVersion = -1; scheduleMap(); },
    onFieldStructureChanged: () => { scene.refreshFieldLines(); scheduleMap(); },
    onChartDirty: () => ui.refresh(performance.now(), true),
    onPause: (value) => { paused = value; if (value) audio.suspend(); else audio.resume(); },
    onQualitySelect: (value) => { quality.set(value); prefs.data.quality = value; prefs.save(); },
    onPrefsChanged: () => applyPrefs(),
    onErasePrefs: () => {
      try { localStorage.removeItem(STORE_KEY); } catch { /* segue */ }
      prefs.data.observations = [];
      prefs.data.guided = { step: 0, spun: false, compared: false, aligned: false, completed: false };
      status('Preferências e observações apagadas deste navegador.');
    },
    onImportState: (state) => {
      sim.set(state);
      ui.syncSliders(); ui.syncAnalyzerUI();
      document.querySelectorAll('.chip[data-preset]').forEach((chip) =>
        chip.setAttribute('aria-pressed', String(chip.dataset.preset === (state.preset ?? 'inicial'))));
      scene.refreshFieldLines();
      scheduleMap();
    },
    onReset: () => {
      sim.reset(false);
      ui.applyPreset('inicial');
      ui.setFieldOn(true, false);
      ui.setAnalytic(false, false);
      view = 'geral'; ui.markView('geral');
      scene.setInstrumentVisible(true);
      document.getElementById('tool-free').setAttribute('aria-pressed', 'false');
      status('Simulação reiniciada no preset inicial.');
    },
    onGuidedComplete: () => {
      const m = sim.measure();
      prefs.data.observations.push({
        at: Date.now(),
        kind: 'eixo-predominante',
        delta: m.delta, dominant: m.dominant, polarization: m.polarization,
        state: sim.serialize(),
      });
      prefs.data.observations = prefs.data.observations.slice(-50);
      prefs.save();
    },
    onView: (v) => setView(v),
    onDemoScan: (from, to) => demoScan(from, to),
  }});

  const status = ui.status;

  // ── Qualidade ──────────────────────────────────────────────────────────────
  const quality = createQuality({
    coarse,
    onChange: ({ tier, low, mode }) => {
      scene.applyProfile(tier);
      sim.pathSamples(low ? 24 : tier === 'HIGH' ? 96 : 48);
      const select = document.getElementById('quality');
      select.value = mode === 'AUTO' ? 'AUTO' : tier;
      scheduleMap();
    },
  });
  const qualityMode = prefs.data.quality || 'AUTO';
  quality.set(qualityMode);
  document.getElementById('quality').value = qualityMode;

  // ── Interação ──────────────────────────────────────────────────────────────
  const interaction = createInteraction({ canvas, sim, ui, hooks: {
    onUserCamera: () => { if (view !== 'geral') { view = 'geral'; ui.markView('geral'); scene.setInstrumentVisible(!freeView()); } },
    onHomeCamera: () => { sim.set({ obsAz: PRESETS.inicial.obsAz, obsElev: PRESETS.inicial.obsElev, obsDist: PRESETS.inicial.obsDist }); view = 'geral'; ui.markView('geral'); status('Câmera de volta ao enquadramento inicial.'); },
    onCycleView: () => setView(view === 'geral' ? 'detalhe' : view === 'detalhe' ? 'contexto' : 'geral'),
    onAnyCommand: () => ui.refresh(performance.now(), true),
  }});
  interaction.bindAnalyticRef(() => scene.isAnalytic());

  const freeView = () => document.getElementById('tool-free').getAttribute('aria-pressed') === 'true';

  function setView(next) {
    if (next === 'home') {
      interaction.hooks?.onHomeCamera?.();
      return;
    }
    view = next;
    ui.markView(next);
    scene.setInstrumentVisible(next === 'geral' && !freeView());
  }

  // ── Mapa de falsa cor (retardamento δ por direção) ─────────────────────────
  function scheduleMap() {
    mapQueued = true;
  }
  function runMap() {
    if (mapBusy) return;
    mapBusy = true; mapQueued = false;
    const low = quality.low();
    const cols = low ? 32 : 64, rows = low ? 16 : 32;
    try {
      const data = sim.sampleDeltaMap(cols, rows);
      scene.updateDeltaMap(data, cols, rows);
    } catch { /* modelo indisponível: mantém mapa anterior */ }
    mapBusy = false;
    if (mapQueued) setTimeout(runMap, 40);
  }

  // ── Preferências aplicadas ─────────────────────────────────────────────────
  function applyPrefs() {
    const reduced = prefs.data.reducedMotion || reducedQuery.matches;
    scene.setReducedMotion(reduced);
    scene.halo.material.opacity = (prefs.data.reducedLight ? 0.3 : 0.85) * (quality.low() ? 0.7 : 1);
    audio.setLevels(prefs.data.volumes);
    if (prefs.data.hudHidden) ui.setHudHidden(true);
    ui.syncPrefsUI();
  }
  reducedQuery.addEventListener?.('change', applyPrefs);

  // ── Redimensionamento ──────────────────────────────────────────────────────
  const resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? Math.min(74, 55 / Math.sqrt(camera.aspect)) : 55;
    camera.updateProjectionMatrix();
    scene.renderer.setSize(w, h, false);
  };

  // ── Contexto WebGL perdido ─────────────────────────────────────────────────
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    ui.showFatal('Contexto gráfico interrompido.', 'Recarregue a página para restaurar a cena. As leituras do modelo:\n' + textualReadings());
  });
  canvas.addEventListener('webglcontextrestored', () => {
    document.getElementById('fatal').hidden = true;
    status('Cena restaurada.');
  });

  function textualReadings() {
    try {
      const m = sim.measure();
      return [
        `δ = ${m.delta.toFixed(3)} rad`,
        `polarização linear = ${(m.polarization * 100).toFixed(1)}%`,
        `eixo predominante = ${m.dominant.toFixed(1)}°`,
        `I(θ=${sim.state.analyzer.toFixed(1)}°) = ${m.intensity.toFixed(3)} u.n.`,
        `L = ${m.pathLength.toFixed(1)} m · |B| = ${m.localB.toFixed(3)} u.n.`,
      ].join('\n');
    } catch {
      return 'modelo indisponível';
    }
  }

  // ── Loop único ─────────────────────────────────────────────────────────────
  let disposed = false, last = undefined, raf = 0, fpsFrames = 0, fpsTime = 0, metricsTimer = 0;
  const { scene: threeScene, camera } = scene;
  camera.position.set(0, 4, sim.state.obsDist);

  const damping = { az: sim.state.obsAz, elev: sim.state.obsElev, dist: sim.state.obsDist };

  function targetForView() {
    const s = sim.state;
    if (view === 'detalhe') return { az: s.obsAz + 18, elev: Math.max(6, s.obsElev), dist: STAR_RADIUS * 1.62 };
    if (view === 'contexto') return { az: s.obsAz, elev: 4, dist: STAR_RADIUS * 7.2 };
    return { az: s.obsAz, elev: s.obsElev, dist: s.obsDist };
  }

  function followCamera(dt) {
    const t = targetForView();
    const reduced = prefs.data.reducedMotion || reducedQuery.matches;
    const k = reduced ? 1 : Math.min(1, dt * 7);
    damping.az += (t.az - damping.az) * k;
    damping.elev += (t.elev - damping.elev) * k;
    damping.dist += (t.dist - damping.dist) * k;
    const az = damping.az * Math.PI / 180, el = damping.elev * Math.PI / 180;
    camera.position.set(
      damping.dist * Math.cos(el) * Math.cos(az),
      damping.dist * Math.sin(el),
      damping.dist * Math.cos(el) * Math.sin(az));
    camera.lookAt(0, 0, 0);
  }

  let demoTimer = 0, demoFrom = 0, demoTo = 0, demoActive = false;
  function demoScan(from, to) {
    demoFrom = from; demoTo = to; demoActive = true; demoTimer = 0;
  }

  function frame(now) {
    if (disposed) return;
    const elapsed = last === undefined ? 16 : (now - last) / 1000;
    last = now;
    const dt = Math.min(0.05, elapsed);
    quality.frame(dt * 1000, now);

    if (!paused) {
      sim.step(dt);
      scene.update(dt);
      if (demoActive) {
        demoTimer += dt;
        const t = Math.min(1, demoTimer / 2.4);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        sim.set({ analyzer: demoFrom + (demoTo - demoFrom) * eased });
        ui.syncAnalyzerUI();
        if (t >= 1) demoActive = false;
      }
    }
    followCamera(paused ? 0.016 : dt);

    // resposta visual do filtro: nível de transmissão do modelo (throttle 50 ms)
    filterLevel += (sim.measure().intensity - filterLevel) * Math.min(1, dt * 14);
    scene.setFilterLevel(filterLevel);

    // mapa de falsa cor quando o modelo muda (agendado, no máx. ~6 Hz)
    if (sim.version() !== lastVersion) {
      lastVersion = sim.version();
      if (scene.isAnalytic()) scheduleMap();
      ui.syncSliders();
    }
    if (mapQueued && now - mapTimer > 160) { mapTimer = now; runMap(); }

    ui.refresh(now);

    fpsTime += elapsed; fpsFrames += 1;
    if (fpsTime >= 4) {
      const fps = fpsFrames / fpsTime;
      fpsTime = 0; fpsFrames = 0;
      if (now - metricsTimer > 12000) {
        metricsTimer = now;
        const met = quality.metrics();
        document.getElementById('metrics').textContent =
          `perfil: ${met.tier} (${met.mode}) · p50: ${met.p50} ms · p95: ${met.p95} ms · ~${fps.toFixed(0)} FPS\nDPR: ${scene.renderer.getPixelRatio().toFixed(2)} · draw calls: ${scene.renderer.info.render.calls} · triângulos: ${scene.renderer.info.render.triangles}`;
      }
    }

    scene.engine.render(threeScene, camera);
    raf = requestAnimationFrame(frame);
  }

  // ── Integração com o launcher (bridge Sangi3D) ─────────────────────────────
  window.addEventListener('sangi:pause', () => ui.setPaused(true));
  window.addEventListener('sangi:resume', () => ui.setPaused(false));
  window.addEventListener('sangi:mute', (e) => ui.setSound(!(e.detail?.muted)));
  window.addEventListener('sangi:reset', () => ui.els['confirm-yes'].click());
  window.addEventListener('pagehide', () => { prefs.data.state = sim.serialize(); prefs.data.hudHidden = prefs.data.hudHidden && ui.hudHidden; prefs.save(); });
  window.addEventListener('beforeunload', dispose);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    try { prefs.data.state = sim.serialize(); prefs.save(); } catch { /* segue */ }
    audio.dispose();
    scene.dispose();
  }
  window.addEventListener('sangi:dispose', dispose);

  // hook de QA
  window.__VACUO__ = {
    sim, scene,
    state: () => ({ paused, view, analytic: scene.isAnalytic(), quality: quality.current() }),
    readouts: () => sim.measure(),
    curve: (n) => sim.curve(n || 65),
    setAnalyzer: (deg) => ui.setAnalyzer(deg),
    setParams: (changes) => { sim.set(changes); ui.syncSliders(); ui.syncAnalyzerUI(); },
    metrics: () => ({ ...quality.metrics(), renderer: scene.renderer.info.render, dpr: scene.renderer.getPixelRatio() }),
    textualReadings,
  };

  // ── Bootstrap ──────────────────────────────────────────────────────────────
  document.getElementById('model-doc').innerHTML = MODEL_DOC;
  resize();
  new ResizeObserver(resize).observe(canvas.parentElement || canvas);
  ui.syncSliders();
  ui.syncAnalyzerUI();
  ui.setAnalytic(false, false);
  ui.readouts();
  applyPrefs();
  if (prefs.data.onboarded) document.getElementById('onboarding').hidden = true;
  if (prefs.data.guided.step > 0 && !prefs.data.guided.completed) ui.startGuide();
  lastVersion = -1;
  runMap();
  window.SangiBridge?.notifyReady?.({ title: 'O Vácuo como Cristal' });
  document.getElementById('backend').textContent = 'Three.js r' + THREE_REVISION + ' · WebGL 2';
  document.documentElement.dataset.ready = 'true';
  status('Gire o analisador com o mostrador ou as setas ← →.');
  raf = requestAnimationFrame(frame);
}

// revisão de THREE_REVISION sem import extra
import * as THREE_GLOBAL from '../../../../Sistema/shared/vendor/three.module.js';
const THREE_REVISION = THREE_GLOBAL.REVISION;

try {
  boot();
} catch (error) {
  console.error(error);
  const fatal = document.getElementById('fatal');
  if (fatal) {
    fatal.hidden = false;
    document.getElementById('fatal-message').textContent = 'Falha ao iniciar a cena 3D.';
    document.getElementById('fatal-readings').textContent = String(error?.stack || error);
  }
}
