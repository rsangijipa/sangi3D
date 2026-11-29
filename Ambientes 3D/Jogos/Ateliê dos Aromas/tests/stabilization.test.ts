import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fresh, G, now } from '../src/core/state.js';
import { validateSave } from '../src/persistence/SaveSchema';
import { SaveStore } from '../src/persistence/SaveStore';
import { adjustReservation, CONVERSIONS, stockQuantity } from '../src/gameplay/Inventory';
import { allLots, cureProgress, dropLotsForOrder, ensureBatchState, startLot, switchTo } from '../src/gameplay/Batches';
import { advanceTimeline, ensureTimeline } from '../src/core/SessionTime';
import { ensureGreenhouse } from '../src/gameplay/Greenhouse';
import { levelTick, startLevel, exitLevel, LEVELS } from '../src/gameplay/LevelManager';
import { advance, finish, workshopLocked } from '../src/gameplay/production.js';
import { GameClock } from '../src/core/GameClock';
import recipes from '../data/recipes.json';

vi.mock('../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../src/audio/feedback.js', () => ({ toast: vi.fn(), tone: vi.fn() }));
const game = G as any;
beforeEach(() => { game.S = fresh(); game.sound = false; game.tab = 'Bancada'; ensureBatchState(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('save schema and recovery', () => {
  it('does not overwrite an unchecked database with a fresh mirror when storage cannot be read', async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) });
    const store = new SaveStore(); await store.read(); store.write(fresh());
    expect(storage.has('atelie-aromas-v1')).toBe(false); expect(store.storageWarning).toContain('apenas nesta aba');
  });
  it.each(['null', ''])('treats a stored null or empty string as corruption, not a missing save', async raw => {
    const storage = new Map([['atelie-aromas-v1', raw]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) });
    const store = new SaveStore(); expect(await store.read()).toBeNull(); expect(store.recovery).toHaveLength(1);
    expect(storage.get('atelie-aromas-v1')).toBe(raw);
  });
  it.each([null, [], {}, { ...fresh(), amount: null }, { ...fresh(), collection: null }, { ...fresh(), stock: { Lavanda: NaN } }, { ...fresh(), batches: [{ recipe: 999, amount: {} }] }, { ...fresh(), equip: null }, { ...fresh(), timeline: { version: 1, time: Infinity, paused: false } }])('rejects unsafe state without throwing', value => {
    expect(validateSave(value).state).toBeNull();
  });
  it('migrates intact legacy saves idempotently without changing amounts or capabilities', () => {
    const old = { ...fresh(), amount: { Lavanda: 2 }, _savedAt: 1700000000000 };
    const first = validateSave(old).state!;
    expect(first.stock).toEqual(old.stock); expect(first.amount).toEqual(old.amount);
    expect(first.timeline.time).toBe(1700000000);
    expect(validateSave(first).state).toEqual(first);
  });
  it('quarantines a malformed mirror and does not overwrite it before an explicit recovery choice', async () => {
    const storage = new Map<string, string>([['atelie-aromas-v1', '{broken']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) });
    const store = new SaveStore();
    expect(await store.read()).toBeNull();
    expect(store.recoveryArchived).toBe(true);
    store.write(fresh()); expect(storage.get('atelie-aromas-v1')).toBe('{broken');
    expect(store.recoveryJson()).toContain('{broken');
    expect(store.acceptRecovery()).toBe(true);
    store.write(fresh()); await store.flush();
    expect(JSON.parse(storage.get('atelie-aromas-v1')!).recipe).toBe(0);
  });
  it('keeps writes blocked when both storage and backup are unavailable', async () => {
    vi.stubGlobal('localStorage', { getItem: () => '{broken', setItem: () => { throw new Error('blocked'); } });
    const store = new SaveStore(); await store.read();
    expect(store.acceptRecovery()).toBe(false);
    expect(store.acceptRecovery(true)).toBe(true);
  });
});

describe('material conservation and provenance', () => {
  it('never credits creative material into paid inventory, even after reload', () => {
    const S = game.S, initial = S.stock['Carvão vegetal'];
    expect(adjustReservation(S, 'Carvão vegetal', 10, 'g', true)).toBe(true);
    const reloaded = validateSave(S).state!;
    expect(adjustReservation(reloaded, 'Carvão vegetal', -10, 'g', false)).toBe(true);
    expect(reloaded.stock['Carvão vegetal']).toBe(initial);
  });
  it('refunds exactly the paid portion of a mixed reservation regardless of the current mode', () => {
    const S = game.S, initial = S.stock.Lavanda;
    adjustReservation(S, 'Lavanda', 2, 'g', false);
    adjustReservation(S, 'Lavanda', 3, 'g', true);
    adjustReservation(S, 'Lavanda', -4, 'g', false);
    expect(S.stock.Lavanda).toBe(initial - 1);
    adjustReservation(S, 'Lavanda', -1, 'g', true);
    expect(S.stock.Lavanda).toBe(initial); expect(S.amount.Lavanda).toBe(0);
  });
  it('preserves reservations on parked lots and applies the same expiry rule to both lots', () => {
    const S = game.S;
    startLot(0, 'guided', 11, 'Cone'); adjustReservation(S, 'Lavanda', 1, 'g', false);
    const first = S.batchId;
    startLot(0, 'guided', 12, 'Cone'); adjustReservation(S, 'Lavanda', 1, 'g', false);
    dropLotsForOrder(11); dropLotsForOrder(12); dropLotsForOrder(11);
    expect(allLots()).toHaveLength(2);
    expect(allLots().every(b => b.active === null)).toBe(true);
    expect(allLots().reduce((s, b) => s + b.amount.Lavanda, S.stock.Lavanda)).toBe(3);
    switchTo(first); expect(S.reservations.Lavanda.paid).toBe(1);
  });
  it('preserves campaign/free-play reservations and practice identifiers', () => {
    game.S.amount = { Lavanda: 1 }; delete game.S.reservations; ensureBatchState(); game.S.moduleId = 'm06';
    startLevel(1); exitLevel();
    expect(game.S.reservations.Lavanda.paid).toBe(1); expect(game.S.moduleId).toBe('m06');
  });
  it('makes every recipe measure explicit without changing legacy costs', () => {
    for (const recipe of recipes) for (const [name, qty] of Object.entries(recipe.items)) expect(stockQuantity(name, qty, recipe.unit)).toBe(qty);
    expect(Object.keys(CONVERSIONS).length).toBeGreaterThan(30);
    const before = game.S.stock.Lavanda;
    expect(adjustReservation(game.S, 'Lavanda', 1000, 'col.', false)).toBe(false);
    expect(game.S.stock.Lavanda).toBe(before);
    expect(adjustReservation(game.S, 'Lavanda', NaN, 'g', false)).toBe(false);
  });
});

describe('time, challenges and practice', () => {
  it('blocks production during pause without rendering it as an ended campaign shift', () => {
    ensureTimeline(game.S).paused = true;
    game.S.step = 6; game.S.burn = true; game.S.burnAt = now() - 7; game.S.scores = [100,100,100,100,100,100];
    expect(workshopLocked()).toBe(false); finish(); expect(game.S.completed).toBe(0);
    game.S.timeline.paused = false; finish(); expect(game.S.completed).toBe(1);
  });
  it('migrates legacy plant timestamps at saved session time without offline growth', () => {
    game.S._savedAt = 1000000; ensureTimeline(game.S);
    game.S.plots[0] = { h: 'Lavanda', t: 995 };
    ensureGreenhouse(); expect(game.S.plots[0].p).toBeCloseTo(5 / 35);
  });
  it('keeps an in-progress inspection when its save is reloaded', () => {
    const saved = { ...fresh(), step: 6, burn: true, burnAt: 1000, _savedAt: 1002000 };
    const loaded = validateSave(saved).state!;
    expect(loaded.burn).toBe(true); expect(loaded.timeline.time - loaded.burnAt).toBe(2);
    expect(validateSave(loaded).state?.burn).toBe(true);
  });
  it.each(['rush', 'perfect', 'bulk', 'humid'])('applies the declared %s challenge', challenge => {
    const config = LEVELS.find(l => l.challenge === challenge)!;
    expect(config).toBeDefined(); startLevel(config.id); levelTick();
    const order = game.S.orders[0]; expect(order).toBeDefined();
    if (challenge === 'rush') expect(order.patience).toBeLessThan(config.orders.patienceSec);
    if (challenge === 'perfect') expect(order.minQ).toBe(85);
    if (challenge === 'bulk') { expect(order.type).toBe('atacado'); expect(order.items).toHaveLength(2); }
    if (challenge === 'humid') { expect(game.S.campaign.cureMultiplier).toBe(1.25); expect(game.S.campaign.herbMultiplier).toBe(1.15); }
  });
  it('ignores civil clock jumps and does not advance while paused', () => {
    const t = ensureTimeline(game.S).time; game.S.cureAt = t; game.S.step = 5;
    advanceTimeline(game.S, 10); expect(now()).toBe(t + 10);
    game.S.timeline.paused = true; advanceTimeline(game.S, 60);
    vi.useFakeTimers(); vi.setSystemTime(new Date('2099-01-01'));
    expect(now()).toBe(t + 10); expect(cureProgress(game.S)).toBeCloseTo(10 / 45);
    game.S.timeline.paused = false; advanceTimeline(game.S, 35); expect(cureProgress(game.S)).toBe(1);
  });
  it('advances the timeline before fixed callbacks and caps long frame gaps', () => {
    let stamp = 0; vi.stubGlobal('performance', { now: () => stamp });
    const clock = new GameClock(); let time = 0; let observed = 0;
    clock.onAdvance(dt => { time += dt; }); clock.every(1, () => { observed = time; });
    stamp = 60_000; clock.update();
    expect(time).toBe(5); expect(observed).toBe(5);
    clock.setPaused(true); stamp += 60_000; clock.update(); expect(time).toBe(5);
  });
  it('preserves both lots when the real campaign expiry transition runs', () => {
    ensureTimeline(game.S); startLevel(1); levelTick();
    const order = game.S.orders[0];
    startLot(order.recipe, 'guided', order.id, 'Cone'); game.S.amount = { Lavanda: 1 };
    startLot(order.recipe, 'guided', order.id, 'Cone'); game.S.amount = { Lavanda: 1 };
    advanceTimeline(game.S, order.patience + 1); levelTick();
    expect(allLots()).toHaveLength(2); expect(allLots().every(b => b.active === null)).toBe(true);
    expect(game.S.campaign.failed).toBe(1);
  });
  it('stores the humidity-adjusted cure duration on the lot', () => {
    const humid = LEVELS.find(l => l.challenge === 'humid')!;
    startLevel(humid.id); game.S.recipe = 0; game.S.step = 4; game.S.scores = [100,100,100,100];
    advance(100); expect(game.S.cureDuration).toBe(56.25);
    expect(validateSave(game.S).state?.cureDuration).toBe(56.25);
  });
  it('records distinct completed practices without changing certifications or paying quizzes twice', () => {
    game.S.school = { done: { m06: 100 }, log: [] };
    const initialMoney = game.S.money;
    for (const id of ['m06', 'm07']) {
      Object.assign(game.S, { mode: 'lesson', moduleId: id, recipe: 0, step: 6, scores: [100,100,100,100,100,100], amount: {}, water: 55, burn: true, burnAt: now() - 7 });
      finish();
    }
    expect(game.S.school.practices.map((p: any) => p.id)).toEqual(['m07','m06']);
    expect(game.S.school.done.m06).toBe(100); expect(game.S.money).toBe(initialMoney);
  });
});
