import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, formatTimeMMSS, oficinaReducer } from '../src/game/state.ts';

describe('05-oficina-do-tempo FSM & Independência de FPS', () => {
  it('pausa congela o tempo decorrido e durações somam delta independentemente de FPS', () => {
    let s = createInitialState();
    s = oficinaReducer(s, { type: 'START' });
    s = oficinaReducer(s, { type: 'TICK', deltaSec: 1.5 });
    assert.equal(s.elapsedSec, 1.5);

    s = oficinaReducer(s, { type: 'PAUSE' });
    s = oficinaReducer(s, { type: 'TICK', deltaSec: 5.0 });
    assert.equal(s.elapsedSec, 1.5);

    assert.equal(formatTimeMMSS(185), '03:05');
  });

  it('limita estimativa entre 30s e 3600s e registra sequência sem mutar no reset', () => {
    let s = createInitialState();
    s = oficinaReducer(s, { type: 'ADJUST_ESTIMATE', deltaSec: -500 });
    assert.equal(s.estimateSec, 30);
    s = oficinaReducer(s, { type: 'START' });
    s = oficinaReducer(s, { type: 'RECORD_ITEM', itemName: 'Livro' });
    assert.equal(s.steps.length, 1);
    s = oficinaReducer(s, { type: 'RESET' });
    assert.equal(s.steps.length, 0);
    assert.equal(s.elapsedSec, 0);
  });
});
