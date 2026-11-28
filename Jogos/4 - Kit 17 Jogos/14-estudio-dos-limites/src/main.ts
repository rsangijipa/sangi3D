import '../stage.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  createInitialState,
  getSelectedPhrase,
  limitesReducer,
  SITUATIONS,
  type EstudioLimitesState,
  type GestureId,
  type LimitesAction,
  type ToneId,
} from './game/state';
import { EstudioLimitesScene } from './scene';

const audio = new StudioAudio();
const $ = (id: string) => document.getElementById(id)!;
let state: EstudioLimitesState = createInitialState();
let sceneHandle: EstudioLimitesScene | null = null;

function syncUI(feedbackText?: string): void {
  const selected = getSelectedPhrase(state);
  const sit = SITUATIONS[state.situation];
  const list = state.tone === 'suave' ? sit.soft : sit.firm;
  const names = [...list, 'Escrever minha frase', 'Pedir ajuda', 'Não responder'];

  $('prompt').textContent = state.turn
    ? state.turn === 1
      ? 'A outra pessoa pergunta: “Você quer dizer mais alguma coisa?”'
      : 'A outra pessoa pergunta: “Você quer retomar outro dia?”'
    : sit.prompt;

  for (const btn of Array.from($('choices').children)) {
    const b = btn as HTMLButtonElement;
    const idx = Number(b.dataset.choice);
    b.textContent = names[idx];
    b.setAttribute('aria-pressed', String(idx === state.choice));
    b.disabled = state.curtain;
  }
  for (const btn of Array.from($('tones').children)) {
    const b = btn as HTMLButtonElement;
    b.setAttribute('aria-pressed', String(b.dataset.tone === state.tone));
    b.disabled = state.curtain;
  }

  $('custom-wrap').hidden = state.choice !== 2;
  $('stage-card').textContent = selected;
  $('stage-card').hidden = state.curtain || !selected;
  ($('distance-text') as HTMLOutputElement).value = `${state.distance} de 5`;
  ($('closer') as HTMLButtonElement).disabled = state.curtain || state.distance === 1;
  ($('farther') as HTMLButtonElement).disabled = state.curtain || state.distance === 5;
  ($('rehearse') as HTMLButtonElement).disabled = state.curtain || !selected;
  $('rehearse').textContent = state.choice === 4 ? 'Ensaiar sem fala' : 'Ensaiar frase';
  $('curtain').textContent = state.curtain ? 'Reabrir cortina' : 'Fechar cortina';
  $('curtain').setAttribute('aria-pressed', String(state.curtain));
  ($('situation') as HTMLSelectElement).disabled = state.curtain;
  ($('custom') as HTMLTextAreaElement).disabled = state.curtain;
  $('leave').hidden = !state.curtain;
  $('camera').setAttribute('aria-pressed', String(state.lateral));
  $('caption').textContent = state.cue ? selected : '';
  if (feedbackText !== undefined) $('status').textContent = feedbackText;
}

function dispatch(action: LimitesAction, feedbackText?: string): void {
  state = limitesReducer(state, action);
  sceneHandle?.syncState(state);
  syncUI(feedbackText);
}

async function init(): Promise<void> {
  const sitSelect = $('situation') as HTMLSelectElement;
  SITUATIONS.forEach((s, i) => sitSelect.add(new Option(s.name, String(i))));

  const choicesEl = $('choices');
  for (let i = 0; i < 5; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice';
    btn.dataset.choice = String(i);
    btn.addEventListener('click', () => {
      dispatch({ type: 'SET_CHOICE', choice: i });
      if (i === 2) $('custom').focus();
    });
    choicesEl.append(btn);
  }

  try {
    sceneHandle = await EstudioLimitesScene.create($('view'));
    sceneHandle.syncState(state);
  } catch (err) {
    console.warn('Palco 3D indisponível:', err);
    document.querySelector<HTMLElement>('.fallback')!.hidden = false;
  }

  sitSelect.addEventListener('change', (e) => {
    dispatch({ type: 'SET_SITUATION', index: Number((e.target as HTMLSelectElement).value) }, '');
  });
  $('tones').addEventListener('click', (e) => {
    const tone = (e.target as HTMLElement).dataset.tone as ToneId | undefined;
    if (tone) dispatch({ type: 'SET_TONE', tone });
  });
  $('custom').addEventListener('input', (e) => {
    dispatch({ type: 'SET_CUSTOM_TEXT', text: (e.target as HTMLTextAreaElement).value });
  });
  $('gesture').addEventListener('change', (e) => {
    dispatch({ type: 'SET_GESTURE', gesture: (e.target as HTMLSelectElement).value as GestureId });
  });
  $('level').addEventListener('change', (e) => {
    dispatch({ type: 'SET_LEVEL', level: Number((e.target as HTMLSelectElement).value) });
  });
  $('closer').addEventListener('click', () => dispatch({ type: 'ADJUST_DISTANCE', delta: -1 }));
  $('farther').addEventListener('click', () => dispatch({ type: 'ADJUST_DISTANCE', delta: 1 }));
  $('camera').addEventListener('click', () => dispatch({ type: 'TOGGLE_CAMERA' }));
  $('repeat').addEventListener('click', () => dispatch({ type: 'REPEAT' }, 'A situação está pronta para um novo ensaio.'));
  $('rehearse').addEventListener('click', () => {
    if (state.curtain || !getSelectedPhrase(state)) return;
    const willContinue = state.turn + 1 < state.level && state.choice < 3;
    dispatch(
      { type: 'REHEARSE' },
      willContinue
        ? 'Leia a próxima fala ou feche a cortina quando quiser.'
        : 'Ensaio concluído. Você pode repetir, experimentar uma alternativa ou fechar a cortina.'
    );
    audio.playChime(480, 0.7);
  });
  $('curtain').addEventListener('click', () => {
    const next = !state.curtain;
    dispatch({ type: 'SET_CURTAIN', closed: next }, next ? 'Ensaio em pausa. Você pode reabrir a cortina ou sair da cena.' : 'Cortina aberta. Continue quando quiser.');
  });
  $('leave').addEventListener('click', () => location.assign('/'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !state.curtain) {
      dispatch({ type: 'SET_CURTAIN', closed: true }, 'Ensaio em pausa.');
      $('curtain').focus();
    }
  });

  const detach = attachBridgeLifecycle({
    appId: '14-estudio-dos-limites',
    onPause: () => { dispatch({ type: 'SET_PAUSED', paused: true }); audio.setMuted(true); },
    onResume: () => { dispatch({ type: 'SET_PAUSED', paused: false }); audio.setMuted(state.muted); },
    onMute: (m) => { dispatch({ type: 'SET_MUTED', muted: m }); audio.setMuted(m); },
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

  syncUI('');
}

void init();
