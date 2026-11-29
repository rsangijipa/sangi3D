import {
  MARCA_PRESETS,
  CONTAINERS,
  LAYER_MATERIALS,
  SPECIES_CATALOG,
  DECOR_CATALOG,
  BIOMES,
  TOOLS_CATALOG,
  EXPERIENCE_MODES
} from '../core/presets.js';
import {
  createInitialState,
  createPlantEntity,
  createDecorEntity,
  loadPrefs,
  savePrefs,
  loadTerrariumSlots,
  saveTerrariumSlot,
  deleteTerrariumSlot,
  serializeTerrarium,
  validateImportedTerrarium
} from '../core/state.js';
import { syncGridsFromState } from '../physics/granular.js';
import { addWaterVolume, stepWaterBalance } from '../physics/water.js';
import { stepEcology } from '../physics/ecology.js';
import { TerrariumAudio } from '../audio/soundscape.js';
import { TerrariumScene } from '../graphics/scene.js';

const state = createInitialState();
const savedPrefs = loadPrefs();
if (savedPrefs.marcaId && MARCA_PRESETS[savedPrefs.marcaId]) state.marcaId = savedPrefs.marcaId;
if (savedPrefs.quality) state.quality = savedPrefs.quality;
if (typeof savedPrefs.soundEnabled === 'boolean') state.soundEnabled = savedPrefs.soundEnabled;
if (savedPrefs.audioCategories) state.audioCategories = { ...state.audioCategories, ...savedPrefs.audioCategories };

const isEmbed = new URLSearchParams(window.location.search).get('embed') === '1';
if (isEmbed) document.body.classList.add('embed-mode');

const audio = new TerrariumAudio(state);
let scene3D = null;
let MARCA = MARCA_PRESETS[state.marcaId] || MARCA_PRESETS.verdeMiudo;
window.MARCA = MARCA;

// Bounded Undo / Redo stacks
const undoStack = [];
const redoStack = [];
function pushUndoSnapshot() {
  if (!scene3D) return;
  undoStack.push(serializeTerrarium(state, scene3D.layerGrids));
  if (undoStack.length > 25) undoStack.shift();
  redoStack.length = 0;
  updateUndoRedoButtons();
}

function applySnapshot(snap) {
  if (!snap || !scene3D) return;
  state.jarShape = snap.jarShape;
  state.biomeId = snap.biomeId || state.biomeId;
  state.lidClosed = Boolean(snap.lidClosed);
  state.hourOfDay = snap.hourOfDay ?? state.hourOfDay;
  state.dayCount = snap.dayCount ?? state.dayCount;
  state.totalVirtualHours = snap.totalVirtualHours ?? state.totalVirtualHours;
  state.layers = { ...state.layers, ...snap.layers };
  state.water = { ...state.water, ...snap.water };
  state.plants = (snap.plants || []).map((p) => ({ ...p }));
  state.decors = (snap.decors || []).map((d) => ({ ...d }));
  state.history = Array.isArray(snap.history) ? snap.history : [];
  state.journal = Array.isArray(snap.journal) ? snap.journal : [];

  if (snap.layerGrids) {
    Object.keys(snap.layerGrids).forEach((k) => {
      if (scene3D.layerGrids[k] && Array.isArray(snap.layerGrids[k])) {
        scene3D.layerGrids[k].set(snap.layerGrids[k]);
      }
    });
  } else {
    syncGridsFromState(scene3D.layerGrids, state.layers);
  }
  scene3D.rebuildJar();
  scene3D.rebuildEntitiesFromState();
  scene3D.updateDayNightLighting();
  if (state.activeDock) renderToolPanel();
}

function undo() {
  if (!undoStack.length || !scene3D) return;
  redoStack.push(serializeTerrarium(state, scene3D.layerGrids));
  const snap = undoStack.pop();
  applySnapshot(snap);
  updateUndoRedoButtons();
  showToast('Ação desfeita.');
}

function redo() {
  if (!redoStack.length || !scene3D) return;
  undoStack.push(serializeTerrarium(state, scene3D.layerGrids));
  const snap = redoStack.pop();
  applySnapshot(snap);
  updateUndoRedoButtons();
  showToast('Ação refeita.');
}

function updateUndoRedoButtons() {
  const u = document.getElementById('btn-undo');
  const r = document.getElementById('btn-redo');
  if (u) u.disabled = undoStack.length === 0;
  if (r) r.disabled = redoStack.length === 0;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

function applyBrandToUI() {
  MARCA = MARCA_PRESETS[state.marcaId] || MARCA_PRESETS.verdeMiudo;
  window.MARCA = MARCA;
  const root = document.documentElement.style;
  root.setProperty('--cor-primaria', MARCA.cores.primaria);
  root.setProperty('--cor-secundaria', MARCA.cores.secundaria);
  root.setProperty('--cor-fundo', MARCA.cores.fundo);
  root.setProperty('--cor-texto', MARCA.cores.texto);
  root.setProperty('--cor-destaque', MARCA.cores.destaque);

  document.title = `Terrário de Vidro 2.0 — ${MARCA.nome}`;
  document.getElementById('brand-logo-text').textContent = MARCA.logoTexto;
  document.getElementById('hero-title').textContent = MARCA.textos.titulo;
  document.getElementById('hero-subtitle').textContent = MARCA.textos.apoio;
  document.getElementById('nav-cta-btn').textContent = MARCA.cta.texto;
  document.getElementById('embed-cta-btn').textContent = MARCA.cta.texto;
  document.getElementById('fallback-cta-btn').textContent = MARCA.cta.texto;
}

function updateStepsUI() {
  document.querySelectorAll('#steps-list .step-item').forEach((btn, idx) => {
    btn.classList.toggle('active', idx === state.currentStep);
    btn.classList.toggle('done', idx < state.currentStep);
  });
}

function updateQualityLabels() {
  const map = { auto: 'Auto', ultra: 'Ultra', alta: 'Alta', equilibrada: 'Equilibrada', leve: 'Leve' };
  const label = map[state.quality] || 'Auto';
  document.getElementById('nav-quality-btn').textContent = label;
  const mp = document.getElementById('modal-perf-info');
  if (mp) mp.textContent = `${label} (ativo: ${state.effectiveQuality})`;
}

function updateSoundIcons() {
  document.getElementById('icon-sound-on').style.display = state.soundEnabled ? '' : 'none';
  document.getElementById('icon-sound-off').style.display = state.soundEnabled ? 'none' : '';
  document.getElementById('btn-sound').classList.toggle('active', state.soundEnabled);
  document.getElementById('embed-sound-btn').classList.toggle('active', state.soundEnabled);
}

function setExperienceMode(modeId) {
  state.experienceMode = modeId;
  document.body.classList.toggle('contemplation-ui', modeId === 'contemplacao');
  document.body.classList.toggle('photo-mode', modeId === 'fotografia');
  document.getElementById('photo-dof-overlay').classList.toggle('active', modeId === 'fotografia' && state.dofEnabled);

  if (modeId === 'fotografia' && scene3D) {
    scene3D.setCameraPreset('macro');
  } else if (modeId === 'aprendizado') {
    document.getElementById('steps-card').classList.remove('collapsed');
  } else if (modeId === 'laboratorio') {
    openDockPanel('tempo');
  }
  showToast(`Modo: ${EXPERIENCE_MODES.find((m) => m.id === modeId)?.nome || modeId}`);
}

function loadBiomePreset(biomeId) {
  const b = BIOMES.find((x) => x.id === biomeId);
  if (!b) return;
  pushUndoSnapshot();
  state.biomeId = b.id;
  state.layers = { ...state.layers, ...b.layers };
  state.lidClosed = b.lidClosed;
  state.water.humidityPct = b.humidityInit;
  state.water.substrateMl = b.humidityInit * 1.6;
  state.plants = b.plants.map((p, idx) => createPlantEntity(p.type, p.x, p.z, 1000 + idx * 137));
  state.decors = b.decors.map((d) => createDecorEntity(d.type, d.x, d.z));

  if (scene3D) {
    scene3D.syncLayersFromState();
    scene3D.rebuildEntitiesFromState();
    scene3D.setLidClosed(state.lidClosed);
  }
  showToast(`Bioma "${b.nome}" carregado.`);
}

function openDockPanel(dockId) {
  audio.unlock();
  if (state.activeDock === dockId) {
    closeDockPanel();
    return;
  }
  state.activeDock = dockId;
  document.querySelectorAll('.dock-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.dock === dockId));
  renderToolPanel();
  document.getElementById('tool-panel').classList.remove('closed');
}

function closeDockPanel() {
  state.activeDock = null;
  document.getElementById('tool-panel').classList.add('closed');
  document.querySelectorAll('.dock-btn').forEach((btn) => btn.classList.remove('active'));
}

function formatHour(h) {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.floor((((h % 1) + 1) % 1) * 60);
  return `${String(hh).padStart(2, '0')}h${String(mm).padStart(2, '0')}`;
}

function renderHistorySVG() {
  const pts = state.history.slice(-30);
  if (pts.length < 2) return '<div style="font-size:0.74rem;color:var(--cor-texto-suave);text-align:center;padding:8px;">Avance o tempo para gerar o gráfico ecológico.</div>';
  const w = 280;
  const h = 64;
  const humPath = pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - (p.humidityPct / 100) * (h - 8) - 4;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" style="background:rgba(255,255,255,0.55);border-radius:10px;border:1px solid var(--cor-borda);">
    <path d="${humPath}" fill="none" stroke="#355E42" stroke-width="2" />
  </svg>`;
}

function renderToolPanel() {
  const d = state.activeDock;
  if (!d) return;
  const title = document.getElementById('panel-title');
  const body = document.getElementById('panel-body');

  if (d === 'pote') {
    title.textContent = 'Recipiente & Bioma';
    body.innerHTML = `
      <p class="panel-desc">Escolha o formato do vidro ou carregue um dos 6 biomas prontos.</p>
      <div class="option-grid cols-3">
        ${CONTAINERS.map((p) => `
          <button type="button" class="choice-card ${state.jarShape === p.id ? 'selected' : ''}" data-jar="${p.id}">
            <span>${p.nome}</span>
          </button>
        `).join('')}
      </div>
      <div class="metric-row"><span>Biomas</span></div>
      <div class="option-grid">
        ${BIOMES.map((b) => `
          <button type="button" class="choice-card ${state.biomeId === b.id ? 'selected' : ''}" data-biome="${b.id}">
            <span>${b.nome}</span>
          </button>
        `).join('')}
      </div>
    `;
    body.querySelectorAll('[data-jar]').forEach((btn) =>
      btn.addEventListener('click', () => {
        pushUndoSnapshot();
        state.jarShape = btn.dataset.jar;
        if (scene3D) scene3D.rebuildJar();
        audio.playGlass(0.95);
        renderToolPanel();
      })
    );
    body.querySelectorAll('[data-biome]').forEach((btn) =>
      btn.addEventListener('click', () => {
        loadBiomePreset(btn.dataset.biome);
        renderToolPanel();
      })
    );
  } else if (d === 'camadas') {
    title.textContent = 'Camadas & Física Granular';
    body.innerHTML = `
      <p class="panel-desc">Selecione o material e despeje ou use as ferramentas (Pá, Espátula, Rastelo, Socador) direto no pote.</p>
      <div class="layer-list">
        ${LAYER_MATERIALS.map((m, idx) => {
          const pct = Math.round((state.layers[m.id] || 0) * 100);
          return `
            <button type="button" class="layer-row ${state.selectedLayer === m.id ? 'selected' : ''}" data-layer="${m.id}">
              <span class="swatch-dot" style="background:${m.cor};"></span>
              <span class="layer-info">
                <span class="layer-name"><span>${idx + 1}. ${m.nome}</span><span>${pct}%</span></span>
                <span class="layer-bar-wrap"><span class="layer-bar" style="width:${pct}%;"></span></span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="panel-actions">
        <button type="button" class="seed-btn primary compact" id="btn-pour-layer">Despejar</button>
        <button type="button" class="seed-btn compact" id="btn-level-layer">Nivelar</button>
      </div>
    `;
    body.querySelectorAll('[data-layer]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.selectedLayer = btn.dataset.layer;
        renderToolPanel();
      })
    );
    document.getElementById('btn-pour-layer').addEventListener('click', () => {
      pushUndoSnapshot();
      if (scene3D) scene3D.startPouring(state.selectedLayer);
    });
    document.getElementById('btn-level-layer').addEventListener('click', () => {
      pushUndoSnapshot();
      if (scene3D) scene3D.levelCurrentLayer();
      renderToolPanel();
    });
  } else if (d === 'plantas') {
    title.textContent = 'Botânica Procedural';
    body.innerHTML = `
      <p class="panel-desc">Escolha a espécie e toque dentro do pote para plantar com sementes reproduzíveis.</p>
      <div class="option-grid">
        ${SPECIES_CATALOG.map((p) => `
          <button type="button" class="choice-card ${state.selectedPlant === p.id ? 'selected' : ''}" data-plant="${p.id}">
            <span class="swatch-dot" style="background:${p.cor};"></span>
            <span>${p.nome}</span>
          </button>
        `).join('')}
      </div>
      <div class="panel-actions">
        <button type="button" class="seed-btn primary compact" id="btn-plant-now">Plantar no pote</button>
        <button type="button" class="seed-btn compact" id="btn-rotate-sel">Girar seleção</button>
      </div>
    `;
    body.querySelectorAll('[data-plant]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.selectedPlant = btn.dataset.plant;
        state.activeTool = 'pinca';
        renderToolPanel();
      })
    );
    document.getElementById('btn-plant-now').addEventListener('click', () => {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.15 + Math.random() * 0.38;
      plantAt(state.selectedPlant, Math.cos(ang) * r, Math.sin(ang) * r);
    });
    document.getElementById('btn-rotate-sel').addEventListener('click', () => {
      const ent = state.plants.find((p) => p.id === state.selectedEntityId) || state.plants[state.plants.length - 1];
      if (ent && scene3D) {
        ent.rotationY = (ent.rotationY || 0) + Math.PI / 4;
        scene3D.repositionEntities();
        scene3D.requestRender(4);
      }
    });
  } else if (d === 'decorar') {
    title.textContent = 'Rochas & Miniaturas';
    body.innerHTML = `
      <p class="panel-desc">Toque no pote ou adicione rochas vulcânicas, quartzos, troncos e pontes.</p>
      <div class="option-grid">
        ${DECOR_CATALOG.map((dc) => `
          <button type="button" class="choice-card ${state.selectedDecor === dc.id ? 'selected' : ''}" data-decor="${dc.id}">
            <span class="swatch-dot" style="background:${dc.cor};"></span>
            <span>${dc.nome}</span>
          </button>
        `).join('')}
      </div>
      <div class="panel-actions">
        <button type="button" class="seed-btn primary compact" id="btn-place-decor">Colocar peça</button>
        <button type="button" class="seed-btn compact" id="btn-clear-decor">Limpar</button>
      </div>
    `;
    body.querySelectorAll('[data-decor]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.selectedDecor = btn.dataset.decor;
        state.activeTool = 'decorar';
        renderToolPanel();
      })
    );
    document.getElementById('btn-place-decor').addEventListener('click', () => {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.36;
      decorAt(state.selectedDecor, Math.cos(ang) * r, Math.sin(ang) * r);
    });
    document.getElementById('btn-clear-decor').addEventListener('click', () => {
      pushUndoSnapshot();
      state.decors = [];
      if (scene3D) scene3D.rebuildEntitiesFromState();
      showToast('Decorações removidas.');
    });
  } else if (d === 'ferramentas') {
    title.textContent = 'Ferramentas de Bancada';
    body.innerHTML = `
      <p class="panel-desc">Selecione uma ferramenta real para manipular substrato, água, plantas e inspeção.</p>
      <div class="option-grid cols-3">
        ${TOOLS_CATALOG.map((tl) => `
          <button type="button" class="choice-card ${state.activeTool === tl.id ? 'selected' : ''}" data-select-tool="${tl.id}" title="${tl.desc}">
            <span style="font-size:1.1rem;">${tl.icon}</span>
            <span>${tl.nome}</span>
          </button>
        `).join('')}
      </div>
    `;
    body.querySelectorAll('[data-select-tool]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.activeTool = btn.dataset.selectTool;
        audio.playTool('wood');
        renderToolPanel();
        showToast(`Ferramenta: ${TOOLS_CATALOG.find((x) => x.id === state.activeTool)?.nome}`);
      })
    );
  } else if (d === 'agua') {
    title.textContent = 'Água, Tampa & Microclima';
    body.innerHTML = `
      <p class="panel-desc">Balanço hídrico simplificado (não científico): substrato, drenagem, vapor e condensação.</p>
      <div class="stat-pills">
        <div class="stat-pill"><div class="stat-pill-label">Substrato</div><div class="stat-pill-value">${Math.round(state.water.substrateMl)} mL</div></div>
        <div class="stat-pill"><div class="stat-pill-label">Drenagem</div><div class="stat-pill-value">${Math.round(state.water.drainageMl)} mL</div></div>
        <div class="stat-pill"><div class="stat-pill-label">Umidade</div><div class="stat-pill-value">${Math.round(state.water.humidityPct)}%</div></div>
      </div>
      <div class="panel-actions" style="margin-bottom:8px;">
        <button type="button" class="seed-btn primary compact" id="btn-do-spray">Borrifar (+18 mL)</button>
        <button type="button" class="seed-btn compact" id="btn-do-water">Regador (+35 mL)</button>
      </div>
      <div class="panel-actions">
        <button type="button" class="seed-btn compact" id="btn-toggle-lid">${state.lidClosed ? 'Abrir tampa' : 'Fechar tampa'}</button>
        <button type="button" class="seed-btn compact" id="btn-toggle-rain">${state.rainEnabled ? 'Parar chuva' : 'Chuva suave'}</button>
      </div>
    `;
    document.getElementById('btn-do-spray').addEventListener('click', () => {
      if (scene3D && scene3D.triggerSpray()) {
        audio.playSpray();
        renderToolPanel();
      }
    });
    document.getElementById('btn-do-water').addEventListener('click', () => {
      if (state.lidClosed) {
        showToast('Abra a tampa para regar.');
        return;
      }
      addWaterVolume(state, 35, 'substrate');
      audio.playDrop();
      renderToolPanel();
      showToast('Regador aplicado (+35 mL ao substrato).');
    });
    document.getElementById('btn-toggle-lid').addEventListener('click', () => {
      state.lidClosed = !state.lidClosed;
      if (scene3D) scene3D.setLidClosed(state.lidClosed);
      audio.playGlass(state.lidClosed ? 0.85 : 1.12);
      renderToolPanel();
    });
    document.getElementById('btn-toggle-rain').addEventListener('click', () => {
      state.rainEnabled = !state.rainEnabled;
      audio.syncAmbience();
      renderToolPanel();
    });
  } else if (d === 'tempo') {
    title.textContent = 'Ecologia, Tempo & Histórico';
    body.innerHTML = `
      <div class="stat-pills">
        <div class="stat-pill"><div class="stat-pill-label">Tempo</div><div class="stat-pill-value" id="live-days">Dia ${state.dayCount}</div></div>
        <div class="stat-pill"><div class="stat-pill-label">Temp.</div><div class="stat-pill-value">${state.water.tempC.toFixed(1)}°C</div></div>
        <div class="stat-pill"><div class="stat-pill-label">Condens.</div><div class="stat-pill-value" id="live-cond">${Math.round(state.water.condensationLevel * 100)}%</div></div>
      </div>
      <div class="metric-row"><span>Hora do dia</span><span class="metric-val" id="live-hour">${formatHour(state.hourOfDay)}</span></div>
      <input type="range" class="range-input" id="hour-slider" min="0" max="23.9" step="0.1" value="${state.hourOfDay.toFixed(1)}" />
      <div class="panel-actions" style="margin-bottom:8px;">
        <button type="button" class="seed-btn primary compact" id="btn-play-time">${state.timePlaying ? 'Pausar' : 'Simular tempo'}</button>
        <button type="button" class="seed-btn compact" id="btn-skip-24h">+24h</button>
        <button type="button" class="seed-btn compact" id="btn-skip-7d">+7d</button>
        <button type="button" class="seed-btn compact" id="btn-skip-30d">+30d</button>
      </div>
      ${renderHistorySVG()}
      ${state.alerts.length ? `<div style="margin-top:8px;font-size:0.74rem;color:#9E472A;background:rgba(184,104,62,0.12);padding:6px 8px;border-radius:8px;">${state.alerts[0]}</div>` : ''}
      <div style="margin-top:8px;display:flex;gap:6px;">
        <input id="journal-input" type="text" placeholder="Nota no diário de cultivo..." style="flex:1;padding:6px 9px;border-radius:10px;border:1px solid var(--cor-borda);font-size:0.78rem;" />
        <button type="button" class="seed-btn compact" id="btn-add-journal">Salvar</button>
      </div>
    `;
    document.getElementById('hour-slider').addEventListener('input', (e) => {
      state.hourOfDay = parseFloat(e.target.value);
      if (scene3D) scene3D.updateDayNightLighting();
      document.getElementById('live-hour').textContent = formatHour(state.hourOfDay);
    });
    document.getElementById('btn-play-time').addEventListener('click', () => {
      state.timePlaying = !state.timePlaying;
      renderToolPanel();
    });
    const advanceVirtualHours = (hrs) => {
      const steps = Math.min(240, Math.ceil(hrs / 0.5));
      const stepDt = hrs / steps;
      for (let i = 0; i < steps; i++) {
        state.hourOfDay = (state.hourOfDay + stepDt) % 24;
        state.totalVirtualHours += stepDt;
        stepWaterBalance(state, stepDt);
        stepEcology(state, stepDt);
      }
      state.dayCount += Math.floor(hrs / 24);
      if (scene3D) {
        scene3D.updateDayNightLighting();
        scene3D.condManager.update(state.water.condensationLevel, 0);
        scene3D.repositionEntities();
      }
      renderToolPanel();
      showToast(`Avançou +${hrs >= 24 ? `${hrs / 24} dias` : `${hrs}h`}.`);
    };
    document.getElementById('btn-skip-24h').addEventListener('click', () => advanceVirtualHours(24));
    document.getElementById('btn-skip-7d').addEventListener('click', () => advanceVirtualHours(24 * 7));
    document.getElementById('btn-skip-30d').addEventListener('click', () => advanceVirtualHours(24 * 30));
    document.getElementById('btn-add-journal').addEventListener('click', () => {
      const inp = document.getElementById('journal-input');
      if (!inp.value.trim()) return;
      state.journal.unshift({ id: Date.now(), day: state.dayCount, hour: formatHour(state.hourOfDay), text: inp.value.trim() });
      inp.value = '';
      showToast('Anotação salva no diário.');
    });
  } else if (d === 'salvar') {
    title.textContent = 'Salvar, Slots & Exportar';
    const slots = loadTerrariumSlots();
    body.innerHTML = `
      <div class="panel-actions" style="margin-bottom:8px;">
        <button type="button" class="seed-btn primary compact" id="btn-save-slot">Salvar Slot Local</button>
        <button type="button" class="seed-btn compact" id="btn-export-json">JSON</button>
        <button type="button" class="seed-btn compact" id="btn-import-json">Importar</button>
      </div>
      <div class="panel-actions" style="margin-bottom:10px;">
        <button type="button" class="seed-btn compact" id="btn-save-png">Foto PNG</button>
        <button type="button" class="seed-btn accent compact" id="btn-save-postcard">Cartão Postal</button>
      </div>
      <input type="file" id="import-json-file" accept=".json,application/json" class="sr-only" />
      <div style="font-size:0.76rem;font-weight:700;margin-bottom:4px;">Terrários Salvos (${slots.length})</div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        ${slots.map((s) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.6);border:1px solid var(--cor-borda);font-size:0.76rem;">
            <span style="truncate;">${s.name}</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="seed-btn compact" data-load-slot="${s.id}">Abrir</button>
              <button type="button" class="seed-btn compact" data-del-slot="${s.id}">✕</button>
            </div>
          </div>
        `).join('') || '<span style="font-size:0.74rem;color:var(--cor-texto-suave);">Nenhum slot salvo ainda.</span>'}
      </div>
    `;
    document.getElementById('btn-save-slot').addEventListener('click', () => {
      if (!scene3D) return;
      saveTerrariumSlot(`Terrário Dia ${state.dayCount}`, state, scene3D.layerGrids);
      renderToolPanel();
      showToast('Terrário salvo localmente.');
    });
    document.getElementById('btn-export-json').addEventListener('click', () => {
      const payload = serializeTerrarium(state, scene3D ? scene3D.layerGrids : null);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `terrario-v2-dia${state.dayCount}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('JSON exportado.');
    });
    document.getElementById('btn-import-json').addEventListener('click', () => document.getElementById('import-json-file').click());
    document.getElementById('import-json-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || file.size > 512000) {
        showToast('Arquivo inválido ou maior que 500 KB.');
        return;
      }
      try {
        const parsed = JSON.parse(await file.text());
        const res = validateImportedTerrarium(parsed);
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        pushUndoSnapshot();
        applySnapshot(res.data);
        showToast('Terrário importado com sucesso.');
      } catch {
        showToast('Erro ao ler JSON.');
      }
    });
    document.getElementById('btn-save-png').addEventListener('click', () => downloadImage(false));
    document.getElementById('btn-save-postcard').addEventListener('click', () => downloadImage(true));
    body.querySelectorAll('[data-load-slot]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const found = loadTerrariumSlots().find((x) => x.id === btn.dataset.loadSlot);
        if (found) {
          pushUndoSnapshot();
          applySnapshot(found.data);
          showToast(`"${found.name}" carregado.`);
        }
      })
    );
    body.querySelectorAll('[data-del-slot]').forEach((btn) =>
      btn.addEventListener('click', () => {
        deleteTerrariumSlot(btn.dataset.delSlot);
        renderToolPanel();
      })
    );
  }
}

function downloadImage(postcard) {
  if (!scene3D) return;
  const url = scene3D.capturePNG(postcard);
  const a = document.createElement('a');
  a.href = url;
  a.download = postcard ? `cartao-terrario-${MARCA.id}.png` : `meu-terrario-${MARCA.id}.png`;
  a.click();
  showToast(postcard ? 'Cartão fotográfico salvo!' : 'Imagem PNG salva!');
}

function plantAt(type, x, z) {
  pushUndoSnapshot();
  const plant = createPlantEntity(type, x, z);
  state.plants.push(plant);
  if (scene3D) scene3D.rebuildEntitiesFromState();
  audio.playGrain('substrato');
  showToast('Planta adicionada ao terrário.');
}

function decorAt(type, x, z) {
  pushUndoSnapshot();
  const decor = createDecorEntity(type, x, z);
  state.decors.push(decor);
  if (scene3D) scene3D.rebuildEntitiesFromState();
  audio.playGlass(1.3);
  showToast('Peça decorativa adicionada.');
}

function triggerCTA() {
  audio.unlock();
  try {
    if (window.parent && window.parent !== window) {
      const origin = document.referrer ? new URL(document.referrer).origin : window.location.origin;
      window.parent.postMessage(
        { tipo: 'cta', marca: MARCA.nome, pote: state.jarShape, plantas: state.plants.length, decoracoes: state.decors.length },
        origin
      );
    }
  } catch {}
  document.getElementById('kit-summary').innerHTML = `
    <strong>Marca:</strong> ${MARCA.nome}<br/>
    <strong>Pote:</strong> ${state.jarShape} (${state.lidClosed ? 'fechado' : 'aberto'})<br/>
    <strong>Bioma:</strong> ${state.biomeId} · <strong>Composição:</strong> ${state.plants.length} planta(s), ${state.decors.length} peça(s)
  `;
  document.getElementById('modal-cta').classList.add('open');
}

function bindEvents() {
  document.querySelectorAll('.dock-btn').forEach((btn) => btn.addEventListener('click', () => openDockPanel(btn.dataset.dock)));
  document.getElementById('panel-close-btn').addEventListener('click', closeDockPanel);
  document.getElementById('btn-undo').addEventListener('click', undo);
  document.getElementById('btn-redo').addEventListener('click', redo);

  document.getElementById('steps-toggle-btn').addEventListener('click', (e) => {
    const collapsed = document.getElementById('steps-card').classList.toggle('collapsed');
    e.target.textContent = collapsed ? 'Expandir' : 'Recolher';
  });

  document.getElementById('sel-mode').addEventListener('change', (e) => setExperienceMode(e.target.value));
  document.getElementById('btn-exit-contemplation').addEventListener('click', () => {
    document.getElementById('sel-mode').value = 'criativo';
    setExperienceMode('criativo');
  });

  document.getElementById('sel-camera').addEventListener('change', (e) => {
    const val = e.target.value;
    state.cutawayEnabled = val === 'corte';
    if (scene3D) {
      scene3D.rebuildJar();
      scene3D.setCameraPreset(val === 'corte' ? 'lateral' : val);
    }
  });

  const toggleSound = () => {
    state.soundEnabled = !state.soundEnabled;
    updateSoundIcons();
    savePrefs(state);
    if (state.soundEnabled) {
      audio.unlock();
      audio.playGlass(1.15);
      showToast('Áudio ativado.');
    } else {
      audio.syncAmbience();
      showToast('Áudio silenciado.');
    }
  };
  document.getElementById('btn-sound').addEventListener('click', toggleSound);
  document.getElementById('embed-sound-btn').addEventListener('click', toggleSound);

  document.getElementById('nav-quality-btn').addEventListener('click', () => {
    const order = ['auto', 'ultra', 'alta', 'equilibrada', 'leve'];
    state.quality = order[(order.indexOf(state.quality) + 1) % order.length];
    if (scene3D) scene3D.applyQualitySettings();
    updateQualityLabels();
    savePrefs(state);
  });

  document.getElementById('nav-cta-btn').addEventListener('click', triggerCTA);
  document.getElementById('embed-cta-btn').addEventListener('click', triggerCTA);
  document.getElementById('fallback-cta-btn').addEventListener('click', triggerCTA);
  document.getElementById('btn-about-open').addEventListener('click', () => {
    if (scene3D) {
      const m = scene3D.getMetrics();
      document.getElementById('modal-telemetry').textContent = `FPS: ${m.fps} · Draw calls: ${m.drawCalls} · Triângulos: ${m.triangles.toLocaleString('pt-BR')}`;
    }
    document.getElementById('modal-about').classList.add('open');
  });
  document.getElementById('embed-about-btn').addEventListener('click', () => document.getElementById('modal-about').classList.add('open'));

  document.querySelectorAll('[data-close-modal]').forEach((b) =>
    b.addEventListener('click', () => document.getElementById(b.dataset.closeModal).classList.remove('open'))
  );
  document.getElementById('preset-verde-btn').addEventListener('click', () => {
    state.marcaId = 'verdeMiudo';
    applyBrandToUI();
    if (scene3D) scene3D.applyBrandTo3D();
    savePrefs(state);
  });
  document.getElementById('preset-neutro-btn').addEventListener('click', () => {
    state.marcaId = 'neutro';
    applyBrandToUI();
    if (scene3D) scene3D.applyBrandTo3D();
    savePrefs(state);
  });
  document.getElementById('modal-save-img-btn').addEventListener('click', () => downloadImage(true));

  // Sangi3D bridge listeners
  window.addEventListener('sangi:mute', () => audio.syncAmbience());
  window.addEventListener('sangi:dispose', () => { if (scene3D) scene3D.dispose(); });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    const dockKeys = { '1': 'pote', '2': 'camadas', '3': 'plantas', '4': 'decorar', '5': 'ferramentas', '6': 'agua', '7': 'tempo' };
    if (dockKeys[e.key]) openDockPanel(dockKeys[e.key]);
    else if (e.key.toLowerCase() === 'r' && scene3D) scene3D.setCameraPreset('orbital');
    else if (e.key.toLowerCase() === 'm') toggleSound();
    else if (e.key.toLowerCase() === 'l') {
      state.lidClosed = !state.lidClosed;
      if (scene3D) scene3D.setLidClosed(state.lidClosed);
    }
  });
}

window.addEventListener('load', () => {
  applyBrandToUI();
  updateStepsUI();
  updateSoundIcons();
  updateQualityLabels();
  updateUndoRedoButtons();
  bindEvents();

  if (window.innerWidth <= 820) {
    document.getElementById('steps-card').classList.add('collapsed');
    document.getElementById('steps-toggle-btn').textContent = 'Expandir';
  }

  const forceNoWebGL = new URLSearchParams(window.location.search).get('nowebgl') === '1';
  try {
    if (forceNoWebGL) throw new Error('WebGL disabled');
    const container = document.getElementById('scene-container');
    // Seed initial showcase biome
    const b = BIOMES[0];
    state.plants = b.plants.map((p, idx) => createPlantEntity(p.type, p.x, p.z, 1000 + idx * 137));
    state.decors = b.decors.map((d) => createDecorEntity(d.type, d.x, d.z));

    scene3D = new TerrariumScene(container, state, {
      onToast: showToast,
      onGrainSound: (id) => audio.playGrain(id),
      onDropSound: () => audio.playDrop(),
      onStateMutated: (msg) => showToast(msg),
      onAction: (act, param) => {
        if (act === 'spray') {
          if (scene3D.triggerSpray()) audio.playSpray();
        } else if (act === 'pour') {
          pushUndoSnapshot();
          scene3D.startPouring(param);
        }
      },
      onPlantToolAction: (toolId, entityId) => {
        const plant = state.plants.find((p) => p.id === entityId);
        if (!plant) return;
        if (toolId === 'tesoura') {
          pushUndoSnapshot();
          plant.prunedCount += 1;
          plant.size = Math.max(0.65, plant.size - 0.12);
          plant.health = Math.min(1, plant.health + 0.08);
          scene3D.rebuildEntitiesFromState();
          audio.playTool('snip');
          showToast('Poda realizada — nova brotação estimulada.');
        } else if (toolId === 'lupa') {
          state.selectedEntityId = entityId;
          scene3D.setCameraPreset('foco');
          showToast(`Inspeção: Saúde ${Math.round(plant.health * 100)}% · Idade ${Math.round(plant.ageHours / 24)}d`);
        }
      },
      onJarSurfaceClick: (px, pz, rNorm, theta) => {
        const t = state.activeTool;
        if (t === 'pinca') plantAt(state.selectedPlant, px, pz);
        else if (t === 'decorar') decorAt(state.selectedDecor, px, pz);
        else if (t === 'pipeta') {
          addWaterVolume(state, 10, 'root');
          audio.playDrop();
          showToast('Pipeta: +10 mL junto às raízes.');
        } else if (['pa', 'espatula', 'rastelo', 'socador', 'pincel'].includes(t)) {
          pushUndoSnapshot();
          scene3D.applySubstrateToolAt(t, rNorm, theta);
          audio.playGrain(state.selectedLayer);
          showToast(`Ferramenta ${t} aplicada localmente.`);
        }
      },
      onTimeTick: () => {
        if (state.activeDock === 'tempo') {
          const elH = document.getElementById('live-hour');
          const elD = document.getElementById('live-days');
          const elC = document.getElementById('live-cond');
          if (elH) elH.textContent = formatHour(state.hourOfDay);
          if (elD) elD.textContent = `Dia ${state.dayCount}`;
          if (elC) elC.textContent = `${Math.round(state.water.condensationLevel * 100)}%`;
        }
      }
    });
    scene3D.animate();
  } catch (err) {
    console.warn('Fallback 2D ativado:', err);
    document.getElementById('fallback-view').classList.add('active');
  }
});
