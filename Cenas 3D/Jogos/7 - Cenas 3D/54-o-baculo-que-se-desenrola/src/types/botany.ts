export type CameraViewId = 'barranco' | 'fronde' | 'macro' | 'verso';

export type LightingPresetId = 'manha' | 'estudio' | 'contraluz' | 'rasante';

export type MoistureStateId = 'seco' | 'umido' | 'apos_chuva';

export type QualityPresetId = 'auto' | 'baixa' | 'media' | 'alta';

export type ResolvedQualityTier = 'baixa' | 'media' | 'alta';

export type StructureId =
  | 'baculo'
  | 'raque'
  | 'estipe'
  | 'pina'
  | 'escamas'
  | 'pelos'
  | 'soros'
  | 'rizoma'
  | 'barranco';

export interface StructureInfo {
  id: StructureId;
  name: string;
  subtitle: string;
  role: string;
  observation: string;
  basis: '●' | '◐';
  focusView: CameraViewId;
}

export interface ScientificClaim {
  symbol: '●' | '◐' | '✦';
  title: string;
  detail: string;
  source?: string;
}

export interface SceneTelemetry {
  drawCalls: number;
  triangles: number;
  frameMs: number;
  resolvedQuality: ResolvedQualityTier;
  isSoftwareGl: boolean;
  threeVersion: string;
}
