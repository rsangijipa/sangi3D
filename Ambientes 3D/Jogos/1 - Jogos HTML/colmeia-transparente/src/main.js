/**
 * main.js — Application entrypoint for Colmeia Transparente 3D — Ecossistema Vivo.
 */
import { EventBus } from './core/EventBus.js';
import { SaveManager } from './core/SaveManager.js';
import { PerformanceManager } from './core/PerformanceManager.js';
import { CoreEngine } from './core/CoreEngine.js';
import { SimulationEngine, createInitialState } from './sim/SimulationEngine.js';
import { MissionSystem } from './sim/MissionSystem.js';
import { SceneManager } from './render/SceneManager.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { UIManager } from './ui/UIManager.js';

async function boot() {
  const bus = new EventBus();
  const save = new SaveManager();
  const perf = new PerformanceManager();
  const sim = new SimulationEngine(bus);
  const missions = new MissionSystem(bus);
  const core = new CoreEngine({ sim, save, missions, perf, bus });

  const initialState = createInitialState('demo');
  core.init(initialState);

  let sceneMgr = null;
  let audio = null;

  const ui = new UIManager({
    core, sim, save, missions, perf, bus,
    getScene: () => sceneMgr,
    getAudio: () => audio,
  });
  core.ui = ui;

  // JSON Import handler
  const fileInput = document.getElementById('fileInput');
  fileInput.onchange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      if (f.size > 2_000_000) throw new Error('Arquivo JSON excede o limite de 2 MB.');
      const parsed = save.validateAndMigrate(JSON.parse(await f.text()));
      core.replaceState(parsed, parsed.migratedFrom === 1 ? 'Projeto v1 migrado e reaberto!' : 'Projeto reaberto.');
    } catch (err) {
      ui.showToast(err.message);
    }
    e.target.value = '';
  };

  try {
    audio = new AudioEngine();
    core.audioEngine = audio;

    sceneMgr = new SceneManager({
      container: document.getElementById('stage'),
      core,
      bus,
      onInteract: (data) => ui.handleSceneInteract(data),
    });
    core.sceneAdapter = sceneMgr;
    document.getElementById('fallback').hidden = true;
  } catch (err) {
    console.warn('WebGL/3D indisponível; modo esquemático 2D ativo:', err);
    document.getElementById('fallback').hidden = false;
    document.getElementById('fallbackLabel').textContent = 'Modo esquemático 2D · WebGL indisponível';
  }

  ui.renderAll();

  // Expose diagnostic hook for automated/manual inspection
  window.colmeiaEcosystem = { core, sim, save, perf, missions, getScene: () => sceneMgr };
}

boot();
