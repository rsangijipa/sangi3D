// Typed publish/subscribe bus. Gameplay systems announce what happened here;
// UI, audio, VFX and tutorials react without the systems knowing about them.
import type { TycoonEvent } from '../gameplay/tycoon/events';

export interface GameEvents {
  'order:new': { id: number; client: string };
  'order:expired': { ids: number[] };
  'batch:step': { step: number };
  'batch:completed': { quality: number; pay: number; orderId: number | null; ok: boolean; /** false for one item of a composed order */ final: boolean };
  'day:start': { day: number };
  'garden:harvest': { herb: string; qty: number };
  'powder:ready': { herb: string; qty: number };
  'imperio': TycoonEvent;
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<any>>>();

  on<K extends keyof E>(type: K, fn: Handler<E[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    this.handlers.get(type)?.forEach((fn) => fn(payload));
  }
}

export const bus = new EventBus<GameEvents>();
