import './style.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import { createInitialState, towerReducer, type TowerAction, type TowerState } from './game/state';
import { TorreScene } from './scene';

const audio = new StudioAudio();
let state: TowerState = createInitialState();
let sceneHandle: TorreScene | null = null;
let bridgePaused = false;

function syncUI(): void {
  const ready = state.fsm === 'ready';
  const icon = document.getElementById('signal-icon');
  const text = document.getElementById('signal-text');
  if (icon) icon.className = `signal-icon ${ready ? 'amber' : 'blue'}`;
  if (text) {
    text.textContent = ready ? 'LIBERAR' : 'AGUARDAR';
    text.style.color = ready ? '#794300' : '#235a7b';
  }
  const releaseBtn = document.getElementById('btn-release') as HTMLButtonElement | null;
  if (releaseBtn) {
    releaseBtn.disabled = state.paused || bridgePaused || !['awaiting', 'ready'].includes(state.fsm);
  }
  const pauseBtn = document.getElementById('btn-pause') as HTMLButtonElement | null;
  if (pauseBtn) {
    pauseBtn.textContent = state.paused ? 'Continuar' : 'Pausar';
    pauseBtn.setAttribute('aria-pressed', String(state.paused));
  }
  const setTxt = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  setTxt('lbl-round', `${state.round} / ${state.maxRounds}`);
  setTxt('lbl-waited', String(state.waited));
  setTxt('lbl-released', String(state.released));
  setTxt('lbl-early', String(state.early));
  const msgMap: Record<TowerState['fsm'], string> = {
    awaiting: 'Aguarde o losango dourado para liberar a esfera.',
    ready: 'O sinal está pronto. Libere a esfera.',
    releasing: 'Esfera descendo a espiral mecânica...',
    rolling: 'Esfera descendo a espiral mecânica...',
    caught: 'Esfera recolhida na bandeja.',
  };
  setTxt('help-msg', msgMap[state.fsm]);
}

function dispatch(action: TowerAction): void {
  state = towerReducer(state, action);
  sceneHandle?.syncState(state);
  syncUI();
}

function advanceSimulation(delta: number): void {
  if (state.paused || bridgePaused || !sceneHandle) return;

  if (state.fsm === 'awaiting') {
    state = { ...state, remaining: state.remaining - delta };
    if (state.remaining <= 0) {
      dispatch({ type: 'SIGNAL_READY' });
    }
  } else if (state.fsm === 'releasing') {
    state = { ...state, remaining: Math.max(0, state.remaining - delta) };
    sceneHandle.syncState(state);
    if (state.remaining === 0) {
      dispatch({ type: 'START_ROLLING' });
    }
  } else if (state.fsm === 'rolling') {
    const steps = Math.max(1, Math.ceil(delta * 120));
    const dt = delta / steps;
    let totalTravel = 0;
    for (let i = 0; i < steps; i++) {
      const { tangentY, pathLength } = sceneHandle.getCurveMetrics(state.progress);
      const accel = -tangentY * 9.81 - 0.08 * state.speed;
      const speed = Math.max(0.3, Math.min(2.9, state.speed + accel * dt));
      const travel = Math.min((1 - state.progress) * pathLength, speed * dt);
      totalTravel += travel;
      state = {
        ...state,
        speed,
        progress: Math.min(1, state.progress + travel / pathLength),
      };
    }
    sceneHandle.syncState(state, totalTravel);
    if (state.progress >= 1 - 1e-8) {
      audio.playClick(280, 0.08);
      dispatch({ type: 'FINISH_ROLLING' });
    }
  } else if (state.fsm === 'caught') {
    state = { ...state, remaining: state.remaining - delta };
    if (state.remaining <= 0) {
      dispatch({ type: 'NEXT_ROUND' });
    }
  }
}

async function init(): Promise<void> {
  const container = document.getElementById('canvas-container');
  if (!container) return;

  try {
    sceneHandle = await TorreScene.create(container, advanceSimulation);
    sceneHandle.syncState(state);
  } catch (err) {
    console.warn('Falha ao iniciar cena 3D:', err);
  }

  const win = window as unknown as {
    attemptRelease: () => void;
    togglePause: () => void;
    resetTorre: () => void;
  };
  win.attemptRelease = () => {
    if (state.paused || bridgePaused) return;
    if (state.fsm === 'awaiting') {
      dispatch({ type: 'ATTEMPT_RELEASE' });
      const help = document.getElementById('help-msg');
      if (help) help.textContent = 'Ainda estávamos aguardando. Aguarde o sinal dourado.';
      audio.playClick(220, 0.05);
    } else if (state.fsm === 'ready') {
      dispatch({ type: 'ATTEMPT_RELEASE' });
      audio.playClick(480, 0.04);
    }
  };
  win.togglePause = () => dispatch({ type: 'TOGGLE_PAUSE' });
  win.resetTorre = () => {
    dispatch({ type: 'RESET' });
    audio.playClick(300, 0.04);
  };

  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest?.('button, input') || e.repeat) return;
    if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      win.attemptRelease();
    } else if (e.key.toLowerCase() === 'p') {
      win.togglePause();
    } else if (e.key.toLowerCase() === 'r') {
      win.resetTorre();
    }
  });

  const detach = attachBridgeLifecycle({
    appId: '06-torre-do-impulso',
    onPause: () => {
      bridgePaused = true;
      audio.setMuted(true);
      syncUI();
    },
    onResume: () => {
      bridgePaused = false;
      audio.setMuted(state.muted);
      syncUI();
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
