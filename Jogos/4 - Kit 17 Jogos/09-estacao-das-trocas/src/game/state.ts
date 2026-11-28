export type CarId = 'green' | 'blue' | 'clay';
export type RuleKey = 'destination' | 'color' | 'shape';

export interface RouteInfo {
  id: CarId;
  color: string;
  shape: string;
  title: string;
  tint: number;
}

export interface TicketInfo {
  id: string;
  dest: string;
  color: number;
  shape: number;
  destination: number;
}

export const RULES: Array<{ id: RuleKey; title: string; desc: string }> = [
  { id: 'destination', title: 'Regra 1: Destino do Bilhete', desc: 'Embarque conforme a cidade de destino indicada no bilhete.' },
  { id: 'color', title: 'Regra 2: Cor do Selo', desc: 'Atenção à mudança de regra: embarque pela cor do selo do bilhete.' },
  { id: 'shape', title: 'Regra 3: Formato Geométrico', desc: 'Atenção à mudança de regra: triângulo = montanha, círculo = praia, quadrado = cidade.' },
];

export const ROUTES: RouteInfo[] = [
  { id: 'green', color: 'Verde', shape: 'Triângulo', title: 'Montanha', tint: 0x516440 },
  { id: 'blue', color: 'Azul', shape: 'Círculo', title: 'Praia', tint: 0x4d7080 },
  { id: 'clay', color: 'Terracota', shape: 'Quadrado', title: 'Cidade', tint: 0xad674e },
];

const DEST_NAMES = [
  ['Montanha Verde', 'Serra Alta'],
  ['Praia Azul', 'Porto Ensolarado'],
  ['Cidade Antiga', 'Vila da Estação'],
];

export const TICKETS: TicketInfo[] = Array.from({ length: 18 }, (_, i) => {
  const round = Math.floor(i / 6);
  const destination = i % 3;
  const color = (destination + (round === 0 && i < 3 ? 0 : 1)) % 3;
  const shape = (destination + (round === 2 ? 2 : 0)) % 3;
  return {
    id: `#${String(i + 1).padStart(2, '0')}`,
    dest: DEST_NAMES[destination][Math.floor(i / 3) % 2],
    color,
    shape,
    destination,
  };
});

export interface EstacaoState {
  version: string;
  ruleIndex: number;
  ticketIndex: number;
  selectedCar: CarId | null;
  isBoarding: boolean;
  transitionPending: boolean;
  finished: boolean;
  boarded: number;
  skipped: number;
  paused: boolean;
  muted: boolean;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
}

export function createInitialState(): EstacaoState {
  return {
    version: '2.0.0',
    ruleIndex: 0,
    ticketIndex: 0,
    selectedCar: null,
    isBoarding: false,
    transitionPending: false,
    finished: false,
    boarded: 0,
    skipped: 0,
    paused: false,
    muted: false,
    quality: 'AUTO',
  };
}

export type EstacaoAction =
  | { type: 'SELECT_CAR'; carId: CarId }
  | { type: 'START_BOARDING' }
  | { type: 'COMPLETE_BOARDING' }
  | { type: 'SKIP_TICKET' }
  | { type: 'CONTINUE_RULE' }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'SET_QUALITY'; quality: EstacaoState['quality'] }
  | { type: 'RESTART' };

export function getExpectedCar(state: EstacaoState): CarId {
  const rule = RULES[state.ruleIndex];
  const ticket = TICKETS[state.ticketIndex];
  return ROUTES[ticket[rule.id]].id;
}

function advanceTicket(state: EstacaoState): EstacaoState {
  if (state.ticketIndex >= TICKETS.length - 1) {
    return { ...state, selectedCar: null, isBoarding: false, finished: true };
  }
  const nextIndex = state.ticketIndex + 1;
  const nextRule = Math.floor(nextIndex / 6);
  return {
    ...state,
    selectedCar: null,
    isBoarding: false,
    ticketIndex: nextIndex,
    transitionPending: nextRule !== state.ruleIndex,
    ruleIndex: nextRule,
  };
}

export function estacaoReducer(state: EstacaoState, action: EstacaoAction): EstacaoState {
  switch (action.type) {
    case 'SELECT_CAR':
      if (state.isBoarding || state.transitionPending || state.finished) return state;
      return { ...state, selectedCar: action.carId };
    case 'START_BOARDING':
      if (state.isBoarding || state.transitionPending || state.finished || !state.selectedCar) return state;
      return { ...state, isBoarding: true };
    case 'COMPLETE_BOARDING':
      if (!state.isBoarding) return state;
      return advanceTicket({ ...state, boarded: state.boarded + 1 });
    case 'SKIP_TICKET':
      if (state.isBoarding || state.transitionPending || state.finished) return state;
      return advanceTicket({ ...state, skipped: state.skipped + 1 });
    case 'CONTINUE_RULE':
      return { ...state, transitionPending: false };
    case 'SET_PAUSED':
      return { ...state, paused: action.paused };
    case 'SET_MUTED':
      return { ...state, muted: action.muted };
    case 'SET_QUALITY':
      return { ...state, quality: action.quality };
    case 'RESTART':
      return { ...createInitialState(), muted: state.muted, quality: state.quality };
  }
}
