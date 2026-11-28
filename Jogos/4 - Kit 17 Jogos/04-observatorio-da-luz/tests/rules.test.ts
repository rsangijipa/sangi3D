import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRefractionAngleDeg,
  createInitialState,
  observatorioReducer,
} from '../src/game/state.ts';

describe('04-observatorio-da-luz FSM & Óptica', () => {
  it('limita intensidade, temperatura, ângulo e persianas aos intervalos válidos', () => {
    let s = createInitialState();
    s = observatorioReducer(s, { type: 'UPDATE_SETTING', key: 'intensity', value: 150 });
    assert.equal(s.A.intensity, 100);
    s = observatorioReducer(s, { type: 'UPDATE_SETTING', key: 'warmth', value: 900 });
    assert.equal(s.A.warmth, 2200);
    s = observatorioReducer(s, { type: 'UPDATE_SETTING', key: 'angle', value: -99 });
    assert.equal(s.A.angle, -25);
    s = observatorioReducer(s, { type: 'UPDATE_SETTING', key: 'blinds', value: 120 });
    assert.equal(s.A.blinds, 75);
  });

  it('aplica ajustes simultâneos no canal BOTH e preserva no reset', () => {
    let s = createInitialState();
    s = observatorioReducer(s, { type: 'SELECT_CHANNEL', channel: 'BOTH' });
    s = observatorioReducer(s, { type: 'UPDATE_SETTING', key: 'intensity', value: 42 });
    assert.equal(s.A.intensity, 42);
    assert.equal(s.B.intensity, 42);

    s = observatorioReducer(s, { type: 'SET_MUTED', muted: true });
    s = observatorioReducer(s, { type: 'RESET' });
    assert.equal(s.A.intensity, 75);
    assert.equal(s.muted, true);
  });

  it('calcula refração pela Lei de Snell sem NaN em extremos', () => {
    assert.ok(Math.abs(computeRefractionAngleDeg(0)) < 1e-5);
    const angled = computeRefractionAngleDeg(25, 1.48);
    assert.ok(angled > 15 && angled < 20);
  });
});
