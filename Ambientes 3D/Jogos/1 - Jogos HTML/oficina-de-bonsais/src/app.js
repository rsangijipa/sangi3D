// Orquestrador principal da Oficina de Bonsais 2.0 — The Art of Time
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { SPECIES } from './data/species.js';
import { STYLES } from './data/styles.js';
import { POTS, SUBSTRATES, SEASONS } from './data/potsAndSubstrates.js';
import { clamp, clone, sanitizeText, TAU } from './sim/rng.js';
import { SIM_CONFIG, makeTree, validate, descendants, graph, prune } from './sim/graph.js';
import { grow } from './sim/growth.js';
import { untangleRoots, pruneRoot, REPOT_STEPS } from './sim/roots.js';
import { WIRE_GAUGES, evaluateWiringMetrics, applyWire, bendBranch, unwireBranch } from './sim/wiring.js';
import { carveJin, carveShari } from './sim/woodcarving.js';
import { PruningPhysicsSystem } from './sim/physics.js';
import { OrganicTreeRenderer } from './render/organicTree.js';
import { CAMERA_PRESETS, buildBotanicalComplex } from './render/environment.js';
import { TOOLS_CATALOG, Tools3DManager } from './render/tools3d.js';
import { TIME_PHASES, WEATHER_MODES, WeatherAndClockSystem } from './render/weather.js';
import { ZenAudioEngine } from './audio/zenAudio.js';
import {
  EXPERIENCE_MODES,
  loadCollection,
  saveCollection,
  createRestorationTree,
  captureSnapshot
} from './state/collection.js';

const $ = id => document.getElementById(id);

const collection = loadCollection();
let state = collection.trees[collection.activeIndex];
let undoStack = [];
let redoStack = [];
let selected = state.nodes.find(n => n.parent >= 0)?.id ?? -1;
let activeTool = 'orbit';
let activeMode = 'free';
let activeCamera = 'orbit';
let quality = 'Equilibrado';
let hideUI = false;
let reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
let rootCutaway = false;
let repotStep = 0;
let wireGauge = 1;
let turntableAngle = 0;
let noticeTimer = null;
let lastFocusedEl = null;

const audio = new ZenAudioEngine();
let renderer, scene, camera, controls, sun, hemi;
let complex, treeRenderer, physicsSys, tools3d, weatherSys;
let rafId = null;
let lastFrameTime = 0;
let fpsFrames = 0;
let fpsAccum = 0;

// Parâmetros de inicialização Sangi3D
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('mode') && EXPERIENCE_MODES.some(m => m.id === urlParams.get('mode'))) {
  activeMode = urlParams.get('mode');
}

function notify(msg) {
  const el = $('notice');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

// Transação atômica com validação e histórico consistente
function commit(fn, msg, soundType = 'tap') {
  const prev = clone(state);
  try {
    const res = fn(state);
    if (res === false) return false;
    state = validate(state);
  } catch (err) {
    state = prev;
    notify(`Operação revertida: ${err.message}`);
    return false;
  }
  undoStack.push(prev);
  if (undoStack.length > SIM_CONFIG.history) undoStack.shift();
  redoStack = [];
  collection.trees[collection.activeIndex] = state;
  saveCollection(collection);
  syncAll();
  renderUI();
  if (msg) notify(msg);
  playFeedbackSound(soundType);
  return true;
}

function playFeedbackSound(soundType) {
  if (soundType === 'shears') audio.playShears();
  else if (soundType === 'wire') audio.playWire();
  else if (soundType === 'water') audio.playWater();
  else if (soundType === 'wood') audio.playWoodCarve();
  else if (soundType === 'chime') audio.playChime(528);
  else audio.playTap();
}

function undoRedo(isUndo) {
  const src = isUndo ? undoStack : redoStack;
  const dst = isUndo ? redoStack : undoStack;
  if (!src.length) return;
  dst.push(clone(state));
  state = src.pop();
  collection.trees[collection.activeIndex] = state;
  saveCollection(collection);
  syncAll();
  renderUI();
  notify(isUndo ? 'Ação desfeita.' : 'Ação refeita.');
  audio.playTap();
}

function syncAll() {
  if (!state.nodes.some(n => n.id === selected)) {
    selected = state.nodes.find(n => n.parent >= 0)?.id ?? -1;
  }
  if (treeRenderer) {
    treeRenderer.setCutaway(rootCutaway || activeTool === 'rake' || activeMode === 'lab');
    treeRenderer.sync(
      state,
      selected,
      activeTool,
      quality === 'Automático' ? 'Equilibrado' : quality,
      rootCutaway || activeTool === 'rake' || activeMode === 'lab'
    );
  }
  if (weatherSys) {
    weatherSys.applyLighting(state.season);
  }
}

function applyCameraPreset(presetId) {
  activeCamera = presetId;
  const p = CAMERA_PRESETS[presetId] || CAMERA_PRESETS.orbit;
  const mobile = window.innerWidth / window.innerHeight < 0.8;
  const scale = mobile ? 1.22 : 1.0;
  controls.target.set(...p.target);
  camera.position.set(
    p.target[0] + (p.pos[0] - p.target[0]) * scale,
    p.target[1] + (p.pos[1] - p.target[1]) * scale,
    p.target[2] + (p.pos[2] - p.target[2]) * scale
  );
  controls.update();
}

function setTool(toolId) {
  activeTool = toolId;
  if (toolId === 'loupe') applyCameraPreset('macro');
  if (toolId === 'rake') {
    rootCutaway = true;
    applyCameraPreset('roots');
  }
  if (controls) {
    controls.enabled = !['prune', 'concave', 'wire', 'tweezer', 'jin'].includes(toolId);
  }
  if (renderer?.domElement) {
    renderer.domElement.style.cursor = controls?.enabled ? 'grab' : 'crosshair';
  }
  syncAll();
  renderUI();
}

function setMode(modeId) {
  activeMode = modeId;
  if (modeId === 'contemplation') {
    hideUI = true;
    toggleUIVisibility(true);
  } else {
    if (hideUI) toggleUIVisibility(false);
  }

  if (modeId === 'journey') {
    commit(() => {
      state = makeTree(state.species, state.style, 'seedling');
      captureSnapshot(state, 'Início da Jornada');
    }, 'Modo Jornada: iniciando com uma jovem muda.', 'chime');
  } else if (modeId === 'restoration') {
    commit(() => {
      state = createRestorationTree();
    }, 'Modo Restauração: hidrate e recupere o junípero.', 'chime');
  } else if (modeId === 'exhibition') {
    applyCameraPreset('tokonoma');
    notify('Modo Exposição Tokonoma ativado.');
  } else if (modeId === 'lab') {
    rootCutaway = true;
    applyCameraPreset('roots');
    syncAll();
  } else if (modeId === 'photo') {
    applyCameraPreset('close');
  }
  renderUI();
}

function triggerPrune(pruneType = 'structural') {
  if (selected < 0) return notify('Selecione um galho na copa.');
  const n = state.nodes.find(x => x.id === selected);
  if (!n) return;
  if (pruneType === 'structural' && n.parent < 0) {
    return notify('Não é possível podar o tronco principal.');
  }

  // Coletar malhas da subárvore para física realista antes de remover do grafo
  if (pruneType === 'structural' && physicsSys && treeRenderer) {
    const subIds = descendants(state.nodes, selected);
    const meshes = [];
    const wires = [];
    for (const id of subIds) {
      const m = treeRenderer.nodeMeshes.get(id);
      if (m) meshes.push(m);
      const w = treeRenderer.nodeWires.get(id);
      if (w) wires.push(w);
    }
    physicsSys.spawnSubtree(meshes, wires, []);
    const targetM = treeRenderer.nodeMeshes.get(selected);
    if (targetM && tools3d) {
      const pt = targetM.userData.curve?.getPointAt(0.5) || new THREE.Vector3(0, 1.8, 0);
      tools3d.triggerActionAnimation(activeTool, pt);
    }
  }

  const labelMap = {
    structural: 'Ramo podado com desprendimento físico.',
    pinch: 'Broto pinçado; energia redirecionada.',
    defoliation: 'Desfolha localizada aplicada.',
    bud_removal: 'Gema removida com pinça.'
  };
  commit(s => prune(s, selected, pruneType), labelMap[pruneType] || 'Poda concluída.', 'shears');
}

function waterTree(amount, isMist = false) {
  commit(s => {
    s.water = clamp(s.water + amount, 0, 1);
    if (isMist) s.humidity = clamp(s.humidity + 0.22, 0, 1);
    s.journal.push({
      date: `Ano ${s.age} · ${SEASONS[s.season]}`,
      action: isMist ? 'Borrifação foliar' : 'Irrigação do substrato',
      detail: `Umidade do substrato em ${Math.round(s.water * 100)}%.`
    });
  }, isMist ? 'Névoa aplicada sobre a folhagem.' : 'Substrato irrigado com regador.', 'water');
  tools3d?.triggerActionAnimation(isMist ? 'mister' : 'watercan');
}

// Câmera e Captura HD com resolução desacoplada e restauração garantida em falhas
async function capturePhotoHD() {
  const resSelect = $('photoRes')?.value || '1920x1080';
  const includeHanko = $('photoHanko')?.checked ?? true;
  const [wStr, hStr] = resSelect.split('x');
  const maxDim = renderer.capabilities?.maxTextureSize || 4096;
  const expW = clamp(parseInt(wStr, 10) || 1920, 640, Math.min(3840, maxDim));
  const expH = clamp(parseInt(hStr, 10) || 1080, 480, Math.min(2160, maxDim));

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevAspect = camera.aspect;
  const prevUI = hideUI;

  try {
    notify(`Renderizando fotografia ${expW}×${expH}...`);
    toggleUIVisibility(true);
    renderer.setPixelRatio(1);
    renderer.setSize(expW, expH, false);
    camera.aspect = expW / expH;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    const expCanvas = document.createElement('canvas');
    expCanvas.width = expW;
    expCanvas.height = expH;
    const ctx = expCanvas.getContext('2d');
    ctx.drawImage(renderer.domElement, 0, 0, expW, expH);

    if (includeHanko) {
      const sealSize = Math.max(54, Math.floor(expW * 0.042));
      const margin = Math.max(26, Math.floor(expW * 0.022));
      const sx = expW - margin - sealSize;
      const sy = expH - margin - sealSize;
      ctx.fillStyle = 'rgba(166, 63, 44, 0.92)';
      ctx.beginPath();
      ctx.roundRect(sx, sy, sealSize, sealSize, Math.floor(sealSize * 0.16));
      ctx.fill();
      ctx.fillStyle = '#fff8eb';
      ctx.font = `bold ${Math.floor(sealSize * 0.46)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('盆栽', sx + sealSize / 2, sy + sealSize / 2);
    }

    const blob = await new Promise(res => expCanvas.toBlob(res, 'image/png'));
    if (blob) {
      const spName = SPECIES[state.species].name.toLowerCase().replace(/\s+/g, '-');
      downloadFile(blob, `bonsai-${spName}-${expW}x${expH}.png`);
      notify('Fotografia salva em PNG.');
    }
  } catch (err) {
    notify(`Falha na captura: ${err.message}`);
  } finally {
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    toggleUIVisibility(prevUI);
  }
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function toggleUIVisibility(forceHide = null) {
  hideUI = forceHide !== null ? forceHide : !hideUI;
  for (const id of ['dock', 'info', 'hint', 'header']) {
    $(id)?.classList.toggle('hidden', hideUI);
  }
  const restoreBtn = $('restoreUiBtn');
  if (restoreBtn) restoreBtn.hidden = !hideUI;
  if ($('panel')) $('panel').hidden = hideUI || activeTool === 'orbit';
}

function applyQualityProfile() {
  if (!renderer || !sun) return;
  const pr = quality === 'Cinema' ? 2 : quality === 'Alta' ? 1.6 : quality === 'Leve' ? 0.85 : 1.25;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pr));
  renderer.shadowMap.enabled = quality !== 'Leve';
  const mapSz = quality === 'Cinema' ? 2048 : quality === 'Alta' ? 1536 : 1024;
  if (sun.shadow.mapSize.x !== mapSz) {
    sun.shadow.mapSize.set(mapSz, mapSz);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  onResize();
}

function onResize() {
  if (!renderer || !camera) return;
  const w = $('world').clientWidth || window.innerWidth;
  const h = $('world').clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function openDialog(id) {
  lastFocusedEl = document.activeElement;
  const el = $(id);
  if (el) {
    el.hidden = false;
    el.querySelector('button, select, input')?.focus();
  }
}

function closeDialog(id) {
  const el = $(id);
  if (el) el.hidden = true;
  lastFocusedEl?.focus?.();
}

function renderUI() {
  const sp = SPECIES[state.species];
  const st = STYLES[state.style];
  $('speciesLabel').textContent = sp.name;
  $('styleLabel').textContent = `${st.name} (${st.subtitle}) · ${sp.latin}`;
  $('seasonLabel').textContent = `${SEASONS[state.season]} · Ano ${state.age} · ${state.stage}`;
  $('stats').textContent = `${state.nodes.length} segs · ${state.nodes.filter(n => n.wire).length} aramados · Água ${Math.round(state.water * 100)}%`;

  // Dock contextual
  const dockTools = ['orbit', 'prune', 'concave', 'wire', 'tweezer', 'jin', 'watercan', 'mister', 'rake', 'turntable'];
  $('dock').innerHTML = dockTools.map((tId, idx) => {
    const t = TOOLS_CATALOG.find(x => x.id === tId);
    return `
      <button data-tool="${t.id}" aria-pressed="${activeTool === t.id}" title="${t.desc}">
        <span>${t.name}</span>
        <span class="kbd-hint">[${(idx + 1) % 10}]</span>
      </button>
    `;
  }).join('') + `
    <button id="openStudioBtn" aria-pressed="${['species', 'pot', 'season', 'weather', 'collection', 'photo'].includes(activeTool)}">
      <span>Ateliê & Coleção</span>
    </button>
    <button id="openJournalBtn"><span>Diário</span></button>
  `;

  $('dock').querySelectorAll('button[data-tool]').forEach(b => {
    b.onclick = () => setTool(b.dataset.tool);
  });
  $('openStudioBtn').onclick = () => setTool('species');
  $('openJournalBtn').onclick = openJournal;

  // Painel lateral / Bottom sheet
  const p = $('panel');
  p.hidden = activeTool === 'orbit' || hideUI;
  if (p.hidden) return;

  const node = state.nodes.find(n => n.id === selected);
  const branchSelect = `
    <label for="branchSelect">Ramo selecionado</label>
    <select class="full" id="branchSelect">
      ${state.nodes.map(n => `
        <option value="${n.id}" ${n.id === selected ? 'selected' : ''}>
          ${n.parent < 0 ? 'Tronco Base' : 'Ramo'} #${n.id} · ${(n.len * 100).toFixed(0)}cm ${n.wire ? '⚡' : ''} ${n.deadwood ? `[${n.deadwood.toUpperCase()}]` : ''}
        </option>
      `).join('')}
    </select>
  `;

  let body = '';
  if (['species', 'pot', 'season', 'weather', 'collection', 'photo'].includes(activeTool)) {
    // Abas do Ateliê
    body += `
      <div class="tab-bar">
        <button data-tab="species" aria-pressed="${activeTool === 'species'}">Espécie/Estilo</button>
        <button data-tab="pot" aria-pressed="${activeTool === 'pot'}">Vasos/Solo</button>
        <button data-tab="season" aria-pressed="${activeTool === 'season'}">Tempo/Clima</button>
        <button data-tab="collection" aria-pressed="${activeTool === 'collection'}">Coleção</button>
        <button data-tab="photo" aria-pressed="${activeTool === 'photo'}">Foto HD</button>
      </div>
    `;
    if (activeTool === 'species') {
      body += `
        <label for="modeSelect">Modo de Experiência</label>
        <select id="modeSelect" class="full">
          ${EXPERIENCE_MODES.map(m => `<option value="${m.id}" ${m.id === activeMode ? 'selected' : ''}>${m.name}</option>`).join('')}
        </select>
        <label for="speciesSelect">Espécie Botânica (${SPECIES.length})</label>
        <select id="speciesSelect" class="full">
          ${SPECIES.map((s, i) => `<option value="${i}" ${i === state.species ? 'selected' : ''}>${s.name} (${s.latin})</option>`).join('')}
        </select>
        <label for="styleSelect">Estilo Tradicional (${STYLES.length})</label>
        <select id="styleSelect" class="full">
          ${STYLES.map((stItem, i) => `<option value="${i}" ${i === state.style ? 'selected' : ''}>${stItem.name} — ${stItem.subtitle}</option>`).join('')}
        </select>
        <div class="row" style="margin-top:8px;">
          <button id="newMatureBtn" class="primary">Criar Árvore</button>
          <button id="newSeedlingBtn">Iniciar Muda</button>
        </div>
        <p class="tag" style="margin-top:8px;">${sp.description}</p>
      `;
    } else if (activeTool === 'pot') {
      body += `
        <label for="potSelect">Vaso Artesanal</label>
        <select id="potSelect" class="full">
          ${POTS.map((pt, i) => `<option value="${i}" ${i === state.pot ? 'selected' : ''}>${pt.name}</option>`).join('')}
        </select>
        <label for="subSelect">Substrato Principal</label>
        <select id="subSelect" class="full">
          ${SUBSTRATES.map(sb => `<option value="${sb.id}" ${state.substrateMix?.[0]?.id === sb.id ? 'selected' : ''}>${sb.name} (Dren. ${Math.round(sb.drainage * 100)}%)</option>`).join('')}
        </select>
        <button id="toggleCutawayBtn" class="full" aria-pressed="${rootCutaway}">
          ${rootCutaway ? 'Ocultar Corte Transparente' : 'Inspecionar Raízes em Corte'}
        </button>
        <button id="repotFlowBtn" class="full primary">Abrir Sequência de Transplante (10 etapas)</button>
      `;
    } else if (activeTool === 'season') {
      body += `
        <p><strong>${SEASONS[state.season]}</strong> · Ano ${state.age} · Estágio: <strong>${state.stage}</strong></p>
        <button id="advanceSeasonBtn" class="full primary">Avançar Estação [E] →</button>
        <label for="timePhaseSelect">Horário do Dia</label>
        <select id="timePhaseSelect" class="full">
          ${TIME_PHASES.map((tp, i) => `<option value="${i}" ${i === weatherSys?.timePhaseIdx ? 'selected' : ''}>${tp.label}</option>`).join('')}
        </select>
        <label for="weatherSelect">Condição Climática</label>
        <select id="weatherSelect" class="full">
          ${WEATHER_MODES.map((wm, i) => `<option value="${i}" ${i === weatherSys?.weatherIdx ? 'selected' : ''}>${wm.label}</option>`).join('')}
        </select>
      `;
    } else if (activeTool === 'collection') {
      body += `
        <p>Gerencie sua coleção local (${collection.trees.length} bonsais).</p>
        <select id="collectionSelect" class="full">
          ${collection.trees.map((t, i) => `<option value="${i}" ${i === collection.activeIndex ? 'selected' : ''}>#${i + 1} ${sanitizeText(t.title || SPECIES[t.species].name)}</option>`).join('')}
        </select>
        <div class="row">
          <button id="addTreeColBtn" class="primary">+ Novo na Coleção</button>
          <button id="snapshotBtn">Registrar Antes/Depois</button>
        </div>
        <div class="row">
          <button id="undoBtn" ${undoStack.length ? '' : 'disabled'}>Desfazer</button>
          <button id="redoBtn" ${redoStack.length ? '' : 'disabled'}>Refazer</button>
        </div>
        <div class="row">
          <button id="exportJsonBtn">Exportar .JSON</button>
          <button id="importJsonBtn">Importar .JSON</button>
        </div>
        <button id="diagBtn" class="full">Executar Autodiagnóstico</button>
      `;
    } else if (activeTool === 'photo') {
      body += `
        <label for="camPresetSelect">Enquadramento / Zona</label>
        <select id="camPresetSelect" class="full">
          ${Object.entries(CAMERA_PRESETS).map(([k, v]) => `<option value="${k}" ${k === activeCamera ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
        <label for="fovRange">Distância Focal (FOV: ${Math.round(camera?.fov || 36)}°)</label>
        <input id="fovRange" type="range" min="18" max="60" value="${Math.round(camera?.fov || 36)}" class="full">
        <label for="expRange">Exposição (${(renderer?.toneMappingExposure || 1.05).toFixed(2)})</label>
        <input id="expRange" type="range" min="0.6" max="1.6" step="0.05" value="${renderer?.toneMappingExposure || 1.05}" class="full">
        <label for="photoRes">Resolução de Exportação</label>
        <select id="photoRes" class="full">
          <option value="1920x1080">1920×1080 (16:9 Full HD)</option>
          <option value="1080x1080">1080×1080 (1:1 Quadrado)</option>
          <option value="1080x1350">1080×1350 (4:5 Retrato)</option>
          <option value="3840x2160">3840×2160 (4K UHD)</option>
        </select>
        <label style="display:flex;align-items:center;gap:8px;margin:8px 0;">
          <input type="checkbox" id="photoHanko" checked> Incluir selo Hanko (盆栽)
        </label>
        <button id="captureHdBtn" class="full primary">📷 Capturar Fotografia HD</button>
      `;
    }
  } else if (activeTool === 'prune' || activeTool === 'concave' || activeTool === 'tweezer') {
    body = `
      ${branchSelect}
      <div class="row" style="margin-top:8px;">
        <button id="cutStructBtn" class="primary" ${!node || node.parent < 0 ? 'disabled' : ''}>✂ Podar Ramo</button>
        <button id="pinchBtn" ${!node ? 'disabled' : ''}>Pinçar Broto</button>
      </div>
      <div class="row">
        <button id="defolBtn" ${!node ? 'disabled' : ''}>Desfolhar</button>
        <button id="clearResBtn">Limpar Bancada</button>
      </div>
    `;
  } else if (activeTool === 'wire') {
    const metrics = node ? evaluateWiringMetrics(node, state.species) : { deg: 0, relativeTension: 0, risk: 'Baixo' };
    body = `
      ${branchSelect}
      <label>Calibre do Arame</label>
      <div class="row">
        ${WIRE_GAUGES.map((g, idx) => `<button data-gauge="${idx}" aria-pressed="${wireGauge === idx}">${g.label}</button>`).join('')}
      </div>
      <p style="margin-top:6px;">Curvatura: <strong>${metrics.deg}°</strong> · Tensão: <strong>${metrics.relativeTension}%</strong> (${metrics.risk})</p>
      <div class="row">
        <button id="wireLeftBtn">↶ Flexionar Esq.</button>
        <button id="wireRightBtn">↷ Flexionar Dir.</button>
      </div>
      <button id="unwireBtn" class="full" ${!node?.wire ? 'disabled' : ''}>Remover Arame (Retorno Elástico)</button>
      <p class="tag">Dica: Arraste o galho diretamente na tela 3D para visualizar a flexão em tempo real.</p>
    `;
  } else if (activeTool === 'jin') {
    body = `
      ${branchSelect}
      <p>Esculpa madeira morta localizada sem alterar o restante do tronco.</p>
      <div class="row">
        <button id="applyJinBtn" class="primary" ${!node || node.parent < 0 ? 'disabled' : ''}>Criar Jin (Ponta)</button>
        <button id="applyShariBtn" ${!node ? 'disabled' : ''}>Alternar Shari (Casca)</button>
      </div>
    `;
  } else if (activeTool === 'watercan' || activeTool === 'mister') {
    body = `
      <p>Umidade do substrato: <strong>${Math.round(state.water * 100)}%</strong> · Umidade do ar: <strong>${Math.round(state.humidity * 100)}%</strong></p>
      <div class="row">
        <button id="waterPourBtn" class="primary">💧 Irrigar Substrato</button>
        <button id="mistBtn">🌫 Borrifar Folhas</button>
      </div>
    `;
  } else if (activeTool === 'rake') {
    body = `
      <p><strong>${REPOT_STEPS[repotStep]}</strong></p>
      <div class="row">
        <button id="untangleBtn" class="primary">Desembaraçar Raízes</button>
        <button id="nextRepotBtn">Próxima Etapa (${repotStep + 1}/10)</button>
      </div>
      <button id="toggleCutawayBtn" class="full" aria-pressed="${rootCutaway}">Alternar Vaso Transparente</button>
    `;
  } else if (activeTool === 'turntable') {
    body = `
      <p>Gire a mesa giratória para observar o bonsai por todos os ângulos.</p>
      <div class="row">
        <button id="turnLeftBtn">⟲ Girar -30°</button>
        <button id="turnRightBtn">⟳ Girar +30°</button>
      </div>
    `;
  } else {
    const tObj = TOOLS_CATALOG.find(x => x.id === activeTool);
    body = `<p>${tObj?.desc || 'Ferramenta pronta na bancada.'}</p>`;
  }

  p.innerHTML = `
    <button class="close" id="closePanelBtn" aria-label="Fechar painel">×</button>
    <div class="eyebrow">Oficina 2.0 · ${TOOLS_CATALOG.find(x => x.id === activeTool)?.name || 'Ateliê'}</div>
    ${body}
  `;

  // Bindings do painel
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('closePanelBtn', () => setTool('orbit'));
  p.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => setTool(b.dataset.tab); });
  p.querySelectorAll('[data-gauge]').forEach(b => { b.onclick = () => { wireGauge = +b.dataset.gauge; renderUI(); }; });

  if ($('branchSelect')) {
    $('branchSelect').onchange = e => { selected = +e.target.value; syncAll(); renderUI(); };
  }
  if ($('modeSelect')) $('modeSelect').onchange = e => setMode(e.target.value);
  on('newMatureBtn', () => {
    const spIdx = +$('speciesSelect').value;
    const stIdx = +$('styleSelect').value;
    commit(() => { state = makeTree(spIdx, stIdx, 'mature'); }, 'Nova árvore criada no pátio.', 'chime');
  });
  on('newSeedlingBtn', () => {
    const spIdx = +$('speciesSelect').value;
    const stIdx = +$('styleSelect').value;
    commit(() => { state = makeTree(spIdx, stIdx, 'seedling'); }, 'Muda jovem plantada.', 'chime');
  });
  if ($('potSelect')) {
    $('potSelect').onchange = e => commit(s => { s.pot = +e.target.value; }, `Vaso alterado para ${POTS[+e.target.value].name}.`);
  }
  if ($('subSelect')) {
    $('subSelect').onchange = e => commit(s => { s.substrateMix = [{ id: e.target.value, ratio: 1.0 }]; }, 'Substrato atualizado.');
  }
  on('toggleCutawayBtn', () => { rootCutaway = !rootCutaway; syncAll(); renderUI(); });
  on('repotFlowBtn', () => setTool('rake'));
  on('advanceSeasonBtn', () => commit(s => grow(s, weatherSys?.getWeatherState()), `Estação avançada para ${SEASONS[(state.season + 1) % 4]}.`, 'chime'));
  if ($('timePhaseSelect')) $('timePhaseSelect').onchange = e => { weatherSys.setTimePhase(+e.target.value); weatherSys.applyLighting(state.season); };
  if ($('weatherSelect')) $('weatherSelect').onchange = e => { weatherSys.setWeather(+e.target.value); weatherSys.applyLighting(state.season); };

  if ($('collectionSelect')) {
    $('collectionSelect').onchange = e => {
      collection.activeIndex = +e.target.value;
      state = collection.trees[collection.activeIndex];
      undoStack = [];
      redoStack = [];
      saveCollection(collection);
      syncAll();
      renderUI();
    };
  }
  on('addTreeColBtn', () => {
    const nt = makeTree((state.species + 1) % SPECIES.length, (state.style + 1) % STYLES.length, 'mature');
    collection.trees.push(nt);
    collection.activeIndex = collection.trees.length - 1;
    state = nt;
    saveCollection(collection);
    syncAll();
    renderUI();
    notify('Novo bonsai adicionado à coleção.');
  });
  on('snapshotBtn', () => { captureSnapshot(state, `Marco Ano ${state.age}`); saveCollection(collection); notify('Marco Antes/Depois registrado.'); });
  on('undoBtn', () => undoRedo(true));
  on('redoBtn', () => undoRedo(false));
  on('exportJsonBtn', () => downloadFile(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'bonsai-v2.json'));
  on('importJsonBtn', () => $('fileInput').click());
  on('diagBtn', () => notify(runDiagnostics()));

  if ($('camPresetSelect')) $('camPresetSelect').onchange = e => applyCameraPreset(e.target.value);
  if ($('fovRange')) $('fovRange').oninput = e => { camera.fov = +e.target.value; camera.updateProjectionMatrix(); };
  if ($('expRange')) $('expRange').oninput = e => { renderer.toneMappingExposure = +e.target.value; };
  on('captureHdBtn', capturePhotoHD);

  on('cutStructBtn', () => triggerPrune('structural'));
  on('pinchBtn', () => triggerPrune('pinch'));
  on('defolBtn', () => triggerPrune('defoliation'));
  on('clearResBtn', () => { physicsSys?.clearAll(); notify('Resíduos removidos da bancada.'); });

  on('wireLeftBtn', () => commit(s => bendBranch(s, selected, -0.09, wireGauge), 'Curvatura flexionada à esquerda.', 'wire'));
  on('wireRightBtn', () => commit(s => bendBranch(s, selected, 0.09, wireGauge), 'Curvatura flexionada à direita.', 'wire'));
  on('unwireBtn', () => commit(s => unwireBranch(s, selected), 'Arame retirado com retorno elástico.', 'wire'));

  on('applyJinBtn', () => commit(s => carveJin(s, selected), 'Jin esculpido na ponta do ramo.', 'wood'));
  on('applyShariBtn', () => commit(s => carveShari(s, selected), 'Shari alternado na casca.', 'wood'));

  on('waterPourBtn', () => waterTree(0.28, false));
  on('mistBtn', () => waterTree(0.08, true));

  on('untangleBtn', () => commit(s => {
    const n = untangleRoots(s);
    s.repotRecovery = 0.85;
    return n >= 0;
  }, 'Raízes desembaraçadas com rastelo.'));
  on('nextRepotBtn', () => {
    repotStep = (repotStep + 1) % REPOT_STEPS.length;
    if (repotStep === 8) waterTree(0.35, false);
    if (repotStep === 0) { rootCutaway = false; syncAll(); }
    renderUI();
  });

  on('turnLeftBtn', () => { turntableAngle -= Math.PI / 6; });
  on('turnRightBtn', () => { turntableAngle += Math.PI / 6; });
}

function openJournal() {
  const sp = SPECIES[state.species];
  const st = STYLES[state.style];
  $('journalTitle').textContent = `${sp.name} · ${st.name}`;
  $('journalMeta').textContent = `${sp.latin} · ${SEASONS[state.season]} do Ano ${state.age} (${state.stage})`;

  const entriesHtml = (state.journal || []).slice(-12).reverse().map(e =>
    `<div class="journal-entry"><strong>${sanitizeText(e.date)}</strong> — ${sanitizeText(e.action)}<br><span class="tag">${sanitizeText(e.detail)}</span></div>`
  ).join('');

  const snapsHtml = (state.snapshots || []).length
    ? `<div class="journal-entry"><strong>Comparação Antes / Depois:</strong><br>${state.snapshots.map(sn => `${sanitizeText(sn.date)} (${sanitizeText(sn.label)}): ${sn.nodesCount} segs, ${sn.wireCount} aramados, estágio ${sanitizeText(sn.stage)}`).join('<br>')}</div>`
    : '';

  $('journalStatsBox').innerHTML = `
    <strong>Ficha Botânica & Estado:</strong><br>
    • Segmentos vivos: ${state.nodes.length} · Raízes: ${(state.roots || []).length}<br>
    • Podas: ${state.pruneCount} · Aramados: ${state.wireCount}<br>
    • Vaso: ${POTS[state.pot].name} · Água: ${Math.round(state.water * 100)}%
  `;
  $('journalHistoryList').innerHTML = snapsHtml + entriesHtml;
  openDialog('journalModal');
}

function runDiagnostics() {
  try {
    for (let i = 0; i < SPECIES.length; i++) {
      const t = makeTree(i, i % STYLES.length, 'mature');
      const v = validate(t);
      const id = v.nodes.find(n => n.parent >= 0).id;
      const d = descendants(v.nodes, id);
      const prevLen = v.nodes.length;
      if (!prune(v, id, 'structural') || v.nodes.length !== prevLen - d.size) throw new Error('Falha na poda de subárvore');
      validate(v);
      for (let k = 0; k < 8; k++) grow(v);
      validate(v);
      const gr = graph(v);
      if ([...gr.values()].some(x => x.end.some(c => !Number.isFinite(c)))) throw new Error('Coordenada inválida no grafo');
    }
    return `Autodiagnóstico OK: ${SPECIES.length} espécies e ${STYLES.length} estilos validados.`;
  } catch (err) {
    return `Falha no diagnóstico: ${err.message}`;
  }
}

async function init3D() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('world').replaceChildren(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcbd4c2);
  scene.fog = new THREE.Fog(0xcbd4c2, 6.5, 20);

  camera = new THREE.PerspectiveCamera(36, 1, 0.05, 65);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 0.65;
  controls.maxDistance = 14.0;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.56;

  hemi = new THREE.HemisphereLight(0xe8f0e0, 0x5a5445, 1.85);
  sun = new THREE.DirectionalLight(0xfff0db, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 0.2, far: 18 });
  sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);

  const fillLight = new THREE.DirectionalLight(0xd9e5f5, 0.55);
  fillLight.position.set(4, 3, -3);
  scene.add(fillLight);

  complex = buildBotanicalComplex(scene);
  treeRenderer = new OrganicTreeRenderer(scene);
  const fallingGroup = new THREE.Group();
  scene.add(fallingGroup);
  physicsSys = new PruningPhysicsSystem(fallingGroup);
  tools3d = new Tools3DManager(scene);
  weatherSys = new WeatherAndClockSystem(scene, sun, hemi, complex.lanternLight);

  // Interação 3D (Raycasting + Preview contínuo de flexão em tempo real)
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragState = null;

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => {
    if (!['prune', 'concave', 'wire', 'tweezer', 'jin'].includes(activeTool)) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObjects(treeRenderer.picks, false);
    if (hits.length) {
      selected = hits[0].object.userData.id;
      syncAll();
      renderUI();
      if (activeTool === 'wire' && selected > 0) {
        const node = state.nodes.find(n => n.id === selected);
        dragState = {
          startX: e.clientX,
          origElastic: node?.elasticBend || 0,
          origWire: Boolean(node?.wire)
        };
        canvas.setPointerCapture(e.pointerId);
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragState || activeTool !== 'wire') return;
    const delta = clamp((e.clientX - dragState.startX) * 0.004, -0.45, 0.45);
    const node = state.nodes.find(n => n.id === selected);
    if (node) {
      node.wire = true;
      node.wireGauge = wireGauge;
      node.elasticBend = clamp(dragState.origElastic + delta, -0.75, 0.75);
      node.bend = (node.naturalBend || 0) + node.elasticBend + (node.consolidatedBend || 0);
      treeRenderer.sync(state, selected, activeTool, quality, rootCutaway);
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!dragState) return;
    const delta = clamp((e.clientX - dragState.startX) * 0.004, -0.45, 0.45);
    const node = state.nodes.find(n => n.id === selected);
    if (node) {
      node.elasticBend = dragState.origElastic;
      node.wire = dragState.origWire;
    }
    dragState = null;
    if (Math.abs(delta) > 0.02) {
      commit(s => bendBranch(s, selected, delta, wireGauge), 'Flexão aplicada em tempo real.', 'wire');
    } else {
      syncAll();
    }
  });

  canvas.addEventListener('pointercancel', () => {
    if (dragState) {
      const node = state.nodes.find(n => n.id === selected);
      if (node) {
        node.elasticBend = dragState.origElastic;
        node.wire = dragState.origWire;
      }
      dragState = null;
      syncAll();
    }
  });

  // Recuperação de contexto WebGL
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(rafId);
    notify('Contexto WebGL perdido. Tentando restaurar...');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    applyQualityProfile();
    syncAll();
    rafId = requestAnimationFrame(loop);
    notify('Contexto WebGL restaurado.');
  });

  window.addEventListener('resize', onResize);
  applyQualityProfile();
  applyCameraPreset('orbit');
  syncAll();
  rafId = requestAnimationFrame(loop);
}

function loop(time) {
  rafId = requestAnimationFrame(loop);
  if (document.hidden) {
    lastFrameTime = time;
    return;
  }
  const dt = Math.min(0.05, (time - lastFrameTime) / 1000 || 0.016);
  lastFrameTime = time;

  // Qualidade adaptativa no perfil Automático
  if (quality === 'Automático') {
    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 2.0) {
      const avgFps = fpsFrames / fpsAccum;
      if (avgFps < 26 && renderer.getPixelRatio() > 0.85) {
        renderer.setPixelRatio(0.85);
      } else if (avgFps > 52 && renderer.getPixelRatio() < 1.35) {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
      }
      fpsFrames = 0;
      fpsAccum = 0;
    }
  }

  controls.update();

  // Rotação suave da mesa giratória
  const diffAngle = turntableAngle - treeRenderer.treeGroup.rotation.y;
  if (Math.abs(diffAngle) > 0.001) {
    const step = diffAngle * Math.min(1, dt * 8);
    treeRenderer.treeGroup.rotation.y += step;
    treeRenderer.potGroup.rotation.y += step;
    treeRenderer.rootGroup.rotation.y += step;
    complex.turntable.rotation.y += step;
  }

  const timeSec = time * 0.001;
  const wState = weatherSys.getWeatherState();
  if (!reducedMotion) {
    treeRenderer.animateWind(timeSec, wState.wind);
    complex.update(timeSec);
  }
  weatherSys.update(dt, timeSec, reducedMotion);
  tools3d.update(dt);
  physicsSys.step(dt);

  renderer.render(scene, camera);
}

// Inicialização da UI e eventos globais
function bindGlobalEvents() {
  $('soundBtn').onclick = () => {
    audio.init();
    audio.setMuted(!audio.muted);
    $('soundBtn').textContent = audio.muted ? '🔇 Som: off' : '🔊 Som: on';
    $('soundBtn').setAttribute('aria-pressed', !audio.muted);
    if (!audio.muted) audio.playChime(440);
  };

  $('qualitySelect').onchange = e => {
    quality = e.target.value;
    applyQualityProfile();
    syncAll();
  };

  $('cameraBtn').onclick = () => {
    const order = ['orbit', 'close', 'macro', 'pond', 'tokonoma', 'greenhouse'];
    const next = order[(order.indexOf(activeCamera) + 1) % order.length];
    applyCameraPreset(next);
    $('cameraBtn').textContent = CAMERA_PRESETS[next].label;
  };

  $('photoBtn').onclick = capturePhotoHD;
  $('hideBtn').onclick = () => toggleUIVisibility();
  $('restoreUiBtn').onclick = () => toggleUIVisibility(false);
  $('helpBtn').onclick = () => openDialog('helpModal');
  $('closeHelpBtn').onclick = () => closeDialog('helpModal');
  $('closeJournalBtn').onclick = () => closeDialog('journalModal');

  $('reducedMotionBtn').onclick = () => {
    reducedMotion = !reducedMotion;
    $('reducedMotionBtn').setAttribute('aria-pressed', reducedMotion);
    notify(reducedMotion ? 'Movimento reduzido ativado.' : 'Animações normais ativadas.');
  };

  $('launcherBtn').onclick = (e) => {
    // Evita direcionar para raiz quebrada quando aberto localmente via file://
    if (window.location.protocol === 'file:' || urlParams.get('standalone') === '1') {
      e.preventDefault();
      notify('Executando em modo independente offline.');
      return;
    }
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'sangi3d:exit', app: 'oficina-de-bonsais' }, '*');
    }
  };

  $('exportBonsaiJson').onclick = () => {
    downloadFile(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'bonsai-v2.json');
  };
  $('exportJournalTxt').onclick = () => {
    const lines = (state.journal || []).map(j => `[${j.date}] ${j.action}: ${j.detail}`).join('\n');
    downloadFile(new Blob([lines], { type: 'text/plain;charset=utf-8' }), 'diario-bonsai.txt');
  };

  $('fileInput').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 400000) throw new Error('Arquivo excede 400 KB.');
      const imported = validate(JSON.parse(await f.text()));
      commit(() => { state = imported; }, 'Projeto importado com sucesso.', 'chime');
    } catch (err) {
      notify(`Erro ao importar: ${err.message}`);
    }
    e.target.value = '';
  };

  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undoRedo(true); }
    else if (k === 'y' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undoRedo(false); }
    else if (k === 'p') triggerPrune('structural');
    else if (k === 'e') commit(s => grow(s, weatherSys?.getWeatherState()), `Estação: ${SEASONS[(state.season + 1) % 4]}`, 'chime');
    else if (k === 'h') toggleUIVisibility();
    else if (k === 'f') capturePhotoHD();
    else if (k === 'escape') { closeDialog('journalModal'); closeDialog('helpModal'); }
  });
}

// Expor API para testes automatizados e integração Sangi3D
window.bonsaiDiagnostics = runDiagnostics;
window.bonsaiState = () => clone(state);
window.bonsaiActions = {
  setTool,
  setMode,
  triggerPrune,
  growSeason: () => commit(s => grow(s, weatherSys?.getWeatherState()), 'Estação avançada.', 'chime'),
  bend: (delta) => commit(s => bendBranch(s, selected, delta, wireGauge), 'Aramação aplicada.', 'wire'),
  unwire: () => commit(s => unwireBranch(s, selected), 'Arame removido.', 'wire'),
  water: () => waterTree(0.25, false),
  undo: () => undoRedo(true),
  redo: () => undoRedo(false),
  capturePhotoHD,
  selectNode: (id) => { selected = id; syncAll(); renderUI(); },
  dispose: () => {
    cancelAnimationFrame(rafId);
    renderer?.dispose();
  }
};

renderUI();
bindGlobalEvents();
init3D().catch(err => {
  console.error('Erro 3D:', err);
  notify('WebGL indisponível neste dispositivo.');
});
