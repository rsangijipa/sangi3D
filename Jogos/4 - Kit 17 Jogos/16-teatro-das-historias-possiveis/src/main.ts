import './style.css';
import '../../14-estudio-dos-limites/stage.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  ACT_TITLES,
  ACTOR_IDS,
  addOrBranchAct,
  applyActorCommand,
  CAST,
  createInitialState,
  resetCurrentActIsolated,
  type ActorId,
  type BackdropId,
  type LightId,
  type PoseId,
  type TeatroState,
} from './game/state';
import { TeatroScene } from './scene';

const audio = new StudioAudio();
const $ = (id: string) => document.getElementById(id)!;
let state: TeatroState = createInitialState();
let sceneHandle: TeatroScene | null = null;

function setStatus(text: string): void {
  $('status').textContent = text;
}

function renderTimeline(): void {
  const tl = $('timeline');
  tl.replaceChildren();
  state.acts.forEach((_, i) => {
    const btn = document.createElement('button');
    btn.className = 'act';
    btn.type = 'button';
    btn.textContent = ACT_TITLES[i] ?? `Cena ${i + 1}`;
    if (i === state.index) btn.setAttribute('aria-current', 'step');
    btn.addEventListener('click', () => {
      state = { ...state, index: i };
      syncUI();
    });
    tl.append(btn);
  });
}

function syncUI(): void {
  renderTimeline();
  const act = state.acts[state.index];
  const world = act.world;
  for (const btn of Array.from($('actors').children)) {
    const b = btn as HTMLButtonElement;
    const id = b.dataset.actor as ActorId;
    b.setAttribute('aria-pressed', String(id === state.selected));
  }
  const shown = world.actors[state.selected].shown;
  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((b) => {
    b.disabled = !shown && b.dataset.action !== 'chegar';
  });
  $('toggle-actor').textContent = shown ? 'Tirar do palco' : 'Colocar no palco';
  ($('backdrop') as HTMLSelectElement).value = world.backdrop;
  ($('light') as HTMLSelectElement).value = world.light;
  ($('narration') as HTMLTextAreaElement).value = act.narration;
  $('caption').textContent = act.narration;
  ($('add-scene') as HTMLButtonElement).disabled = state.acts.length >= 6;
  ($('alternate') as HTMLButtonElement).disabled = state.acts.length >= 6;
  ($('remove-scene') as HTMLButtonElement).disabled = state.acts.length <= 1;

  sceneHandle?.syncState(world, state.selected, state.paused);
}

async function init(): Promise<void> {
  const actorsEl = $('actors');
  ACTOR_IDS.forEach((id) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.actor = id;
    btn.textContent = CAST[id].name;
    btn.addEventListener('click', () => {
      state = { ...state, selected: id };
      syncUI();
    });
    actorsEl.append(btn);
  });

  try {
    sceneHandle = await TeatroScene.create($('view'), (id) => {
      state = { ...state, selected: id };
      syncUI();
    });
  } catch (err) {
    console.warn('Palco 3D indisponível:', err);
    document.querySelector<HTMLElement>('.fallback')!.hidden = false;
  }

  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action as PoseId;
      const nextActs = [...state.acts];
      nextActs[state.index] = {
        ...nextActs[state.index],
        world: applyActorCommand(nextActs[state.index].world, state.selected, action),
      };
      state = { ...state, acts: nextActs };
      setStatus(`${CAST[state.selected].name}: ${action}.`);
      audio.playClick(420, 0.03);
      syncUI();
    });
  });

  $('toggle-actor').addEventListener('click', () => {
    const nextActs = [...state.acts];
    const w = structuredClone(nextActs[state.index].world);
    w.actors[state.selected].shown = !w.actors[state.selected].shown;
    nextActs[state.index] = { ...nextActs[state.index], world: w };
    state = { ...state, acts: nextActs };
    syncUI();
  });

  $('backdrop').addEventListener('change', (e) => {
    const nextActs = [...state.acts];
    const w = structuredClone(nextActs[state.index].world);
    w.backdrop = (e.target as HTMLSelectElement).value as BackdropId;
    nextActs[state.index] = { ...nextActs[state.index], world: w };
    state = { ...state, acts: nextActs };
    syncUI();
  });

  $('light').addEventListener('change', (e) => {
    const nextActs = [...state.acts];
    const w = structuredClone(nextActs[state.index].world);
    w.light = (e.target as HTMLSelectElement).value as LightId;
    nextActs[state.index] = { ...nextActs[state.index], world: w };
    state = { ...state, acts: nextActs };
    syncUI();
  });

  $('narration').addEventListener('input', (e) => {
    const nextActs = [...state.acts];
    nextActs[state.index] = { ...nextActs[state.index], narration: (e.target as HTMLTextAreaElement).value.slice(0, 240) };
    state = { ...state, acts: nextActs };
    $('caption').textContent = nextActs[state.index].narration;
  });

  $('add-scene').addEventListener('click', () => {
    state = addOrBranchAct(state, false);
    syncUI();
  });
  $('alternate').addEventListener('click', () => {
    state = addOrBranchAct(state, true);
    setStatus('Cena duplicada para explorar um final alternativo.');
    syncUI();
  });
  $('remove-scene').addEventListener('click', () => {
    if (state.acts.length <= 1) return;
    const nextActs = state.acts.filter((_, i) => i !== state.index);
    state = { ...state, acts: nextActs, index: Math.min(state.index, nextActs.length - 1) };
    syncUI();
  });
  $('undo').addEventListener('click', () => {
    state = resetCurrentActIsolated(state);
    setStatus('Cena atual reiniciada isoladamente.');
    syncUI();
  });
  $('export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ version: 2, acts: state.acts }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'teatro-roteiro.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  const detach = attachBridgeLifecycle({
    appId: '16-teatro-das-historias-possiveis',
    onPause: () => { state = { ...state, paused: true }; audio.setMuted(true); syncUI(); },
    onResume: () => { state = { ...state, paused: false }; audio.setMuted(state.muted); syncUI(); },
    onMute: (m) => { state = { ...state, muted: m }; audio.setMuted(m); },
    onQuality: (q) => {
      const ql = q.toUpperCase() as QualityLevel;
      state = { ...state, quality: ql };
      sceneHandle?.setQuality(ql);
    },
    onReset: () => {
      state = { ...createInitialState(), muted: state.muted, quality: state.quality };
      syncUI();
    },
    onDispose: () => {
      detach();
      sceneHandle?.dispose();
      audio.dispose();
    },
  });

  syncUI();
}

void init();
