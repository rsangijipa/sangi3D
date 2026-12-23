// Station levels: what each one gives and what the next one costs.
import { refPrice } from './Economy';
import { TYCOON, type StationId, type TycoonSave } from './State';

type Field = 'capacity' | 'speed' | 'work' | 'prestige' | 'artisanLots' | 'drying' | 'gardener' | 'seconds';

export function stationValue(s: TycoonSave, id: StationId, field: Field): number {
  const source: any = id === 'destilador' ? TYCOON.still : TYCOON.stations[id];
  const values: number[] | undefined = source[field];
  if (!values) throw new Error(`${id} não tem ${field}`);
  return values[Math.max(0, s.tycoon.levels[id] - 1)];
}

export const stationName = (id: StationId) => id === 'destilador' ? TYCOON.still.name : TYCOON.stations[id].name;

export function levelName(id: StationId, level: number): string {
  if (id === 'destilador') return ['Não instalado', 'Alambique de cobre', 'Alambique duplo'][level];
  return TYCOON.stations[id].levels[level - 1];
}

export function nextUpgrade(s: TycoonSave, id: StationId): { cost: number; phase: number; from: string; to: string } | null {
  const level = s.tycoon.levels[id];
  const [costs, phases] = id === 'destilador' ? [TYCOON.still.cost, TYCOON.still.phase] : [TYCOON.stationCost, TYCOON.stationPhase];
  if (level >= costs.length) return null;
  return { cost: costs[level], phase: phases[level], from: levelName(id, level), to: levelName(id, level + 1) };
}

export function buyStation(s: TycoonSave, id: StationId): 'ok' | 'max' | 'phase' | 'money' {
  const next = nextUpgrade(s, id);
  if (!next) return 'max';
  if (s.tycoon.phase < next.phase) return 'phase';
  if (s.money < next.cost) return 'money';
  s.money -= next.cost;
  const atReference = id === 'loja' ? s.tycoon.shelf.filter(i => i.price === refPrice(s, i)) : [];
  s.tycoon.levels[id]++;
  // A better shop justifies better prices; prices the player chose stay as they are.
  for (const item of atReference) item.price = refPrice(s, item);
  return 'ok';
}
