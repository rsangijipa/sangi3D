// Greenhouse and herb drying (GDD §5.1–5.2). Growth and drying advance in
import { sfx } from '../audio/Sound';
// fixed game-clock steps from progress values, never from frame time.
// Plot moisture drives growth speed and harvest yield; drying speed depends on
// air humidity, ventilation and the drying equipment tier.
import equipmentData from '../../data/equipment.json';
import { G as GState, now } from '../core/state.js';
import { bus } from '../core/EventBus';
import { GROW, DRY } from '../data/catalog.js';
import { enqueueGardenJob, gardenJobs, recoverGardenJobs } from './garden.js';
import { toast } from '../audio/feedback.js';
import { render } from '../ui/render.js';
import { spawn } from '../physics/GranularSystem';
import { spendEssential } from './tycoon/Supplies';
import { stationValue } from './tycoon/Stations';

const G = GState as any;

export interface Plot {
  h: string;
  p: number; // growth progress 0..1
  m: number; // soil moisture 0..1.3
  good: number; // seconds spent in ideal moisture
  total: number; // seconds grown
  busy?: 'sowing' | 'harvesting' | 'watering';
}

export interface Tray {
  h: string;
  q: number;
  p: number; // drying progress 0..1
  busy?: boolean;
}

type GardenJob = { kind: 'sow' | 'water' | 'harvest' | 'hang' | 'collect'; index: number }
  | { kind: 'macerate'; herb: string; quantity: number };

export const STAGES = ['Semente', 'Germinação', 'Broto', 'Planta jovem', 'Planta adulta', 'Floração', 'Pronta para colher'];
const FLOWERING = new Set(['Lavanda', 'Camomila', 'Rosa', 'Jasmim', 'Calêndula', 'Hibisco', 'Manjericão']);
export const IDEAL: [number, number] = [0.35, 0.85];
const EVAPORATION = 1 / 70; // moisture lost per second
const MAX_PLOTS = 8; // visible planters in the workshop
const UPGRADE_COST = [0, 60, 150];

const equip = (id: string) => (equipmentData.equipment as any[]).find((e) => e.id === id);

export function plotCapacity(): number {
  if (G.S.tycoon) return stationValue(G.S, 'estufa', 'capacity');
  if (G.S.campaign) return G.S.campaign.plots ?? 0;
  return Math.min(MAX_PLOTS, equip('greenhouse').capacity[G.S.equip?.greenhouse ?? 0]);
}

export function trayCapacity(): number {
  if (G.S.tycoon) return stationValue(G.S, 'secagem', 'capacity');
  if (G.S.campaign) return G.S.campaign.trays ?? 2;
  return equip('herbDrying').capacity[G.S.equip?.herbDrying ?? 0];
}

export function dryingSpeed(): number {
  if (G.S.tycoon) return stationValue(G.S, 'secagem', 'speed');
  return [1, 1.4, 2][G.S.equip?.herbDrying ?? 0];
}

export type UpgradeId = 'greenhouse' | 'herbDrying' | 'shaping' | 'curing' | 'grinding';

/** Lots that can sit on the final-drying shelves at once. */
export function curingCap(): number {
  if (G.S.tycoon) return stationValue(G.S, 'cura', 'capacity');
  return equip('curing').capacity[G.S.equip?.curing ?? 0];
}

export function upgradeCost(id: UpgradeId): number | null {
  const tier = (G.S.equip?.[id] ?? 0) + 1;
  if (id === 'grinding') return tier < 2 ? 90 : null; // hand mill now; electric mill later
  if (id === 'curing') return tier < 3 ? [0, 70, 160][tier] : null;
  if (id === 'shaping') return tier < 2 ? 80 : null; // molds now; extruder in a later sprint
  return tier < 3 ? UPGRADE_COST[tier] : null;
}

export function tierName(id: string): string {
  return equip(id).tiers[G.S.equip?.[id] ?? 0];
}

/** Bring old saves and new games to the current greenhouse schema. */
export function ensureGreenhouse(): void {
  const S = G.S;
  S.equip ??= { greenhouse: 0, herbDrying: 0 };
  S.equip.shaping ??= 0;
  S.equip.curing ??= 0;
  S.equip.grinding ??= 0;
  S.fan ??= false;
  const t = now();
  S.plots = (S.plots ?? []).map((pl: any) =>
    pl && pl.p === undefined ? { h: pl.h, p: pl.t > 0 ? Math.min(1, (t - pl.t) / GROW) : 0, m: 0.6, good: 0, total: 0 } : pl,
  );
  S.rack = (S.rack ?? []).map((k: any) => (k && k.p === undefined ? { h: k.h, q: k.q, p: k.t > 0 ? Math.min(1, (t - k.t) / DRY) : 0 } : k));
  recoverGardenJobs(S);
  resize(S.plots, plotCapacity());
  resize(S.rack, trayCapacity());
}

/** Grow to capacity; only trim empty slots so nothing planted is lost. */
function resize(a: any[], n: number) {
  while (a.length < n) a.push(null);
  while (a.length > n && a[a.length - 1] == null) a.pop();
}

export function stageOf(pl: Plot): number {
  const p = pl.p;
  if (p >= 1) return 6;
  if (p >= 0.8 && FLOWERING.has(pl.h)) return 5;
  return p < 0.08 ? 0 : p < 0.22 ? 1 : p < 0.42 ? 2 : p < 0.65 ? 3 : 4;
}

export function moistureLabel(m: number): string {
  return m < 0.15 ? 'Seca' : m < IDEAL[0] ? 'Pouca água' : m <= IDEAL[1] ? 'Ideal' : 'Encharcada';
}

/** Air humidity drifts slowly over the day (0.3–0.7). */
export function humidity(): number {
  return Math.min(0.95, 0.5 + 0.2 * Math.sin((G.S.clock ?? 0) / 95) + (G.S.campaign?.humidity ?? 0));
}

export function harvestYield(pl: Plot): number {
  const ratio = pl.total ? pl.good / pl.total : 1;
  return ratio >= 0.9 ? 5 : ratio >= 0.6 ? 4 : ratio >= 0.35 ? 3 : 2;
}

/** One fixed step of greenhouse and drying simulation. */
export function greenhouseTick(dt: number): void {
  const S = G.S;
  if (S.campaign?.result || S.tycoon?.report) return;
  const evaporation = EVAPORATION * (S.tycoon ? stationValue(S, 'estufa', 'drying') : 1);
  for (const pl of S.plots as (Plot | null)[]) {
    if (!pl || pl.busy === 'sowing') continue;
    pl.m = Math.max(0, pl.m - evaporation * dt);
    if (pl.p >= 1) continue;
    const ideal = pl.m >= IDEAL[0] && pl.m <= IDEAL[1];
    const rate = ideal ? 1 : pl.m < 0.12 ? 0.15 : pl.m < IDEAL[0] ? 0.55 : 0.5;
    pl.p = Math.min(1, pl.p + (dt / GROW) * rate);
    pl.total += dt;
    if (ideal) pl.good += dt;
  }
  const r = (1.25 - humidity()) * (S.fan ? 1.5 : 1) * dryingSpeed() / (S.campaign?.herbMultiplier ?? 1);
  for (const k of S.rack as (Tray | null)[]) if (k && !k.busy && k.p < 1) k.p = Math.min(1, k.p + (dt / DRY) * r);
}

// ---- Actions (queued for the avatar) -----------------------------------------

const seedCost = () => (G.S.campaign ? 0 : 2);

export function sow(i: number, h: string): void {
  if (G.S.campaign?.result || i < 0 || i >= G.S.plots.length || G.S.plots[i]) return;
  if (G.S.tycoon ? !spendEssential(G.S, seedCost()) : G.S.money < seedCost()) return void toast(`Sementes custam ${seedCost()} ◈`);
  if (!G.S.tycoon) G.S.money -= seedCost();
  G.S.plots[i] = { h, p: 0, m: 0.5, good: 0, total: 0, busy: 'sowing' } satisfies Plot;
  enqueueGardenJob({ kind: 'sow', index: i, station: 'garden', dur: 1.6, label: 'Plantando ' + h });
  render();
}

export function water(i: number): void {
  const pl: Plot = G.S.plots[i];
  if (G.S.campaign?.result || !pl || pl.busy) return;
  pl.busy = 'watering';
  enqueueGardenJob({ kind: 'water', index: i, station: 'garden', dur: 1.2, label: 'Regando ' + pl.h });
  render();
}

export function waterAll(): void {
  G.S.plots.forEach((pl: Plot | null, i: number) => pl && !pl.busy && pl.m < IDEAL[1] - 0.2 && water(i));
}

export function harvest(i: number): void {
  const pl: Plot = G.S.plots[i];
  if (G.S.campaign?.result || !pl || pl.p < 1 || pl.busy) return;
  pl.busy = 'harvesting';
  enqueueGardenJob({ kind: 'harvest', index: i, station: 'garden', dur: 1.6, label: 'Colhendo ' + pl.h });
  render();
}

export function hang(h: string): void {
  if (G.S.campaign?.result || !(G.S.raw[h] > 0)) return;
  const i = G.S.rack.indexOf(null);
  if (i < 0) return void toast('Varal cheio. Recolha algo seco ou melhore a secagem.');
  const q = G.S.raw[h];
  G.S.raw[h] = 0;
  G.S.rack[i] = { h, q, p: 0, busy: true } satisfies Tray;
  enqueueGardenJob({ kind: 'hang', index: i, station: 'rack', dur: 1.6, label: 'Pendurando ' + h });
  render();
}

export function collect(i: number): void {
  const k: Tray = G.S.rack[i];
  if (G.S.campaign?.result || !k || k.p < 1 || k.busy) return;
  k.busy = true;
  enqueueGardenJob({ kind: 'collect', index: i, station: 'rack', dur: 1.2, label: 'Recolhendo ' + k.h });
  render();
}

export function macerate(h: string): void {
  if (G.S.campaign?.result) return;
  const reserved = (gardenJobs() as GardenJob[]).reduce((sum, task) =>
    sum + (task.kind === 'macerate' && task.herb === h ? task.quantity : 0), 0);
  const quantity = Math.min((G.S.dried[h] || 0) - reserved, 4);
  if (quantity <= 0) return;
  enqueueGardenJob({ kind: 'macerate', herb: h, quantity, station: 'mortar', dur: 2 + quantity * 0.6, label: 'Macerando ' + h });
  render();
}

export function completeGreenhouseJob(task: GardenJob): { herb: string; quantity: number } | undefined {
  const S = G.S;
  if (S.campaign?.result) return;
  if (task.kind === 'macerate') {
    const { herb, quantity } = task;
    if (!(quantity > 0 && S.dried[herb] >= quantity)) return;
    S.dried[herb] -= quantity;
    S.stock[herb] = (S.stock[herb] || 0) + quantity;
    return { herb, quantity };
  }

  if (task.kind === 'hang' || task.kind === 'collect') {
    const tray: Tray | null = S.rack[task.index];
    if (!tray?.busy) return;
    if (task.kind === 'hang') delete tray.busy;
    else {
      S.dried[tray.h] = (S.dried[tray.h] || 0) + tray.q;
      S.rack[task.index] = null;
    }
    return;
  }

  const plot: Plot | null = S.plots[task.index];
  if (task.kind === 'sow' && plot?.busy === 'sowing') delete plot.busy;
  if (task.kind === 'water' && plot?.busy === 'watering') {
    plot.m = Math.min(1.3, plot.m + 0.45);
    delete plot.busy;
  }
  if (task.kind === 'harvest' && plot?.busy === 'harvesting') {
    const quantity = harvestYield(plot);
    S.raw[plot.h] = (S.raw[plot.h] || 0) + quantity;
    S.plots[task.index] = null;
    return { herb: plot.h, quantity };
  }
}

export function finishGreenhouseJob(task: GardenJob): void {
  const result = completeGreenhouseJob(task);
  if (task.kind === 'water') {
    sfx.water();
    const [x, z] = plotPos(task.index);
    for (let k = 0; k < 14; k++) spawn({ x: x + (Math.random() - 0.5) * 0.25, y: 0.75 + Math.random() * 0.2, z: z + (Math.random() - 0.5) * 0.25, vy: -0.5, r: 0.01, c: '#9cc4d4', kind: 'drop', life: 1.2 });
  }
  if (result && (task.kind === 'harvest' || task.kind === 'macerate')) {
    const { herb, quantity } = result;
    toast(`+${quantity} ${herb}${task.kind === 'harvest' ? ' fresca' : ' em pó'}`);
    bus.emit(task.kind === 'harvest' ? 'garden:harvest' : 'powder:ready', { herb, qty: quantity });
  }
  render();
}

export function upgrade(id: UpgradeId): void {
  if (G.S.campaign) return;
  const cost = upgradeCost(id);
  if (cost == null) return;
  if (G.S.money < cost) return void toast('Moedas insuficientes');
  G.S.money -= cost;
  G.S.equip[id]++;
  ensureGreenhouse();
  toast(`${equip(id).name}: ${tierName(id)}`);
  render();
}

// ---- Layout shared with rendering -----------------------------------------------

export function plotPos(i: number): [number, number] {
  // The Império greenhouse grows to the left in two more rows of four.
  if (i >= 8) return [-0.6 + (i % 4) * 0.47, i < 12 ? 2.05 : 2.55];
  return [1.5 + (i % 4) * 0.47, i < 4 ? 2.05 : 2.55];
}

export function trayPos(i: number): [number, number, number] {
  const shelf = i % 3, col = Math.floor(i / 3);
  return [2.3 + col * 0.38, 1.14 + shelf * 0.35, 0.2];
}
