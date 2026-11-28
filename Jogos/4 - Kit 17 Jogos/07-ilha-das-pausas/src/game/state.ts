export type SpotId = 1 | 2 | 3 | 4 | 5;

export interface IlhaPausasState {
  version: string;
  activeSpot: SpotId;
  breathing: boolean;
  breathingTime: number;
  stackedStones: number;
  maxStones: number;
  drawColor: string;
  paused: boolean;
  muted: boolean;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
}

export const SPOT_GUIDANCE: Record<SpotId, string> = {
  1: 'Comece quando quiser ou observe apenas a luz.',
  2: 'Desenhe na folha. Seus traços aparecem na mesa.',
  3: 'Observe o mar ou empilhe as pedras ao seu ritmo.',
  4: 'Uma pausa em silêncio junto à janela acesa.',
  5: 'Observe a rede entre as árvores.',
};

export function createInitialState(): IlhaPausasState {
  return {
    version: '2.0.0',
    activeSpot: 1,
    breathing: false,
    breathingTime: 0,
    stackedStones: 0,
    maxStones: 4,
    drawColor: '#254533',
    paused: false,
    muted: false,
    quality: 'AUTO',
  };
}

export type IlhaAction =
  | { type: 'SELECT_SPOT'; spotId: SpotId }
  | { type: 'TOGGLE_BREATHING' }
  | { type: 'TICK_BREATHING'; deltaSec: number }
  | { type: 'STACK_STONE' }
  | { type: 'RESET_STONES' }
  | { type: 'SET_DRAW_COLOR'; color: string }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'SET_QUALITY'; quality: IlhaPausasState['quality'] }
  | { type: 'RESET' };

export function ilhaReducer(state: IlhaPausasState, action: IlhaAction): IlhaPausasState {
  switch (action.type) {
    case 'SELECT_SPOT':
      return { ...state, activeSpot: action.spotId, breathing: false, breathingTime: 0 };
    case 'TOGGLE_BREATHING':
      return { ...state, breathing: !state.breathing, breathingTime: 0 };
    case 'TICK_BREATHING':
      if (!state.breathing || state.paused || action.deltaSec <= 0) return state;
      return { ...state, breathingTime: state.breathingTime + action.deltaSec };
    case 'STACK_STONE':
      if (state.stackedStones >= state.maxStones) return state;
      return { ...state, stackedStones: state.stackedStones + 1 };
    case 'RESET_STONES':
      return { ...state, stackedStones: 0 };
    case 'SET_DRAW_COLOR':
      return { ...state, drawColor: action.color };
    case 'SET_PAUSED':
      return { ...state, paused: action.paused };
    case 'SET_MUTED':
      return { ...state, muted: action.muted };
    case 'SET_QUALITY':
      return { ...state, quality: action.quality };
    case 'RESET':
      return { ...createInitialState(), muted: state.muted, quality: state.quality };
  }
}

export function getBreathPhase(breathingTime: number): { inhale: boolean; intensity: number } {
  const phase = ((breathingTime % 8) + 8) % 8;
  return {
    inhale: phase < 4,
    intensity: 0.5 - 0.5 * Math.cos((phase * Math.PI) / 4),
  };
}
