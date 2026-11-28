import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, estacaoReducer, getExpectedCar } from '../src/game/state.ts';

describe('09-estacao-das-trocas FSM & Troca de Regras', () => {
  it('alterna regra após 6 bilhetes e permite pular sem punição', () => {
    let s = createInitialState();
    assert.equal(s.ruleIndex, 0);
    for (let i = 0; i < 6; i++) s = estacaoReducer(s, { type: 'SKIP_TICKET' });
    assert.equal(s.ruleIndex, 1);
    assert.equal(s.transitionPending, true);
    assert.equal(s.skipped, 6);
    s = estacaoReducer(s, { type: 'CONTINUE_RULE' });
    assert.equal(s.transitionPending, false);
  });

  it('embarque correto incrementa boarded sem duplicar itens', () => {
    let s = createInitialState();
    const expected = getExpectedCar(s);
    s = estacaoReducer(s, { type: 'SELECT_CAR', carId: expected });
    s = estacaoReducer(s, { type: 'START_BOARDING' });
    assert.equal(s.isBoarding, true);
    s = estacaoReducer(s, { type: 'COMPLETE_BOARDING' });
    assert.equal(s.boarded, 1);
    assert.equal(s.ticketIndex, 1);
  });
});
