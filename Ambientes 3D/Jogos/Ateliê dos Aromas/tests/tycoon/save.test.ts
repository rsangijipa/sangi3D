import { afterEach, describe, expect, it, vi } from 'vitest';
import { fresh } from '../../src/core/state.js';
import { activeProfile, storageKeys } from '../../src/core/profile';
import { freshTycoon, roll, unlockedRecipes } from '../../src/gameplay/tycoon/State';
import { validateSave } from '../../src/persistence/SaveSchema';
import { SaveStore } from '../../src/persistence/SaveStore';

afterEach(() => vi.unstubAllGlobals());
const stub = (entries: [string, string][]) => {
  const m = new Map(entries);
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
  return m;
};
describe('perfil', () => {
  it('fica oculto até o lançamento', () => {
    stub([['atelie-perfil', 'imperio']]);
    expect(activeProfile('', false)).toBe('classico');
    expect(activeProfile('?imperio=1', false)).toBe('imperio');
    expect(activeProfile('', true)).toBe('imperio');
  });
  it('armazenamento bloqueado abre o clássico', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(activeProfile('', true)).toBe('classico');
  });
});
describe('save', () => {
  it('estado inicial e sorteio reproduzível', () => {
    const a = freshTycoon(), b = structuredClone(a);
    expect(a.tycoon).toMatchObject({ phase: 1, shelf: [], visitors: [], loan: 0 });
    expect(unlockedRecipes(a)).toEqual(['r21', 'r25', 'r26']);
    expect([roll(a), roll(a)]).toEqual([roll(b), roll(b)]);
  });
  it('aceita caixa negativo só no Império', () => {
    expect(validateSave({ ...freshTycoon(), money: -40 }).state).not.toBeNull();
    expect(validateSave({ ...fresh(), money: -40 }).state).toBeNull();
  });
  it.each([
    ['versão futura', (t: any) => { t.version = 2; }], ['fase 7', (t: any) => { t.phase = 7; }],
    ['unidades negativas', (t: any) => { t.shelf = [{ ref: 'r21', shape: 'Cone', oil: false, units: -1, quality: 80, cost: 1, price: 4, pack: 'none' }]; }],
    ['receita inexistente', (t: any) => { t.shelf = [{ ref: 'r99', shape: 'Cone', oil: false, units: 1, quality: 80, cost: 1, price: 4, pack: 'none' }]; }],
    ['lucro NaN', (t: any) => { t.phaseProfit = NaN; }], ['nível 5', (t: any) => { t.levels.loja = 5; }],
  ])('rejeita %s', (_n, corrupt) => {
    const s = freshTycoon(); corrupt(s.tycoon);
    expect(validateSave(s).state).toBeNull();
  });
  it('perfil com defeito não toca no outro', async () => {
    const m = stub([['atelie-imperio-v1', '{quebrado'], ['atelie-aromas-v1', 'intacto']]);
    const store = new SaveStore(storageKeys('imperio'));
    expect(await store.read()).toBeNull();
    expect(store.recovery).toHaveLength(1);
    expect(m.has('atelie-imperio-recovery-v1')).toBe(true);
    expect(m.has('atelie-aromas-recovery-v1')).toBe(false);
    expect(m.get('atelie-aromas-v1')).toBe('intacto');
  });
});
