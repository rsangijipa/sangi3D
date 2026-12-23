// Hired assistant (GDD §9): an NPC who looks after the greenhouse and drying
// rack on their own — waters dry soil, harvests ripe plants, hangs fresh herbs
// and collects dry trays. Paid a daily wage in free play.
import { G as GState } from '../core/state.js';
import { findPath, resolve } from '../physics/Navigation';
import { harvestYield, IDEAL, type Plot, type Tray } from './Greenhouse';
import { toast } from '../audio/feedback.js';
import { drawPerson } from '../animations/avatar.js';
import { render } from '../ui/render.js';
import { stationValue } from './tycoon/Stations';

const G = GState as any;

export const HIRE_COST = 120;
export const DAILY_WAGE = 5;
const SPOTS: Record<string, [number, number]> = { garden: [1.63, 1.55], rack: [1.75, 1.2], rest: [0.9, 1.75] };
const LOOK = { skin: '#a8744f', shirt: '#4f6f9a', pants: '#2f3542', shoes: '#3a2a20', hair: '#1d1d1d', apron: '#d6e0d0' };

type Task = { spot: keyof typeof SPOTS; label: string; dur: number; run: () => void } | null;

const me = { x: 0.9, z: 1.75, th: 0, walk: 0, work: 0, path: null as null | Array<[number, number]>, goal: '', task: null as Task, t: 0 };

export function hired(): boolean {
  if (G.S.tycoon) return G.S.tycoon.staff.jardineiro;
  return !!G.S.assistant?.hired && !G.S.campaign;
}

export function hire(): void {
  if (G.S.money < HIRE_COST) return void toast('Moedas insuficientes');
  G.S.money -= HIRE_COST;
  G.S.assistant = { hired: true };
  toast('Assistente contratado! Ele cuida da estufa e do varal.');
}

export function dismiss(): void {
  G.S.assistant = { hired: false };
}

export function assistantLabel(): string {
  return me.task?.label ?? 'Aguardando tarefa';
}

/** Choose the most useful greenhouse chore. */
function pickTask(): Task {
  const S = G.S;
  const plots: (Plot | null)[] = S.plots;
  const ripe = plots.findIndex((p) => p && p.p >= 1 && !p.busy);
  if (ripe >= 0)
    return {
      spot: 'garden', label: 'Colhendo', dur: 1.4,
      run: () => {
        const pl = S.plots[ripe];
        if (!pl || pl.busy || pl.p < 1) return;
        S.raw[pl.h] = (S.raw[pl.h] || 0) + harvestYield(pl);
        S.plots[ripe] = null;
      },
    };
  const thirsty = plots.findIndex((p) => p && !p.busy && p.p < 1 && p.m < IDEAL[0] + 0.05);
  if (thirsty >= 0)
    return { spot: 'garden', label: 'Regando', dur: 1.1, run: () => { const pl = S.plots[thirsty]; if (pl && !pl.busy) pl.m = Math.min(1.3, pl.m + 0.45); } };
  const dry = (S.rack as (Tray | null)[]).findIndex((k) => k && k.p >= 1 && !k.busy);
  if (dry >= 0)
    return {
      spot: 'rack', label: 'Recolhendo do varal', dur: 1.1,
      run: () => { const k = S.rack[dry]; if (!k || k.busy || k.p < 1) return; S.dried[k.h] = (S.dried[k.h] || 0) + k.q; S.rack[dry] = null; },
    };
  const fresh = Object.entries(S.raw as Record<string, number>).find(([, q]) => q > 0);
  const free = S.rack.indexOf(null);
  if (fresh && free >= 0)
    return {
      spot: 'rack', label: 'Pendurando ' + fresh[0], dur: 1.3,
      run: () => { const q = S.raw[fresh[0]]; if (!q || S.rack[free]) return; S.raw[fresh[0]] = 0; S.rack[free] = { h: fresh[0], q, p: 0 }; },
    };
  return null;
}

/** Fixed-step update from the game clock. */
export function assistantTick(dt: number): void {
  if (!hired() || G.S.tycoon?.report) return;
  if (!me.task) me.task = pickTask();
  const target = SPOTS[me.task?.spot ?? 'rest'];
  const key = target.join(',');
  if (me.goal !== key || !me.path) {
    me.goal = key;
    me.path = findPath(me.x, me.z, target[0], target[1]);
  }
  while (me.path.length > 1 && Math.hypot(me.path[0][0] - me.x, me.path[0][1] - me.z) < 0.06) me.path.shift();
  const wp = me.path[0] ?? target;
  const dx = wp[0] - me.x, dz = wp[1] - me.z, d = Math.hypot(dx, dz);
  if (Math.hypot(target[0] - me.x, target[1] - me.z) > 0.05) {
    const s = Math.min(d, dt * 1.4);
    if (d > 1e-6) { me.x += (dx / d) * s; me.z += (dz / d) * s; me.th = Math.atan2(dx, dz); }
    resolve(me);
    me.walk += dt * 9;
    me.work = 0;
    return;
  }
  me.walk = 0;
  if (!me.task) { me.work = 0; return; }
  me.work += dt;
  me.t += dt;
  me.th += ((me.task.spot === 'garden' ? Math.PI / 2 : Math.PI / 2) - me.th) * 0.2;
  if (me.t >= me.task.dur / (G.S.tycoon ? stationValue(G.S, 'estufa', 'gardener') : 1)) {
    me.task.run();
    me.task = null;
    me.t = 0;
    if (G.tab === 'Horta' || G.tab === 'Oficina') render();
  }
}

export function drawAssistant(): void {
  if (hired()) drawPerson(me, LOOK);
}
