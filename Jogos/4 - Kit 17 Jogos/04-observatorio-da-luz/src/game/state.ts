export type ChannelId = 'A' | 'B' | 'BOTH';
export type AtmospherePreset = 'dawn' | 'sunset' | 'diffuse' | 'night';
export type PreferenceChoice = 'A' | 'B' | 'AMBAS' | 'NENHUMA' | null;

export interface PanelSettings {
  intensity: number; // 0..100
  warmth: number;    // 2200..6500 K
  angle: number;     // -25..25 deg
  blinds: number;    // 0..75 deg
}

export interface ObservatorioState {
  version: string;
  mode: 'free' | 'guided';
  paused: boolean;
  muted: boolean;
  reducedBrightness: boolean;
  channel: ChannelId;
  A: PanelSettings;
  B: PanelSettings;
  preset: AtmospherePreset;
  prismActive: boolean;
  preference: PreferenceChoice;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
  interactions: number;
}

export function createInitialState(): ObservatorioState {
  return {
    version: '2.0.0',
    mode: 'free',
    paused: false,
    muted: false,
    reducedBrightness: false,
    channel: 'A',
    A: { intensity: 75, warmth: 3800, angle: 0, blinds: 45 },
    B: { intensity: 60, warmth: 2700, angle: 0, blinds: 45 },
    preset: 'sunset',
    prismActive: true,
    preference: null,
    quality: 'AUTO',
    interactions: 0,
  };
}

export type ObservatorioAction =
  | { type: 'SELECT_CHANNEL'; channel: ChannelId }
  | { type: 'UPDATE_SETTING'; key: keyof PanelSettings; value: number }
  | { type: 'APPLY_PRESET'; preset: AtmospherePreset }
  | { type: 'TOGGLE_PRISM' }
  | { type: 'TOGGLE_BRIGHTNESS' }
  | { type: 'SET_PREFERENCE'; preference: PreferenceChoice }
  | { type: 'SET_MODE'; mode: 'free' | 'guided' }
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'SET_QUALITY'; quality: ObservatorioState['quality'] }
  | { type: 'RESET' };

function clampSetting(key: keyof PanelSettings, value: number): number {
  if (!Number.isFinite(value)) return 0;
  switch (key) {
    case 'intensity': return Math.max(0, Math.min(100, Math.round(value)));
    case 'warmth': return Math.max(2200, Math.min(6500, Math.round(value)));
    case 'angle': return Math.max(-25, Math.min(25, Math.round(value)));
    case 'blinds': return Math.max(0, Math.min(75, Math.round(value)));
  }
}

export function observatorioReducer(state: ObservatorioState, action: ObservatorioAction): ObservatorioState {
  switch (action.type) {
    case 'SELECT_CHANNEL':
      return { ...state, channel: action.channel };
    case 'UPDATE_SETTING': {
      const clamped = clampSetting(action.key, action.value);
      const A = state.channel === 'A' || state.channel === 'BOTH' ? { ...state.A, [action.key]: clamped } : state.A;
      const B = state.channel === 'B' || state.channel === 'BOTH' ? { ...state.B, [action.key]: clamped } : state.B;
      return { ...state, A, B, interactions: state.interactions + 1 };
    }
    case 'APPLY_PRESET':
      return { ...state, preset: action.preset, interactions: state.interactions + 1 };
    case 'TOGGLE_PRISM':
      return { ...state, prismActive: !state.prismActive, interactions: state.interactions + 1 };
    case 'TOGGLE_BRIGHTNESS':
      return { ...state, reducedBrightness: !state.reducedBrightness };
    case 'SET_PREFERENCE':
      return { ...state, preference: action.preference, interactions: state.interactions + 1 };
    case 'SET_MODE':
      return { ...state, mode: action.mode };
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

export function computeRefractionAngleDeg(incidentDeg: number, ior = 1.48): number {
  const rad = (incidentDeg * Math.PI) / 180;
  const sinT = Math.max(-0.999, Math.min(0.999, Math.sin(rad) / ior));
  return (Math.asin(sinT) * 180) / Math.PI;
}
