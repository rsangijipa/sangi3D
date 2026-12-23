import { afterEach, describe, expect, it, vi } from 'vitest';
import { fresh } from '../src/core/state.js';
import { activeProfile, storageKeys } from '../src/core/profile';
import { freshTycoon } from '../src/gameplay/tycoon/State';
import { validateSave } from '../src/persistence/SaveSchema';
import { SaveStore } from '../src/persistence/SaveStore';

afterEach(() => vi.unstubAllGlobals());

const stub = (entries: [string, string][]) => {
  const map = new Map(entries);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
    removeItem: (key: string) => map.delete(key),
  });
  return map;
};

describe('perfil separado do Império', () => {
  it('usa o clássico sem chave ou quando o armazenamento está bloqueado', () => {
    stub([]);
    expect(activeProfile()).toBe('classico');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(activeProfile()).toBe('classico');
  });
  it('começa na fase 1 e valida a prateleira', () => {
    const state = freshTycoon();
    expect(state.tycoon).toMatchObject({ phase: 1, shelf: [], profit: 0, sold: 0, shop: 0, report: null });
    expect(validateSave(state).state).not.toBeNull();
    state.tycoon.shelf = [{ recipe: 999 } as any];
    expect(validateSave(state).state).toBeNull();
  });
  it('grava o perfil do Império sem alterar a chave clássica', async () => {
    const classic = JSON.stringify(fresh());
    const map = stub([['atelie-aromas-v1', classic], ['atelie-imperio-v1', JSON.stringify(freshTycoon())]]);
    const store = new SaveStore(storageKeys('imperio'));
    await store.read();
    store.write({ ...freshTycoon(), money: 7 });
    await store.flush();
    expect(JSON.parse(map.get('atelie-imperio-v1')!).money).toBe(7);
    expect(map.get('atelie-aromas-v1')).toBe(classic);
  });
  it('arquiva save corrompido na chave de recuperação própria', async () => {
    const map = stub([['atelie-imperio-v1', '{quebrado'], ['atelie-aromas-v1', 'intacto']]);
    const store = new SaveStore(storageKeys('imperio'));
    expect(await store.read()).toBeNull();
    expect(store.recovery).toHaveLength(1);
    expect(map.has('atelie-imperio-recovery-v1')).toBe(true);
    expect(map.has('atelie-aromas-recovery-v1')).toBe(false);
    expect(map.get('atelie-aromas-v1')).toBe('intacto');
  });
});
