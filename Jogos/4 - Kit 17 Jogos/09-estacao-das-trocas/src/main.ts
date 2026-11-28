import './style.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  createInitialState,
  estacaoReducer,
  getExpectedCar,
  ROUTES,
  RULES,
  TICKETS,
  type CarId,
  type EstacaoAction,
  type EstacaoState,
} from './game/state';
import { EstacaoScene } from './scene';

const audio = new StudioAudio();
let state: EstacaoState = createInitialState();
let sceneHandle: EstacaoScene | null = null;

function syncUI(customFeedback?: string): void {
  const ticket = TICKETS[state.ticketIndex];
  const rule = RULES[state.ruleIndex];
  const setTxt = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  setTxt('lbl-rule', rule.title);
  setTxt('ticket-id', ticket.id);
  setTxt('ticket-dest', ticket.dest);
  setTxt('ticket-color', ROUTES[ticket.color].color);
  setTxt('ticket-shape', ROUTES[ticket.shape].shape);

  const disabled = state.isBoarding || state.transitionPending || state.finished;
  const boardBtn = document.getElementById('btn-board') as HTMLButtonElement | null;
  const skipBtn = document.getElementById('btn-skip') as HTMLButtonElement | null;
  const nextRuleBtn = document.getElementById('btn-next-rule') as HTMLElement | null;
  const restartBtn = document.getElementById('btn-restart') as HTMLElement | null;
  if (boardBtn) boardBtn.disabled = disabled;
  if (skipBtn) skipBtn.disabled = disabled;
  if (nextRuleBtn) nextRuleBtn.hidden = !state.transitionPending;
  if (restartBtn) restartBtn.hidden = !state.finished;

  document.querySelectorAll('.car-btn').forEach((btn) => {
    const b = btn as HTMLButtonElement;
    const selected = b.id === `btn-car-${state.selectedCar}`;
    b.classList.toggle('selected', selected);
    b.setAttribute('aria-pressed', String(selected));
    b.disabled = disabled;
  });

  const fb = document.getElementById('feedback-msg');
  if (fb) {
    if (customFeedback) fb.textContent = customFeedback;
    else if (state.finished) fb.textContent = `Bilhetes embarcados: ${state.boarded}. Bilhetes pulados: ${state.skipped}.`;
    else if (state.transitionPending) fb.textContent = 'A regra mudou. Confira como escolher o próximo vagão.';
    else fb.textContent = rule.desc;
  }
}

function dispatch(action: EstacaoAction, customFeedback?: string): void {
  state = estacaoReducer(state, action);
  sceneHandle?.syncState(state);
  syncUI(customFeedback);
}

async function init(): Promise<void> {
  const container = document.getElementById('canvas-container');
  if (!container) return;

  try {
    sceneHandle = await EstacaoScene.create(container, () => dispatch({ type: 'COMPLETE_BOARDING' }));
    sceneHandle.syncState(state);
  } catch (err) {
    console.warn('Falha ao iniciar cena 3D:', err);
  }

  const win = window as unknown as {
    selectCar: (id: CarId) => void;
    confirmBoarding: () => void;
    skipTicket: () => void;
    continueRule: () => void;
    restartStation: () => void;
  };
  win.selectCar = (id) => {
    dispatch({ type: 'SELECT_CAR', carId: id });
    audio.playClick(440, 0.03);
  };
  win.confirmBoarding = () => {
    if (state.isBoarding || state.transitionPending || state.finished || state.paused) return;
    if (!state.selectedCar) {
      syncUI('Escolha um vagão para embarcar.');
      return;
    }
    if (state.selectedCar !== getExpectedCar(state)) {
      syncUI(`${RULES[state.ruleIndex].desc} Tente outro vagão ou pule este bilhete.`);
      audio.playClick(240, 0.04);
      return;
    }
    const chosen = state.selectedCar;
    dispatch({ type: 'START_BOARDING' }, 'O passageiro está embarcando.');
    sceneHandle?.startBoarding(chosen);
    audio.playChime(540, 0.86);
  };
  win.skipTicket = () => dispatch({ type: 'SKIP_TICKET' });
  win.continueRule = () => dispatch({ type: 'CONTINUE_RULE' });
  win.restartStation = () => dispatch({ type: 'RESTART' });

  window.addEventListener('keydown', (ev) => {
    if ((ev.target as HTMLElement)?.closest?.('button, input') || ev.repeat) return;
    const route = ROUTES[Number(ev.key) - 1];
    if (route) win.selectCar(route.id);
    if (ev.code === 'Space' || ev.key === 'Enter') {
      ev.preventDefault();
      win.confirmBoarding();
    }
  });

  const detach = attachBridgeLifecycle({
    appId: '09-estacao-das-trocas',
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
    onReset: () => dispatch({ type: 'RESTART' }),
    onDispose: () => {
      detach();
      sceneHandle?.dispose();
      audio.dispose();
    },
  });

  syncUI();
}

void init();
