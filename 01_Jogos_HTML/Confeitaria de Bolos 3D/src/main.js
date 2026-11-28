import { CONFIG, MARCA, MASSES, FILLINGS, FROSTINGS } from './core/Config.js';
import { $, clamp, copy, downloadBlob, rng } from './core/Utils.js';
import { createQualityManager } from './core/QualityManager.js';
import { loadThreeEngine, createRenderer } from './core/Engine.js';
import { runDiagnostics } from './core/Diagnostics.js';
import { createMaterials } from './scene/Materials.js';
import { createLighting } from './scene/Lighting.js';
import { createWorld } from './scene/World.js';
import { createFoodGeometry } from './food/FoodGeometry.js';
import { createDecorMeshFactory } from './food/Decorations.js';
import { createPrepState, addIngredientToBowl, getBowlSummary } from './food/Ingredients.js';
import { createFoodPhysics } from './sim/FoodPhysics.js';
import { createThermalSimulation } from './sim/ThermalSimulation.js';
import { createMixingSimulation } from './sim/MixingSimulation.js';
import { createCreamSimulation } from './sim/CreamSimulation.js';
import { createCuttingSystem } from './sim/CuttingSystem.js';
import { createPipingSystem } from './sim/PipingSystem.js';
import { createParticleSystem } from './fx/ParticleSystem.js';
import { createAudioSystem } from './audio/AudioSystem.js';
import { createCameraController } from './input/CameraController.js';
import { createInteractionController } from './input/InteractionController.js';
import { RECIPES, emptyCake, cakeHeight, cakeSurfaceHeight, ringPositions, presetCake } from './game/RecipeSystem.js';
import { createOrderSystem } from './game/OrderSystem.js';
import { createProgressionSystem } from './game/ProgressionSystem.js';
import { validateCake, createSaveSystem } from './storage/SaveSystem.js';
import { setupAccessibility, announce } from './ui/Accessibility.js';
import { renderFallback2D } from './ui/Fallback2D.js';
import { createUI, TOOLS, iconSvg } from './ui/UI.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const quality = createQualityManager();
const audio = createAudioSystem();
const physics = createFoodPhysics();
const thermal = createThermalSimulation();
const mixing = createMixingSimulation();
const creamSim = createCreamSimulation();
const cutting = createCuttingSystem();
const orders = createOrderSystem();
const progression = createProgressionSystem();
const saveSystem = createSaveSystem();

const prep = createPrepState();
const settings = {
  mass: 'Baunilha',
  filling: 'Morango',
  coat: 'Marfim',
  decorCat: 'Bicos',
  kind: 'Roseta',
  pipingMode: 'Pontual',
  spatulaMode: 'Alisar',
  color: '#b9566c',
  size: 0.13,
  pressure: 0.9,
};

let state = saveSystem.loadSession() || presetCake(0);
const history = [];
const future = [];
let compareSnapshot = null;
let tool = 'layers';
let panelOpen = true;
let spinning = false;
let sceneView = null;
let ui = null;

function syncAll(forceBody = false) {
  if (sceneView) sceneView.sync(forceBody);
  else renderFallback2D(state);
  saveSystem.autoSaveSession(state);
}

function refresh(forceBody = false) {
  syncAll(forceBody);
  ui?.render();
}

function recordHistory(before, label) {
  history.push(before);
  if (history.length > 40) history.shift();
  future.length = 0;
  refresh();
  announce(label);
  progression.addXP(8);
}

function commit(next, label) {
  sceneView?.finishGesture();
  if (JSON.stringify(next) === JSON.stringify(state)) return false;
  const before = state;
  state = next;
  recordHistory(before, label);
  return true;
}

function editState(label, fn) {
  const next = copy(state);
  fn(next);
  return commit(next, label);
}

function undoRedo(isUndo) {
  sceneView?.finishGesture();
  const [from, to] = isUndo ? [history, future] : [future, history];
  if (!from.length) return;
  to.push(state);
  state = from.pop();
  refresh(true);
  announce(isUndo ? 'Alteração desfeita.' : 'Alteração refeita.');
}

const ctx = {
  getState: () => state,
  getSettings: () => settings,
  getTool: () => tool,
  isPanelOpen: () => panelOpen,
  canUndo: () => history.length > 0,
  canRedo: () => future.length > 0,
  hasCompare: () => Boolean(compareSnapshot),
  isSpinning: () => spinning,
  getCamPreset: () => sceneView?.camPreset() ?? 'Bancada',
  getLightMode: () => sceneView?.lightMode() ?? 'Manhã ensolarada',
  quality,
  physics,
  thermal,
  mixing,
  creamSim,
  prep,
  orders,
  progression,

  togglePanel: (open) => {
    panelOpen = open;
    refresh();
  },
  prepAction: (kind) => {
    if (kind === 'clear') {
      prep.bowl.length = 0;
      announce('Tigela esvaziada.');
    } else if (kind === 'sep') {
      addIngredientToBowl(prep, 'yolk');
      prep.eggSeparated.yolks++;
      prep.eggSeparated.whites++;
      audio.play('crack');
      announce('Ovo separado: gema adicionada.');
    } else {
      const spec = addIngredientToBowl(prep, kind);
      if (kind === 'flour') {
        audio.play('sift');
        sceneView?.burst({ x: -2.1, y: 1.5, z: 0.7 }, 'flour', 22);
      } else if (kind === 'milk') {
        audio.play('pour');
        sceneView?.burst({ x: 3.2, y: 1.45, z: -0.9 }, 'milk', 14);
      } else if (kind === 'egg') {
        audio.play('crack');
      } else if (kind === 'chocolate') {
        prep.chocolateMelted = 1;
        audio.play('pour');
        sceneView?.burst({ x: -1.9, y: 1.35, z: 0.8 }, 'chocolate', 12);
      } else {
        audio.play('clink');
      }
      announce(`${spec?.name || kind} adicionado à tigela.`);
    }
    sceneView?.wake();
    ui.render();
  },
  setMixerSpeed: (spd) => {
    mixing.state.speed = spd;
    mixing.state.running = spd > 0;
    audio.updateMixerHum(spd);
    sceneView?.wake();
    ui.render();
  },
  toggleMixer: () => {
    mixing.state.running = !mixing.state.running;
    if (mixing.state.running && mixing.state.speed === 0) mixing.state.speed = 3;
    audio.updateMixerHum(mixing.state.running ? mixing.state.speed : 0);
    sceneView?.wake();
    ui.render();
  },
  manualWhisk: () => {
    const sum = getBowlSummary(prep);
    mixing.manualWhisk(1);
    audio.play('spatula', 0.9);
    if (sum.totalMass > 0) sceneView?.wake();
    ui.render();
  },
  resetMixer: () => {
    mixing.reset();
    audio.updateMixerHum(0);
    ui.render();
  },
  ovenAction: (act) => {
    if (act === 'door') {
      thermal.state.doorOpen = !thermal.state.doorOpen;
      audio.play('clink');
    } else if (act === 'pan') {
      if (thermal.state.panInserted) thermal.removePan();
      else thermal.insertPan(settings.mass);
      audio.play('layers');
    } else if (act === 'power') {
      thermal.state.ovenOn = !thermal.state.ovenOn;
      sceneView?.setOvenGlow(thermal.state.ovenOn ? 2.2 : 0);
    } else if (act === 'speed') {
      thermal.state.timeScale = thermal.state.timeScale === 1 ? 5 : thermal.state.timeScale === 5 ? 15 : 1;
    } else if (act === 'transfer') {
      const baked = thermal.removePan();
      editState(`Massa ${baked.massType} (${baked.status}) colocada no pedestal.`, (next) => {
        if (next.layers.length < CONFIG.maxLayers) {
          next.layers.push({
            id: next.nextID++,
            m: baked.massType,
            h: +(0.26 + baked.rise * 0.11).toFixed(3),
            f: null,
            scale: next.shape === 'Andares' ? Math.max(0.55, 1 - next.layers.length * 0.22) : 1,
            dome: baked.rise * 0.04,
            browning: baked.browning,
          });
        }
      });
      sceneView?.setCamPreset('Bancada');
    }
    sceneView?.wake();
    ui.render();
  },
  setShape: (shape) => {
    editState(`Formato ${shape} selecionado.`, (next) => {
      next.shape = shape;
      next.layers.forEach((l, i) => {
        l.scale = shape === 'Andares' ? Math.max(0.55, 1 - i * 0.22) : 1;
      });
    });
  },
  addLayer: () => {
    audio.play('layers');
    editState('Disco de massa empilhado.', (next) => {
      if (next.layers.length < CONFIG.maxLayers) {
        next.layers.push({
          id: next.nextID++,
          m: settings.mass,
          h: 0.35,
          f: null,
          scale: next.shape === 'Andares' ? Math.max(0.55, 1 - next.layers.length * 0.22) : 1,
          dome: 0,
          offsetX: 0,
          offsetZ: 0,
          browning: 0.45,
        });
      }
    });
  },
  removeLayer: () => {
    audio.play('layers');
    editState('Camada superior retirada.', (next) => {
      next.layers.pop();
      if (!next.layers.length) {
        next.coat = null;
        next.decor = [];
        next.strokes = [];
      }
    });
  },
  centerLayers: () => {
    editState('Camadas alinhadas ao centro.', (next) => {
      for (const l of next.layers) {
        l.offsetX = 0;
        l.offsetZ = 0;
      }
    });
  },
  pressLayers: () => {
    editState('Camadas pressionadas suavemente.', (next) => {
      for (const l of next.layers) {
        l.h = Math.max(0.22, +(l.h * 0.94).toFixed(3));
        l.dome = 0;
      }
    });
  },
  applyFilling: (f) => {
    audio.play('filling');
    editState(f ? 'Recheio espalhado.' : 'Recheio retirado.', (next) => {
      if (next.layers.length) next.layers.at(-1).f = f;
    });
  },
  setFinish: (f) => {
    editState(`Acabamento ${f.toLowerCase()} aplicado.`, (next) => {
      next.finish = f;
    });
  },
  applyCoat: (c) => {
    audio.play('coat');
    if (c) creamSim.fillUniform(0.052, FROSTINGS[c]?.color || '#f6e6d0');
    else creamSim.clear();
    editState(c ? 'Cobertura aplicada.' : 'Cobertura retirada.', (next) => {
      if (next.layers.length) next.coat = c;
    });
  },
  cutAction: (act) => {
    audio.play('cut');
    sceneView?.burst({ x: 0, y: cakeSurfaceHeight(state) + 1.35, z: 0 }, 'crumb', 20);
    if (act === 'level') {
      editState('Topo nivelado com espátula de corte.', (next) => cutting.levelCakeDome(next));
    } else if (act === 'split') {
      editState('Camada dividida ao meio.', (next) => cutting.splitTopLayer(next));
    } else if (act === 'slice') {
      editState('Fatia cortada para exibição.', (next) => cutting.cutCakeSlice(next));
    } else if (act === 'reset') {
      editState('Cortes restaurados.', (next) => cutting.resetSlices(next));
    }
  },
  applyPattern: (pts, label) => {
    audio.play('decor');
    editState(label, (next) => {
      for (const pt of pts) {
        if (next.decor.length < CONFIG.maxDecor) {
          next.decor.push({ id: next.nextID++, ...pt, kind: settings.kind, color: settings.color, size: settings.size });
        }
      }
    });
  },
  applyCrown: () => {
    ctx.applyPattern(ringPositions(12, state.shape === 'Andares' ? 0.48 : 0.79), 'Coroa aplicada.');
  },
  sprinkleBurst: () => {
    if (!state.layers.length) return;
    audio.play('sprinkle');
    editState('Confeitos espalhados.', (next) => {
      next.seed = (next.seed + 1) >>> 0;
      const rand = rng(next.seed);
      const colors = ['#a43f57', '#b98036', '#ebe1c8', '#68825a'];
      for (let i = 0; i < 32 && next.decor.length < CONFIG.maxDecor; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 0.9;
        next.decor.push({
          id: next.nextID++,
          x: r * Math.cos(a),
          z: r * Math.sin(a),
          u: 1,
          side: false,
          rotY: rand() * Math.PI * 2,
          kind: 'Confeito',
          color: colors[i % 4],
          size: 0.032 + rand() * 0.01,
        });
      }
    });
  },
  clearDecor: () => {
    editState('Decorações limpas.', (next) => {
      next.decor = [];
      next.strokes = [];
    });
  },
  setGameMode: (m) => {
    progression.mode = m;
    if (m === 'orders' && !orders.currentOrder) orders.generateOrder();
    ui.render();
    announce(`Modo alterado para ${m}.`);
  },
  evalOrder: () => {
    const res = orders.evaluate(state);
    if (res.passed) {
      progression.addXP(res.score);
      audio.play('ding');
      announce(`Encomenda aprovada! Pontuação: ${res.score}/100.`);
    } else {
      announce(`Nota ${res.score}/100. Ajuste: ${res.notes.join(', ')}`);
    }
    ui.render();
  },
  newOrder: () => {
    orders.generateOrder();
    ui.render();
  },
  nextLesson: () => {
    progression.schoolLesson = (progression.schoolLesson + 1) % progression.schoolLessons.length;
    progression.addXP(25);
    ui.render();
  },
  nextTask: () => {
    progression.therapeuticTask = (progression.therapeuticTask + 1) % progression.therapeuticTasks.length;
    ui.render();
  },
  loadPreset: (idx) => {
    const next = presetCake(idx);
    commit(next, `Receita ${next.name} carregada.`);
  },
  saveProject: async () => {
    const thumb = sceneView?.thumb() ?? null;
    await saveSystem.saveProject(state, thumb);
    announce('Projeto salvo na galeria (IndexedDB).');
  },
  openGallery: async () => {
    const items = await saveSystem.listProjects();
    const list = $('galleryList');
    if (!items.length) {
      list.innerHTML = '<p class="meta">Nenhum projeto salvo ainda.</p>';
    } else {
      list.innerHTML = items
        .map(
          (p) => `<div class="gallery-item">${
            p.thumbnail ? `<img src="${p.thumbnail}" alt="">` : '<div style="width:56px;height:56px;background:#e5d6c6;border-radius:6px"></div>'
          }<div style="flex:1"><strong>${escapeHtml(p.name)}</strong><div class="meta">${p.updatedAt.slice(0, 10)}</div></div><button data-open="${p.id}">Abrir</button><button data-del="${p.id}" class="soft">Excluir</button></div>`,
        )
        .join('');
      list.querySelectorAll('[data-open]').forEach((btn) => {
        btn.onclick = () => {
          const found = items.find((x) => x.id === btn.dataset.open);
          if (found) {
            commit(validateCake(found.data), `Projeto ${found.name} aberto.`);
            $('galleryDialog').close();
          }
        };
      });
      list.querySelectorAll('[data-del]').forEach((btn) => {
        btn.onclick = async () => {
          await saveSystem.deleteProject(btn.dataset.del);
          ctx.openGallery();
        };
      });
    }
    $('galleryDialog').showModal();
  },
  exportJSON: () => {
    downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'bolo-maison-amelie.json');
    announce('Composição exportada em JSON.');
  },
  capturePNG: () => sceneView?.capture(),
  toggleCompare: () => {
    if (compareSnapshot) {
      const prev = state;
      commit(compareSnapshot, 'Versão alternada.');
      compareSnapshot = prev;
    } else {
      compareSnapshot = copy(state);
      ui.render();
      announce('Versão guardada para comparação.');
    }
  },
  newEmpty: () => commit(emptyCake(), 'Pedestal vazio.'),
  setCamPreset: (p) => sceneView?.setCamPreset(p),
  setLightMode: (m) => sceneView?.setLightMode(m),
  setQuality: (q) => {
    quality.setting = q;
    sceneView?.applyQuality();
    ui.render();
  },
  toggleSpin: () => {
    spinning = !spinning;
    sceneView?.wake();
    ui.render();
  },
  toggleFullscreen: async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      announce('Tela cheia indisponível.');
    }
  },
  runDiag: () => {
    try {
      runDiagnostics({
        emptyCake,
        presetCake,
        validateCake,
        cakeHeight,
        addDecor: (cake, s, pt) => {
          if (!cake.layers.length || cake.decor.length >= CONFIG.maxDecor) return false;
          cake.decor.push({ id: cake.nextID++, ...pt, ...s });
          return true;
        },
      });
      announce('Autodiagnóstico concluído com sucesso.');
    } catch (e) {
      announce(`Falha no diagnóstico: ${e.message}`);
    }
  },
};

function selectTool(id) {
  sceneView?.finishGesture();
  tool = id;
  panelOpen = true;
  if (id === 'oven') sceneView?.setCamPreset('Forno');
  else if (id === 'mixer') sceneView?.setCamPreset('Batedeira');
  else if (id === 'prep') sceneView?.setCamPreset('Preparo');
  else if (['layers', 'filling', 'coat', 'cut', 'decor'].includes(id) && ['Forno', 'Batedeira', 'Preparo'].includes(sceneView?.camPreset())) {
    sceneView?.setCamPreset('Bancada');
  }
  sceneView?.setToolContext(tool, panelOpen);
  refresh();
}

function buildSceneView({ THREE, OrbitControls, RoomEnvironment }) {
  const renderer = createRenderer(THREE);
  const el = renderer.domElement;
  el.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const lighting = createLighting(THREE, scene, renderer, RoomEnvironment);
  const mats = createMaterials(THREE, renderer);
  const foodGeometry = createFoodGeometry(THREE);
  const decorFactory = createDecorMeshFactory(THREE, foodGeometry, mats);
  const pipingSim = createPipingSystem(THREE);
  const world = createWorld(THREE, scene, mats, foodGeometry, decorFactory, creamSim, pipingSim);
  const particles = createParticleSystem(THREE, scene, quality);
  const camCtrl = createCameraController(THREE, OrbitControls, renderer, reducedMotion);

  const interaction = createInteractionController(
    THREE,
    world,
    camCtrl,
    creamSim,
    decorFactory,
    audio,
    (before, label) => recordHistory(before, label),
    wake,
  );
  interaction.init({
    getState: () => state,
    setState: (s) => {
      state = s;
      refresh(true);
    },
    getSettings: () => settings,
    getSurfaceHeight: () => cakeSurfaceHeight(state),
    getCakeHeight: () => cakeHeight(state),
  });

  let frameId = 0;
  let lastTime = 0;
  let accum = 0;
  let disposed = false;

  function wake() {
    if (!frameId && !disposed && !document.hidden) frameId = requestAnimationFrame(frame);
  }

  function applyQuality() {
    quality.apply(renderer, lighting.sun, lighting);
    camCtrl.resize(panelOpen, quality.dpr, cakeSurfaceHeight(state), false);
    renderer.shadowMap.needsUpdate = true;
    wake();
  }

  function sync(forceBody = false) {
    const metrics = physics.computeStackMetrics(state);
    world.syncCake(state, metrics, forceBody);
    camCtrl.resize(panelOpen, quality.dpr, cakeSurfaceHeight(state), false);
    renderer.shadowMap.needsUpdate = true;
    wake();
  }

  function frame(now) {
    frameId = 0;
    if (disposed || document.hidden) return;
    const elapsed = lastTime ? now - lastTime : 16.67;
    const dt = Math.min(elapsed / 1000, 0.075);
    lastTime = now;

    if (spinning) {
      world.turn.rotation.y += dt * (reducedMotion.matches ? 0.2 : 0.42);
      renderer.shadowMap.needsUpdate = true;
    }

    accum += dt;
    while (accum >= CONFIG.fixedStep) {
      physics.stepFixed(CONFIG.fixedStep, cakeSurfaceHeight(state));
      const { justFinished } = thermal.step(CONFIG.fixedStep);
      if (justFinished) {
        audio.play('ding');
        particles.spawnBurst({ x: -4.6, y: 1.8, z: -1.4 }, 'steam', 16);
        announce('Forno: bolo atingiu o tempo programado!');
      }
      const prepSum = getBowlSummary(prep);
      mixing.step(CONFIG.fixedStep, prepSum.totalMass > 0, prepSum.liquidity);
      if (mixing.state.splashEvent) {
        particles.spawnBurst({ x: 3.2, y: 1.45, z: -0.9 }, 'milk', 8);
      }
      accum -= CONFIG.fixedStep;
    }

    world.updateStationVisuals(thermal, mixing, getBowlSummary(prep));
    particles.update(dt, now / 1000);
    camCtrl.update(dt);
    renderer.render(scene, camCtrl.camera);

    const activeLoop =
      spinning ||
      camCtrl.isAnimating ||
      particles.activeCount > 0 ||
      mixing.state.running ||
      thermal.state.ovenOn ||
      thermal.state.doorOpen;

    if (activeLoop) {
      if (quality.recordFrame(elapsed, renderer)) {
        camCtrl.resize(panelOpen, quality.dpr, cakeSurfaceHeight(state), false);
      }
      wake();
    } else {
      lastTime = 0;
    }
  }

  el.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    dispose();
    sceneView = null;
    $('fallback').hidden = false;
    $('error').hidden = false;
    $('errorMessage').textContent = 'Contexto WebGL perdido. Prévia 2D ativa.';
    refresh();
  });

  window.addEventListener('resize', () => {
    camCtrl.resize(panelOpen, quality.dpr, cakeSurfaceHeight(state), true);
    wake();
  });

  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    accum = 0;
    if (document.hidden && frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    } else {
      wake();
    }
  });

  function dispose() {
    disposed = true;
    if (frameId) cancelAnimationFrame(frameId);
    camCtrl.dispose();
    world.dispose();
    decorFactory.dispose();
    foodGeometry.dispose();
    particles.dispose();
    mats.dispose();
    lighting.dispose();
    renderer.dispose();
    el.remove();
  }

  $('stage').append(el);
  applyQuality();
  camCtrl.setPreset('Bancada', cakeSurfaceHeight(state), panelOpen, true);

  return {
    sync,
    wake,
    applyQuality,
    finishGesture: () => interaction.finishGesture(),
    setToolContext: (t, open) => interaction.setContext(t, open),
    setCamPreset: (p) => {
      camCtrl.setPreset(p, cakeSurfaceHeight(state), panelOpen, false);
      wake();
    },
    camPreset: () => camCtrl.preset,
    setLightMode: (m) => {
      lighting.applyMode(m);
      wake();
    },
    lightMode: () => lighting.currentMode,
    setOvenGlow: (i) => {
      lighting.setOvenGlow(i);
      wake();
    },
    burst: (origin, type, count) => {
      particles.spawnBurst(origin, type, count);
      wake();
    },
    capture: () => {
      renderer.render(scene, camCtrl.camera);
      el.toBlob((blob) => {
        if (blob) downloadBlob(blob, 'bolo-maison-amelie.png');
      }, 'image/png');
    },
    thumb: () => {
      renderer.render(scene, camCtrl.camera);
      return el.toDataURL('image/jpeg', 0.65);
    },
    dispose,
    stats: () => ({
      revision: THREE.REVISION,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      fps: quality.fps,
      dpr: quality.dpr,
      particles: particles.activeCount,
    }),
  };
}

// Initialize static DOM controls
$('brandName').textContent = MARCA.nome;
for (const id of ['undo', 'redo', 'camera', 'hide', 'help']) $(id).innerHTML = iconSvg(id);
$('sound').innerHTML = iconSvg('mute');

$('dock').innerHTML = TOOLS.map(
  (t) => `<button id="tool-${t.id}" data-tool="${t.id}" aria-pressed="false">${iconSvg(t.id)}${t.label}</button>`,
).join('');

$('dock').onclick = (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (panelOpen && btn.dataset.tool === tool) {
    panelOpen = false;
    refresh();
  } else {
    selectTool(btn.dataset.tool);
  }
};

$('undo').onclick = () => undoRedo(true);
$('redo').onclick = () => undoRedo(false);
$('camera').onclick = () => {
  const order = ['Bancada', 'Macro', 'Superior', 'Estúdio'];
  const next = order[(order.indexOf(ctx.getCamPreset()) + 1) % order.length];
  ctx.setCamPreset(next);
  announce(`Câmera: ${next}`);
};
$('zoomIn').onclick = () => {
  sceneView?.setCamPreset('Bancada');
  announce('Aproximando câmera.');
};
$('zoomOut').onclick = () => {
  sceneView?.setCamPreset('Livre');
  announce('Câmera livre.');
};
$('sound').onclick = () => {
  const next = !audio.muted;
  audio.setMuted(next);
  $('sound').innerHTML = iconSvg(next ? 'mute' : 'sound');
  $('sound').setAttribute('aria-pressed', String(!next));
  if (!next) audio.play('view');
};
$('hide').onclick = () => {
  const hidden = document.body.classList.toggle('hide');
  $('hide').setAttribute('aria-pressed', String(hidden));
  sceneView?.applyQuality();
};
$('help').onclick = () => $('helpDialog').showModal();
$('startSchool').onclick = () => {
  $('helpDialog').close();
  ctx.setGameMode('school');
  selectTool('view');
};
$('downloadCta').onclick = () => {
  ctx.exportJSON();
  $('ctaDialog').close();
};
$('volSfx').oninput = (e) => audio.setVolume('sfx', Number(e.target.value));
$('volAmb').oninput = (e) => audio.setVolume('ambient', Number(e.target.value));
$('volMus').oninput = (e) => audio.setVolume('music', Number(e.target.value));

$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 300000) throw new Error('Arquivo maior que 300 KB.');
    const parsed = validateCake(JSON.parse(await file.text()));
    commit(parsed, 'Composição importada.');
  } catch (err) {
    announce(`Importação recusada: ${err.message}`);
  } finally {
    e.target.value = '';
  }
};

setupAccessibility({
  onToggleInterface: () => $('hide').click(),
  onClosePanel: () => {
    if (panelOpen) {
      panelOpen = false;
      refresh();
    }
  },
  onUndoRedo: undoRedo,
  onSelectToolIndex: (idx) => {
    if (TOOLS[idx]) selectTool(TOOLS[idx].id);
  },
});

ui = createUI(ctx);
refresh();

async function boot() {
  try {
    const engine = await loadThreeEngine();
    sceneView = buildSceneView(engine);
    $('fallback').hidden = true;
    $('error').hidden = true;
    refresh(true);
    announce('Ateliê Maison Amélie 3D pronto.');
  } catch (err) {
    console.info('Fallback 2D:', err.message);
    $('fallback').hidden = false;
    $('error').hidden = false;
    $('errorMessage').textContent = '3D indisponível neste navegador. Prévia 2D ativa.';
    refresh();
  }
}

$('retry').onclick = boot;

if (new URLSearchParams(location.search).has('diagnostico')) {
  window.confeitariaQA = {
    state: () => copy(state),
    stats: () => sceneView?.stats() ?? null,
    diagnostics: () => {
      runDiagnostics({
        emptyCake,
        presetCake,
        validateCake,
        cakeHeight,
        addDecor: (cake, s, pt) => {
          if (!cake.layers.length || cake.decor.length >= CONFIG.maxDecor) return false;
          cake.decor.push({ id: cake.nextID++, ...pt, ...s });
          return true;
        },
      });
      return true;
    },
    ctx,
  };
}

void boot();
