// Customers at the counter (GDD §7): one animated person per open order.
// They walk in, queue at the counter with a mood bubble driven by patience,
// react to the delivery (cheer, shrug or storm off) and walk out.
import { G as GState, now } from '../core/state.js';
import { bus } from '../core/EventBus';
import { lathe } from '../rendering/geometry.js';
import { drawPerson } from './avatar.js';

const G = GState as any;

type Phase = 'in' | 'wait' | 'react' | 'out';
interface Customer {
  id: number;
  x: number;
  z: number;
  th: number;
  walk: number;
  work: number;
  hop: number;
  cheer: boolean;
  phase: Phase;
  t: number;
  outcome: 'happy' | 'sad' | 'angry' | null;
  look: Record<string, string>;
}

const ENTRY: [number, number] = [0.9, 3.05];
const EXIT: [number, number] = [1.4, 3.3];
const SLOTS = [-1.7, -1.3, -0.9, -0.5, -0.1];
const QUEUE_Z = 2.98;
const SPEED = 1.1;

const SKIN = ['#e0b48f', '#c99a74', '#a8744f', '#7d5236', '#5b3a26'];
const SHIRT = ['#b7564a', '#4f6f9a', '#d0a24c', '#7a5a8e', '#5e8a6e', '#c77d4f', '#3f5f5a'];
const PANTS = ['#2f3542', '#4a3f35', '#5a5f6e', '#3d4a3a'];
const HAIR = ['#2b1d14', '#5a3a22', '#8a6a3a', '#bdb6a8', '#1d1d1d'];
const HAT = ['#c9a86a', '#7a5536', '#3e4b5a'];

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const lookFor = (name: string) => {
  const h = hash(name);
  return {
    skin: SKIN[h % SKIN.length],
    shirt: SHIRT[(h >>> 3) % SHIRT.length],
    pants: PANTS[(h >>> 6) % PANTS.length],
    shoes: '#3a2a20',
    hair: HAIR[(h >>> 9) % HAIR.length],
    ...(h % 4 === 0 ? { hat: HAT[(h >>> 12) % HAT.length] } : {}),
  };
};

const people = new Map<number, Customer>();
const outcomes = new Map<number, Customer['outcome']>();

bus.on('batch:completed', ({ orderId, ok, final }) => {
  if (orderId != null && final) outcomes.set(orderId, ok ? 'happy' : 'sad');
});
bus.on('imperio', (event) => {
  if (event.type === 'sold') outcomes.set(event.id, 'happy');
  if (event.type === 'left') outcomes.set(event.id, event.reason === 'patience' ? 'angry' : 'sad');
});
bus.on('order:expired', ({ ids }) => ids.forEach((id) => outcomes.set(id, 'angry')));

/** Who stands at the counter: visitors in the Império, open orders in the classic. Mood goes from 1 to 0. */
export function customerQueue(): { id: number; client: string; mood: number }[] {
  if (G.S.tycoon) return G.S.tycoon.visitors.map((v: any) => ({ id: v.id, client: v.client, mood: v.left / v.patience }));
  return (G.S.orders ?? []).map((o: any) => ({ id: o.id, client: o.client, mood: o.expiresAt ? Math.max(0, (o.expiresAt - now()) / o.patience) : 1 }));
}

function walkTo(c: Customer, tx: number, tz: number, dt: number): boolean {
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
  if (d < 0.03) {
    c.walk = 0;
    return true;
  }
  const s = Math.min(d, dt * SPEED);
  c.x += (dx / d) * s;
  c.z += (dz / d) * s;
  c.th = Math.atan2(dx, dz);
  c.walk += dt * 9;
  return false;
}

/** Keep customers in step with open orders; call once per frame. */
export function updateCustomers(dt: number): void {
  const orders = customerQueue();
  const open = new Set(orders.map((o) => o.id));
  orders.forEach((o) => {
    if (!people.has(o.id))
      people.set(o.id, { id: o.id, x: ENTRY[0], z: ENTRY[1], th: -Math.PI / 2, walk: 0, work: 0, hop: 0, cheer: false, phase: 'in', t: 0, outcome: null, look: lookFor(o.client) });
  });
  let slot = 0;
  for (const c of people.values()) {
    if (!open.has(c.id) && (c.phase === 'in' || c.phase === 'wait')) {
      c.phase = 'react';
      c.t = 0;
      c.outcome = outcomes.get(c.id) ?? 'sad';
    }
    if (c.phase === 'in' || c.phase === 'wait') {
      const x = SLOTS[Math.min(slot++, SLOTS.length - 1)];
      if (walkTo(c, x, QUEUE_Z, dt)) {
        c.phase = 'wait';
        c.th += (Math.PI - c.th) * Math.min(1, dt * 6); // face the counter
      }
    } else if (c.phase === 'react') {
      c.t += dt;
      c.walk = 0;
      c.cheer = c.outcome === 'happy';
      c.hop = c.outcome === 'happy' ? Math.abs(Math.sin(c.t * 9)) * 0.12 : 0;
      c.th = Math.PI + (c.outcome === 'angry' ? Math.sin(c.t * 18) * 0.4 : c.outcome === 'sad' ? Math.sin(c.t * 5) * 0.2 : 0);
      if (c.t > 1.4) c.phase = 'out';
    } else {
      c.hop = 0;
      c.cheer = false;
      if (walkTo(c, EXIT[0], EXIT[1], dt * (c.outcome === 'angry' ? 1.5 : 1))) { people.delete(c.id); outcomes.delete(c.id); }
    }
  }
}

function moodColor(c: Customer): string {
  if (c.phase === 'react' || c.phase === 'out') return c.outcome === 'happy' ? '#e3c36e' : c.outcome === 'angry' ? '#c0563e' : '#8a8f99';
  const f = customerQueue().find((x) => x.id === c.id)?.mood ?? 1;
  return f > 0.5 ? '#7fb069' : f > 0.25 ? '#e2b44a' : '#c0563e';
}

export function drawCustomers(): void {
  for (const c of people.values()) {
    drawPerson(c, c.look);
    if (c.phase !== 'in') lathe(c.x, 1.55 + c.hop, c.z, [[0, 0], [0.05, 0.02], [0.06, 0.06], [0.05, 0.1], [0, 0.12]], moodColor(c), true, 10);
  }
}
