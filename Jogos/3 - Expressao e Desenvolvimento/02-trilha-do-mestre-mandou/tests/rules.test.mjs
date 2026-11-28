import test from 'node:test';
import assert from 'node:assert/strict';

// Testes unitários para regras e FSM do jogo
test('GameStateManager - Inicialização e fluxo padrão', async () => {
  // Simular carregamento do content e state
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();
  const s = mgr.getState();

  assert.equal(s.mode, 'mestre');
  assert.equal(s.currentStepIndex, 1, 'Inicia na Etapa 2 de 4 conforme mockup');
  assert.equal(s.sequence.length, 4);

  const target = mgr.getCurrentTarget();
  assert.ok(target);
  assert.equal(target.id, 'sino_azul');
  assert.equal(target.command, 'Toque no sino azul');
});

test('GameStateManager - Conclusão de etapa e progressão', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();

  // Testar proximidade com sino_azul [14.0, 3.2, -6.0]
  const reached = mgr.checkProximity([14.0, 3.2, -6.0]);
  assert.ok(reached, 'Deve registrar chegada ao Sino Azul');

  const s = mgr.getState();
  assert.equal(s.currentStepIndex, 2, 'Deve avançar para Etapa 3 (Tambor)');
  assert.equal(mgr.getCurrentTarget()?.id, 'tambor');
});

test('GameStateManager - Modo Minha Vez de Propor', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();

  mgr.setCustomSequence(['tambor', 'roda_dagua', 'cabana']);
  const s = mgr.getState();

  assert.equal(s.mode, 'propor');
  assert.equal(s.sequence.length, 3);
  assert.equal(s.currentStepIndex, 0);
  assert.equal(mgr.getCurrentTarget()?.id, 'tambor');
});

test('GameStateManager - Retorno a ponto seguro sem penalidade', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();

  const checkpoint = mgr.returnToSafeCheckpoint();
  assert.ok(Array.isArray(checkpoint));
  assert.equal(mgr.getState().metrics.timesFallenSafely, 1);
  // Não zera passos completados
  assert.ok(mgr.getState().metrics.completedStepsCount >= 1);
});

// ---- Critério específico: cada instrução tem alternativa acessível; sem penalizar pausa ----
test('Conteúdo - toda instrução tem alternativa acessível textual', async () => {
  const { TARGETS_CATALOG } = await import('../src/game/content.ts');
  for (const t of Object.values(TARGETS_CATALOG)) {
    assert.equal(typeof t.alternative, 'string', `${t.id} sem alternative`);
    assert.ok(t.alternative.length >= 10, `${t.id} alternative curta demais`);
  }
});

test('Alternativa acessível - completa etapa sem andar, avança e conta métrica', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();
  const before = mgr.getState().metrics.completedStepsCount;
  assert.equal(mgr.completeWithAlternative(), true);
  const s = mgr.getState();
  assert.equal(s.currentStepIndex, 2);
  assert.equal(s.metrics.completedStepsCount, before + 1);
  assert.equal(s.metrics.alternativesUsed, 1);
  assert.equal(mgr.getCurrentTarget().id, 'tambor');
});

test('Alternativa acessível - percorre trilha toda até o fim e não passa disso', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();
  assert.equal(mgr.completeWithAlternative(), true);
  assert.equal(mgr.completeWithAlternative(), true);
  assert.equal(mgr.completeWithAlternative(), true);
  assert.equal(mgr.getState().isCompleted, true);
  assert.equal(mgr.completeWithAlternative(), false, 'trilha concluída: sem efeito');
  assert.equal(mgr.getState().metrics.alternativesUsed, 3);
});

test('Alternativa acessível - sem efeito em modo livre', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();
  mgr.setFreeMode();
  assert.equal(mgr.completeWithAlternative(), false);
});

test('Pausa - não avança etapa, não conta tempo e retomar preserva tudo', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();
  mgr.updateTime(5);
  const snap = JSON.stringify({ i: mgr.getState().currentStepIndex, m: mgr.getState().metrics, f: mgr.getState().feedbackText });
  mgr.togglePause(true);
  mgr.updateTime(30);
  assert.equal(mgr.checkProximity([14.0, 3.2, -6.0]), false, 'pausado não completa por proximidade');
  assert.equal(mgr.completeWithAlternative(), false, 'pausado não completa por alternativa');
  mgr.togglePause(false);
  assert.equal(JSON.stringify({ i: mgr.getState().currentStepIndex, m: mgr.getState().metrics, f: mgr.getState().feedbackText }), snap);
  assert.equal(mgr.getState().metrics.timeActiveSeconds, 5);
});

test('Pausa - sem penalidade: nenhuma métrica de erro/ajuda muda', async () => {
  const { GameStateManager } = await import('../src/game/state.ts');
  const mgr = new GameStateManager();
  const m0 = { ...mgr.getState().metrics };
  mgr.togglePause(true);
  mgr.togglePause(false);
  const m1 = mgr.getState().metrics;
  assert.equal(m1.timesFallenSafely, m0.timesFallenSafely);
  assert.equal(m1.helpsRequested, m0.helpsRequested);
  assert.equal(m1.repeatsRequested, m0.repeatsRequested);
  assert.equal(m1.completedStepsCount, m0.completedStepsCount);
});
