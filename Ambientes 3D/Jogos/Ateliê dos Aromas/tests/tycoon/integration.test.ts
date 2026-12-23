import { beforeEach, describe, expect, it, vi } from 'vitest';
import { G, fresh, now } from '../../src/core/state.js';
import { freshTycoon } from '../../src/gameplay/tycoon/State';
import { ensureBatchState } from '../../src/gameplay/Batches';
import { ensureGreenhouse, greenhouseTick, plotPos } from '../../src/gameplay/Greenhouse';
import { finish, newBatch, newBrandBatch, addOil, work } from '../../src/gameplay/production.js';
import { tick } from '../../src/gameplay/orders.js';
import { RECIPES } from '../../src/data/recipes.js';
import { tabGroups, tycoonTabGroups } from '../../src/data/catalog.js';
import { toast } from '../../src/audio/feedback.js';
import { customersEnabled } from '../../src/gameplay/Modes';
import { hired } from '../../src/gameplay/Assistant';
import { act, switchProfile } from '../../src/gameplay/tycoon/runtime';
import { buyStation } from '../../src/gameplay/tycoon/Stations';
import { rebuild } from '../../src/environments/workshop.js';
import { saveStore } from '../../src/persistence/SaveStore';
import { validateSave } from '../../src/persistence/SaveSchema';

vi.mock('../../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../../src/audio/feedback.js', () => ({ toast: vi.fn(), tone: vi.fn() }));
vi.mock('../../src/environments/workshop.js', () => ({ rebuild: vi.fn() }));
const g = G as any, idx = (id: string) => RECIPES.findIndex((r: any) => r.id === id);
const boot = (s: any) => { g.S = s; g.tab = 'Bancada'; g.sound = false; ensureBatchState(); ensureGreenhouse(); };
const done = (r: number) => Object.assign(g.S, { recipe: r, step: 6, amount: { ...RECIPES[r].items }, shape: 'Cone', water: 55, work: 10, scores: [100, 100, 100, 100, 100, 100], burn: true, burnAt: now() - 600 });
beforeEach(() => { vi.stubGlobal('document', { body: { classList: { remove: vi.fn() } } }); boot(freshTycoon()); });

describe('Império ligado ao jogo', () => {
  it('lote vira unidades e maestria, sem moedas', () => {
    done(idx('r26')); finish();
    expect(g.S.money).toBe(100);
    expect(g.S.tycoon.shelf[0]).toMatchObject({ ref: 'r26', units: 12, cost: 0.25 });
    expect(g.S.tycoon.mastery.r26).toBeGreaterThan(0);
    expect(g.tab).toBe('Loja');
  });
  it('recusa receita bloqueada', () => { newBatch(idx('r01')); expect(g.S.recipe).not.toBe(idx('r01')); newBatch(idx('r26')); expect(g.S.recipe).toBe(idx('r26')); });
  it('relógio do Império não cria pedidos clássicos', () => { tick(1); expect([g.S.orders.length, g.S.clock]).toEqual([0, 1]); });
  it('estação reduz toques', () => { g.S.step = 1; g.S.tycoon.levels.preparo = 3; work(); expect(g.S.work).toBe(4); });
  it('estufa climatizada não seca', () => {
    g.S.tycoon.levels.estufa = 4; ensureGreenhouse();
    g.S.plots[0] = { h: 'Lavanda', p: 0.1, m: 0.7 }; greenhouseTick(60);
    expect(g.S.plots[0].m).toBeCloseTo(0.7, 6);
  });
  it('16 canteiros sem sobreposição', () => {
    g.S.tycoon.levels.estufa = 4; ensureGreenhouse();
    expect(g.S.plots).toHaveLength(16);
    expect(new Set(g.S.plots.map((_: any, i: number) => plotPos(i).join())).size).toBe(16);
  });
});
it('clássico continua pagando lote avulso', () => {
  boot(fresh()); done(idx('r26')); finish();
  expect(g.S.money).toBeGreaterThan(100);
  expect(tabGroups[0].tabs).toEqual(['Campanha', 'Pedidos', 'Oficina', 'Horta', 'Mercado']);
});

describe('regras extras da ligação', () => {
  it('receita com óleo só ganha aroma com frasco, e o frasco conta no custo', () => {
    Object.assign(g.S.tycoon, { phase: 4 });
    done(idx('r01')); g.S.step = 3;
    addOil(); expect(g.S.oil).toBe(false);
    g.S.tycoon.oils.Lavanda = 1;
    addOil(); addOil();
    expect([g.S.oil, g.S.tycoon.oils.Lavanda]).toEqual([true, 0]);
    g.S.step = 6; finish();
    expect(g.S.tycoon.shelf[0]).toMatchObject({ ref: 'r01', oil: true });
  });
  it('mistura livre boa vira rascunho da marca, sem unidades', () => {
    g.S.tycoon.phase = 3; done(idx('r26')); g.S.mode = 'free'; finish();
    expect(g.S.tycoon.shelf).toEqual([]);
    expect(g.S.tycoon.draft).toMatchObject({ amount: RECIPES[idx('r26')].items });
  });
  it('pesquisa livre espera a fase 3', () => { newBatch(idx('r26'), 'free'); expect(g.S.mode).toBe('guided'); expect(toast).toHaveBeenCalled(); });
  it('produto da marca dosa sozinho e volta para a prateleira com o nome dele', () => {
    const amount = { 'Carvão vegetal': 2, Makko: 2, Lavanda: 2 };
    Object.assign(g.S.tycoon, { phase: 3, brand: [{ id: 'm1', name: 'Serra', amount, base: idx('r26') }] });
    newBrandBatch('m1');
    expect(g.S).toMatchObject({ product: 'm1', amount });
    expect(g.S.stock.Lavanda).toBe(1);
    expect(validateSave(structuredClone(g.S)).issues).toEqual([]);
    Object.assign(g.S, { step: 6, shape: 'Cone', water: 55, work: 10, scores: [100, 100, 100, 100, 100, 100], burn: true, burnAt: now() - 600 }); finish();
    expect(g.S.tycoon.shelf[0]).toMatchObject({ ref: 'm1', units: 12 });
    expect(g.S.product ?? null).toBeNull();
  });
  it('relatório aberto para a horta e os clientes', () => {
    ensureGreenhouse(); g.S.plots[0] = { h: 'Lavanda', p: 0.1, m: 0.7 };
    g.S.clock = 299.5; tick(1);
    expect(g.S.tycoon.report).not.toBeNull();
    greenhouseTick(10); tick(10);
    expect([g.S.plots[0].p, g.S.clock]).toEqual([0.1, 0]);
  });
  it('jardineira contratada trabalha; clientes clássicos ficam desligados', () => {
    expect([hired(), customersEnabled()]).toEqual([false, false]);
    g.S.tycoon.staff.jardineiro = true;
    expect(hired()).toBe(true);
  });
  it('abas do Império não repetem as clássicas', () => {
    expect(tycoonTabGroups.flatMap(x => x.tabs)).toEqual(['Loja', 'Oficina', 'Horta', 'Mercado', 'Evoluir', 'Equipe', 'Receitas', 'Ajustes']);
  });
  it('troca de modo grava antes, guarda o perfil e recarrega sem o endereço da aba', async () => {
    const steps: string[] = [], reload = vi.fn(() => { steps.push('reload'); });
    vi.spyOn(saveStore, 'write').mockImplementation(() => { steps.push('write'); });
    vi.spyOn(saveStore, 'flush').mockImplementation(async () => { steps.push('flush'); });
    const setItem = vi.fn(() => { steps.push('profile'); }), replaceState = vi.fn();
    vi.stubGlobal('localStorage', { setItem, getItem: () => null });
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', { pathname: '/play/x/', search: '?imperio=1', hash: '#receitas', reload });
    await switchProfile('imperio');
    expect(steps).toEqual(['write', 'flush', 'profile', 'reload']);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/play/x/?imperio=1');
    setItem.mockImplementation(() => { throw new Error('bloqueado'); });
    reload.mockClear();
    await switchProfile('classico');
    expect(reload).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Não foi possível trocar de modo neste navegador.');
    vi.restoreAllMocks();
  });
});

describe('a cena acompanha o negócio', () => {
  beforeEach(() => { vi.mocked(rebuild).mockClear(); Object.assign(g.S, { money: 5000 }); });
  it('melhoria comprada refaz só a sala da estação', () => {
    act((s: any) => { s.tycoon.phase = 3; });
    vi.mocked(rebuild).mockClear();
    act((s: any) => buyStation(s, 'estufa'));
    expect(vi.mocked(rebuild).mock.calls).toEqual([[['garden']]]);
    act((s: any) => { s.money = 0; return buyStation(s, 'secagem'); });
    expect(rebuild).toHaveBeenCalledTimes(1);
  });
  it('fase nova refaz todas as salas', () => {
    act((s: any) => { s.tycoon.phase = 2; });
    expect(vi.mocked(rebuild).mock.calls).toEqual([[['bench', 'workshop', 'garden', 'market']]]);
  });
});
