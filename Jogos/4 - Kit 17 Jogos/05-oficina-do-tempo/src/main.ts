import './style.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  createInitialState,
  formatTimeMMSS,
  oficinaReducer,
  TASK_DEFINITIONS,
  type OficinaAction,
  type OficinaTempoState,
  type TaskId,
} from './game/state';
import { OficinaTempoScene } from './scene';

const audio = new StudioAudio();
let state: OficinaTempoState = createInitialState();
let sceneHandle: OficinaTempoScene | null = null;

function renderActions(): void {
  const container = document.getElementById('item-controls');
  if (!container || !sceneHandle) return;
  container.replaceChildren();
  for (const idx of TASK_DEFINITIONS[state.selectedTask].items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'task-btn';
    btn.textContent = `Guardar ${sceneHandle.getItemName(idx)}`;
    btn.disabled = !state.isRunning || sceneHandle.isItemPacked(idx);
    btn.addEventListener('click', () => handlePackItem(idx));
    container.appendChild(btn);
  }
}

function syncUI(): void {
  const estStr = `${formatTimeMMSS(state.estimateSec)} min`;
  const actualStr = `${formatTimeMMSS(state.elapsedSec)} min`;
  const setTxt = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  setTxt('lbl-estimate', estStr);
  setTxt('comp-est', estStr);
  setTxt('digital-clock', formatTimeMMSS(state.elapsedSec));
  setTxt('comp-actual', actualStr);

  const startBtn = document.getElementById('btn-start') as HTMLButtonElement | null;
  if (startBtn) {
    startBtn.disabled = state.completed;
    startBtn.textContent = state.completed ? 'Concluído' : state.isRunning ? 'Pausar' : state.elapsedSec > 0 ? 'Retomar' : 'Iniciar Tarefa';
  }
  const clockBtn = document.getElementById('btn-clock-mode');
  if (clockBtn) {
    clockBtn.setAttribute('aria-pressed', String(state.showDigital));
    clockBtn.textContent = state.showDigital ? 'Mostrador analógico' : 'Mostrador digital';
  }
  const seqBtn = document.getElementById('btn-sequence') as HTMLElement | null;
  if (seqBtn) seqBtn.hidden = !state.completed;

  if (state.completed) {
    const diff = Math.round(state.elapsedSec - state.estimateSec);
    setTxt('comp-diff', `${diff < 0 ? '−' : diff > 0 ? '+' : ''}${formatTimeMMSS(Math.abs(diff))} min`);
    setTxt(
      'diff-msg',
      diff === 0 ? 'O tempo medido coincidiu com a estimativa.' : diff < 0 ? 'O tempo medido foi menor que a estimativa.' : 'O tempo medido foi maior que a estimativa.'
    );
  }
  renderActions();
}

function dispatch(action: OficinaAction): void {
  state = oficinaReducer(state, action);
  sceneHandle?.syncState(state);
  syncUI();
}

function handlePackItem(idx: number): void {
  if (!state.isRunning || state.completed || !sceneHandle) return;
  if (sceneHandle.packItemVisual(idx, state.selectedTask)) {
    dispatch({ type: 'RECORD_ITEM', itemName: sceneHandle.getItemName(idx) });
    audio.playClick(500, 0.05);
  }
}

async function init(): Promise<void> {
  const container = document.getElementById('canvas-container');
  if (!container) return;

  try {
    sceneHandle = await OficinaTempoScene.create(container, {
      onTick: (delta) => {
        if (state.isRunning) {
          state = oficinaReducer(state, { type: 'TICK', deltaSec: delta });
          sceneHandle?.syncState(state);
          const dc = document.getElementById('digital-clock');
          const ca = document.getElementById('comp-actual');
          const v = formatTimeMMSS(state.elapsedSec);
          if (dc) dc.textContent = v;
          if (ca) ca.textContent = `${v} min`;
        }
      },
      onItemClicked: (idx) => handlePackItem(idx),
      onHourglassClicked: () => {
        sceneHandle?.triggerFlipHourglass();
        audio.playChime(420, 0.8);
      },
      onItemArrived: () => {
        if (state.itemsPacked >= TASK_DEFINITIONS[state.selectedTask].items.length && !state.completed) {
          dispatch({ type: 'COMPLETE' });
          audio.playChime(580, 1.2);
        }
      },
    });
    sceneHandle.resetVisuals(state.selectedTask);
    sceneHandle.syncState(state);
  } catch (err) {
    console.warn('Falha ao iniciar cena 3D:', err);
  }

  const win = window as unknown as {
    flipHourglass: () => void;
    selectTask: (id: TaskId) => void;
    adjustEstimate: (delta: number) => void;
    toggleExecution: () => void;
    resetTask: () => void;
    toggleClockMode: () => void;
    showSequence: () => void;
  };

  win.flipHourglass = () => {
    sceneHandle?.triggerFlipHourglass();
    audio.playChime(420, 0.8);
  };
  win.selectTask = (id) => {
    dispatch({ type: 'SELECT_TASK', taskId: id });
    sceneHandle?.resetVisuals(id);
    document.querySelectorAll('.task-btn[id]').forEach((b) => {
      const sel = b.id === `task-${id}`;
      b.classList.toggle('active', sel);
      b.setAttribute('aria-pressed', String(sel));
    });
    const seq = document.getElementById('sequence');
    if (seq) seq.hidden = true;
    const msg = document.getElementById('diff-msg');
    if (msg) msg.textContent = `Destino: ${TASK_DEFINITIONS[id].destination}.`;
  };
  win.adjustEstimate = (delta) => {
    dispatch({ type: 'ADJUST_ESTIMATE', deltaSec: delta });
    audio.playClick(400, 0.02);
  };
  win.toggleExecution = () => {
    if (state.isRunning) dispatch({ type: 'PAUSE' });
    else dispatch({ type: 'START' });
    audio.playClick(520, 0.04);
  };
  win.resetTask = () => {
    dispatch({ type: 'RESET' });
    sceneHandle?.resetVisuals(state.selectedTask);
    const seq = document.getElementById('sequence');
    if (seq) seq.hidden = true;
    const cd = document.getElementById('comp-diff');
    if (cd) cd.textContent = '—';
  };
  win.toggleClockMode = () => {
    dispatch({ type: 'TOGGLE_CLOCK_MODE' });
    audio.playClick(440, 0.02);
  };
  win.showSequence = () => {
    const seq = document.getElementById('sequence');
    if (!seq) return;
    seq.replaceChildren();
    for (const step of state.steps) {
      const li = document.createElement('li');
      li.textContent = `${formatTimeMMSS(step.atSec)} · ${step.item}`;
      seq.appendChild(li);
    }
    seq.hidden = !seq.hidden;
  };

  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest?.('button, input')) return;
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      win.toggleExecution();
    } else if (e.key.toLowerCase() === 'h') win.flipHourglass();
    else if (e.key.toLowerCase() === 'r') win.resetTask();
  });

  const detach = attachBridgeLifecycle({
    appId: '05-oficina-do-tempo',
    onPause: () => {
      dispatch({ type: 'SET_BRIDGE_PAUSED', paused: true });
      audio.setMuted(true);
    },
    onResume: () => {
      dispatch({ type: 'SET_BRIDGE_PAUSED', paused: false });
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
    onReset: () => win.resetTask(),
    onDispose: () => {
      detach();
      sceneHandle?.dispose();
      audio.dispose();
    },
  });

  syncUI();
}

void init();
