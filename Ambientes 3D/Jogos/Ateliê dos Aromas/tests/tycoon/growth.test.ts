import { beforeEach, describe, expect, it } from 'vitest';
import { freshTycoon } from '../../src/gameplay/tycoon/State';
import { addLot } from '../../src/gameplay/tycoon/Shelf';
import { closeDay, openDay } from '../../src/gameplay/tycoon/Day';
import { advancePhase, gainMastery, goalsMet } from '../../src/gameplay/tycoon/Progress';
import { buyStation, stationValue } from '../../src/gameplay/tycoon/Stations';
import { assign, hire, staffTick } from '../../src/gameplay/tycoon/Staff';
import { startStill, stillTick, useOil } from '../../src/gameplay/tycoon/Oils';
import { enterFair, fairScore, openBranch, registerBrand, setSignature } from '../../src/gameplay/tycoon/Brand';

let s: any;
beforeEach(() => { s = freshTycoon(); });
it('avança só com a meta e guarda os totais', () => {
  Object.assign(s.tycoon, { phaseProfit: 300, phaseSales: 9, lifetimeProfit: 300 });
  expect(advancePhase(s)).toBe(false);
  s.tycoon.phaseSales = 10; s.money = 250;
  expect([goalsMet(s), advancePhase(s)]).toEqual([true, true]);
  expect(s.tycoon).toMatchObject({ phase: 2, phaseProfit: 0, phaseSales: 0, lifetimeProfit: 300, entry: { money: 250 } });
});
it('nível 2 só na fase 3, por 250', () => {
  s.money = 249; expect(buyStation(s, 'estufa')).toBe('phase');
  s.tycoon.phase = 3; expect(buyStation(s, 'estufa')).toBe('money');
  s.money = 250; expect(buyStation(s, 'estufa')).toBe('ok');
  expect([s.money, stationValue(s, 'estufa', 'capacity'), s.tycoon.phaseProfit]).toEqual([0, 8, 0]);
  s.money = 9999; expect(buyStation(s, 'estufa')).toBe('phase');
});
describe('artesão', () => {
  beforeEach(() => { s.tycoon.phase = 3; s.money = 1000; hire(s, 'artesao'); });
  const id = () => s.tycoon.staff.artisans[0].id;
  it('exige maestria 3 e não passa de 4 estrelas', () => {
    expect(assign(s, id(), 'r26', 'Cone')).toBe(false);
    for (let i = 0; i < 20; i++) gainMastery(s, 'r26', 95);
    expect(assign(s, id(), 'r26', 'Cone')).toBe(true);
    staffTick(s, 100);
    expect(s.tycoon.shelf[0]).toMatchObject({ units: 12, quality: 89 });
  });
  it('sem insumo para e não cria produto', () => {
    s.tycoon.mastery.r26 = 4; assign(s, id(), 'r26', 'Cone'); s.stock['Lavanda'] = 0;
    staffTick(s, 1000);
    expect(s.tycoon.shelf).toEqual([]);
    expect(s.tycoon.staff.artisans[0].waiting).toContain('Lavanda');
  });
  it('só um na fase 3', () => { expect(hire(s, 'artesao')).toBe('max'); });
});
it('óleo: 6 ervas viram 3 frascos', () => {
  s.tycoon.phase = 3; s.money = 600; s.dried['Lavanda'] = 6;
  expect(startStill(s, 'Lavanda')).toBe(false);
  expect(buyStation(s, 'destilador')).toBe('ok');
  expect(startStill(s, 'Lavanda')).toBe(true);
  stillTick(s, 90);
  expect([s.dried['Lavanda'], s.tycoon.oils['Lavanda'], useOil(s, 'Lavanda'), useOil(s, 'Rosa')]).toEqual([0, 3, true, false]);
});
describe('Grande Feira', () => {
  const ready = () => {
    s.tycoon.phase = 6; s.money = 26000 * 3;
    for (let i = 0; i < 3; i++) expect(openBranch(s)).toBe('ok');
    const b = registerBrand(s, { name: 'Noite Clara', amount: { Lavanda: 2, 'Madeira neutra': 2, Makko: 2 }, base: 25, quality: 90 })!;
    setSignature(s, b.id);
    for (const ref of [b.id, 'r21', 'r22', 'r23', 'r24', 'r25', 'r26', 'r27', 'r28', 'r29']) for (let k = 0; k < 20; k++) addLot(s, { ref, shape: 'Bolinha', oil: false, quality: 90, cost: 3 });
  };
  it('sem filiais não inscreve', () => { s.tycoon.phase = 6; expect(enterFair(s)).toBe(false); });
  it('vence, ou perde e pode tentar depois', () => {
    ready(); expect(enterFair(s)).toBe(true);
    s.tycoon.phaseDelivered = 5; expect(fairScore(s)).toBeCloseTo(96, 0);
    for (let i = 0; i < 3; i++) { closeDay(s); openDay(s); }
    expect(s.tycoon.won).toBe(true);
    s = freshTycoon(); ready(); s.tycoon.phaseDelivered = 0; s.tycoon.shelf.length = 1; enterFair(s);
    for (let i = 0; i < 3; i++) { closeDay(s); openDay(s); }
    expect([s.tycoon.won, enterFair(s)]).toEqual([false, false]);
    for (let i = 0; i < 5; i++) { closeDay(s); openDay(s); }
    expect(enterFair(s)).toBe(true);
  });
});
