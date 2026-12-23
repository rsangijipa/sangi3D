import { beforeEach, describe, expect, it } from 'vitest';
import { freshTycoon, shelfKey } from '../../src/gameplay/tycoon/State';
import { addLot, setPrice } from '../../src/gameplay/tycoon/Shelf';
import { serve, visitorTick } from '../../src/gameplay/tycoon/Market';
import { deliver } from '../../src/gameplay/tycoon/Orders';
import { acceptLoan, closeDay, openDay, rescue, restartPhase } from '../../src/gameplay/tycoon/Day';
import { tycoonTick } from '../../src/gameplay/tycoon/tick';

let s: any;
const lot = (quality = 80) => addLot(s, { ref: 'r26', shape: 'Cone', oil: false, quality, cost: 3 });
const guest = (over = {}) => {
  s.tycoon.visitors = [{ id: 1, client: 'Lia', pick: shelfKey(s.tycoon.shelf[0]), qty: 3, price: 4, left: 50, patience: 60, said: '', ...over }];
};
beforeEach(() => { s = freshTycoon(); });

describe('balcão', () => {
  it('vende uma vez, com gorjeta', () => {
    lot(); guest();
    expect(serve(s, 1)).toMatchObject({ type: 'sold', units: 3, revenue: 12, tip: 1 });
    expect(serve(s, 1)).toBeNull();
    expect([s.money, s.tycoon.shelf[0].units]).toEqual([113, 9]);
  });
  it('vende só o que resta e nunca fica negativo', () => {
    lot(); s.tycoon.shelf[0].units = 2; guest({ left: 10 });
    expect(serve(s, 1)).toMatchObject({ units: 2, revenue: 8, tip: 0 });
    guest();
    expect(serve(s, 1)).toMatchObject({ type: 'left', reason: 'nothing' });
    expect(s.tycoon.shelf[0].units).toBe(0);
  });
  it('mantém o preço da chegada', () => {
    lot(); s.tycoon.phase = 2; guest({ left: 10 });
    expect(setPrice(s, shelfKey(s.tycoon.shelf[0]), 12)).toBe(true);
    expect(serve(s, 1)).toMatchObject({ revenue: 12 });
  });
  it('preço é fixo na fase 1', () => { lot(); expect(setPrice(s, shelfKey(s.tycoon.shelf[0]), 9)).toBe(false); });
  it('perdidos custam no máximo 2 de reputação', () => {
    lot();
    for (let id = 1; id <= 6; id++) { guest({ id, left: 0.5 }); s.tycoon.nextVisitor = 999; visitorTick(s, 1); }
    closeDay(s);
    expect(s.rep).toBe(48);
  });
});
describe('encomendas', () => {
  const order = (over = {}) => { s.tycoon.orders = [{ id: 9, client: 'Helena', kind: 'encomenda', ref: 'r26', shape: 'Cone', units: 10, minQ: 70, due: 1, pay: 60, accepted: true, ...over }]; };
  it('entrega uma vez e respeita a qualidade', () => {
    lot(60); order(); expect(deliver(s, 9)).toBeNull();
    s.tycoon.shelf[0].quality = 80;
    expect(deliver(s, 9)).toMatchObject({ type: 'delivered', pay: 60 });
    expect(deliver(s, 9)).toBeNull();
    expect(s.tycoon.shelf[0].units).toBe(2);
  });
  it('atraso pune uma vez; proposta não aceita não pune', () => {
    order(); closeDay(s); openDay(s); expect(s.rep).toBe(46);
    closeDay(s); expect(s.rep).toBe(46);
    s = freshTycoon(); order({ accepted: false }); closeDay(s); expect(s.rep).toBe(50);
  });
});
describe('fechamento e dívida', () => {
  it('cobra uma vez com o relatório aberto', () => {
    expect(closeDay(s)).toHaveLength(1);
    expect(closeDay(s)).toEqual([]);
    expect(tycoonTick(s, 1000)).toEqual([]);
    expect([s.money, s.day, s.tycoon.phaseProfit]).toEqual([98, 2, -2]);
  });
  const badDays = () => { for (let i = 0; i < 3; i++) { closeDay(s); openDay(s); } };
  it('empréstimo, depois reinício, preservando o que foi aprendido', () => {
    s.money = -50; badDays();
    expect(s.tycoon.loanOffer).toBe(60);
    acceptLoan(s); expect([s.money, s.tycoon.loan]).toEqual([4, 60]);
    s.tycoon.mastery.r26 = 4; s.tycoon.levels.loja = 2;
    s.money = -50; badDays();
    expect(s.tycoon.restartOffer).toBe(true);
    restartPhase(s);
    expect([s.money, s.tycoon.loan, s.tycoon.phaseProfit]).toEqual([100, 0, 0]);
    expect([s.tycoon.mastery.r26, s.tycoon.levels.loja]).toEqual([4, 2]);
  });
  it('resgate só para quem não consegue produzir, uma vez por dia', () => {
    s.money = 0; expect(rescue(s)).toBe(false);
    for (const k of Object.keys(s.stock)) s.stock[k] = 0;
    expect(rescue(s)).toBe(true);
    expect(s.stock['Lavanda']).toBe(2);
    for (const k of Object.keys(s.stock)) s.stock[k] = 0;
    expect(rescue(s)).toBe(false);
  });
});
it('recarregar no meio do dia continua igual', () => {
  lot(); for (let i = 0; i < 60; i++) tycoonTick(s, 1);
  const copy = JSON.parse(JSON.stringify(s));
  for (let i = 0; i < 60; i++) { tycoonTick(s, 1); tycoonTick(copy, 1); }
  expect(copy).toEqual(s);
});
