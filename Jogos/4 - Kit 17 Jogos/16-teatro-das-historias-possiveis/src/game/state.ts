export type ActorId = 'fox' | 'hare' | 'owl' | 'bear' | 'bird';
export type BackdropId = 'forest' | 'coast' | 'village';
export type LightId = 'amber' | 'daylight' | 'moonlight';
export type PoseId = 'chegar' | 'cumprimentar' | 'ajudar' | 'caminho' | 'esquerda' | 'direita' | 'olhar' | 'esperar' | 'sair';

export const CAST: Record<ActorId, { name: string; x: number; y: number; face: number; color: number }> = {
  fox: { name: 'Raposa', x: -0.95, y: 0.9, face: 1, color: 0xc26538 },
  hare: { name: 'Lebre', x: 0.95, y: 0.9, face: -1, color: 0xd6bfa2 },
  owl: { name: 'Coruja', x: -1.4, y: 1.35, face: 1, color: 0x7f634c },
  bear: { name: 'Urso', x: 1.35, y: 0.9, face: -1, color: 0x624531 },
  bird: { name: 'Pássaro', x: 0.0, y: 1.55, face: 1, color: 0x4b7f8c },
};

export const ACTOR_IDS = Object.keys(CAST) as ActorId[];
export const ACT_TITLES = ['Início', 'Meio', 'Fim', 'Cena 4', 'Cena 5', 'Cena 6'];

export interface ActorState {
  x: number;
  y: number;
  face: number;
  shown: boolean;
  pose: PoseId;
}

export interface WorldState {
  backdrop: BackdropId;
  light: LightId;
  actors: Record<ActorId, ActorState>;
}

export interface ActRecord {
  world: WorldState;
  narration: string;
  duration: number;
}

export interface TeatroState {
  version: string;
  acts: ActRecord[];
  index: number;
  selected: ActorId;
  paused: boolean;
  muted: boolean;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
}

export function createDefaultWorld(): WorldState {
  const actors = {} as Record<ActorId, ActorState>;
  ACTOR_IDS.forEach((id, i) => {
    const c = CAST[id];
    actors[id] = { x: c.x, y: c.y, face: c.face, shown: i < 2, pose: 'esperar' };
  });
  return { backdrop: 'forest', light: 'amber', actors };
}

export function createAct(world: WorldState = createDefaultWorld(), narration = ''): ActRecord {
  return { world: structuredClone(world), narration, duration: 0 };
}

export function createInitialState(): TeatroState {
  return {
    version: '2.0.0',
    acts: [createAct(), createAct(), createAct()],
    index: 0,
    selected: 'fox',
    paused: false,
    muted: false,
    quality: 'AUTO',
  };
}

export function applyActorCommand(world: WorldState, actorId: ActorId, action: PoseId): WorldState {
  const next = structuredClone(world);
  const a = next.actors[actorId];
  if (!a.shown && action !== 'chegar') return world;
  a.pose = action;
  if (action === 'chegar') {
    a.shown = true;
    a.x = a.x < 0 ? -0.65 : 0.65;
  } else if (action === 'caminho') {
    a.face *= -1;
    a.x = Math.max(-1.93, Math.min(1.93, a.x + a.face * 0.48));
  } else if (action === 'sair') {
    a.face = a.x < 0 ? -1 : 1;
    a.x = a.face * 1.91;
  } else if (action === 'esquerda' || action === 'direita') {
    a.face = action === 'esquerda' ? -1 : 1;
    a.x = Math.max(-1.93, Math.min(1.93, a.x + a.face * 0.33));
  }
  return next;
}

export function addOrBranchAct(state: TeatroState, duplicateCurrent: boolean): TeatroState {
  if (state.acts.length >= 6) return state;
  const source = duplicateCurrent ? state.acts[state.index] : createAct();
  const nextActs = [...state.acts];
  nextActs.splice(state.index + 1, 0, createAct(source.world, source.narration));
  return { ...state, acts: nextActs, index: state.index + 1 };
}

export function resetCurrentActIsolated(state: TeatroState): TeatroState {
  const nextActs = [...state.acts];
  nextActs[state.index] = createAct();
  return { ...state, acts: nextActs };
}
