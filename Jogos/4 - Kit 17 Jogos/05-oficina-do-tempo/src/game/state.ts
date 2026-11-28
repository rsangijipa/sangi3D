export type TaskId = 1 | 2 | 3 | 4;

export interface TaskStepRecord {
  item: string;
  atSec: number;
}

export interface OficinaTempoState {
  version: string;
  selectedTask: TaskId;
  isRunning: boolean;
  estimateSec: number;
  elapsedSec: number;
  itemsPacked: number;
  showDigital: boolean;
  completed: boolean;
  muted: boolean;
  pausedByBridge: boolean;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
  steps: TaskStepRecord[];
}

export const TASK_DEFINITIONS: Record<TaskId, { name: string; items: number[]; destination: string }> = {
  1: { name: 'Organizar Mochila', items: [0, 1, 2, 3], destination: 'mochila' },
  2: { name: 'Separar Materiais', items: [1, 2, 3], destination: 'bandeja' },
  3: { name: 'Arrumar Mesa', items: [2, 1, 0], destination: 'borda da mesa' },
  4: { name: 'Guardar Cadernos', items: [0, 3, 1], destination: 'pilha' },
};

export function createInitialState(): OficinaTempoState {
  return {
    version: '2.0.0',
    selectedTask: 1,
    isRunning: false,
    estimateSec: 180,
    elapsedSec: 0,
    itemsPacked: 0,
    showDigital: false,
    completed: false,
    muted: false,
    pausedByBridge: false,
    quality: 'AUTO',
    steps: [],
  };
}

export type OficinaAction =
  | { type: 'SELECT_TASK'; taskId: TaskId }
  | { type: 'ADJUST_ESTIMATE'; deltaSec: number }
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'TICK'; deltaSec: number }
  | { type: 'RECORD_ITEM'; itemName: string }
  | { type: 'COMPLETE' }
  | { type: 'TOGGLE_CLOCK_MODE' }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'SET_BRIDGE_PAUSED'; paused: boolean }
  | { type: 'SET_QUALITY'; quality: OficinaTempoState['quality'] }
  | { type: 'RESET' };

export function oficinaReducer(state: OficinaTempoState, action: OficinaAction): OficinaTempoState {
  switch (action.type) {
    case 'SELECT_TASK':
      return {
        ...state,
        selectedTask: action.taskId,
        isRunning: false,
        elapsedSec: 0,
        itemsPacked: 0,
        completed: false,
        steps: [],
      };
    case 'ADJUST_ESTIMATE':
      return {
        ...state,
        estimateSec: Math.max(30, Math.min(3600, state.estimateSec + action.deltaSec)),
      };
    case 'START':
      if (state.completed || state.pausedByBridge) return state;
      return { ...state, isRunning: true };
    case 'PAUSE':
      return { ...state, isRunning: false };
    case 'TICK':
      if (!state.isRunning || state.pausedByBridge || action.deltaSec <= 0) return state;
      return { ...state, elapsedSec: state.elapsedSec + action.deltaSec };
    case 'RECORD_ITEM':
      if (!state.isRunning || state.completed) return state;
      return {
        ...state,
        itemsPacked: state.itemsPacked + 1,
        steps: [...state.steps, { item: action.itemName, atSec: state.elapsedSec }],
      };
    case 'COMPLETE':
      return { ...state, isRunning: false, completed: true };
    case 'TOGGLE_CLOCK_MODE':
      return { ...state, showDigital: !state.showDigital };
    case 'SET_MUTED':
      return { ...state, muted: action.muted };
    case 'SET_BRIDGE_PAUSED':
      return { ...state, pausedByBridge: action.paused, isRunning: action.paused ? false : state.isRunning };
    case 'SET_QUALITY':
      return { ...state, quality: action.quality };
    case 'RESET':
      return {
        ...createInitialState(),
        selectedTask: state.selectedTask,
        estimateSec: state.estimateSec,
        showDigital: state.showDigital,
        muted: state.muted,
        quality: state.quality,
      };
  }
}

export function formatTimeMMSS(seconds: number): string {
  const whole = Math.floor(Math.max(0, seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}
