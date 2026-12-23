import type { DayReport, ProductRef } from './State';

/** What the rules report; `runtime.ts` turns these into sound, notices and motion. */
export type TycoonEvent =
  | { type: 'visitor'; id: number; client: string }
  | { type: 'sold'; id: number; units: number; revenue: number; tip: number }
  | { type: 'left'; id: number; reason: 'patience' | 'nothing' }
  | { type: 'offer'; id: number }
  | { type: 'delivered'; id: number; pay: number }
  | { type: 'late'; id: number }
  | { type: 'day'; report: DayReport }
  | { type: 'loan' }
  | { type: 'restart' }
  | { type: 'produced'; ref: ProductRef; units: number }
  | { type: 'oil'; herb: string }
  | { type: 'fair'; score: number; won: boolean };
