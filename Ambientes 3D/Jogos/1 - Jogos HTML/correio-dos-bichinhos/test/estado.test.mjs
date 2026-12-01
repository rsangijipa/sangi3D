// test/estado.test.mjs — testes da lógica pura de O Correio dos Bichinhos.
// Execução: node --test "Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/test/estado.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ANIMAIS,
  CHAVE_ARMAZENAMENTO,
  NIVEIS,
  criarEnvelopes,
  criarPartida,
  criarRng,
  casamentoDestino,
  casamentoEnvelope,
} from '../src/estado.js';

function partidaDeNivel(nivel, modo = 'iniciante', seed = 7) {
  const envelopes = criarEnvelopes({ quantidade: 6, rng: criarRng(seed), exigeNome: NIVEIS[nivel].exigeNome });
  return criarPartida({ nivel, modo, seed, envelopes });
}

test('nível 1: o envelope é casado pelo símbolo apenas', () => {
  const pedido = { simboloId: 'coracao', nome: 'Bia' };
  const porSimbolo = { simboloId: 'coracao', nome: 'Outro' };
  const porNome = { simboloId: 'estrela', nome: 'Bia' };
  assert.equal(casamentoEnvelope(pedido, porSimbolo, 1), true);
  assert.equal(casamentoEnvelope(pedido, porNome, 1), false);
});

test('nível 2: o casamento exige símbolo E nome', () => {
  const pedido = { simboloId: 'coracao', nome: 'Bia' };
  assert.equal(casamentoEnvelope(pedido, { simboloId: 'coracao', nome: 'Bia' }, 2), true);
  assert.equal(casamentoEnvelope(pedido, { simboloId: 'coracao', nome: 'Tico' }, 2), false);
  assert.equal(casamentoEnvelope(pedido, { simboloId: 'estrela', nome: 'Bia' }, 2), false);
});

test('casamento de destino usa o destinatário da caixa de correio', () => {
  const pedido = { destinatarioId: 'bia' };
  assert.equal(casamentoDestino(pedido, { destinatarioId: 'bia' }), true);
  assert.equal(casamentoDestino(pedido, { destinatarioId: 'tico' }), false);
});

test('ciclo completo: pedido → seleção → deslocamento → entrega → concluído', () => {
  const p = partidaDeNivel(1);
  p.iniciar();
  assert.equal(p.estado.fase, 'pedido');

  const envelope = p.envelopes.find((e) => e.destinatarioId === p.estado.pedidoAtual.destinatarioId);
  const escolha = p.escolherEnvelope(envelope.id);
  assert.equal(escolha.ok, true);
  assert.equal(p.estado.fase, 'selecao');

  const destino = p.escolherDestino(p.estado.pedidoAtual.destinatarioId);
  assert.equal(destino.ok, true);
  assert.equal(p.estado.fase, 'deslocamento');

  p.registrarEntrega({ mailboxId: p.estado.pedidoAtual.destinatarioId });
  assert.equal(p.estado.fase, 'entrega');
  assert.equal(p.estado.entregas.length, 1);

  p.avancarPedido();
  assert.equal(p.estado.fase, 'pedido');
});

test('envelope errado não penaliza: só conta tentativa e segue no mesmo pedido', () => {
  const p = partidaDeNivel(1);
  p.iniciar();
  const errado = p.envelopes.find((e) => e.destinatarioId !== p.estado.pedidoAtual.destinatarioId);
  const r = p.escolherEnvelope(errado.id);
  assert.equal(r.ok, false);
  assert.equal(r.motivo, 'envelope-errado');
  assert.equal(p.estado.fase, 'pedido');
  assert.equal(p.estado.entregas.length, 0);
  assert.equal(p.estado.tentativas, 1);
});

test('destino errado mantém a entrega pendente e não apaga o envelope escolhido', () => {
  const p = partidaDeNivel(1);
  p.iniciar();
  const envelope = p.envelopes.find((e) => e.destinatarioId === p.estado.pedidoAtual.destinatarioId);
  p.escolherEnvelope(envelope.id);
  const outra = ANIMAIS.find((a) => a.id !== p.estado.pedidoAtual.destinatarioId);
  const r = p.escolherDestino(outra.id);
  assert.equal(r.ok, false);
  assert.equal(p.estado.fase, 'selecao');
  assert.equal(p.estado.envelopeSelecionado.id, envelope.id);
});

test('eventos emitidos seguem o contrato do diretor', () => {
  const p = partidaDeNivel(1);
  const vistos = [];
  for (const evento of ['estado:pedido', 'estado:selecao', 'estado:deslocamento', 'estado:entrega', 'entrega:ok', 'entrega:erro']) {
    p.on(evento, () => vistos.push(evento));
  }
  p.iniciar();
  const envelope = p.envelopes.find((e) => e.destinatarioId === p.estado.pedidoAtual.destinatarioId);
  p.escolherEnvelope(envelope.id);
  p.escolherDestino(p.estado.pedidoAtual.destinatarioId);
  p.registrarEntrega({ mailboxId: p.estado.pedidoAtual.destinatarioId });
  const errado = p.envelopes.find((e) => e.id !== envelope.id);
  p.avancarPedido();
  p.escolherEnvelope(errado.id);
  assert.deepEqual(vistos.slice(0, 5), ['estado:pedido', 'estado:selecao', 'estado:deslocamento', 'estado:entrega', 'entrega:ok']);
  assert.ok(vistos.includes('entrega:erro'));
});

test('modo avançado: organiza 3 envelopes antes de sair e percorre a rota em ordem', () => {
  const p = partidaDeNivel(3, 'avancado');
  p.iniciar();
  const rota = p.estado.pedidos.map((pedido) => pedido.envelopeId);
  assert.equal(rota.length, 3);

  for (const id of rota) {
    const r = p.escolherEnvelope(id);
    assert.equal(r.ok, true);
  }
  assert.equal(p.estado.fase, 'pronto');

  const saida = p.sairParaEntrega();
  assert.equal(saida.ok, true);
  assert.equal(p.estado.fase, 'deslocamento');

  const paradas = saida.rota;
  for (let i = 0; i < paradas.length; i++) {
    const proxima = p.proximaParada();
    if (i === 0) assert.equal(proxima.ok, true);
    p.registrarEntrega({ mailboxId: paradas[i], parada: true, pedidoId: p.estado.pedidoAtual.id });
  }
  assert.equal(p.estado.entregas.length, 3);
  assert.deepEqual(p.estado.entregas.map((e) => e.mailboxId), paradas);
});

test('modo livre aceita qualquer envelope com qualquer caixa', () => {
  const p = partidaDeNivel(1, 'livre');
  p.iniciar();
  const r = p.escolherEnvelope(p.envelopes[0].id);
  assert.equal(r.ok, true);
  const d = p.escolherDestino('raposia');
  assert.equal(d.ok, true);
  p.registrarEntrega({ mailboxId: 'raposia' });
  assert.equal(p.estado.entregas.length, 1);
});

test('desfazer devolve a última entrega e reabre a fase de seleção', () => {
  const p = partidaDeNivel(1);
  p.iniciar();
  const envelope = p.envelopes.find((e) => e.destinatarioId === p.estado.pedidoAtual.destinatarioId);
  p.escolherEnvelope(envelope.id);
  p.escolherDestino(p.estado.pedidoAtual.destinatarioId);
  p.registrarEntrega({ mailboxId: p.estado.pedidoAtual.destinatarioId });
  const r = p.desfazer();
  assert.equal(r.ok, true);
  assert.equal(p.estado.entregas.length, 0);
  assert.equal(p.estado.fase, 'selecao');
});

test('pistas são limitadas e accountam uso', () => {
  const p = partidaDeNivel(1);
  p.iniciar();
  assert.equal(p.estado.pistasDisponiveis, 2);
  assert.equal(p.usarPista().ok, true);
  assert.equal(p.usarPista().ok, true);
  assert.equal(p.usarPista().ok, false);
});

test('reiniciar zera o estado sem quebrar o ciclo', () => {
  const p = partidaDeNivel(2);
  p.iniciar();
  const envelope = p.envelopes.find((e) => e.destinatarioId === p.estado.pedidoAtual.destinatarioId);
  p.escolherEnvelope(envelope.id);
  p.escolherDestino(p.estado.pedidoAtual.destinatarioId);
  p.registrarEntrega({ mailboxId: p.estado.pedidoAtual.destinatarioId });
  p.reiniciar();
  assert.equal(p.estado.entregas.length, 0);
  assert.equal(p.estado.tentativas, 0);
  assert.equal(p.estado.fase, 'pedido');
  assert.ok(p.estado.pedidoAtual);
});

test('persistência: salva, carrega e apaga dados versionados', () => {
  const memoria = new Map();
  const armazenamento = {
    getItem: (k) => memoria.get(k) ?? null,
    setItem: (k, v) => memoria.set(k, v),
    removeItem: (k) => memoria.delete(k),
  };
  const p = partidaDeNivel(2);
  p.iniciar();
  p.salvar(armazenamento);
  assert.ok(memoria.has(CHAVE_ARMAZENAMENTO));
  const dados = p.carregar(armazenamento);
  assert.equal(dados.versao, 1);
  assert.equal(dados.nivel, 2);
  p.apagar(armazenamento);
  assert.equal(p.carregar(armazenamento), null);
});
