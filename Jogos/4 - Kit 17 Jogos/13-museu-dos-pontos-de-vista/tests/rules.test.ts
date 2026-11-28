import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getChoices, loadExhibitState, observerSeesBox } from '../src/game/state.ts';

describe('13-museu-dos-pontos-de-vista Oclusão & Perspectivas', () => {
  it('mudar posição da divisória altera visibilidade geométrica real', () => {
    const s1 = loadExhibitState(0); // Mostarda (-1.46, 0.08), boxX=0.43, divider=0
    assert.equal(observerSeesBox(0, s1), false);
    const s2 = { ...s1, divider: 0.8 };
    assert.equal(observerSeesBox(0, s2), true);
  });

  it('observador ausente produz evidência INCERTO e não contradição', () => {
    const s = loadExhibitState(4); // Terracota ausente
    assert.equal(observerSeesBox(1, s), false);
    const choices = getChoices(s);
    const incerto = choices.find(([k]) => k === 'INCERTO');
    assert.equal(incerto?.[2], true);
  });
});
