export type TowerPhase = 'awaiting' | 'ready' | 'releasing' | 'rolling' | 'caught';

export interface TowerState {
  version: string;
  seed: number;
  fsm: TowerPhase;
  round: number;
  maxRounds: number;
  waited: number;
  released: number;
  early: number;
  paused: boolean;
  muted: boolean;
  remaining: number;
  progress: number;
  speed: number;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
}

export function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

export function computeWaitSeconds(seed: number): { next: number; waitSec: number } {
  const next = nextSeed(seed);
  return { next, waitSec: 1.35 + (next / 4294967296) * 2.45 };
}

export function createInitialState(seed = 1103): TowerState {
  const { next, waitSec } = computeWaitSeconds(seed);
  return {
    version: '2.0.0',
    seed: next,
    fsm: 'awaiting',
    round: 1,
    maxRounds: 5,
    waited: 0,
    released: 0,
    early: 0,
    paused: false,
    muted: false,
    remaining: waitSec,
    progress: 0,
    speed: 0,
    quality: 'AUTO',
  };
}

export type TowerAction =
  | { type: 'ATTEMPT_RELEASE' }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'SET_QUALITY'; quality: TowerState['quality'] }
  | { type: 'SIGNAL_READY' }
  | { type: 'START_ROLLING' }
  | { type: 'FINISH_ROLLING' }
  | { type: 'NEXT_ROUND' }
  | { type: 'RESET' };

export function towerReducer(state: TowerState, action: TowerAction): TowerState {
  switch (action.type) {
    case 'ATTEMPT_RELEASE': {
      if (state.paused) return state;
      if (state.fsm === 'awaiting') {
        return { ...state, early: state.early + 1 };
      }
      if (state.fsm === 'ready') {
        return {
          ...state,
          fsm: 'releasing',
          remaining: 0.27,
          released: state.released + 1,
        };
      }
      return state;
    }
    case 'SIGNAL_READY':
      if (state.fsm !== 'awaiting') return state;
      return { ...state, fsm: 'ready', waited: state.waited + 1, remaining: 0 };
    case 'START_ROLLING':
      if (state.fsm !== 'releasing') return state;
      return { ...state, fsm: 'rolling', speed: 0.65, remaining: 0 };
    case 'FINISH_ROLLING':
      if (state.fsm !== 'rolling') return state;
      return { ...state, fsm: 'caught', progress: 1, remaining: 1.1 };
    case 'NEXT_ROUND': {
      const { next, waitSec } = computeWaitSeconds(state.seed);
      return {
        ...state,
        seed: next,
        fsm: 'awaiting',
        round: (state.round % state.maxRounds) + 1,
        remaining: waitSec,
        progress: 0,
        speed: 0,
      };
    }
    case 'TOGGLE_PAUSE':
      return { ...state, paused: !state.paused };
    case 'SET_PAUSED':
      return { ...state, paused: action.paused };
    case 'SET_MUTED':
      return { ...state, muted: action.muted };
    case 'SET_QUALITY':
      return { ...state, quality: action.quality };
    case 'RESET':
      return { ...createInitialState(1103), muted: state.muted, quality: state.quality };
  }
}
