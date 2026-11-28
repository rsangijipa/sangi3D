export type ToneId = 'suave' | 'firme';
export type GestureId = 'neutral' | 'open' | 'step';

export interface SituationDef {
  name: string;
  prompt: string;
  soft: [string, string];
  firm: [string, string];
}

export const SITUATIONS: SituationDef[] = [
  { name: 'Pedir espaço', prompt: 'A outra pessoa chegou mais perto.', soft: ['Preciso de um pouco mais de espaço.', 'Podemos conversar um pouco mais afastados?'], firm: ['Por favor, dê um passo para trás.', 'Quero ficar aqui com mais espaço.'] },
  { name: 'Encerrar uma conversa', prompt: 'A outra pessoa quer continuar conversando.', soft: ['Prefiro parar por aqui por enquanto.', 'Podemos continuar outro dia?'], firm: ['Preciso encerrar a conversa agora.', 'Vou sair da conversa agora.'] },
  { name: 'Recusar um empréstimo', prompt: 'A outra pessoa pede seu objeto emprestado.', soft: ['Hoje prefiro ficar com meu material.', 'Você pode procurar outro para usar?'], firm: ['Não vou emprestar esse objeto.', 'Quero que ele fique comigo.'] },
  { name: 'Pedir uma pausa no barulho', prompt: 'Há bastante barulho na sala.', soft: ['Vou lá fora respirar um pouco.', 'Podemos ir para um lugar mais tranquilo?'], firm: ['Preciso de silêncio agora.', 'Vou fazer uma pausa em outro lugar.'] },
  { name: 'Recusar um convite', prompt: 'A outra pessoa convida você para participar.', soft: ['Agradeço o convite, mas vou ficar aqui.', 'Hoje prefiro só observar.'], firm: ['Não vou participar agora.', 'Minha escolha é ficar de fora.'] },
  { name: 'Recusar um abraço', prompt: 'A outra pessoa pergunta se pode abraçar você.', soft: ['Hoje prefiro cumprimentar com a mão.', 'Podemos só dar oi?'], firm: ['Prefiro que você não me abrace.', 'Não quero um abraço agora.'] },
];

export interface EstudioLimitesState {
  version: string;
  situation: number;
  tone: ToneId;
  choice: number;
  customText: string;
  distance: number; // 1..5
  turn: number;
  level: number;    // 1..3
  curtain: boolean;
  lateral: boolean;
  gesture: GestureId;
  cue: number;
  paused: boolean;
  muted: boolean;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
}

export function createInitialState(): EstudioLimitesState {
  return {
    version: '2.0.0',
    situation: 0,
    tone: 'suave',
    choice: 0,
    customText: '',
    distance: 3,
    turn: 0,
    level: 1,
    curtain: false,
    lateral: false,
    gesture: 'neutral',
    cue: 0,
    paused: false,
    muted: false,
    quality: 'AUTO',
  };
}

export function getSelectedPhrase(state: EstudioLimitesState): string {
  const sit = SITUATIONS[state.situation] ?? SITUATIONS[0];
  const list = state.tone === 'suave' ? sit.soft : sit.firm;
  if (state.choice < 2) return list[state.choice];
  if (state.choice === 2) return state.customText.trim();
  if (state.choice === 3) return 'Pedir ajuda ou buscar companhia.';
  return 'Escolho não responder.';
}

export type LimitesAction =
  | { type: 'SET_SITUATION'; index: number }
  | { type: 'SET_TONE'; tone: ToneId }
  | { type: 'SET_CHOICE'; choice: number }
  | { type: 'SET_CUSTOM_TEXT'; text: string }
  | { type: 'ADJUST_DISTANCE'; delta: number }
  | { type: 'SET_GESTURE'; gesture: GestureId }
  | { type: 'SET_LEVEL'; level: number }
  | { type: 'TOGGLE_CAMERA' }
  | { type: 'SET_CURTAIN'; closed: boolean }
  | { type: 'REHEARSE' }
  | { type: 'REPEAT' }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'SET_QUALITY'; quality: EstudioLimitesState['quality'] }
  | { type: 'RESET' };

export function limitesReducer(state: EstudioLimitesState, action: LimitesAction): EstudioLimitesState {
  switch (action.type) {
    case 'SET_SITUATION':
      return { ...state, situation: action.index, choice: 0, turn: 0, cue: 0 };
    case 'SET_TONE':
      return { ...state, tone: action.tone, cue: 0 };
    case 'SET_CHOICE':
      return { ...state, choice: action.choice, cue: 0 };
    case 'SET_CUSTOM_TEXT':
      return { ...state, customText: action.text.slice(0, 180), cue: 0 };
    case 'ADJUST_DISTANCE':
      return { ...state, distance: Math.max(1, Math.min(5, state.distance + action.delta)) };
    case 'SET_GESTURE':
      return { ...state, gesture: action.gesture };
    case 'SET_LEVEL':
      return { ...state, level: Math.max(1, Math.min(3, action.level)), turn: 0, cue: 0 };
    case 'TOGGLE_CAMERA':
      return { ...state, lateral: !state.lateral };
    case 'SET_CURTAIN':
      return { ...state, curtain: action.closed, cue: 0 };
    case 'REHEARSE': {
      if (state.curtain || !getSelectedPhrase(state)) return state;
      const nextTurn = state.turn + 1 < state.level && state.choice < 3 ? state.turn + 1 : 0;
      return { ...state, cue: 1, turn: nextTurn };
    }
    case 'REPEAT':
      return { ...state, turn: 0, cue: 0 };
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
