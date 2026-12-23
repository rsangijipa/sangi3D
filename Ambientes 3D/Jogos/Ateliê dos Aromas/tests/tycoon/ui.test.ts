import { describe, expect, it, vi } from 'vitest';
import { advice } from '../../src/ui/tycoon/report';
import { chartScale } from '../../src/ui/tycoon/chart';
import { coins, dueText, furthestGoal, orderText, ticketLabel, unitsOf } from '../../src/ui/tycoon/texts';
import { needsRescue, rescue } from '../../src/gameplay/tycoon/Day';
import { addLot } from '../../src/gameplay/tycoon/Shelf';
import { freshTycoon, type Order, type Visitor } from '../../src/gameplay/tycoon/State';

vi.mock('../../src/gameplay/tycoon/runtime', () => ({ act: vi.fn() }));

const report = (over = {}) => ({ day: 1, sales: 40, tips: 0, orders: 0, branches: 0, cogs: 3, rent: 2, wages: 0, profit: 35, units: 10, missed: 0, rep: 2, tip: '', top: [], ...over });
const visitor = (over = {}): Visitor => ({ id: 1, client: 'Lia', pick: 'r25|Cone|0', qty: 3, price: 4, left: 40, patience: 60, said: '', ...over });

describe('conselho do dia', () => {
  it('prioriza o problema mais útil', () => {
    const s = freshTycoon();
    expect(advice(s, report({ missed: 4 }))).toBe('4 clientes foram embora sem atendimento. Toque nas fichas para vender de qualquer aba.');
    expect(advice(s, report({ units: 0, sales: 0 }))).toBe('Nada foi vendido. Produza um lote antes de abrir.');
    s.money = -5;
    expect(advice(s, report())).toBe('O caixa está negativo. Venda o que tem antes de comprar mais.');
  });
  it('avisa da prateleira vazia e da meta cumprida', () => {
    const s = freshTycoon();
    expect(advice(s, report())).toBe('A prateleira ficou vazia. Produza antes de abrir o próximo dia.');
    addLot(s, { ref: 'r26', shape: 'Cone', oil: false, quality: 80, cost: 3 });
    Object.assign(s.tycoon, { phaseProfit: 300, phaseSales: 10 });
    expect(advice(s, report())).toBe('As metas desta fase estão cumpridas. Você já pode avançar.');
  });
});

describe('textos do balcão', () => {
  it('nome acessível da ficha', () => {
    const s = freshTycoon(), item = addLot(s, { ref: 'r25', shape: 'Cone', oil: false, quality: 80, cost: 3 });
    expect(item.units).toBe(12);
    expect(ticketLabel(s, visitor())).toMatch(/^Vender 3 cones de .+ para Lia, 12 moedas$/);
    expect(ticketLabel(s, visitor({ qty: 1, price: 1 }))).toMatch(/^Vender 1 cone de .+ para Lia, 1 moeda$/);
  });
  it('plural, moedas e prazo em português', () => {
    expect([unitsOf(1, 'Vareta'), unitsOf(10, 'Bolinha')]).toEqual(['1 vareta', '10 bolinhas']);
    expect([coins(1500), coins(-20.4), coins(0)]).toEqual(['1.500 ◈', '−20 ◈', '0 ◈']);
    expect([dueText(5, 5), dueText(6, 5), dueText(8, 5)]).toEqual(['vence hoje', 'vence amanhã', 'até o dia 8']);
  });
  it('encomenda explica tudo antes de aceitar', () => {
    const s = freshTycoon();
    const order: Order = { id: 1, client: 'Helena', kind: 'encomenda', ref: 'r25', shape: 'Cone', units: 14, minQ: 70, due: 3, pay: 84, accepted: false };
    expect(orderText(s, order)).toMatch(/^14 cones de .+ · qualidade mínima 70% · até o dia 3 · paga 84 ◈$/);
  });
  it('mostra a meta mais distante', () => {
    const s = freshTycoon();
    Object.assign(s.tycoon, { phaseProfit: 150, phaseSales: 2 });
    expect(furthestGoal(s)).toMatchObject({ label: 'Vendas', current: 2, target: 10 });
  });
});

describe('gráfico', () => {
  it('a escala sempre inclui o zero e suporta prejuízo', () => {
    expect(chartScale([10, 20])).toEqual({ min: 0, max: 20 });
    expect(chartScale([-5, 20])).toEqual({ min: -5, max: 20 });
    expect(chartScale([])).toEqual({ min: 0, max: 1 });
    expect(chartScale([0, 0])).toEqual({ min: 0, max: 1 });
  });
});

describe('kit de emergência', () => {
  it('só é oferecido a quem não consegue produzir, uma vez por dia', () => {
    const s = freshTycoon();
    expect(needsRescue(s)).toBe(false);
    s.money = 0; s.stock = {};
    expect(needsRescue(s)).toBe(true);
    expect(rescue(s)).toBe(true);
    expect(needsRescue(s)).toBe(false);
  });
});
