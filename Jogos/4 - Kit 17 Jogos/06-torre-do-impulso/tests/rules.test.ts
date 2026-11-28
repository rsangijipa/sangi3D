import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, towerReducer } from '../src/game/state.ts';

describe('06-torre-do-impulso FSM Go/No-Go', () => {
  it('contabiliza tentativa antecipada sem penalidade e sem liberar esfera', () => {
    let s = createInitialState(1103);
    assert.equal(s.fsm, 'awaiting');
    s = towerReducer(s, { type: 'ATTEMPT_RELEASE' });
    assert.equal(s.fsm, 'awaiting');
    assert.equal(s.early, 1);
    assert.equal(s.released, 0);
  });

  it('bloqueia liberação dupla durante trânsito e reseta corretamente', () => {
    let s = createInitialState(1103);
    s = towerReducer(s, { type: 'SIGNAL_READY' });
    assert.equal(s.fsm, 'ready');
    s = towerReducer(s, { type: 'ATTEMPT_RELEASE' });
    assert.equal(s.fsm, 'releasing');
    assert.equal(s.released, 1);

    // Segundo toque durante trânsito não duplica
    s = towerReducer(s, { type: 'ATTEMPT_RELEASE' });
    assert.equal(s.released, 1);

    s = towerReducer(s, { type: 'RESET' });
    assert.equal(s.fsm, 'awaiting');
    assert.equal(s.released, 0);
    assert.equal(s.early, 0);
  });

  it('pausa impede liberação até retomar', () => {
    let s = createInitialState(1103);
    s = towerReducer(s, { type: 'SIGNAL_READY' });
    s = towerReducer(s, { type: 'TOGGLE_PAUSE' });
    s = towerReducer(s, { type: 'ATTEMPT_RELEASE' });
    assert.equal(s.fsm, 'ready');
    assert.equal(s.released, 0);
  });
});
