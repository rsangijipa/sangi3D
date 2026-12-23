import { beforeEach, expect, it } from 'vitest';
import { freshTycoon, shelfKey } from '../../src/gameplay/tycoon/State';
import { addLot, freeUnits, setHeld } from '../../src/gameplay/tycoon/Shelf';
import { serve } from '../../src/gameplay/tycoon/Market';
import { deliver } from '../../src/gameplay/tycoon/Orders';
import { closeDay, openDay, rescue, restartPhase } from '../../src/gameplay/tycoon/Day';
import { assign, hire, restock, setBuyer, staffTick } from '../../src/gameplay/tycoon/Staff';
import { buySupply } from '../../src/gameplay/tycoon/Supplies';
import { buyStation } from '../../src/gameplay/tycoon/Stations';
import { validateSave } from '../../src/persistence/SaveSchema';

let s: any;
beforeEach(() => { s = freshTycoon(); });
const lot = (quality = 80) => addLot(s, { ref: 'r26', shape: 'Cone', oil: false, quality, cost: 3 });

it('o balcão não vende o que foi prometido a uma encomenda', () => {
  const item = lot();
  s.tycoon.orders = [{ id: 9, client: 'Lia', kind: 'encomenda', ref: 'r26', shape: 'Cone', units: 10, minQ: 70, due: 3, pay: 60, accepted: true }];
  expect(freeUnits(s, item)).toBe(2);
  s.tycoon.visitors = [{ id: 1, client: 'Rafael', pick: shelfKey(item), qty: 4, price: 4, left: 50, patience: 60, said: '' }];
  expect(serve(s, 1)).toMatchObject({ units: 2 });
  expect(item.units).toBe(10);
});
it('sem dinheiro, o crédito diário compra o básico até o limite', () => {
  s.money = 0;
  expect(buySupply(s, 'Makko', 50)).toBe(true);
  expect(buySupply(s, 'Makko', 50)).toBe(false);
  expect(buySupply(s, 'Benjoim', 1)).toBe(false);
  expect(s.money).toBe(-25);
});
it('caixa negativo e fase reiniciada sempre deixam produzir de novo', () => {
  s.money = -80;
  for (const k of Object.keys(s.stock)) s.stock[k] = 0;
  expect(rescue(s)).toBe(true);
  s.tycoon.entry = { money: 0, stock: {}, shelf: [] };
  restartPhase(s);
  expect(s.money).toBeGreaterThanOrEqual(100);
});
it('trocar a receita do artesão devolve os insumos', () => {
  s.tycoon.phase = 3; s.money = 1000; s.tycoon.mastery = { r26: 4, r21: 4 };
  hire(s, 'artesao');
  const id = s.tycoon.staff.artisans[0].id, before = { ...s.stock };
  assign(s, id, 'r26', 'Cone'); staffTick(s, 1);
  expect(s.stock['Lavanda']).toBe(before['Lavanda'] - 1);
  assign(s, id, null, 'Cone');
  expect(s.stock).toEqual(before);
});
it('o comprador respeita o teto e o caixa', () => {
  s.tycoon.phase = 5; s.money = 830; hire(s, 'comprador'); setBuyer(s, 200, 1000);
  restock(s);
  expect(s.money).toBeGreaterThanOrEqual(0);
  s.money = 1000; setBuyer(s, 200, 50); restock(s);
  expect(s.money).toBeGreaterThanOrEqual(950);
});
it('a loja melhor sobe só os preços que estavam na referência', () => {
  s.tycoon.phase = 3; s.money = 250;
  const a = lot(), b = addLot(s, { ref: 'r24', shape: 'Vareta', oil: false, quality: 80, cost: 4 });
  b.price = 7;
  expect(buyStation(s, 'loja')).toBe('ok');
  expect([a.price, b.price]).toEqual([5, 7]);
});
it('um negócio em andamento passa pela validação do save', () => {
  s.tycoon.phase = 5; s.money = 5000; s.tycoon.mastery = { r26: 4 };
  hire(s, 'artesao'); hire(s, 'vendedor'); hire(s, 'comprador'); lot();
  assign(s, s.tycoon.staff.artisans[0].id, 'r26', 'Cone'); staffTick(s, 30);
  closeDay(s); openDay(s); closeDay(s);
  expect(validateSave(JSON.parse(JSON.stringify(s))).issues).toEqual([]);
});
it('produto guardado sai do balcão, mas continua servindo encomendas', () => {
  const item = lot();
  expect(setHeld(s, shelfKey(item), true)).toBe(true);
  expect(freeUnits(s, item)).toBe(0);
  s.tycoon.orders = [{ id: 9, client: 'Lia', kind: 'encomenda', ref: 'r26', shape: 'Cone', units: 10, minQ: 70, due: 3, pay: 60, accepted: true }];
  expect(deliver(s, 9)).toMatchObject({ type: 'delivered' });
});
