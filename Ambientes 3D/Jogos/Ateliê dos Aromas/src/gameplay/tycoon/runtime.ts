// The only bridge between the Império rules and the running game: notices, sound, screen and profile.
import { G as GState } from '../../core/state.js';
import { bus } from '../../core/EventBus';
import { setActiveProfile, type Profile } from '../../core/profile';
import { saveStore } from '../../persistence/SaveStore';
import { toast, tone } from '../../audio/feedback.js';
import { render } from '../../ui/render.js';
import { rebuild } from '../../environments/workshop.js';
import { ROOM_OF } from '../../environments/tycoon/rooms.js';
import type { TycoonEvent } from './events';
import { productInfo, type TycoonSave } from './State';
import { tycoonTick } from './tick';

const G = GState as any;

/** Player-facing notice of an event; `null` for what the counter tickets already show. */
function notice(s: TycoonSave, e: TycoonEvent): string | null {
  switch (e.type) {
    case 'sold': return `+${e.revenue + e.tip} moedas${e.tip ? ` · gorjeta de ${e.tip}` : ''}`;
    case 'left': return e.reason === 'patience' ? 'Um cliente cansou de esperar.' : null;
    case 'offer': return 'Nova encomenda na Loja.';
    case 'delivered': return `Encomenda entregue · +${e.pay} moedas`;
    case 'late': return 'Uma encomenda aceita venceu. A reputação caiu.';
    case 'day': return `Dia ${e.report.day} encerrado. Veja o resumo na Loja.`;
    case 'loan': return 'Caixa negativo há três dias. Há uma oferta de empréstimo no resumo.';
    case 'restart': return 'O caixa continua negativo. O resumo oferece recomeçar a fase.';
    case 'produced': return `Artesão: +${e.units} ${productInfo(s, e.ref).name}`;
    case 'oil': return `Óleo de ${e.herb} pronto no destilador.`;
    case 'fair': return e.won ? 'Vocês venceram a Grande Feira!' : `A feira terminou com nota ${Math.round(e.score)}. Dá para tentar de novo.`;
    default: return null;
  }
}

const PITCH: Partial<Record<TycoonEvent['type'], number>> = { visitor: 620, sold: 760, delivered: 820, day: 520, oil: 640, fair: 880 };

export function dispatch(events: TycoonEvent[]): void {
  let text: string | null = null;
  for (const event of events) {
    bus.emit('imperio', event);
    text = notice(G.S, event) ?? text;
    if (PITCH[event.type]) tone(PITCH[event.type]);
  }
  if (text) toast(text);
  // Cards that change every second refresh themselves; only a closed day replaces the panel.
  if (events.some(e => e.type === 'day')) render();
}

export function imperioTick(dt: number): void {
  dispatch(tycoonTick(G.S, dt));
}

/** Rooms that no longer match the business after an action. */
function changedRooms(before: { phase: number; levels: Record<string, number> }): string[] {
  const { phase, levels } = G.S.tycoon;
  if (phase !== before.phase) return ['bench', 'workshop', 'garden', 'market'];
  return [...new Set(Object.keys(ROOM_OF).filter(id => levels[id] !== before.levels[id]).map(id => (ROOM_OF as Record<string, string>)[id]))];
}

/** Runs a player action, reports its events, then redraws the rooms it changed and the panel. */
export function act(fn: (s: TycoonSave) => unknown): void {
  const before = { phase: G.S.tycoon.phase, levels: { ...G.S.tycoon.levels } };
  const result = fn(G.S);
  const rooms = changedRooms(before);
  if (rooms.length) rebuild(rooms);
  const events = (Array.isArray(result) ? result : [result]).filter((e): e is TycoonEvent => typeof e === 'object' && e !== null && 'type' in e);
  dispatch(events);
  render();
}

export async function switchProfile(profile: Profile): Promise<void> {
  saveStore.write(G.S);
  await saveStore.flush();
  if (!setActiveProfile(profile)) return void toast('Não foi possível trocar de modo neste navegador.');
  // Drop the tab address first: a reload that differs only by hash would not restart the game.
  history.replaceState(null, '', location.pathname + location.search);
  location.reload();
}
