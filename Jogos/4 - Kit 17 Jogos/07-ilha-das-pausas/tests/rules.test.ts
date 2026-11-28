import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, getBreathPhase, ilhaReducer } from '../src/game/state.ts';

describe('07-ilha-das-pausas FSM & Respiração', () => {
  it('permite pausa em qualquer estação sem obrigar duração', () => {
    let s = createInitialState();
    s = ilhaReducer(s, { type: 'SELECT_SPOT', spotId: 4 });
    assert.equal(s.activeSpot, 4);
    assert.equal(s.breathing, false);

    s = ilhaReducer(s, { type: 'SET_PAUSED', paused: true });
    assert.equal(s.paused, true);
  });

  it('alterna ciclo de respiração 4s inspirar / 4s expirar e empilha pedras até o limite', () => {
    assert.equal(getBreathPhase(1.5).inhale, true);
    assert.equal(getBreathPhase(5.5).inhale, false);

    let s = createInitialState();
    for (let i = 0; i < 6; i++) s = ilhaReducer(s, { type: 'STACK_STONE' });
    assert.equal(s.stackedStones, 4);
    s = ilhaReducer(s, { type: 'RESET_STONES' });
    assert.equal(s.stackedStones, 0);
  });
});
