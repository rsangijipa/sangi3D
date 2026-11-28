import './style.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  createInitialState,
  getBreathPhase,
  ilhaReducer,
  SPOT_GUIDANCE,
  type IlhaAction,
  type IlhaPausasState,
  type SpotId,
} from './game/state';
import { IlhaPausasScene } from './scene';

const audio = new StudioAudio();
let state: IlhaPausasState = createInitialState();
let sceneHandle: IlhaPausasScene | null = null;

function syncUI(): void {
  document.querySelectorAll('.spot-btn').forEach((b) => {
    b.classList.toggle('active', b.id === `btn-spot-${state.activeSpot}`);
  });
  const bc = document.getElementById('breathing-card');
  const dc = document.getElementById('drawing-card');
  const cc = document.getElementById('cairn-card');
  if (bc) bc.style.display = state.activeSpot === 1 ? 'flex' : 'none';
  if (dc) dc.style.display = state.activeSpot === 2 ? 'flex' : 'none';
  if (cc) cc.style.display = state.activeSpot === 3 ? 'flex' : 'none';

  const breathBtn = document.getElementById('btn-breathe');
  const breathIndicator = document.getElementById('breath-circle');
  const breathText = document.getElementById('breath-text');
  if (breathBtn) {
    breathBtn.textContent = state.breathing ? 'Parar' : 'Começar';
    breathBtn.setAttribute('aria-pressed', String(state.breathing));
  }
  const { inhale } = getBreathPhase(state.breathingTime);
  if (breathIndicator) breathIndicator.classList.toggle('inhale', state.breathing && inhale);
  if (breathText) {
    breathText.textContent = state.breathing ? (inhale ? 'Inspirar suavemente' : 'Expirar no seu ritmo') : 'No seu ritmo';
  }
}

function dispatch(action: IlhaAction): void {
  state = ilhaReducer(state, action);
  sceneHandle?.syncState(state);
  syncUI();
}

async function init(): Promise<void> {
  const container = document.getElementById('canvas-container');
  const drawCanvas = document.getElementById('draw-canvas') as HTMLCanvasElement | null;
  if (!container || !drawCanvas) return;

  drawCanvas.width = 480;
  drawCanvas.height = 252;
  const ctx = drawCanvas.getContext('2d')!;
  const resetPaper = () => {
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);
    sceneHandle?.markDrawingDirty();
  };
  resetPaper();

  try {
    sceneHandle = await IlhaPausasScene.create(container, drawCanvas, (delta) => {
      if (state.breathing && !state.paused) {
        state = ilhaReducer(state, { type: 'TICK_BREATHING', deltaSec: delta });
        sceneHandle?.syncState(state);
        const { inhale } = getBreathPhase(state.breathingTime);
        const indicator = document.getElementById('breath-circle');
        const text = document.getElementById('breath-text');
        if (indicator) indicator.classList.toggle('inhale', inhale);
        if (text) text.textContent = inhale ? 'Inspirar suavemente' : 'Expirar no seu ritmo';
      }
    });
    sceneHandle.syncState(state);
  } catch (err) {
    console.warn('Falha ao iniciar cena 3D:', err);
  }

  let drawingPointer: number | null = null;
  const drawPos = (ev: PointerEvent): [number, number] => {
    const r = drawCanvas.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * drawCanvas.width, ((ev.clientY - r.top) / r.height) * drawCanvas.height];
  };
  drawCanvas.addEventListener('pointerdown', (ev) => {
    if (drawingPointer !== null) return;
    drawingPointer = ev.pointerId;
    drawCanvas.setPointerCapture(ev.pointerId);
    ctx.beginPath();
    ctx.moveTo(...drawPos(ev));
  });
  drawCanvas.addEventListener('pointermove', (ev) => {
    if (drawingPointer !== ev.pointerId) return;
    const pt = drawPos(ev);
    ctx.strokeStyle = state.drawColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineTo(...pt);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(...pt);
    sceneHandle?.markDrawingDirty();
  });
  drawCanvas.addEventListener('lostpointercapture', () => {
    drawingPointer = null;
  });

  const win = window as unknown as {
    selectSpot: (id: SpotId) => void;
    toggleBreathing: () => void;
    setDrawColor: (color: string) => void;
    clearDrawCanvas: () => void;
    stackNextStone: () => void;
    resetStones: () => void;
  };
  win.selectSpot = (id) => {
    dispatch({ type: 'SELECT_SPOT', spotId: id });
    const help = document.getElementById('help-msg');
    if (help) help.textContent = SPOT_GUIDANCE[id];
    if (id !== 4) audio.playChime(id === 1 ? 480 : id === 3 ? 400 : 360, 0.8);
  };
  win.toggleBreathing = () => dispatch({ type: 'TOGGLE_BREATHING' });
  win.setDrawColor = (color) => dispatch({ type: 'SET_DRAW_COLOR', color });
  win.clearDrawCanvas = resetPaper;
  win.stackNextStone = () => {
    if (state.stackedStones < state.maxStones) {
      dispatch({ type: 'STACK_STONE' });
      audio.playClick(340 + state.stackedStones * 60, 0.04);
      const help = document.getElementById('help-msg');
      if (help) help.textContent = `Pedra ${state.stackedStones} empilhada em equilíbrio sereno.`;
    }
  };
  win.resetStones = () => {
    dispatch({ type: 'RESET_STONES' });
    audio.playClick(260, 0.04);
    const help = document.getElementById('help-msg');
    if (help) help.textContent = 'Pedras retornadas ao chão.';
  };

  window.addEventListener('keydown', (e) => {
    if (e.key >= '1' && e.key <= '5') win.selectSpot(Number(e.key) as SpotId);
  });

  const detach = attachBridgeLifecycle({
    appId: '07-ilha-das-pausas',
    onPause: () => {
      dispatch({ type: 'SET_PAUSED', paused: true });
      audio.setMuted(true);
    },
    onResume: () => {
      dispatch({ type: 'SET_PAUSED', paused: false });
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
