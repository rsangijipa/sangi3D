import { G } from '../../core/state.js';
import { ensureGreenhouse } from '../Greenhouse';
import { TYCOON } from './Economy';

export type StationId = 'greenhouse' | 'drying' | 'shop';

export function stationLevel(id: StationId): 0 | 1 {
  const level = id === 'greenhouse' ? G.S.equip?.greenhouse
    : id === 'drying' ? G.S.equip?.herbDrying
      : G.S.tycoon?.shop;
  return level === 1 ? 1 : 0;
}

export function upgradeStation(id: StationId): 'ok' | 'phase' | 'money' | 'max' {
  const level = stationLevel(id);
  if (level >= 1) return 'max';
  const config = TYCOON.upgrades[id === 'drying' ? 'drying' : id];
  if (!G.S.tycoon || G.S.tycoon.phase < config.minPhase) return 'phase';
  if (G.S.money < config.cost) return 'money';

  G.S.money -= config.cost;
  if (id === 'greenhouse') G.S.equip.greenhouse = 1;
  else if (id === 'drying') G.S.equip.herbDrying = 1;
  else G.S.tycoon.shop = 1;
  if (id !== 'shop') ensureGreenhouse();
  return 'ok';
}
