// Escola do Artesão (GDD §10): 15 modules from data/school.json with reading,
// 3D demonstration (avatar walks the stations with subtitles and optional
// narration), identification activities, quizzes and a learning record.
import school from '../../data/school.json';
import { G as GState } from '../core/state.js';
import { getVolume } from '../audio/Sound';
import { demoJobs } from '../gameplay/garden.js';

const G = GState as any;

export interface QuizItem { q: string; o: string[]; a: number }
export interface DemoStep { station: string; dur: number; text: string }
export interface Module {
  id: string;
  title: string;
  summary: string;
  sections: string[];
  materials?: string[];
  demo?: DemoStep[];
  practice?: { kind: 'identify'; category: string } | { kind: 'batch'; recipe: string };
  quiz: QuizItem[];
}

export const MODULES = school.modules as unknown as Module[];
export const SCHOOL_NOTE = school.notes;

/** Aromatic family of each ingredient (bases excluded). Used by activities and the recipe book. */
export const NOTES: Record<string, string[]> = {
  floral: ['Lavanda', 'Rosa', 'Jasmim', 'Camomila', 'Calêndula', 'Hibisco'],
  herbal: ['Alecrim', 'Hortelã', 'Sálvia branca', 'Eucalipto', 'Manjericão', 'Louro', 'Arruda', 'Tomilho', 'Capim-limão', 'Chá verde', 'Chá preto', 'Erva-doce', 'Funcho', 'Patchouli', 'Vetiver', 'Alho'],
  cítrico: ['Casca de laranja', 'Casca de limão', 'Casca de maçã', 'Casca de banana'],
  especiado: ['Canela', 'Cravo', 'Noz-moscada', 'Anis-estrelado', 'Cardamomo', 'Gengibre', 'Baunilha', 'Cacau', 'Mel em pó'],
  resinoso: ['Benjoim', 'Olíbano', 'Mirra', 'Breu branco'],
  amadeirado: ['Sândalo', 'Cedro'],
};

export function familyOf(ingredient: string): string | null {
  for (const [k, list] of Object.entries(NOTES)) if (list.includes(ingredient)) return k;
  return null;
}

// ---- progress ---------------------------------------------------------------

interface SchoolState {
  practices?: Array<{ id: string; recipe: number; quality: number; day: number; at: number }>;
  done: Record<string, number>; // module id -> best quiz score (0..100)
  log: Array<{ id: string; score: number; day: number; at: number }>;
}

export function school_(): SchoolState {
  const S = G.S;
  if (!S.school) {
    S.school = { done: {}, log: [] } as SchoolState;
    // Migrate the 8 old lessons (safety + 7 stages) to the matching modules.
    const map = ['m05', 'm06', 'm08', 'm08', 'm09', 'm10', 'm11', 'm11'];
    for (const [i, id] of map.entries()) if (S.lessons?.[i]) S.school.done[id] = Math.max(S.school.done[id] ?? 0, 100);
  }
  return S.school;
}

export function progress(): { done: number; total: number } {
  return { done: Object.keys(school_().done).length, total: MODULES.length };
}

export function isDone(id: string): boolean {
  return id in school_().done;
}

/** Record a finished quiz; first completion pays XP and coins. */
export function completeModule(id: string, score: number): { first: boolean } {
  const s = school_();
  const first = !(id in s.done);
  s.done[id] = Math.max(s.done[id] ?? 0, score);
  s.log.unshift({ id, score, day: G.S.day, at: Date.now() });
  if (first) {
    G.S.xp += 15;
    G.S.money += 8;
  }
  return { first };
}

export const certified = () => progress().done >= MODULES.length;

// ---- 3D demonstration ------------------------------------------------------

const YAW: Record<string, number> = { cabinet: 0.2, mortar: 0.65, table: 0.65, rack: -0.45, test: 0.95, garden: 0.3, counter: 0.75 };
let subtitleTimer: ReturnType<typeof setInterval> | null = null;
let lastText = '';

function speak(text: string) {
  if (!G.sound || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pt-BR';
  u.volume = getVolume();
  u.rate = 1.02;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/** Queue the module's demo for the avatar; subtitles follow the current step. */
export function runDemo(m: Module, onEnd?: () => void): void {
  if (!m.demo?.length) return;
  stopDemo();
  m.demo.forEach((s, i) => {
    demoJobs.push({
      station: s.station, dur: s.dur, t: 0, label: 'Demonstração', text: s.text,
      fn: () => {
        if (i === m.demo!.length - 1) {
          G.targetZoom = 1;
          onEnd?.();
        }
      }
    });
  });
  G.targetZoom = 1.5;
  const sub = document.getElementById('subtitle')!;
  if (subtitleTimer) clearInterval(subtitleTimer);
  subtitleTimer = setInterval(() => {
    const j: any = demoJobs[0];
    const text = j?.text ?? '';
    if (text !== lastText) {
      lastText = text;
      sub.textContent = text;
      sub.hidden = !text;
      if (text) {
        G.targetYaw = YAW[j.station] ?? G.targetYaw;
        speak(text);
      }
    }
    if (!j) {
      clearInterval(subtitleTimer!);
      subtitleTimer = null;
    }
  }, 150);
}

export function stopDemo(): void {
  demoJobs.length = 0;
  if (subtitleTimer) clearInterval(subtitleTimer);
  subtitleTimer = null;
  lastText = '';
  const subtitle = document.getElementById('subtitle');
  if (subtitle) {
    subtitle.hidden = true;
    subtitle.textContent = '';
  }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
