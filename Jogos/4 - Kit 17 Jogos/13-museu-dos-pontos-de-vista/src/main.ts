import '../museum.css';
import { StudioAudio } from '../../shared/audio';
import { attachBridgeLifecycle } from '../../shared/bridge';
import type { QualityLevel } from '../../shared/webgpu-tsl';
import {
  EXHIBITS,
  getChoices,
  loadExhibitState,
  NAMES,
  observerSeesBox,
  type MuseuState,
  type PersonId,
} from './game/state';
import { MuseuScene } from './scene';

const audio = new StudioAudio();
const get = (id: string) => document.getElementById(id)!;
let state: MuseuState = loadExhibitState(0);
let guidedIndex = 0;
let sceneHandle: MuseuScene | null = null;

function evidenceText(): string {
  if (state.person === state.absent) return 'O observador está ausente e o passado não foi registrado.';
  const current = observerSeesBox(state.person, state)
    ? 'A caixa está no campo de visão.'
    : 'A divisória cobre a caixa nesta posição.';
  const seen = state.seen.includes(state.person) ? ' Há registro de visão anterior.' : '';
  const heard = state.heard.includes(state.person) ? ' Há um relato registrado.' : '';
  return current + seen + heard;
}

function questionText(): string {
  const name = NAMES[state.person];
  const kind = state.free ? 'now' : EXHIBITS[state.index].kind;
  if (kind === 'before') return `Que evidência existe de antes para ${name}?`;
  if (kind === 'heard') return `Que evidência foi registrada para ${name}?`;
  return `O que ${name} consegue ver agora?`;
}

function rememberSeen(): void {
  ([0, 1, 2] as PersonId[]).forEach((p) => {
    if (observerSeesBox(p, state) && !state.seen.includes(p)) state.seen.push(p);
  });
}

function renderChoices(): void {
  const choicesEl = get('choices');
  const options = getChoices(state).map(([_key, label, correct], i) => {
    const btn = document.createElement('button');
    btn.id = `ans-${i + 1}`;
    btn.textContent = label;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      const intended = state.free || state.person === EXHIBITS[state.index].person;
      state.accepted = Boolean(correct && intended);
      if (state.accepted && !state.free) state.answers[state.index] = [label, evidenceText()];
      get('result-msg').textContent =
        (state.accepted ? 'Registrado. ' : correct ? 'Compare também com o observador desta vitrine. ' : 'Confira a evidência. ') +
        evidenceText();
      for (const opt of Array.from(choicesEl.children)) opt.setAttribute('aria-pressed', String(opt === btn));
      (get('next') as HTMLButtonElement).disabled = state.free || !state.accepted;
      audio.playClick(state.accepted ? 520 : 300, 0.04);
    });
    return btn;
  });
  choicesEl.replaceChildren(...options);
}

function updateUI(message = ''): void {
  const present = state.person !== state.absent;
  sceneHandle?.syncState(state);
  get('progress').textContent = state.free ? 'VITRINE LIVRE' : `VITRINE ${state.index + 1} DE ${EXHIBITS.length}`;
  get('brief').textContent = state.free
    ? 'Mude a caixa e a divisória. Compare o que cada observador consegue ver.'
    : `Observe ${NAMES[EXHIBITS[state.index].person]}. ${EXHIBITS[state.index].hint}`;
  get('view-label').textContent = state.pov ? `Visão de ${NAMES[state.person]}` : 'Vista da galeria';
  get('q-text').textContent = questionText();
  get('btn-pov').textContent = state.pov ? 'Voltar à vista da galeria' : 'Ver pelos olhos do observador';
  get('btn-pov').setAttribute('aria-pressed', String(state.pov));
  (get('btn-pov') as HTMLButtonElement).disabled = !present;
  (get('tell') as HTMLButtonElement).disabled = !present || state.heard.includes(state.person);
  (get('move-box') as HTMLButtonElement).disabled = false;
  (get('sl-divider') as HTMLInputElement).disabled = false;
  (get('sl-divider') as HTMLInputElement).value = String(Math.round(state.divider / 0.008));
  get('lbl-divider').textContent = state.divider < -0.08 ? 'Esquerda' : state.divider > 0.08 ? 'Direita' : 'Centro';
  get('result-msg').textContent = message || (present ? 'Selecione uma resposta para conferir a evidência.' : 'O observador não está presente.');
  get('mode').textContent = state.free ? 'Voltar às vitrines' : 'Explorar livremente';
  get('next').textContent = state.index === EXHIBITS.length - 1 ? 'Rever evidências' : 'Próxima vitrine';
  (get('next') as HTMLButtonElement).disabled = state.free || !state.accepted;

  document.querySelectorAll('[data-person]').forEach((btn) => {
    const b = btn as HTMLButtonElement;
    b.disabled = false;
    b.setAttribute('aria-pressed', String(Number(b.dataset.person) === state.person));
  });
  renderChoices();
}

function showReview(): void {
  state.review = true;
  get('progress').textContent = 'REVISÃO';
  get('brief').textContent = 'As escolhas que você verificou nas seis vitrines.';
  get('q-text').textContent = 'Evidências registradas';
  get('choices').replaceChildren(
    ...state.answers.map(([choice, detail], i) => {
      const p = document.createElement('p');
      p.textContent = `${i + 1}. ${choice}. ${detail}`;
      return p;
    })
  );
  document.querySelectorAll('[data-person], #btn-pov, #move-box, #tell, #sl-divider').forEach((el) => {
    (el as HTMLButtonElement).disabled = true;
  });
  get('result-msg').textContent = 'Explore a vitrine livre ou percorra a coleção de novo.';
  (get('next') as HTMLButtonElement).disabled = false;
  get('next').textContent = 'Recomeçar';
}

function selectPerson(p: PersonId): void {
  if (!state.review && p !== state.person) {
    state.person = p;
    state.pov = false;
    state.accepted = false;
    updateUI();
  }
}

async function init(): Promise<void> {
  try {
    sceneHandle = await MuseuScene.create(get('canvas-container'), selectPerson);
  } catch (err) {
    console.warn('Vitrine 3D indisponível:', err);
    get('scene-status').textContent = 'Vitrine 3D indisponível. Compare as evidências pelo painel.';
    get('scene-status').hidden = false;
  }

  document.querySelectorAll('[data-person]').forEach((btn) => {
    btn.addEventListener('click', () => selectPerson(Number((btn as HTMLElement).dataset.person) as PersonId));
  });
  get('btn-pov').addEventListener('click', () => {
    state.pov = !state.pov;
    updateUI();
  });
  get('sl-divider').addEventListener('input', (ev) => {
    rememberSeen();
    state.divider = Number((ev.target as HTMLInputElement).value) * 0.008;
    state.accepted = false;
    updateUI();
  });
  get('move-box').addEventListener('click', () => {
    rememberSeen();
    state.boxX = state.boxX < 0 ? 0.43 : -0.43;
    state.accepted = false;
    updateUI('A caixa mudou de lado. O que foi visto antes fica registrado.');
    audio.playClick(420, 0.04);
  });
  get('tell').addEventListener('click', () => {
    if (!state.heard.includes(state.person)) state.heard.push(state.person);
    state.accepted = false;
    updateUI(`${NAMES[state.person]} recebeu um relato sobre a caixa.`);
    audio.playChime(500, 0.6);
  });
  get('mode').addEventListener('click', () => {
    if (state.free) state = loadExhibitState(guidedIndex, false, state);
    else {
      guidedIndex = state.review ? 0 : state.index;
      state = loadExhibitState(state.index, true, state);
    }
    updateUI();
  });
  get('next').addEventListener('click', () => {
    if (state.review) state = loadExhibitState(0, false, { muted: state.muted, quality: state.quality, answers: [] });
    else if (state.index === EXHIBITS.length - 1) {
      showReview();
      return;
    } else state = loadExhibitState(state.index + 1, false, state);
    updateUI();
  });
  document.addEventListener('keydown', (ev) => {
    if (!state.review && ev.key === 'Escape' && state.pov) get('btn-pov').click();
  });

  const detach = attachBridgeLifecycle({
    appId: '13-museu-dos-pontos-de-vista',
    onPause: () => { state.paused = true; audio.setMuted(true); },
    onResume: () => { state.paused = false; audio.setMuted(state.muted); },
    onMute: (m) => { state.muted = m; audio.setMuted(m); },
    onQuality: (q) => {
      const ql = q.toUpperCase() as QualityLevel;
      state.quality = ql;
      sceneHandle?.setQuality(ql);
    },
    onReset: () => {
      state = loadExhibitState(0, false, { muted: state.muted, quality: state.quality, answers: [] });
      updateUI();
    },
    onDispose: () => {
      detach();
      sceneHandle?.dispose();
      audio.dispose();
    },
  });

  updateUI();
}

void init();
