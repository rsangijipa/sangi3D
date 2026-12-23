import { DAY } from '../../data/catalog.js';
import { closeDay } from './Day';
import type { TycoonEvent } from './events';
import { visitorTick } from './Market';
import { stillTick } from './Oils';
import { offerOrders } from './Orders';
import { staffTick } from './Staff';
import type { TycoonSave } from './State';

/** One step of the business clock; nothing moves while the day's report is open. */
export function tycoonTick(s: TycoonSave, dt: number): TycoonEvent[] {
  if (s.tycoon.report) return [];
  const events = [...visitorTick(s, dt), ...staffTick(s, dt), ...stillTick(s, dt)];
  s.clock += dt;
  events.push(...offerOrders(s));
  if (s.clock >= DAY) events.push(...closeDay(s));
  return events;
}
