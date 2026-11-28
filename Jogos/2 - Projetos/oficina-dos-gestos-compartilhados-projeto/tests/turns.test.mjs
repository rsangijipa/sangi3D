import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';

// Compila state.ts + types.ts em memória e carrega o SessionStore real.
const dir = fileURLToPath(new URL('../src/', import.meta.url));
async function loadState() {
  const js = (f) => ts.transpileModule(fs.readFileSync(dir + f, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const types = 'data:text/javascript,' + encodeURIComponent(js('types.ts'));
  const code = js('core/state.ts').replace(/from '\.\.\/types'/, `from '${types}'`);
  return import('data:text/javascript,' + encodeURIComponent(code));
}

function freshStore(mod) {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  return new mod.SessionStore();
}

test('alternância manual A↔B continua disponível', async () => {
  const s = freshStore(await loadState());
  assert.equal(s.state.activeParticipant, 'A');
  assert.equal(s.toggleParticipant(), 'B');
  assert.equal(s.toggleParticipant(), 'A');
});

test('criação compartilhada com alternância ligada passa a vez após cada ação', async () => {
  const s = freshStore(await loadState());
  s.setMode('criacao_compartilhada');
  s.recordAction('Pintura (pincel_largo)');
  assert.equal(s.state.activeParticipant, 'B');
  s.recordAction('Argila (pressionar)');
  assert.equal(s.state.activeParticipant, 'A');
});

test('registro registra o participante que agiu, antes de passar a vez', async () => {
  const s = freshStore(await loadState());
  s.state.aba.recordObservations = true;
  s.setMode('complete_meu_gesto');
  s.recordAction('a1');
  s.recordAction('b1');
  assert.deepEqual(s.state.observations.map((o) => o.participant), ['A', 'B']);
});

test('alternância desligada: a vez só muda manualmente', async () => {
  const s = freshStore(await loadState());
  s.state.aba.turnAlternation = false;
  s.setMode('criacao_compartilhada');
  s.recordAction('x');
  s.recordAction('y');
  assert.equal(s.state.activeParticipant, 'A');
});

test('exploração livre e imitação nunca passam a vez sozinhas', async () => {
  const s = freshStore(await loadState());
  for (const m of ['exploracao_livre', 'imitacao', 'espelhamento', 'experimentacao_terapeutica']) {
    s.setMode(m);
    s.recordAction('x');
    assert.equal(s.state.activeParticipant, 'A', m);
  }
});

test('registro manual do mediador não passa a vez', async () => {
  const s = freshStore(await loadState());
  s.setMode('criacao_compartilhada');
  s.recordAction('Registro manual', 'com_ajuda', { passTurn: false });
  assert.equal(s.state.activeParticipant, 'A');
});
