import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, getSelectedPhrase, limitesReducer } from '../src/game/state.ts';

describe('14-estudio-dos-limites FSM & Consentimento', () => {
  it('respeita limites de distância (1..5) e permite recusa sem penalidade', () => {
    let s = createInitialState();
    for (let i = 0; i < 5; i++) s = limitesReducer(s, { type: 'ADJUST_DISTANCE', delta: 1 });
    assert.equal(s.distance, 5);

    s = limitesReducer(s, { type: 'SET_CHOICE', choice: 4 }); // Não responder
    assert.equal(getSelectedPhrase(s), 'Escolho não responder.');
    s = limitesReducer(s, { type: 'REHEARSE' });
    assert.equal(s.cue, 1);
  });

  it('fechar cortina pausa o ensaio e bloqueia falas até reabrir', () => {
    let s = createInitialState();
    s = limitesReducer(s, { type: 'SET_CURTAIN', closed: true });
    assert.equal(s.curtain, true);
    s = limitesReducer(s, { type: 'REHEARSE' });
    assert.equal(s.cue, 0);
  });
});
