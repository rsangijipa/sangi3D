export type QualityLevel = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityLevel;

export type WeatherPresetId = 'manha' | 'chuva' | 'entardecer' | 'crepusculo';

export type ViewpointId =
  | 'subbosque'
  | 'passarela'
  | 'dossel'
  | 'macro-bromelia'
  | 'macro-orquidea'
  | 'panoramica';

export type InteractionTool = 'observar' | 'gotejar';

export type PanelId = 'caderno' | 'ajustes' | null;

export interface ViewpointInfo {
  id: ViewpointId;
  label: string;
  shortLabel: string;
  altitudeMeters: number;
  stratum: string;
  isMacro?: boolean;
  description: string;
}

export interface WeatherPresetInfo {
  id: WeatherPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface SpecimenSnapshot {
  id: string;
  name: string;
  scientificName: string;
  kind: 'bromelia' | 'orquidea' | 'valvula';
  stratum: string;
  altitudeMeters: number;
  waterLevel: number; // 0..100 for bromeliad tanks, moisture % for orchids
  dropletCount: number;
  faunaSummary: string;
  microEcosystemNote: string;
  hasFrog: boolean;
  tadpoleCount: number;
}

export interface GardenTelemetry {
  currentAltitudeMeters: number;
  activeViewpoint: ViewpointId;
  weather: WeatherPresetId;
  irrigationActive: boolean;
  wetnessPercent: number;
  avgTankFillPercent: number;
  detectedQuality: QualityLevel;
  activeQuality: QualityLevel;
  qualitySetting: QualitySetting;
  selectedSpecimen: SpecimenSnapshot | null;
  hoveredLabel: string | null;
  specimens: SpecimenSnapshot[];
  contextLost: boolean;
}

export const VIEWPOINTS: ViewpointInfo[] = [
  {
    id: 'subbosque',
    label: 'Sub-bosque',
    shortLabel: 'Sub-bosque · 6m',
    altitudeMeters: 6,
    stratum: 'Estrato Inferior',
    description: 'Plataforma úmida entre raízes aéreas, samambaias e musgos.',
  },
  {
    id: 'passarela',
    label: 'Passarela das Bromélias',
    shortLabel: 'Passarela · 12m',
    altitudeMeters: 12,
    stratum: 'Estrato Médio',
    description: 'Deck central suspenso entre troncos e jardins de bromélias-tanque.',
  },
  {
    id: 'dossel',
    label: 'Mirante do Dossel',
    shortLabel: 'Mirante · 19m',
    altitudeMeters: 19,
    stratum: 'Dossel Superior',
    description: 'Ponte elevada banhada de luz filtrada no alto das copas.',
  },
  {
    id: 'macro-bromelia',
    label: 'Macro: Tanque',
    shortLabel: 'Macro · Tanque',
    altitudeMeters: 12.6,
    stratum: 'Escala Macro',
    isMacro: true,
    description: 'Reservatório aquático com gotas, perereca e larvas nadando.',
  },
  {
    id: 'macro-orquidea',
    label: 'Macro: Orquídea',
    shortLabel: 'Macro · Orquídea',
    altitudeMeters: 13.8,
    stratum: 'Escala Macro',
    isMacro: true,
    description: 'Floração epífita sobre casca musgosa com gotículas de orvalho.',
  },
];

export const WEATHER_PRESETS: WeatherPresetInfo[] = [
  {
    id: 'manha',
    label: 'Manhã na Mata',
    shortLabel: 'Manhã',
    description: 'Raios oblíquos de sol filtrando pela copa e névoa leve.',
  },
  {
    id: 'chuva',
    label: 'Chuva Tropical',
    shortLabel: 'Chuva',
    description: 'Pancada quente que enche os tanques e desperta o microecossistema.',
  },
  {
    id: 'entardecer',
    label: 'Pôr do Sol',
    shortLabel: 'Pôr do Sol',
    description: 'Luz dourada rasante realçando brácteas carmesim e pétalas.',
  },
  {
    id: 'crepusculo',
    label: 'Crepúsculo Úmido',
    shortLabel: 'Crepúsculo',
    description: 'Azul profundo do dossel com lanternas de latão e vaga-lumes.',
  },
];
