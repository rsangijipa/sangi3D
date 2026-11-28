import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addOrBranchAct,
  applyActorCommand,
  createInitialState,
  resetCurrentActIsolated,
} from '../src/game/state.ts';

describe('16-teatro-das-historias-possiveis Roteiro & Ramificações', () => {
  it('ramificações duplicadas não quebram continuidade e reinício de cena é isolado', () => {
    let s = createInitialState();
    const movedWorld = applyActorCommand(s.acts[0].world, 'fox', 'chegar');
    s.acts[0] = { ...s.acts[0], world: movedWorld, narration: 'Cena inicial' };

    s = addOrBranchAct(s, true);
    assert.equal(s.acts.length, 4);
    assert.equal(s.index, 1);
    assert.equal(s.acts[1].narration, 'Cena inicial');

    // Reinício isolado na cena 1 não apaga cena 0
    s = resetCurrentActIsolated(s);
    assert.equal(s.acts[1].narration, '');
    assert.equal(s.acts[0].narration, 'Cena inicial');
  });
});
