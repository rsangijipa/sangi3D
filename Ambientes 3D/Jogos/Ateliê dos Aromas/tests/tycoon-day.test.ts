import { beforeEach, describe, expect, it } from 'vitest';
import { G } from '../src/core/state.js';
import { freshTycoon, unlockedRecipes } from '../src/gameplay/tycoon/State';
import { addLot, setPrice } from '../src/gameplay/tycoon/Shelf';
import { advancePhase, closeDay, dismissReport, goalStatus, rescue, tycoonTick } from '../src/gameplay/tycoon/Day';
import { stationLevel, upgradeStation } from '../src/gameplay/tycoon/Upgrades';
import { ensureGreenhouse } from '../src/gameplay/Greenhouse';
import { RECIPES } from '../src/data/recipes.js';

const game = G as any;
const idx = (id: string) => RECIPES.findIndex((recipe: any) => recipe.id === id);

beforeEach(() => {
  game.S = freshTycoon();
  ensureGreenhouse();
});

describe('prateleira e fechamento do dia', () => {
  it('vende unidades, cobra aluguel e atualiza reputação uma única vez', () => {
    expect(addLot(game.S, { recipe: idx('r26'), shape: 'Cone', quality: 80, cost: 3 })).toBe(12);
    const report = closeDay(game.S)!;
    expect(report).toMatchObject({ revenue: 40, cogs: 2.5, rent: 2, profit: 35.5 });
    expect(game.S.money).toBe(138);
    expect(game.S.tycoon.shelf[0].units).toBe(2);
    expect(game.S.rep).toBe(52);
    expect(game.S.day).toBe(2);
    expect(closeDay(game.S)).toBeNull();
    expect(tycoonTick(game.S, 10_000)).toBe(false);
    dismissReport(game.S);
    expect(tycoonTick(game.S, 10_000)).toBe(true);
  });
  it('mantém preço fixo durante a primeira fase', () => {
    addLot(game.S, { recipe: idx('r26'), shape: 'Cone', quality: 80, cost: 3 });
    expect(setPrice(game.S, idx('r26'), 'Cone', 9)).toBe(false);
  });
  it('só libera receitas da fase ativa', () => {
    expect(unlockedRecipes(game.S)).toHaveLength(3);
  });
  it('resgata quando não existe maneira de voltar a produzir', () => {
    game.S.money = 0;
    expect(rescue(game.S)).toBe(false);
    for (const key of Object.keys(game.S.stock)) game.S.stock[key] = 0;
    expect(rescue(game.S)).toBe(true);
    expect(game.S.money).toBe(20);
  });
});

describe('metas e melhorias', () => {
  it('libera a fase 2 e os upgrades de nível 2 apenas quando permitido', () => {
    expect(upgradeStation('greenhouse')).toBe('phase');
    game.S.tycoon.phase = 2;
    game.S.money = 99;
    expect(upgradeStation('greenhouse')).toBe('money');
    game.S.money = 100;
    expect(upgradeStation('greenhouse')).toBe('ok');
    expect([stationLevel('greenhouse'), game.S.money, game.S.plots.length]).toEqual([1, 0, 8]);
    expect(upgradeStation('greenhouse')).toBe('max');
  });
  it('avança da fase 1 após cumprir as duas metas', () => {
    game.S.tycoon.profit = 300;
    game.S.tycoon.sold = 10;
    expect(goalStatus(game.S).done).toBe(true);
    expect(advancePhase(game.S)).toBe(true);
    expect(game.S.tycoon.phase).toBe(2);
    expect(advancePhase(game.S)).toBe(false);
  });
});
