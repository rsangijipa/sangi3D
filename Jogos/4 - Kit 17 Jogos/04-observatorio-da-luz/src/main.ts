import './style.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  createInitialState,
  observatorioReducer,
  type AtmospherePreset,
  type ChannelId,
  type ObservatorioAction,
  type PanelSettings,
  type PreferenceChoice,
} from './game/state';
import { ObservatorioScene } from './scene';

const audio = new StudioAudio();
let state = createInitialState();
let sceneHandle: ObservatorioScene | null = null;

function syncUI(): void {
  const cur = state.channel === 'B' ? state.B : state.A;
  (document.getElementById('tab-A') as HTMLElement)?.classList.toggle('active', state.channel === 'A');
  (document.getElementById('tab-B') as HTMLElement)?.classList.toggle('active', state.channel === 'B');
  (document.getElementById('tab-both') as HTMLElement)?.classList.toggle('active', state.channel === 'BOTH');

  (document.getElementById('sl-intensity') as HTMLInputElement).value = String(cur.intensity);
  document.getElementById('lbl-intensity')!.textContent = `${cur.intensity}%`;
  (document.getElementById('sl-warmth') as HTMLInputElement).value = String(cur.warmth);
  document.getElementById('lbl-warmth')!.textContent = `${cur.warmth} K`;
  (document.getElementById('sl-angle') as HTMLInputElement).value = String(cur.angle);
  document.getElementById('lbl-angle')!.textContent = `${cur.angle}°`;
  (document.getElementById('sl-blinds') as HTMLInputElement).value = String(cur.blinds);
  document.getElementById('lbl-blinds')!.textContent = `${cur.blinds}°`;

  const prismBtn = document.getElementById('btn-prism')!;
  prismBtn.classList.toggle('active', state.prismActive);
  prismBtn.textContent = state.prismActive ? 'Ativo (Dispersão)' : 'Oculto';

  document.getElementById('btn-brightness')?.setAttribute('aria-pressed', String(state.reducedBrightness));
  document.querySelectorAll('.preset-grid .btn-preset').forEach((b) => {
    b.classList.toggle('active', b.id === `pre-${state.preset}`);
  });
  document.querySelectorAll('.pref-btn').forEach((b) => {
    const pref = (b as HTMLElement).dataset.pref ?? null;
    b.classList.toggle('selected', pref === state.preference);
    b.setAttribute('aria-pressed', String(pref === state.preference));
  });
}

function dispatch(action: ObservatorioAction): void {
  state = observatorioReducer(state, action);
  sceneHandle?.syncState(state);
  syncUI();
}

async function init(): Promise<void> {
  const container = document.getElementById('canvas-container');
  if (!container) return;

  try {
    sceneHandle = await ObservatorioScene.create(container, (key, value) => {
      dispatch({ type: 'UPDATE_SETTING', key, value });
    });
    sceneHandle.syncState(state);
  } catch (err) {
    console.warn('Falha ao iniciar WebGPU/WebGL:', err);
  }

  const win = window as unknown as {
    selectChannel: (ch: ChannelId) => void;
    updateSetting: (k: keyof PanelSettings, v: string | number) => void;
    toggleBrightness: () => void;
    togglePrism: () => void;
    applyPreset: (p: AtmospherePreset) => void;
    setPreference: (_el: HTMLElement, p: PreferenceChoice) => void;
    resetObservatorio: () => void;
  };

  win.selectChannel = (ch) => {
    dispatch({ type: 'SELECT_CHANNEL', channel: ch });
    audio.playClick(360, 0.03);
  };
  win.updateSetting = (key, val) => {
    dispatch({ type: 'UPDATE_SETTING', key, value: Number(val) });
    audio.playClick(key === 'intensity' ? 440 : 320, 0.02);
  };
  win.toggleBrightness = () => dispatch({ type: 'TOGGLE_BRIGHTNESS' });
  win.togglePrism = () => {
    dispatch({ type: 'TOGGLE_PRISM' });
    audio.playClick(state.prismActive ? 520 : 300, 0.03);
  };
  win.applyPreset = (preset) => {
    dispatch({ type: 'APPLY_PRESET', preset });
    audio.playChime(480, 0.9);
  };
  win.setPreference = (_el, pref) => {
    dispatch({ type: 'SET_PREFERENCE', preference: pref });
    audio.playChime(620, 0.7);
  };
  win.resetObservatorio = () => {
    dispatch({ type: 'RESET' });
    audio.playClick(300, 0.04);
  };

  window.addEventListener('keydown', (e) => {
    if (e.key === '1') win.selectChannel('A');
    else if (e.key === '2') win.selectChannel('B');
    else if (e.key === '3') win.selectChannel('BOTH');
    else if (e.key.toLowerCase() === 'p') win.togglePrism();
    else if (e.key.toLowerCase() === 'r') win.resetObservatorio();
  });

  const detach = attachBridgeLifecycle({
    appId: '04-observatorio-da-luz',
    onPause: () => {
      dispatch({ type: 'SET_PAUSED', paused: true });
      sceneHandle?.setPaused(true);
      audio.setMuted(true);
    },
    onResume: () => {
      dispatch({ type: 'SET_PAUSED', paused: false });
      sceneHandle?.setPaused(false);
      audio.setMuted(state.muted);
    },
    onMute: (muted) => {
      dispatch({ type: 'SET_MUTED', muted });
      audio.setMuted(muted);
    },
    onQuality: (q) => {
      const ql = q.toUpperCase() as QualityLevel;
      dispatch({ type: 'SET_QUALITY', quality: ql });
      sceneHandle?.setQuality(ql);
    },
    onReset: () => dispatch({ type: 'RESET' }),
    onDispose: () => {
      detach();
      sceneHandle?.dispose();
      audio.dispose();
    },
  });

  syncUI();
}

void init();
