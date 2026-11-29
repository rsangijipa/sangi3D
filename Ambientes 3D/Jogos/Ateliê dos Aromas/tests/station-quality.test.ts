import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fresh, G } from '../src/core/state.js';
import { ensureBatchState } from '../src/gameplay/Batches';
import { acceptOrder } from '../src/gameplay/orders.js';
import { finish, ignite, newBatch, selectPackaging } from '../src/gameplay/production.js';
import { doughProfile, explainResult, inspectBurn, OBSERVATION_SECONDS } from '../src/gameplay/StationQuality';

vi.mock('../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../src/audio/feedback.js', () => ({ tone: vi.fn(), toast: vi.fn() }));

const state = G as any;

beforeEach(() => {
  state.S = fresh();
  ensureBatchState();
});
afterEach(() => vi.unstubAllGlobals());

describe('workshop quality', () => {
  it('opens the production bench at dosage when the player accepts a customer order', () => {
    vi.stubGlobal('document', { body: { classList: { remove: vi.fn() } } });
    vi.stubGlobal('confirm', () => true);
    const order = { id: 17, recipe: 0, shape: 'Cone' };
    state.tab = 'Pedidos';
    acceptOrder(order);
    expect(state.tab).toBe('Bancada');
    expect(state.S).toMatchObject({ active: 17, recipe: 0, step: 0, amount: {} });
  });

  it('varies dough hydration by recipe and reflects water and oil in the inspection', () => {
    expect(doughProfile(0)).not.toEqual(doughProfile(23));
    const base = { recipe: 0, mode: 'guided', scores: [100, 100, 100, 100, 100, 100], shape: 'Cone', water: 55, oil: false };
    const balanced = inspectBurn({ ...base, oil: true });
    expect(balanced.aroma).toBeGreaterThan(inspectBurn(base).aroma);
    expect(balanced.continuity).toBeGreaterThan(inspectBurn({ ...base, water: 5 }).continuity);
  });

  it('requires an observation interval before paying or recording a lot', () => {
    const S = state.S;
    Object.assign(S, { step: 6, water: 55, scores: [100, 100, 100, 100, 100, 100] });
    ignite();
    finish();
    expect(S.collection).toHaveLength(0);
    S.burnAt -= OBSERVATION_SECONDS;
    finish();
    expect(S.collection).toHaveLength(1);
    expect(S.collection[0].inspection.quality).toBe(S.collection[0].q);
  });

  it('rejects production changes after a campaign result exists', () => {
    const S = state.S;
    S.campaign = { result: {} };
    const id = S.batchId;
    newBatch(1);
    expect(S.batchId).toBe(id);
    expect(S.recipe).toBe(0);
  });

  it('rejects production as soon as the campaign clock expires', () => {
    const S = state.S;
    S.campaign = { endsAt: Date.now() / 1000 - 1, result: null };
    newBatch(1);
    expect(S.recipe).toBe(0);
  });

  it('defers compound payment and refuses payment for a rejected multi-item order', () => {
    const S = state.S;
    const order = {
      id: 1, pay: 50, client: 'Dona Cida', minQ: 85, shape: 'Cone',
      items: [{ recipe: 0, shape: 'Cone', done: false }, { recipe: 0, shape: 'Vareta', done: false }],
    };
    S.orders = [order];
    for (let item = 0; item < 2; item++) {
      Object.assign(S, { active: order.id, item, step: 6, water: 55, scores: [100, 100, 100, 100, 100, 100] });
      ignite();
      S.burnAt -= OBSERVATION_SECONDS;
      finish();
      expect(S.money).toBe(100);
    }
  });

  it('requires and consumes exactly one packaging unit for a gift delivery', () => {
    const S = state.S;
    S.orders = [{ id: 1, recipe: 0, shape: 'Cone', type: 'presente', pay: 50, client: 'Dona Cida', minQ: 85 }];
    S.packagingStock = { kraft: 1, box: 0 };
    Object.assign(S, { step: 6, active: 1, water: 55, scores: [100, 100, 100, 100, 100, 100] });
    ignite();
    S.burnAt -= OBSERVATION_SECONDS;
    finish();
    expect(S.collection).toHaveLength(0);
    selectPackaging('box');
    expect(S.packageStyle).toBeFalsy();
    selectPackaging('kraft');
    expect(S.packagingStock.kraft).toBe(1);
    finish();
    expect(S.packagingStock.kraft).toBe(0);
    expect(S.collection[0].packaging).toBe('kraft');
  });
});

describe('delivery explanation (S3D-05)', () => {
  const lot = { recipe: 0, mode: 'guided', shape: 'Cone', water: 0, oil: false, scores: [95, 30, 90, 60, 95, 100] };

  it('names order mismatches and the two weakest stages with tips', () => {
    const inspection = inspectBurn(lot);
    const { reasons, weakest } = explainResult(inspection, {
      minQ: 90, wantedShape: 'Vareta', shape: 'Cone', wantedRecipe: 'A', recipe: 'A',
    });
    expect(reasons).toEqual([
      'Forma errada: o pedido era vareta, saiu cone.',
      `Qualidade ${inspection.quality}% abaixo do mínimo de 90%.`,
    ]);
    expect(weakest.map((stage) => stage.label)).toEqual(['Ponto da massa', 'Trituração']);
    expect(weakest[0].tip).toMatch(/água/);
  });

  it('gives no reasons for a lot that meets the order', () => {
    const inspection = inspectBurn({ ...lot, water: 60, scores: [100, 100, 100, 100, 100, 100] });
    const { reasons, weakest } = explainResult(inspection, { minQ: 50, wantedShape: 'Cone', shape: 'Cone' });
    expect(reasons).toEqual([]);
    expect(weakest).toEqual([]);
  });
});
