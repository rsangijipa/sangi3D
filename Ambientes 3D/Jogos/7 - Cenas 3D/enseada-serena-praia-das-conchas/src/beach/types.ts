export type ToolMode = 'explore' | 'draw' | 'sculpt' | 'dig' | 'wet' | 'place';

export type QualityLevel = 'cinema' | 'equilibrada' | 'leve';
export type QualityPreference = 'auto' | QualityLevel;

export type LightPresetId = 'manha' | 'tarde' | 'por-do-sol' | 'luar';

export type CameraPresetId = 'geral' | 'beira' | 'perto' | 'cima';

export type SpecimenCategory = 'conchas' | 'estrelas' | 'pedras';

export type SpecimenTypeId =
  | 'vieira-coral'
  | 'buzio-espiral'
  | 'caramujo-perola'
  | 'concha-marfim'
  | 'estrela-coral'
  | 'estrela-areia'
  | 'estrela-rosa'
  | 'seixo-rio'
  | 'madeira-deriva'
  | 'vidro-marinho';

export interface SpecimenDef {
  id: SpecimenTypeId;
  name: string;
  category: SpecimenCategory;
  shortDesc: string;
  primaryColor: string;
  accentColor: string;
  soundTimbre: 'shell' | 'starfish' | 'pebble' | 'wood' | 'glass';
  baseScale: number;
  buoyancy: number; // how easily gentle surf carries it (0..1)
}

export const SPECIMENS: Record<SpecimenTypeId, SpecimenDef> = {
  'vieira-coral': {
    id: 'vieira-coral',
    name: 'Vieira Coral',
    category: 'conchas',
    shortDesc: 'Concha em leque com sulcos suaves e brilho nacarado.',
    primaryColor: '#eba086',
    accentColor: '#f8e6d8',
    soundTimbre: 'shell',
    baseScale: 1.0,
    buoyancy: 0.72,
  },
  'buzio-espiral': {
    id: 'buzio-espiral',
    name: 'Búzio Dourado',
    category: 'conchas',
    shortDesc: 'Espiral acolhedora que guarda o murmúrio das ondas.',
    primaryColor: '#e4c39a',
    accentColor: '#c97e63',
    soundTimbre: 'shell',
    baseScale: 1.05,
    buoyancy: 0.58,
  },
  'caramujo-perola': {
    id: 'caramujo-perola',
    name: 'Caramujo Pérola',
    category: 'conchas',
    shortDesc: 'Torre delicada de voltas finas e tom perolado.',
    primaryColor: '#dfd3c4',
    accentColor: '#a78c78',
    soundTimbre: 'shell',
    baseScale: 1.0,
    buoyancy: 0.65,
  },
  'concha-marfim': {
    id: 'concha-marfim',
    name: 'Concha Marfim',
    category: 'conchas',
    shortDesc: 'Bivalve arredondada com anéis suaves de crescimento.',
    primaryColor: '#f2e8dc',
    accentColor: '#d9b8a6',
    soundTimbre: 'shell',
    baseScale: 0.96,
    buoyancy: 0.78,
  },
  'estrela-coral': {
    id: 'estrela-coral',
    name: 'Estrela Coral',
    category: 'estrelas',
    shortDesc: 'Cinco braços macios na cor do pôr do sol.',
    primaryColor: '#e26f50',
    accentColor: '#f5b393',
    soundTimbre: 'starfish',
    baseScale: 1.08,
    buoyancy: 0.45,
  },
  'estrela-areia': {
    id: 'estrela-areia',
    name: 'Estrela Dourada',
    category: 'estrelas',
    shortDesc: 'Estrela-do-mar em tom mel que descansa na maré rasa.',
    primaryColor: '#e3a64b',
    accentColor: '#f7d89d',
    soundTimbre: 'starfish',
    baseScale: 1.02,
    buoyancy: 0.48,
  },
  'estrela-rosa': {
    id: 'estrela-rosa',
    name: 'Estrela Lavanda',
    category: 'estrelas',
    shortDesc: 'Estrela rara de tom rosado suave trazida pelas ondas.',
    primaryColor: '#cf8da4',
    accentColor: '#f0cfd9',
    soundTimbre: 'starfish',
    baseScale: 1.0,
    buoyancy: 0.5,
  },
  'seixo-rio': {
    id: 'seixo-rio',
    name: 'Seixo Liso',
    category: 'pedras',
    shortDesc: 'Pedra polida pelo mar, perfeita para empilhar e compor.',
    primaryColor: '#8d969c',
    accentColor: '#c4bfb6',
    soundTimbre: 'pebble',
    baseScale: 1.05,
    buoyancy: 0.08,
  },
  'madeira-deriva': {
    id: 'madeira-deriva',
    name: 'Madeira à Deriva',
    category: 'pedras',
    shortDesc: 'Galho clareado pelo sol e trazido pela correnteza.',
    primaryColor: '#b9a38b',
    accentColor: '#8d7864',
    soundTimbre: 'wood',
    baseScale: 1.12,
    buoyancy: 0.92,
  },
  'vidro-marinho': {
    id: 'vidro-marinho',
    name: 'Vidro Marinho',
    category: 'pedras',
    shortDesc: 'Pedrinha translúcida verde-água lapidada pela areia.',
    primaryColor: '#67bfb7',
    accentColor: '#bceae5',
    soundTimbre: 'glass',
    baseScale: 0.92,
    buoyancy: 0.35,
  },
};

export const SPECIMEN_LIST: SpecimenDef[] = Object.values(SPECIMENS);

export interface SelectedObjectInfo {
  id: string;
  typeId: SpecimenTypeId;
  name: string;
  category: SpecimenCategory;
  inWater: boolean;
}

export interface SensorySettings {
  ambientVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  brightness: number; // 0.6..1.25
  reduceParticles: boolean;
  reduceMotion: boolean;
  contemplativeMode: boolean;
  voiceGuide: boolean;
  qualityPref: QualityPreference;
}

export interface CollectionState {
  counts: Record<SpecimenTypeId, number>;
  discovered: Record<SpecimenTypeId, boolean>;
  totalCollected: number;
}

export interface EngineStatus {
  loading: boolean;
  progress: number;
  loadingMessage: string;
  contextLost: boolean;
  detectedQuality: QualityLevel;
  activeQuality: QualityLevel;
  activeTool: ToolMode;
  brushSize: 'small' | 'medium' | 'large';
  activePlaceType: SpecimenTypeId;
  lightPreset: LightPresetId;
  cameraPreset: CameraPresetId;
  selectedObject: SelectedObjectInfo | null;
  viewingFromObject: boolean;
  canUndo: boolean;
  statusMessage: string;
  collection: CollectionState;
  thumbnails: Partial<Record<SpecimenTypeId, string>>;
  beachObjectCount: number;
}

export function createInitialCollection(): CollectionState {
  const counts = {} as Record<SpecimenTypeId, number>;
  const discovered = {} as Record<SpecimenTypeId, boolean>;
  for (const s of SPECIMEN_LIST) {
    counts[s.id] = 0;
    discovered[s.id] = false;
  }
  // Start with a few pebbles & shells already known so children can immediately compose too
  counts['vieira-coral'] = 2;
  discovered['vieira-coral'] = true;
  counts['seixo-rio'] = 3;
  discovered['seixo-rio'] = true;
  counts['estrela-coral'] = 1;
  discovered['estrela-coral'] = true;
  return {
    counts,
    discovered,
    totalCollected: 6,
  };
}
